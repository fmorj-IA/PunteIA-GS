import type {
  AlertRecord,
  AlertSeverity,
  AlertType,
  DocumentLine,
  FiscalDocument,
  FiscalSettings,
  PriceCatalogEntry,
} from "../../types/domain.ts";
import {
  DEFAULT_FISCAL_SETTINGS,
} from "../../types/domain.ts";
import {
  computeExpectedLineTotal,
  fromCents,
  normalizeDocNumber,
  normalizeTaxId,
  roundEuro,
  toCents,
  validateFiscalMath,
} from "./fiscal.ts";
import {
  compareInvoiceLinesAgainstAlbaranes,
  matchCandidateAlbaranes,
  normalizeText,
} from "./matcher.ts";

export interface ReconciliationResult {
  matchedAlbaranIds: string[];
  alerts: AlertRecord[];
  totalFinancialImpact: number;
}

export function findCatalogPrice(
  priceCatalog: PriceCatalogEntry[],
  supplierId: string | null,
  line: Pick<DocumentLine, "supplierSku" | "description">
): PriceCatalogEntry | undefined {
  if (!supplierId) return undefined;
  const sku = normalizeText(line.supplierSku);
  const desc = normalizeText(line.description);
  const candidates = priceCatalog
    .filter((h) => h.supplierId === supplierId && h.unitPrice > 0)
    .sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate));

  if (sku) {
    const bySku = candidates.find((h) => normalizeText(h.supplierSku) === sku);
    if (bySku) return bySku;
  }
  return desc
    ? candidates.find((h) => normalizeText(h.description) === desc)
    : undefined;
}

function checkLogicalDuplicate(
  invDoc: FiscalDocument,
  existingDocuments: FiscalDocument[]
): Omit<AlertRecord, "id" | "resolved"> | null {
  const isCreditNote =
    Boolean(invDoc.isCreditNote) || (invDoc.totalAmount !== null && invDoc.totalAmount < 0);
  if (isCreditNote) return null;

  const invSupplierKey = normalizeTaxId(invDoc.supplierTaxId) || invDoc.supplierId || "";
  const invDocNum = normalizeDocNumber(invDoc.docNumber);
  const invYear = invDoc.docDate?.slice(0, 4) ?? "";

  const dup = existingDocuments.find((o) => {
    if (o.id === invDoc.id || o.docType !== invDoc.docType) return false;
    if (o.isCreditNote || (o.totalAmount !== null && o.totalAmount < 0)) return false;
    const otherKey = normalizeTaxId(o.supplierTaxId) || o.supplierId || "";
    if (!invSupplierKey || otherKey !== invSupplierKey) return false;
    if (!invDocNum || normalizeDocNumber(o.docNumber) !== invDocNum) return false;
    return !invYear || !o.docDate || o.docDate.slice(0, 4) === invYear;
  });

  if (!dup) return null;

  const sameAmount =
    dup.totalAmount !== null &&
    invDoc.totalAmount !== null &&
    Math.abs(dup.totalAmount - invDoc.totalAmount) < 0.01;

  if (sameAmount) {
    return {
      albaranId: null,
      alertType: "duplicate_doc",
      severity: "high",
      message: `Posible documento duplicado: coincide con ${dup.docNumber ?? dup.id} (${dup.docDate ?? "sin fecha"}) por ${invDoc.totalAmount?.toFixed(2)} €.`,
      financialImpact: roundEuro(invDoc.totalAmount ?? 0),
    };
  }

  const diff = Math.abs((invDoc.totalAmount ?? 0) - (dup.totalAmount ?? 0));
  return {
    albaranId: null,
    alertType: "duplicate_doc_modified",
    severity: "high",
    message: `Documento duplicado con importe modificado: ${dup.docNumber ?? dup.id} figura por ${(dup.totalAmount ?? 0).toFixed(2)} € frente a ${(invDoc.totalAmount ?? 0).toFixed(2)} €.`,
    financialImpact: roundEuro(diff),
  };
}

export function reconcileInvoice(params: {
  invoice: FiscalDocument;
  existingDocuments: FiscalDocument[];
  candidateAlbaranes: FiscalDocument[];
  priceCatalog: PriceCatalogEntry[];
  settings?: Partial<FiscalSettings>;
  preserveResolvedMap?: Map<string, boolean>;
}): ReconciliationResult {
  const {
    invoice,
    existingDocuments,
    candidateAlbaranes,
    priceCatalog,
    settings,
    preserveResolvedMap,
  } = params;

  const priceHikeThreshold =
    (settings?.priceHikeThresholdPct ?? DEFAULT_FISCAL_SETTINGS.priceHikeThresholdPct) / 100;
  const mathToleranceCents =
    settings?.mathToleranceCents ?? DEFAULT_FISCAL_SETTINGS.mathToleranceCents;
  const dateWindowDays =
    settings?.dateWindowDays ?? DEFAULT_FISCAL_SETTINGS.dateWindowDays;

  const rawAlerts: Array<Omit<AlertRecord, "id" | "resolved">> = [];
  const push = (
    alertType: AlertType,
    severity: AlertSeverity,
    message: string,
    financialImpact: number,
    albaranId: string | null = null
  ) => {
    rawAlerts.push({ alertType, severity, message, financialImpact, albaranId });
  };

  const dupAlert = checkLogicalDuplicate(invoice, existingDocuments);
  if (dupAlert) rawAlerts.push(dupAlert);

  const matchedAlbaranes = matchCandidateAlbaranes(
    invoice,
    candidateAlbaranes,
    dateWindowDays
  );
  const matchedAlbaranIds = matchedAlbaranes.map((a) => a.id);

  if (matchedAlbaranes.length === 0 && invoice.docType === "factura") {
    push(
      "missing_albaran",
      "medium",
      "No se han encontrado albaranes asociados del proveedor para cruzar esta factura.",
      0
    );
  }

  for (const alb of matchedAlbaranes) {
    if (alb.matchedInvoiceId && alb.matchedInvoiceId !== invoice.id) {
      push(
        "albaran_already_billed",
        "high",
        `Doble facturación detectada: el albarán ${alb.docNumber ?? alb.id} ya está asignado a la factura ${alb.matchedInvoiceId}.`,
        roundEuro(alb.totalAmount ?? 0),
        alb.id
      );
    }
  }

  if (matchedAlbaranes.length > 0 && invoice.docType === "factura") {
    for (const g of compareInvoiceLinesAgainstAlbaranes(invoice, matchedAlbaranes)) {
      const label = g.invoiceLines[0]?.description ?? "Línea";
      if (g.unmatched) {
        push(
          "unmatched_line",
          "high",
          `Línea facturada sin correspondencia en albarán: "${label}" (${roundEuro(g.invoicedEur).toFixed(2)} €).`,
          roundEuro(Math.max(0, g.invoicedEur)),
          matchedAlbaranIds[0] ?? null
        );
      } else if (g.unitMismatch) {
        push(
          "unit_mismatch",
          "high",
          `Unidad distinta en "${label}": facturada en "${g.invoiceUnit}" frente a "${g.albaranUnit}" en albarán.`,
          0,
          g.albaranId
        );
      } else {
        const qtyDiff = roundEuro(g.invoicedQty - g.receivedQty);
        if (Math.abs(qtyDiff) > 0.001) {
          push(
            "qty_mismatch",
            "high",
            `Discrepancia de cantidad en "${label}": facturadas ${g.invoicedQty} ${g.invoiceUnit} frente a ${g.receivedQty} ${g.albaranUnit ?? g.invoiceUnit} recibidas en albarán.`,
            roundEuro(Math.max(0, qtyDiff) * g.avgUnitPrice),
            g.albaranId
          );
        }
      }
    }
  }

  if (invoice.docType === "factura") {
    for (const invLine of invoice.lines) {
      if (invLine.unitPrice === null || invLine.unitPrice <= 0) continue;
      const latest = findCatalogPrice(priceCatalog, invoice.supplierId, invLine);
      if (!latest) continue;
      const pctIncrease = (invLine.unitPrice - latest.unitPrice) / latest.unitPrice;
      if (pctIncrease > priceHikeThreshold) {
        push(
          "price_hike",
          "high",
          `Subida de precio (+${(pctIncrease * 100).toFixed(1)}%) en "${invLine.description}": ${invLine.unitPrice.toFixed(2)} € frente a ${latest.unitPrice.toFixed(2)} € en catálogo.`,
          roundEuro((invLine.unitPrice - latest.unitPrice) * invLine.quantity),
          matchedAlbaranIds[0] ?? null
        );
      }
    }
  }

  const mathReport = validateFiscalMath({
    docType: invoice.docType,
    totalAmount: invoice.totalAmount,
    taxBreakdown: invoice.taxBreakdown,
    globalDiscountAmount: invoice.globalDiscountAmount,
    shippingOrChargesAmount: invoice.shippingOrChargesAmount,
    withholdingAmount: invoice.withholdingAmount,
    lines: invoice.lines,
    mathToleranceCents,
  });

  for (const lm of mathReport.lineMismatches) {
    push(
      "math_mismatch",
      "medium",
      `Descuadre aritmético en "${lm.description}": esperado ${lm.expectedTotal.toFixed(2)} € (figura ${lm.actualTotal.toFixed(2)} €).`,
      Math.max(0, lm.delta)
    );
  }
  if (mathReport.headerMismatch) {
    push(
      "math_mismatch",
      "medium",
      mathReport.headerMismatch.message,
      Math.max(0, mathReport.headerMismatch.delta)
    );
  }

  if (invoice.handwrittenNotes?.trim()) {
    push(
      "handwritten_issue",
      "medium",
      `Anotación manuscrita en documento: "${invoice.handwrittenNotes.trim()}".`,
      0
    );
  }

  for (const alb of matchedAlbaranes) {
    if (alb.handwrittenNotes?.trim()) {
      push(
        "handwritten_issue",
        "high",
        `Incidencia manuscrita en albarán ${alb.docNumber ?? alb.id}: "${alb.handwrittenNotes.trim()}".`,
        0,
        alb.id
      );
    }
  }

  const alerts: AlertRecord[] = rawAlerts.map((a, idx) => {
    const sig = `${a.alertType}:${a.albaranId ?? "none"}:${a.message.slice(0, 60)}`;
    return {
      id: `alt-${invoice.id}-${idx + 1}`,
      ...a,
      resolved: preserveResolvedMap?.get(sig) ?? invoice.status === "approved",
    };
  });

  const totalFinancialImpact = fromCents(
    alerts.reduce((acc, a) => acc + toCents(a.financialImpact), 0)
  );

  return { matchedAlbaranIds, alerts, totalFinancialImpact };
}

export function canAutoApproveInvoice(
  doc: FiscalDocument,
  matchedAlbaranCount: number,
  settings?: Partial<FiscalSettings>
): boolean {
  if (settings?.autoApproveBalanced === false) return false;
  if (doc.docType !== "factura") return false;
  if (doc.alerts.some((a) => !a.resolved)) return false;
  if (matchedAlbaranCount <= 0) return false;
  if (doc.totalAmount === null) return false;
  if (doc.handwrittenNotes?.trim()) return false;
  const mathReport = validateFiscalMath({
    docType: doc.docType,
    totalAmount: doc.totalAmount,
    taxBreakdown: doc.taxBreakdown,
    globalDiscountAmount: doc.globalDiscountAmount,
    shippingOrChargesAmount: doc.shippingOrChargesAmount,
    withholdingAmount: doc.withholdingAmount,
    lines: doc.lines,
    mathToleranceCents: settings?.mathToleranceCents,
  });
  return mathReport.isBalanced;
}

export function recomputeLineTotals(lines: DocumentLine[]): DocumentLine[] {
  return lines.map((line) => ({
    ...line,
    lineTotal: computeExpectedLineTotal(line) ?? line.lineTotal,
  }));
}
