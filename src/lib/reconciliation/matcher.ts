import type { DocumentLine, FiscalDocument } from "../../types/domain.ts";
import { normalizeDocNumber, normalizeTaxId, normalizeUnit } from "./fiscal.ts";

export interface LineComparisonOutcome {
  scopeKey: string;
  canonicalKey: string;
  invoiceLines: DocumentLine[];
  invoicedQty: number;
  receivedQty: number;
  invoicedEur: number;
  avgUnitPrice: number;
  albaranId: string | null;
  invoiceUnit: string;
  albaranUnit: string | null;
  unitMismatch: boolean;
  unmatched: boolean;
}

export function normalizeText(value: string | null | undefined): string {
  return (value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function lineMatchKey(
  line: Pick<DocumentLine, "supplierSku" | "description">
): string {
  const sku = normalizeText(line.supplierSku);
  return sku ? `sku:${sku}` : `desc:${normalizeText(line.description)}`;
}

function daysBetween(dateA: string | null, dateB: string | null): number | null {
  if (!dateA || !dateB) return null;
  const a = Date.parse(dateA);
  const b = Date.parse(dateB);
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return Math.abs(a - b) / (1000 * 60 * 60 * 24);
}

function isSameSupplier(a: FiscalDocument, b: FiscalDocument): boolean {
  if (a.supplierId && b.supplierId && a.supplierId === b.supplierId) return true;
  const taxA = normalizeTaxId(a.supplierTaxId);
  const taxB = normalizeTaxId(b.supplierTaxId);
  if (taxA && taxB && taxA === taxB) return true;
  const nameA = normalizeText(a.supplierName);
  const nameB = normalizeText(b.supplierName);
  return Boolean(nameA && nameB && nameA === nameB);
}

export function matchCandidateAlbaranes(
  invoice: FiscalDocument,
  candidateAlbaranes: FiscalDocument[],
  dateWindowDays = 35
): FiscalDocument[] {
  const albaranes = candidateAlbaranes.filter((a) => a.docType === "albaran");

  // Manual explicit links take top priority when user linked albaranes
  if (invoice.linkedAlbaranIds && invoice.linkedAlbaranIds.length > 0) {
    const manualSet = new Set(invoice.linkedAlbaranIds);
    const manualMatches = albaranes.filter((a) => manualSet.has(a.id));
    if (manualMatches.length > 0) return manualMatches;
  }

  const sameSupplier = albaranes.filter((a) => isSameSupplier(invoice, a));
  const referencedDocNums = new Set(
    invoice.lines
      .map((l) => normalizeDocNumber(l.referencedAlbaranNumber))
      .filter(Boolean)
  );

  if (referencedDocNums.size > 0) {
    return sameSupplier.filter((a) =>
      referencedDocNums.has(normalizeDocNumber(a.docNumber))
    );
  }

  return sameSupplier.filter((a) => {
    const alreadyBilledElsewhere =
      Boolean(a.matchedInvoiceId) && a.matchedInvoiceId !== invoice.id;
    if (alreadyBilledElsewhere) return false;
    const diff = daysBetween(invoice.docDate, a.docDate);
    return diff !== null && diff <= dateWindowDays;
  });
}

interface AlbaranBucket {
  bySku: Map<string, { qty: number; unit: string; albaranId: string }>;
  byDesc: Map<string, { qty: number; unit: string; albaranId: string }>;
}

function buildBucket(albaranes: FiscalDocument[]): AlbaranBucket {
  const bySku = new Map<string, { qty: number; unit: string; albaranId: string }>();
  const byDesc = new Map<string, { qty: number; unit: string; albaranId: string }>();

  for (const alb of albaranes) {
    for (const line of alb.lines) {
      const unit = normalizeUnit(line.unit);
      const sku = normalizeText(line.supplierSku);
      if (sku) {
        const cur = bySku.get(sku);
        bySku.set(sku, {
          qty: (cur?.qty ?? 0) + line.quantity,
          unit: cur?.unit ?? unit,
          albaranId: alb.id,
        });
      }
      const desc = normalizeText(line.description);
      if (desc) {
        const cur = byDesc.get(desc);
        byDesc.set(desc, {
          qty: (cur?.qty ?? 0) + line.quantity,
          unit: cur?.unit ?? unit,
          albaranId: alb.id,
        });
      }
    }
  }
  return { bySku, byDesc };
}

function resolveLineMatch(
  line: DocumentLine,
  bucket: AlbaranBucket
): {
  canonicalKey: string;
  entry: { qty: number; unit: string; albaranId: string } | null;
} {
  const sku = normalizeText(line.supplierSku);
  if (sku && bucket.bySku.has(sku)) {
    return { canonicalKey: `sku:${sku}`, entry: bucket.bySku.get(sku) ?? null };
  }
  const desc = normalizeText(line.description);
  if (desc && bucket.byDesc.has(desc)) {
    return { canonicalKey: `desc:${desc}`, entry: bucket.byDesc.get(desc) ?? null };
  }
  return { canonicalKey: lineMatchKey(line), entry: null };
}

export function compareInvoiceLinesAgainstAlbaranes(
  invoice: FiscalDocument,
  matchedAlbaranes: FiscalDocument[]
): LineComparisonOutcome[] {
  const albaranByNormNum = new Map<string, FiscalDocument>();
  for (const alb of matchedAlbaranes) {
    const key = normalizeDocNumber(alb.docNumber);
    if (key) albaranByNormNum.set(key, alb);
  }

  const combinedBucket = buildBucket(matchedAlbaranes);
  const scopedBuckets = new Map<string, AlbaranBucket>();
  const emptyBucket: AlbaranBucket = { bySku: new Map(), byDesc: new Map() };

  const groups = new Map<
    string,
    {
      scopeKey: string;
      canonicalKey: string;
      invoiceLines: DocumentLine[];
      invoicedQty: number;
      invoicedEur: number;
      weightedPriceNum: number;
      entry: { qty: number; unit: string; albaranId: string } | null;
    }
  >();

  for (const invLine of invoice.lines) {
    const refNorm = normalizeDocNumber(invLine.referencedAlbaranNumber);
    const refAlb = refNorm ? albaranByNormNum.get(refNorm) : undefined;
    const scopeKey = refAlb
      ? `alb:${refNorm}`
      : refNorm
      ? `missing:${refNorm}`
      : "pool:all";

    let bucket = refNorm && !refAlb ? emptyBucket : combinedBucket;
    if (refAlb) {
      let cached = scopedBuckets.get(scopeKey);
      if (!cached) {
        cached = buildBucket([refAlb]);
        scopedBuckets.set(scopeKey, cached);
      }
      bucket = cached;
    }

    const { canonicalKey, entry } = resolveLineMatch(invLine, bucket);
    const groupKey = `${scopeKey}|${canonicalKey}`;
    const lineEur =
      invLine.lineTotal ?? invLine.quantity * (invLine.unitPrice ?? 0);

    const existing = groups.get(groupKey);
    if (existing) {
      existing.invoiceLines.push(invLine);
      existing.invoicedQty += invLine.quantity;
      existing.invoicedEur += lineEur;
      existing.weightedPriceNum += invLine.quantity * (invLine.unitPrice ?? 0);
    } else {
      groups.set(groupKey, {
        scopeKey,
        canonicalKey,
        invoiceLines: [invLine],
        invoicedQty: invLine.quantity,
        invoicedEur: lineEur,
        weightedPriceNum: invLine.quantity * (invLine.unitPrice ?? 0),
        entry,
      });
    }
  }

  return Array.from(groups.values()).map((g) => {
    const invoiceUnit = normalizeUnit(g.invoiceLines[0]?.unit);
    const albaranUnit = g.entry?.unit ?? null;
    const unmatched = g.entry === null && (g.invoicedQty > 0 || g.invoicedEur > 0);
    const unitMismatch = g.entry !== null && albaranUnit !== invoiceUnit;
    const avgUnitPrice =
      g.invoicedQty > 0
        ? g.weightedPriceNum / g.invoicedQty
        : (g.invoiceLines[0]?.unitPrice ?? 0);

    return {
      scopeKey: g.scopeKey,
      canonicalKey: g.canonicalKey,
      invoiceLines: g.invoiceLines,
      invoicedQty: g.invoicedQty,
      receivedQty: g.entry?.qty ?? 0,
      invoicedEur: g.invoicedEur,
      avgUnitPrice,
      albaranId: g.entry?.albaranId ?? null,
      invoiceUnit,
      albaranUnit,
      unitMismatch,
      unmatched,
    };
  });
}
