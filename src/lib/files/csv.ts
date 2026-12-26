import type { FiscalDocument } from "../../types/domain.ts";

/**
 * Neutralizes potential CSV Formula Injection payloads (Excel / LibreOffice / Sheets).
 */
export function sanitizeCsvCell(value: string | null | undefined): string {
  if (!value) return "";
  const escaped = value.replace(/"/g, '""');
  const safe = /^[\s]*[=+\-@\t\r]/.test(escaped) ? `'${escaped}` : escaped;
  return `"${safe}"`;
}

export function getCurrentMonthDateRange(now: Date = new Date()): {
  from: string;
  to: string;
} {
  const year = now.getUTCFullYear();
  const monthIdx = now.getUTCMonth();
  const month = String(monthIdx + 1).padStart(2, "0");
  const lastDay = String(
    new Date(Date.UTC(year, monthIdx + 1, 0)).getUTCDate()
  ).padStart(2, "0");
  return {
    from: `${year}-${month}-01`,
    to: `${year}-${month}-${lastDay}`,
  };
}

export function buildDocumentsCsv(
  docs: FiscalDocument[],
  locale: "es" | "en"
): string {
  const headers =
    locale === "es"
      ? [
          "Fecha",
          "Tipo",
          "Número",
          "Proveedor",
          "NIF/CIF",
          "Estado",
          "Total (€)",
          "Alertas abiertas",
          "Impacto alertas (€)",
          "Rectificativa",
          "Anotaciones manuscritas",
        ]
      : [
          "Date",
          "Type",
          "Number",
          "Supplier",
          "Tax ID",
          "Status",
          "Total",
          "Open Alerts",
          "Alert Impact",
          "Credit Note",
          "Handwritten Notes",
        ];

  const rows = docs.map((d) => {
    const openAlerts = d.alerts.filter((a) => !a.resolved);
    const openImpact = openAlerts.reduce((sum, a) => sum + (a.financialImpact || 0), 0);
    const fmtNum = (val: number | null) =>
      val === null
        ? ""
        : locale === "es"
        ? val.toFixed(2).replace(".", ",")
        : val.toFixed(2);

    return [
      sanitizeCsvCell(d.docDate ?? ""),
      sanitizeCsvCell(d.docType),
      sanitizeCsvCell(d.docNumber ?? d.id),
      sanitizeCsvCell(d.supplierName),
      sanitizeCsvCell(d.supplierTaxId ?? ""),
      sanitizeCsvCell(d.status),
      sanitizeCsvCell(fmtNum(d.totalAmount)),
      String(openAlerts.length),
      sanitizeCsvCell(fmtNum(openImpact)),
      d.isCreditNote ? (locale === "es" ? "Sí" : "Yes") : "No",
      sanitizeCsvCell(d.handwrittenNotes ?? ""),
    ].join(";");
  });

  // UTF-8 BOM + semicolon separator for instant Spanish Excel compatibility
  return "\uFEFF" + [headers.map((h) => sanitizeCsvCell(h)).join(";"), ...rows].join("\r\n");
}
