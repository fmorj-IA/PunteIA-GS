import { z } from "zod";

export const DocTypeSchema = z.enum(["albaran", "factura"]);
export type DocType = z.infer<typeof DocTypeSchema>;

export const DocumentStatusSchema = z.enum([
  "processing",
  "needs_review",
  "approved",
  "disputed",
]);
export type DocumentStatus = z.infer<typeof DocumentStatusSchema>;

export const AlertTypeSchema = z.enum([
  "price_hike",
  "qty_mismatch",
  "handwritten_issue",
  "missing_albaran",
  "duplicate_doc",
  "duplicate_doc_modified",
  "math_mismatch",
  "unmatched_line",
  "unit_mismatch",
  "albaran_already_billed",
]);
export type AlertType = z.infer<typeof AlertTypeSchema>;

export const AlertSeveritySchema = z.enum(["high", "medium", "low"]);
export type AlertSeverity = z.infer<typeof AlertSeveritySchema>;

export const ClaimStatusSchema = z.enum(["open", "sent", "credit_received", "closed"]);
export type ClaimStatus = z.infer<typeof ClaimStatusSchema>;

export const TaxBreakdownRowSchema = z.object({
  rate_pct: z.number(),
  taxable_base: z.number(),
  tax_amount: z.number(),
  recargo_rate_pct: z.number().nullable().default(null),
  recargo_amount: z.number().nullable().default(null),
});
export type TaxBreakdownRow = z.infer<typeof TaxBreakdownRowSchema>;

export const ExtractedLineSchema = z.object({
  supplier_sku: z.string().nullable(),
  description: z.string().min(1),
  ordered_qty: z.number().nullable().default(null),
  received_qty: z.number().nullable().default(null),
  quantity: z.number(),
  unit: z.string().default("ud"),
  unit_price: z.number().nullable(),
  discount_pct: z.number().nullable().default(null),
  line_total: z.number().nullable(),
  referenced_albaran_number: z.string().nullable(),
  is_ambiguous: z.boolean().default(false),
});
export type ExtractedLine = z.infer<typeof ExtractedLineSchema>;

export const ExtractedDocumentSchema = z.object({
  doc_type: DocTypeSchema,
  supplier_name: z.string().min(1),
  supplier_tax_id: z.string().nullable(),
  doc_number: z.string().nullable(),
  doc_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Formato esperado YYYY-MM-DD")
    .nullable(),
  total_amount: z.number().nullable(),
  is_credit_note: z.boolean().default(false),
  tax_breakdown: z.array(TaxBreakdownRowSchema).default([]),
  global_discount_amount: z.number().nullable().default(null),
  shipping_or_charges_amount: z.number().nullable().default(null),
  withholding_amount: z.number().nullable().default(null),
  has_handwritten_notes: z.boolean(),
  handwritten_notes_summary: z.string().nullable(),
  lines: z.array(ExtractedLineSchema),
});
export type ExtractedDocument = z.infer<typeof ExtractedDocumentSchema>;

export interface UserWorkspace {
  ownerId: string;
  displayName: string;
  locale: "es" | "en";
  theme: "light" | "dark";
  demoSeeded: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface FiscalSettings {
  ownerId: string;
  priceHikeThresholdPct: number;
  mathToleranceCents: number;
  dateWindowDays: number;
  autoApproveBalanced: boolean;
  currency: "EUR" | "USD" | "GBP";
  companyName: string;
  createdAt?: string;
  updatedAt?: string;
}

export const DEFAULT_FISCAL_SETTINGS: Omit<FiscalSettings, "ownerId"> = {
  priceHikeThresholdPct: 2.0,
  mathToleranceCents: 5,
  dateWindowDays: 35,
  autoApproveBalanced: true,
  currency: "EUR",
  companyName: "Mi Empresa",
};

export interface Supplier {
  id: string;
  ownerId: string;
  name: string;
  taxId: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  category: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface PriceCatalogEntry {
  id: string;
  ownerId: string;
  supplierId: string;
  supplierSku: string | null;
  description: string;
  unit: string;
  unitPrice: number;
  effectiveDate: string;
  sourceDocId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentLine {
  id: string;
  supplierSku: string | null;
  description: string;
  orderedQty?: number | null;
  receivedQty?: number | null;
  quantity: number;
  unit: string;
  unitPrice: number | null;
  discountPct?: number | null;
  lineTotal: number | null;
  referencedAlbaranNumber: string | null;
  isAmbiguous?: boolean;
}

export interface AlertRecord {
  id: string;
  albaranId: string | null;
  alertType: AlertType;
  severity: AlertSeverity;
  message: string;
  financialImpact: number;
  resolved: boolean;
}

export interface FiscalDocument {
  id: string;
  ownerId: string;
  supplierId: string | null;
  supplierName: string;
  supplierTaxId: string | null;
  docType: DocType;
  docNumber: string | null;
  docDate: string | null;
  totalAmount: number | null;
  isCreditNote: boolean;
  matchedInvoiceId: string | null;
  linkedAlbaranIds: string[];
  taxBreakdown: TaxBreakdownRow[];
  globalDiscountAmount: number | null;
  shippingOrChargesAmount: number | null;
  withholdingAmount: number | null;
  fileUrl: string;
  fileMimeType: string;
  fileHash: string;
  status: DocumentStatus;
  handwrittenNotes: string | null;
  lines: DocumentLine[];
  alerts: AlertRecord[];
  aiModel: string | null;
  aiLatencyMs: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface ClaimRecord {
  id: string;
  ownerId: string;
  documentId: string;
  docNumber: string;
  supplierId: string | null;
  supplierName: string;
  status: ClaimStatus;
  claimedAmount: number;
  recoveredAmount: number;
  summary: string;
  claimMessage: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export type AppView =
  | "dashboard"
  | "upload"
  | "review"
  | "suppliers"
  | "claims"
  | "analytics"
  | "export"
  | "settings";
