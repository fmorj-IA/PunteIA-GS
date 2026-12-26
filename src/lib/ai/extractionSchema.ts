export const EXTRACTION_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "doc_type",
    "supplier_name",
    "supplier_tax_id",
    "doc_number",
    "doc_date",
    "total_amount",
    "is_credit_note",
    "tax_breakdown",
    "global_discount_amount",
    "shipping_or_charges_amount",
    "withholding_amount",
    "has_handwritten_notes",
    "handwritten_notes_summary",
    "lines",
  ],
  properties: {
    doc_type: { type: "string", enum: ["albaran", "factura"] },
    supplier_name: { type: "string" },
    supplier_tax_id: { type: ["string", "null"] },
    doc_number: { type: ["string", "null"] },
    doc_date: { type: ["string", "null"], description: "YYYY-MM-DD o null" },
    total_amount: { type: ["number", "null"] },
    is_credit_note: {
      type: "boolean",
      description: "true si es factura rectificativa o abono (serie R/AB o total negativo)",
    },
    tax_breakdown: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "rate_pct",
          "taxable_base",
          "tax_amount",
          "recargo_rate_pct",
          "recargo_amount",
        ],
        properties: {
          rate_pct: { type: "number" },
          taxable_base: { type: "number" },
          tax_amount: { type: "number" },
          recargo_rate_pct: { type: ["number", "null"] },
          recargo_amount: { type: ["number", "null"] },
        },
      },
    },
    global_discount_amount: { type: ["number", "null"] },
    shipping_or_charges_amount: {
      type: ["number", "null"],
      description: "Portes positivos o fianzas/abonos de envases fuera de línea (negativos si restan)",
    },
    withholding_amount: {
      type: ["number", "null"],
      description: "Retención IRPF en cabecera (valor positivo que resta al total)",
    },
    has_handwritten_notes: { type: "boolean" },
    handwritten_notes_summary: { type: ["string", "null"] },
    lines: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "supplier_sku",
          "description",
          "ordered_qty",
          "received_qty",
          "quantity",
          "unit",
          "unit_price",
          "discount_pct",
          "line_total",
          "referenced_albaran_number",
          "is_ambiguous",
        ],
        properties: {
          supplier_sku: { type: ["string", "null"] },
          description: { type: "string" },
          ordered_qty: { type: ["number", "null"] },
          received_qty: { type: ["number", "null"] },
          quantity: { type: "number" },
          unit: { type: "string" },
          unit_price: { type: ["number", "null"] },
          discount_pct: { type: ["number", "null"] },
          line_total: { type: ["number", "null"] },
          referenced_albaran_number: { type: ["string", "null"] },
          is_ambiguous: { type: "boolean" },
        },
      },
    },
  },
} as const;

export const EXTRACTION_SYSTEM_PROMPT =
  "Extrae datos exactos de este albarán o factura española en JSON estricto. " +
  "No inventes datos ausentes: usa null. " +
  "Detecta tachones o anotaciones manuscritas (faltas, roturas, cantidades corregidas a boli); " +
  "si una cantidad está tachada y corregida, pon la impresa en ordered_qty, la anotada en received_qty " +
  "y usa received_qty como quantity efectiva en albaranes. " +
  "Marca is_ambiguous=true si una línea tiene texto tachado, manchado o dudoso. " +
  "Extrae tax_breakdown (IVA y recargo de equivalencia), global_discount_amount, shipping_or_charges_amount, " +
  "withholding_amount (IRPF), discount_pct por línea e is_credit_note (serie R/AB o importe negativo). " +
  "Usa YYYY-MM-DD para doc_date y decimales con punto. " +
  "Si una línea de factura referencia un número de albarán, inclúyelo en referenced_albaran_number.";

export const EXTRACTION_USER_PROMPT =
  "Extrae cabecera fiscal, líneas y anotaciones manuscritas de este documento en JSON.";
