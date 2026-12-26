import * as React from "react";
import {
  ArrowUpRight,
  CheckCircle2,
  Copy,
  FileWarning,
  Lock,
  Mail,
  MessageSquare,
  Save,
} from "lucide-react";
import type { ClaimRecord, ClaimStatus } from "../../types/domain";
import { useWorkspace } from "../../context/WorkspaceContext";
import { updateClaimRecord } from "../../lib/firebase/repository";
import { formatCurrency, formatDate } from "../../lib/utils/format";

interface ClaimsViewProps {
  onOpenReview: (docId: string) => void;
}

export function ClaimsView({ onOpenReview }: ClaimsViewProps) {
  const { user, claims, settings, locale, t, refreshData, notify } = useWorkspace();
  const [filter, setFilter] = React.useState<"all" | ClaimStatus>("all");
  const [selectedId, setSelectedId] = React.useState<string | null>(claims[0]?.id ?? null);

  const selectedClaim =
    claims.find((c) => c.id === selectedId) ?? claims[0] ?? null;

  const [status, setStatus] = React.useState<ClaimStatus>("open");
  const [recoveredAmount, setRecoveredAmount] = React.useState("0");
  const [notes, setNotes] = React.useState("");
  const [claimMessage, setClaimMessage] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (!selectedClaim) return;
    setSelectedId(selectedClaim.id);
    setStatus(selectedClaim.status);
    setRecoveredAmount(String(selectedClaim.recoveredAmount ?? 0));
    setNotes(selectedClaim.notes ?? "");
    setClaimMessage(selectedClaim.claimMessage ?? "");
  }, [selectedClaim]);

  const metrics = React.useMemo(() => {
    const openCount = claims.filter((c) => c.status !== "closed").length;
    const claimed = claims.reduce((s, c) => s + (c.claimedAmount || 0), 0);
    const recovered = claims.reduce((s, c) => s + (c.recoveredAmount || 0), 0);
    const rate = claimed > 0 ? Math.round((recovered / claimed) * 100) : 0;
    return { openCount, claimed, recovered, rate };
  }, [claims]);

  const filteredClaims = React.useMemo(
    () => claims.filter((c) => filter === "all" || c.status === filter),
    [claims, filter]
  );

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !selectedClaim || selectedClaim.status === "closed") return;
    setBusy(true);
    try {
      const rec = Number(recoveredAmount.replace(",", "."));
      await updateClaimRecord(user.uid, selectedClaim.id, {
        status,
        claimedAmount: selectedClaim.claimedAmount,
        recoveredAmount: Number.isNaN(rec) ? 0 : Math.max(0, rec),
        summary: selectedClaim.summary,
        claimMessage,
        notes,
      });
      await refreshData();
      notify(
        "success",
        locale === "es" ? "Seguimiento de reclamación guardado." : "Claim updated."
      );
    } catch (err) {
      notify(
        "error",
        err instanceof Error ? err.message : "Error al actualizar la reclamación."
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleCopy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      notify("success", locale === "es" ? "Mensaje copiado." : "Message copied.");
    } catch {
      notify("error", "No se pudo copiar.");
    }
  }

  function statusColor(st: ClaimStatus) {
    if (st === "credit_received" || st === "closed") {
      return "text-emerald-700 dark:text-emerald-400";
    }
    if (st === "sent") return "text-amber-700 dark:text-amber-400";
    return "text-red-700 dark:text-red-400";
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          {t.claims.title}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          {t.claims.subtitle}
        </p>
      </div>

      {/* KPI Strip */}
      <section className="grid grid-cols-1 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white sm:grid-cols-2 sm:divide-y-0 sm:divide-x lg:grid-cols-4 dark:divide-slate-800 dark:border-slate-800 dark:bg-[#111827]">
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.claims.kpiOpen}
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold text-amber-600 tabular-nums dark:text-amber-400">
            {metrics.openCount}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.claims.kpiClaimed}
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold text-red-600 tabular-nums dark:text-red-400">
            {formatCurrency(metrics.claimed, locale, settings.currency)}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.claims.kpiRecovered}
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">
            {formatCurrency(metrics.recovered, locale, settings.currency)}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.claims.kpiRecoveryRate}
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums dark:text-white">
            {metrics.rate}%
          </p>
        </div>
      </section>

      {claims.length === 0 ? (
        <section className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center dark:border-slate-800 dark:bg-[#111827]">
          <FileWarning className="mx-auto h-10 w-10 text-slate-400" />
          <h2 className="mt-4 font-display text-lg font-semibold text-slate-900 dark:text-white">
            {t.claims.emptyTitle}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-600 dark:text-slate-400">
            {t.claims.emptyDesc}
          </p>
        </section>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left: Claims List */}
          <section className="rounded-xl border border-slate-200 bg-white lg:col-span-5 dark:border-slate-800 dark:bg-[#111827]">
            <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 p-3 dark:border-slate-800">
              {(["all", "open", "sent", "credit_received", "closed"] as const).map(
                (key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setFilter(key)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      filter === key
                        ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                        : "text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                    }`}
                  >
                    {key === "all" ? t.dashboard.filterAll : t.claimStatuses[key]}
                  </button>
                )
              )}
            </div>

            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {filteredClaims.map((claim: ClaimRecord) => {
                const active = selectedClaim?.id === claim.id;
                return (
                  <button
                    key={claim.id}
                    type="button"
                    onClick={() => setSelectedId(claim.id)}
                    className={`block w-full px-4 py-4 text-left transition-colors ${
                      active
                        ? "bg-emerald-50/70 dark:bg-emerald-950/30"
                        : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-medium text-slate-900 dark:text-white">
                          {claim.supplierName}
                        </p>
                        <p className="mt-0.5 font-mono text-xs text-slate-500 dark:text-slate-400">
                          {claim.docNumber} · {formatDate(claim.createdAt, locale)}
                        </p>
                      </div>
                      <span className="font-mono text-sm font-semibold text-red-600 tabular-nums dark:text-red-400">
                        {formatCurrency(claim.claimedAmount, locale, settings.currency)}
                      </span>
                    </div>
                    <p className="mt-2 line-clamp-2 text-xs text-slate-600 dark:text-slate-400">
                      {claim.summary}
                    </p>
                    <div className="mt-2 flex items-center justify-between text-xs">
                      <span className={`font-medium ${statusColor(claim.status)}`}>
                        {t.claimStatuses[claim.status]}
                      </span>
                      {claim.recoveredAmount > 0 && (
                        <span className="font-mono text-emerald-700 tabular-nums dark:text-emerald-400">
                          +{formatCurrency(claim.recoveredAmount, locale, settings.currency)}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Right: Claim Detail & Lifecycle Editor */}
          {selectedClaim && (
            <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7 dark:border-slate-800 dark:bg-[#111827]">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
                <div>
                  <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                    {selectedClaim.supplierName} ·{" "}
                    <span className="font-mono">{selectedClaim.docNumber}</span>
                  </h2>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                    {selectedClaim.summary}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenReview(selectedClaim.documentId)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-emerald-500 hover:text-emerald-700 dark:border-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0"
                >
                  <span>{locale === "es" ? "Ver factura" : "View invoice"}</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
              </div>

              {selectedClaim.status === "closed" && (
                <div className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200">
                  <Lock className="h-4 w-4 shrink-0" />
                  <span>{t.claims.closedLocked}</span>
                </div>
              )}

              <form onSubmit={handleSave} className="mt-5 space-y-5">
                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-500 dark:text-slate-400">
                      {t.dashboard.colStatus}
                    </label>
                    <select
                      disabled={selectedClaim.status === "closed"}
                      value={status}
                      onChange={(e) => setStatus(e.target.value as ClaimStatus)}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900"
                    >
                      <option value="open">{t.claimStatuses.open}</option>
                      <option value="sent">{t.claimStatuses.sent}</option>
                      <option value="credit_received">{t.claimStatuses.credit_received}</option>
                      <option value="closed">{t.claimStatuses.closed}</option>
                    </select>
                  </div>
                  <div>
                    <span className="block text-xs font-medium text-slate-500 dark:text-slate-400">
                      {t.claims.kpiClaimed}
                    </span>
                    <p className="mt-2.5 font-mono text-sm font-semibold text-red-600 tabular-nums dark:text-red-400">
                      {formatCurrency(selectedClaim.claimedAmount, locale, settings.currency)}
                    </p>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-500 dark:text-slate-400">
                      {locale === "es" ? "Importe recuperado (€)" : "Recovered amount"}
                    </label>
                    <input
                      type="text"
                      disabled={selectedClaim.status === "closed"}
                      value={recoveredAmount}
                      onChange={(e) => setRecoveredAmount(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm font-semibold text-emerald-700 tabular-nums disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-emerald-400"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {locale === "es" ? "Borrador de reclamación" : "Claim message draft"}
                    </label>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleCopy(claimMessage)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        <span>{t.claims.copyMessage}</span>
                      </button>
                      <a
                        href={`https://wa.me/?text=${encodeURIComponent(claimMessage)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800 dark:text-emerald-400"
                      >
                        <MessageSquare className="h-3.5 w-3.5" />
                        <span>{t.claims.sendWhatsApp}</span>
                      </a>
                      <a
                        href={`mailto:?subject=${encodeURIComponent(
                          `Reclamación ${selectedClaim.docNumber}`
                        )}&body=${encodeURIComponent(claimMessage)}`}
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                      >
                        <Mail className="h-3.5 w-3.5" />
                        <span>{t.claims.sendEmail}</span>
                      </a>
                    </div>
                  </div>
                  <textarea
                    rows={5}
                    disabled={selectedClaim.status === "closed"}
                    value={claimMessage}
                    onChange={(e) => setClaimMessage(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white p-3 text-xs leading-relaxed text-slate-800 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-500 dark:text-slate-400">
                    {locale === "es" ? "Notas internas y número de abono" : "Internal notes & credit-note ref"}
                  </label>
                  <textarea
                    rows={3}
                    disabled={selectedClaim.status === "closed"}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder={
                      locale === "es"
                        ? "Ej.: Abono AB-2026-44 recibido el 26/12..."
                        : "E.g. Credit note received..."
                    }
                    className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-800 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  />
                </div>

                {selectedClaim.status !== "closed" && (
                  <div className="flex items-center justify-between border-t border-slate-200 pt-4 dark:border-slate-800">
                    <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                      {locale === "es"
                        ? "Al marcar como Cerrada queda bloqueada para auditoría."
                        : "Setting status to Closed locks the claim for audit."}
                    </span>
                    <button
                      type="submit"
                      disabled={busy}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 whitespace-nowrap shrink-0"
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>{t.claims.updateClaim}</span>
                    </button>
                  </div>
                )}
              </form>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
