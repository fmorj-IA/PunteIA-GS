import type {
  DocumentLine,
  FiscalDocument,
  FiscalSettings,
  PriceCatalogEntry,
} from "../../types/domain.ts";
import { DEFAULT_FISCAL_SETTINGS } from "../../types/domain.ts";
import { computeExpectedLineTotal, toCents } from "./fiscal.ts";
import { compareInvoiceLinesAgainstAlbaranes } from "./matcher.ts";
import { findCatalogPrice } from "./engine.ts";

export interface LineDiagnostic {
  lineId: string;
  expectedQty: number | null;
  expectedUnitPrice: number | null;
  hasQtyMismatch: boolean;
  hasPriceHike: boolean;
  hasMathMismatch: boolean;
  hasUnmatchedLine: boolean;
  hasUnitMismatch: boolean;
}

export function computeLineDiagnostics(params: {
  document: FiscalDocument;
  lines: DocumentLine[];
  matchedAlbaranes: FiscalDocument[];
  priceCatalog: PriceCatalogEntry[];
  settings?: Partial<FiscalSettings>;
}): Record<string, LineDiagnostic> {
  const { document: doc, lines, matchedAlbaranes, priceCatalog, settings } = params;
  const threshold =
    (settings?.priceHikeThresholdPct ?? DEFAULT_FISCAL_SETTINGS.priceHikeThresholdPct) / 100;
  const toleranceCents =
    settings?.mathToleranceCents ?? DEFAULT_FISCAL_SETTINGS.mathToleranceCents;

  const result: Record<string, LineDiagnostic> = {};
  const outcomeByLineId = new Map<
    string,
    {
      expectedQty: number | null;
      hasQtyMismatch: boolean;
      hasUnmatchedLine: boolean;
      hasUnitMismatch: boolean;
    }
  >();

  if (doc.docType === "factura" && matchedAlbaranes.length > 0) {
    const groups = compareInvoiceLinesAgainstAlbaranes(
      { ...doc, lines },
      matchedAlbaranes
    );
    for (const g of groups) {
      const hasQtyMismatch =
        !g.unmatched &&
        !g.unitMismatch &&
        Math.abs(g.invoicedQty - g.receivedQty) > 0.001;
      for (const invLine of g.invoiceLines) {
        outcomeByLineId.set(invLine.id, {
          expectedQty:
            !g.unmatched && !g.unitMismatch && g.invoiceLines.length === 1
              ? g.receivedQty
              : null,
          hasQtyMismatch,
          hasUnmatchedLine: g.unmatched,
          hasUnitMismatch: g.unitMismatch,
        });
      }
    }
  }

  for (const line of lines) {
    const latestHistory = findCatalogPrice(priceCatalog, doc.supplierId, line);
    const expectedUnitPrice = latestHistory ? latestHistory.unitPrice : null;
    const matchedOutcome = outcomeByLineId.get(line.id);

    const hasPriceHike =
      doc.docType === "factura" &&
      expectedUnitPrice !== null &&
      line.unitPrice !== null &&
      (line.unitPrice - expectedUnitPrice) / expectedUnitPrice > threshold;

    const expectedTotal = computeExpectedLineTotal(line);
    const hasMathMismatch =
      expectedTotal !== null &&
      line.lineTotal !== null &&
      Math.abs(toCents(expectedTotal) - toCents(line.lineTotal)) > toleranceCents;

    result[line.id] = {
      lineId: line.id,
      expectedQty: matchedOutcome?.expectedQty ?? null,
      expectedUnitPrice,
      hasQtyMismatch: matchedOutcome?.hasQtyMismatch ?? false,
      hasPriceHike,
      hasMathMismatch,
      hasUnmatchedLine: matchedOutcome?.hasUnmatchedLine ?? false,
      hasUnitMismatch: matchedOutcome?.hasUnitMismatch ?? false,
    };
  }

  return result;
}
