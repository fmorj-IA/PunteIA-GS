import * as React from "react";
import { Download, FileJson } from "lucide-react";
import type { DocumentStatus } from "../../types/domain";
import { useWorkspace } from "../../context/WorkspaceContext";
import { buildDocumentsCsv, getCurrentMonthDateRange } from "../../lib/files/csv";
import { formatCurrency, formatDate } from "../../lib/utils/format";

export function ExportView() {
  const { documents, suppliers, settings, locale, t, notify } = useWorkspace();

  const initialRange = React.useMemo(() => getCurrentMonthDateRange(), []);
  const [dateFrom, setDateFrom] = React.useState(initialRange.from);
  const [dateTo, setDateTo] = React.useState(initialRange.to);
  const [statusFilter, setStatusFilter] = React.useState<"all" | DocumentStatus>("all");
  const [supplierFilter, setSupplierFilter] = React.useState("all");

  const filtered = React.useMemo(() => {
    return documents.filter((d) => {
      if (statusFilter !== "all" && d.status !== statusFilter) return false;
      if (supplierFilter !== "all" && d.supplierId !== supplierFilter) return false;
      const dt = d.docDate ?? d.createdAt.slice(0, 10);
      if (dateFrom && dt < dateFrom) return false;
      if (dateTo && dt > dateTo) return false;
      return true;
    });
  }, [dateFrom, dateTo, documents, statusFilter, supplierFilter]);

  function triggerDownload(content: string, filename: string, mime: string) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function handleDownloadCsv() {
    const csv = buildDocumentsCsv(filtered, locale);
    triggerDownload(
      csv,
      `punteia-export-${dateFrom || "all"}-${dateTo || "all"}.csv`,
      "text/csv;charset=utf-8;"
    );
    notify(
      "success",
      locale === "es"
        ? `Exportados ${filtered.length} documentos a CSV seguro.`
        : `Exported ${filtered.length} documents to CSV.`
    );
  }

  function handleDownloadJson() {
    const safeDocs = filtered.map(({ fileUrl: _omitted, ...rest }) => rest);
    triggerDownload(
      JSON.stringify(safeDocs, null, 2),
      `punteia-audit-${dateFrom || "all"}-${dateTo || "all"}.json`,
      "application/json"
    );
    notify(
      "success",
      locale === "es" ? "Auditoría JSON descargada." : "JSON audit downloaded."
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          {t.exportPage.title}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          {t.exportPage.subtitle}
        </p>
      </div>

      {/* Filters */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400">
              {t.exportPage.dateFrom}
            </label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400">
              {t.exportPage.dateTo}
            </label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400">
              {t.exportPage.statusFilter}
            </label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as "all" | DocumentStatus)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="all">{t.dashboard.filterAll}</option>
              <option value="approved">{t.statuses.approved}</option>
              <option value="needs_review">{t.statuses.needs_review}</option>
              <option value="disputed">{t.statuses.disputed}</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400">
              {t.exportPage.supplierFilter}
            </label>
            <select
              value={supplierFilter}
              onChange={(e) => setSupplierFilter(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="all">{t.dashboard.filterAll}</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-4 dark:border-slate-800">
          <div className="flex items-center gap-3 text-sm text-slate-600 dark:text-slate-400">
            <span>
              <strong className="font-mono text-slate-900 tabular-nums dark:text-white">
                {filtered.length}
              </strong>{" "}
              {t.exportPage.previewCount}
            </span>
            {(dateFrom || dateTo) && (
              <button
                type="button"
                onClick={() => {
                  setDateFrom("");
                  setDateTo("");
                }}
                className="text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400"
              >
                {locale === "es" ? "Ver todo el histórico" : "Show all dates"}
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={filtered.length === 0}
              onClick={handleDownloadJson}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 whitespace-nowrap shrink-0"
            >
              <FileJson className="h-4 w-4" />
              <span>{t.exportPage.downloadJson}</span>
            </button>
            <button
              type="button"
              disabled={filtered.length === 0}
              onClick={handleDownloadCsv}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Download className="h-4 w-4" />
              <span>{t.exportPage.downloadCsv}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Preview Table */}
      <section className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827]">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <th className="px-4 py-3">{t.dashboard.colDate}</th>
                <th className="px-4 py-3">{t.dashboard.colDocument}</th>
                <th className="px-4 py-3">{t.dashboard.colSupplier}</th>
                <th className="px-4 py-3">{t.dashboard.colStatus}</th>
                <th className="px-4 py-3 text-right">{t.dashboard.colTotal}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {filtered.map((doc) => (
                <tr key={doc.id}>
                  <td className="px-4 py-3 font-mono text-slate-600 tabular-nums dark:text-slate-300">
                    {formatDate(doc.docDate, locale)}
                  </td>
                  <td className="px-4 py-3 font-mono font-medium text-slate-900 dark:text-white">
                    {doc.docNumber ?? doc.id}
                  </td>
                  <td className="px-4 py-3 text-slate-700 dark:text-slate-200">
                    {doc.supplierName}
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                    {t.statuses[doc.status]}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-medium text-slate-900 tabular-nums dark:text-white">
                    {formatCurrency(doc.totalAmount, locale, settings.currency)}
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400"
                  >
                    {locale === "es"
                      ? "No hay documentos en este rango."
                      : "No documents in this filter range."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
