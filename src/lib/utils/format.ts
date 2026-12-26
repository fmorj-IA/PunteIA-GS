import type { FiscalDocument } from "../../types/domain";
import type { Locale } from "../i18n/translations";
import { TRANSLATIONS } from "../i18n/translations";

export function formatCurrency(
  amount: number | null | undefined,
  locale: Locale = "es",
  currency: "EUR" | "USD" | "GBP" = "EUR"
): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return "—";
  return new Intl.NumberFormat(locale === "es" ? "es-ES" : "en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatDate(
  dateStr: string | null | undefined,
  locale: Locale = "es"
): string {
  if (!dateStr) return "—";
  const parsed = Date.parse(dateStr);
  if (Number.isNaN(parsed)) return dateStr;
  return new Intl.DateTimeFormat(locale === "es" ? "es-ES" : "en-US", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(parsed));
}

export function buildClaimMessage(
  doc: FiscalDocument,
  locale: Locale,
  currency: "EUR" | "USD" | "GBP" = "EUR"
): string {
  const t = TRANSLATIONS[locale];
  const openAlerts = doc.alerts.filter((a) => !a.resolved);
  const totalImpact = openAlerts.reduce((sum, a) => sum + (a.financialImpact || 0), 0);

  if (locale === "en") {
    return [
      `Hello ${doc.supplierName || "Supplier"},`,
      `While reconciling invoice ${doc.docNumber ?? doc.id} (${formatDate(doc.docDate, locale)}), we detected the following discrepancies:`,
      ...openAlerts.map((a, idx) => `${idx + 1}. [${t.alertTypes[a.alertType]}] ${a.message}`),
      totalImpact > 0
        ? `Estimated financial discrepancy: ${formatCurrency(totalImpact, locale, currency)}. Please issue a credit note or confirm.`
        : "Please review and confirm so we can approve payment.",
      "Thank you.",
    ].join("\n");
  }

  return [
    `Hola ${doc.supplierName || "Proveedor"},`,
    `Revisando la factura ${doc.docNumber ?? doc.id} (${formatDate(doc.docDate, locale)}), hemos detectado las siguientes incidencias:`,
    ...openAlerts.map((a, idx) => `${idx + 1}. [${t.alertTypes[a.alertType]}] ${a.message}`),
    totalImpact > 0
      ? `Impacto económico estimado: ${formatCurrency(totalImpact, locale, currency)}. Agradeceremos factura rectificativa o abono.`
      : "Por favor, confirmadnos estos puntos para proceder con la aprobación.",
    "Muchas gracias.",
  ].join("\n");
}
