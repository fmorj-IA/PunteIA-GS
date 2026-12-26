import * as React from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  FileText,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import type { DocumentStatus, FiscalDocument } from "../../types/domain";
import { useWorkspace } from "../../context/WorkspaceContext";
import { formatCurrency, formatDate } from "../../lib/utils/format";
import { deleteFiscalDocument } from "../../lib/firebase/repository";

interface DashboardViewProps {
  onOpenReview: (docId: string) => void;
  onGoUpload: () => void;
}

export function DashboardView({ onOpenReview, onGoUpload }: DashboardViewProps) {
  const {
    user,
    documents,
    claims,
    settings,
    locale,
    t,
    loadingData,
    loadDemoBatch,
    setDocuments,
    notify,
  } = useWorkspace();

  const [statusFilter, setStatusFilter] = React.useState<"all" | DocumentStatus>("all");
  const [typeFilter, setTypeFilter] = React.useState<"all" | "factura" | "albaran">("all");
  const [search, setSearch] = React.useState("");
  const [seeding, setSeeding] = React.useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(null);

  const stats = React.useMemo(() => {
    const currentMonth = new Date().toISOString().slice(0, 7);
    let alertMoney = 0;
    let pendingCount = 0;
    let approvedThisMonth = 0;

    for (const d of documents) {
      if (d.status === "needs_review" || d.status === "disputed") {
        pendingCount += 1;
      }
      if (
        d.docType === "factura" &&
        d.status === "approved" &&
        (d.docDate?.startsWith(currentMonth) || d.createdAt.startsWith(currentMonth))
      ) {
        approvedThisMonth += 1;
      }
      for (const a of d.alerts) {
        if (!a.resolved && a.financialImpact > 0) {
          alertMoney += a.financialImpact;
        }
      }
    }

    const recoveredMoney = claims.reduce((sum, c) => sum + (c.recoveredAmount || 0), 0);
    return {
      alertMoney: Math.round(alertMoney * 100) / 100,
      recoveredMoney: Math.round(recoveredMoney * 100) / 100,
      pendingCount,
      approvedThisMonth,
    };
  }, [claims, documents]);

  const filteredDocs = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return documents
      .filter((d) => {
        if (statusFilter !== "all" && d.status !== statusFilter) return false;
        if (typeFilter !== "all" && d.docType !== typeFilter) return false;
        if (!q) return true;
        return (
          (d.docNumber ?? "").toLowerCase().includes(q) ||
          d.supplierName.toLowerCase().includes(q) ||
          (d.supplierTaxId ?? "").toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        // Prioritize needs_review and disputed invoices with open alerts at top
        const score = (doc: FiscalDocument) => {
          const openAlerts = doc.alerts.filter((al) => !al.resolved).length;
          if (doc.status === "needs_review" && openAlerts > 0) return 3;
          if (doc.status === "disputed") return 2;
          if (doc.status === "needs_review") return 1;
          return 0;
        };
        const diff = score(b) - score(a);
        if (diff !== 0) return diff;
        return (b.docDate ?? b.createdAt).localeCompare(a.docDate ?? a.createdAt);
      });
  }, [documents, search, statusFilter, typeFilter]);

  async function handleSeedDemo() {
    setSeeding(true);
    try {
      await loadDemoBatch();
    } finally {
      setSeeding(false);
    }
  }

  async function handleDelete(docId: string) {
    if (!user) return;
    try {
      await deleteFiscalDocument(user.uid, docId);
      setDocuments((prev) => prev.filter((d) => d.id !== docId));
      setConfirmDeleteId(null);
      notify(
        "success",
        locale === "es" ? "Documento eliminado." : "Document deleted."
      );
    } catch (err) {
      notify(
        "error",
        err instanceof Error ? err.message : "No se pudo eliminar el documento."
      );
    }
  }

  function renderStatus(status: DocumentStatus) {
    if (status === "approved") {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          <span>{t.statuses.approved}</span>
        </span>
      );
    }
    if (status === "disputed") {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 dark:text-red-400">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span>{t.statuses.disputed}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
        <Clock className="h-3.5 w-3.5 shrink-0" />
        <span>{t.statuses[status]}</span>
      </span>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t.dashboard.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {t.dashboard.subtitle}
          </p>
        </div>
        {documents.length === 0 && !loadingData && (
          <button
            type="button"
            disabled={seeding}
            onClick={handleSeedDemo}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-[#111827] dark:text-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Sparkles className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <span>{seeding ? t.dashboard.loadingDemo : t.dashboard.loadDemoBtn}</span>
          </button>
        )}
      </div>

      {/* 4-column KPI Strip */}
      <section className="grid grid-cols-1 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white sm:grid-cols-2 sm:divide-y-0 sm:divide-x lg:grid-cols-4 dark:divide-slate-800 dark:border-slate-800 dark:bg-[#111827]">
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.dashboard.kpiAlertMoney}
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold text-red-600 tabular-nums dark:text-red-400">
            {formatCurrency(stats.alertMoney, locale, settings.currency)}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.dashboard.kpiRecovered}
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">
            {formatCurrency(stats.recoveredMoney, locale, settings.currency)}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.dashboard.kpiPending}
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold text-amber-600 tabular-nums dark:text-amber-400">
            {stats.pendingCount}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.dashboard.kpiApprovedMonth}
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums dark:text-white">
            {stats.approvedThisMonth}
          </p>
        </div>
      </section>

      {/* Main Documents List or Empty State */}
      {!loadingData && documents.length === 0 ? (
        <section className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center dark:border-slate-800 dark:bg-[#111827]">
          <FileText className="mx-auto h-10 w-10 text-slate-400 dark:text-slate-500" />
          <h2 className="mt-4 font-display text-lg font-semibold text-slate-900 dark:text-white">
            {t.dashboard.emptyTitle}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-600 dark:text-slate-400">
            {t.dashboard.emptyDesc}
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onGoUpload}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 whitespace-nowrap shrink-0"
            >
              <Upload className="h-4 w-4" />
              <span>{t.dashboard.uploadFirstBtn}</span>
            </button>
            <button
              type="button"
              disabled={seeding}
              onClick={handleSeedDemo}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Sparkles className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              <span>{seeding ? t.dashboard.loadingDemo : t.dashboard.loadDemoBtn}</span>
            </button>
          </div>
        </section>
      ) : (
        <section className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827]">
          {/* Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 p-4 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800/80">
                {(
                  [
                    ["all", t.dashboard.filterAll],
                    ["needs_review", t.dashboard.filterReview],
                    ["disputed", t.dashboard.filterDisputed],
                    ["approved", t.dashboard.filterApproved],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setStatusFilter(key)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      statusFilter === key
                        ? "bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white"
                        : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <select
                value={typeFilter}
                onChange={(e) =>
                  setTypeFilter(e.target.value as "all" | "factura" | "albaran")
                }
                aria-label="Filtrar por tipo"
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <option value="all">{t.dashboard.typeAll}</option>
                <option value="factura">{t.dashboard.typeInvoice}</option>
                <option value="albaran">{t.dashboard.typeAlbaran}</option>
              </select>
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.dashboard.searchPlaceholder}
                className="w-full rounded-lg border border-slate-200 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          {/* Data Table */}
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="px-4 py-3">{t.dashboard.colDocument}</th>
                  <th className="px-4 py-3">{t.dashboard.colSupplier}</th>
                  <th className="px-4 py-3">{t.dashboard.colDate}</th>
                  <th className="px-4 py-3 text-right">{t.dashboard.colTotal}</th>
                  <th className="px-4 py-3">{t.dashboard.colAlerts}</th>
                  <th className="px-4 py-3">{t.dashboard.colStatus}</th>
                  <th className="px-4 py-3 text-right">{t.dashboard.colAction}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {loadingData
                  ? Array.from({ length: 4 }).map((_, i) => (
                      <tr key={i} className="h-14">
                        <td className="px-4 py-3" colSpan={7}>
                          <div className="h-4 w-full rounded bg-slate-100 dark:bg-slate-800" />
                        </td>
                      </tr>
                    ))
                  : filteredDocs.map((doc) => {
                      const openAlerts = doc.alerts.filter((a) => !a.resolved);
                      const openImpact = openAlerts.reduce(
                        (s, a) => s + (a.financialImpact || 0),
                        0
                      );
                      return (
                        <tr
                          key={doc.id}
                          className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40"
                        >
                          <td className="px-4 py-3.5">
                            <button
                              type="button"
                              onClick={() => onOpenReview(doc.id)}
                              className="text-left font-mono text-sm font-medium text-slate-900 hover:text-emerald-700 dark:text-white dark:hover:text-emerald-400"
                            >
                              {doc.docNumber || doc.id}
                            </button>
                            <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                              <span>
                                {doc.docType === "factura"
                                  ? locale === "es"
                                    ? "Factura"
                                    : "Invoice"
                                  : locale === "es"
                                  ? "Albarán"
                                  : "Delivery note"}
                              </span>
                              <span>·</span>
                              <span className="tabular-nums">
                                {doc.lines.length}{" "}
                                {locale === "es" ? "líneas" : "lines"}
                              </span>
                              {doc.isCreditNote && (
                                <>
                                  <span>·</span>
                                  <span className="text-amber-700 dark:text-amber-400">
                                    {locale === "es" ? "Rectificativa" : "Credit note"}
                                  </span>
                                </>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="font-medium text-slate-900 dark:text-slate-100">
                              {doc.supplierName}
                            </div>
                            {doc.supplierTaxId && (
                              <div className="font-mono text-xs text-slate-500 dark:text-slate-400">
                                {doc.supplierTaxId}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3.5 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap dark:text-slate-300">
                            {formatDate(doc.docDate, locale)}
                          </td>
                          <td className="px-4 py-3.5 text-right font-mono text-sm font-medium text-slate-900 tabular-nums whitespace-nowrap dark:text-slate-100">
                            {formatCurrency(doc.totalAmount, locale, settings.currency)}
                          </td>
                          <td className="px-4 py-3.5">
                            {openAlerts.length > 0 ? (
                              <div className="text-xs">
                                <span className="font-medium text-red-700 dark:text-red-400">
                                  {openAlerts.length}{" "}
                                  {locale === "es"
                                    ? openAlerts.length === 1
                                      ? "alerta"
                                      : "alertas"
                                    : openAlerts.length === 1
                                    ? "alert"
                                    : "alerts"}
                                </span>
                                {openImpact > 0 && (
                                  <span className="ml-1.5 font-mono text-slate-600 tabular-nums dark:text-slate-400">
                                    · {formatCurrency(openImpact, locale, settings.currency)}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400 dark:text-slate-500">
                                {locale === "es" ? "Sin alertas" : "Clean"}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            {renderStatus(doc.status)}
                          </td>
                          <td className="px-4 py-3.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => onOpenReview(doc.id)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-emerald-500 hover:text-emerald-700 dark:border-slate-700 dark:text-slate-200 dark:hover:border-emerald-500 dark:hover:text-emerald-400 whitespace-nowrap shrink-0"
                              >
                                <span>{t.dashboard.reviewBtn}</span>
                                <ArrowUpRight className="h-3.5 w-3.5" />
                              </button>
                              {confirmDeleteId === doc.id ? (
                                <button
                                  type="button"
                                  onClick={() => void handleDelete(doc.id)}
                                  className="rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-red-700 whitespace-nowrap"
                                >
                                  {locale === "es" ? "Confirmar" : "Confirm"}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(doc.id)}
                                  aria-label="Eliminar documento"
                                  className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-red-600 dark:hover:bg-slate-800 dark:hover:text-red-400"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                {!loadingData && filteredDocs.length === 0 && (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400"
                    >
                      {locale === "es"
                        ? "No hay documentos que coincidan con el filtro actual."
                        : "No documents match the current filter."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
