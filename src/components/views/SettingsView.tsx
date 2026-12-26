import * as React from "react";
import { RefreshCw, Save, Sparkles } from "lucide-react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { saveFiscalSettings } from "../../lib/firebase/repository";

export function SettingsView() {
  const {
    user,
    settings,
    setSettingsLocal,
    reconcileAllPending,
    loadDemoBatch,
    locale,
    t,
    notify,
  } = useWorkspace();

  const [companyName, setCompanyName] = React.useState(settings.companyName);
  const [priceHikeThresholdPct, setPriceHikeThresholdPct] = React.useState(
    String(settings.priceHikeThresholdPct)
  );
  const [mathToleranceCents, setMathToleranceCents] = React.useState(
    String(settings.mathToleranceCents)
  );
  const [dateWindowDays, setDateWindowDays] = React.useState(
    String(settings.dateWindowDays)
  );
  const [autoApproveBalanced, setAutoApproveBalanced] = React.useState(
    settings.autoApproveBalanced
  );
  const [currency, setCurrency] = React.useState<"EUR" | "USD" | "GBP">(
    settings.currency
  );
  const [saving, setSaving] = React.useState(false);
  const [reconciling, setReconciling] = React.useState(false);
  const [seeding, setSeeding] = React.useState(false);

  React.useEffect(() => {
    setCompanyName(settings.companyName);
    setPriceHikeThresholdPct(String(settings.priceHikeThresholdPct));
    setMathToleranceCents(String(settings.mathToleranceCents));
    setDateWindowDays(String(settings.dateWindowDays));
    setAutoApproveBalanced(settings.autoApproveBalanced);
    setCurrency(settings.currency);
  }, [settings]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    try {
      const next = {
        companyName: companyName.trim() || "Mi Empresa",
        priceHikeThresholdPct: Math.max(
          0,
          Math.min(100, Number(priceHikeThresholdPct.replace(",", ".")) || 0)
        ),
        mathToleranceCents: Math.max(
          0,
          Math.min(1000, Math.round(Number(mathToleranceCents) || 0))
        ),
        dateWindowDays: Math.max(
          1,
          Math.min(365, Math.round(Number(dateWindowDays) || 35))
        ),
        autoApproveBalanced,
        currency,
      };
      await saveFiscalSettings(user.uid, next);
      setSettingsLocal((prev) => ({ ...prev, ...next }));
      notify(
        "success",
        locale === "es"
          ? "Reglas fiscales guardadas en la nube."
          : "Fiscal rules saved to cloud."
      );
    } catch (err) {
      notify(
        "error",
        err instanceof Error ? err.message : "No se pudieron guardar las reglas."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleReconcileAll() {
    setReconciling(true);
    try {
      const count = await reconcileAllPending();
      notify(
        "success",
        locale === "es"
          ? `Re-evaluadas ${count} facturas pendientes con las reglas actuales.`
          : `Re-evaluated ${count} pending invoices with active rules.`
      );
    } catch (err) {
      notify(
        "error",
        err instanceof Error ? err.message : "Error al re-evaluar facturas."
      );
    } finally {
      setReconciling(false);
    }
  }

  return (
    <div className="max-w-3xl space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          {t.settings.title}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          {t.settings.subtitle}
        </p>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
        <form onSubmit={handleSave} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                {t.settings.companyName}
              </label>
              <input
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                {t.settings.currency}
              </label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as "EUR" | "USD" | "GBP")}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-900"
              >
                <option value="EUR">EUR (€)</option>
                <option value="USD">USD ($)</option>
                <option value="GBP">GBP (£)</option>
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                {t.settings.priceHikePct}
              </label>
              <input
                type="number"
                step="0.5"
                min="0"
                max="100"
                value={priceHikeThresholdPct}
                onChange={(e) => setPriceHikeThresholdPct(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                {t.settings.mathToleranceCents}
              </label>
              <input
                type="number"
                step="1"
                min="0"
                max="1000"
                value={mathToleranceCents}
                onChange={(e) => setMathToleranceCents(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                {t.settings.dateWindowDays}
              </label>
              <input
                type="number"
                step="1"
                min="1"
                max="365"
                value={dateWindowDays}
                onChange={(e) => setDateWindowDays(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 pt-1 text-sm text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={autoApproveBalanced}
              onChange={(e) => setAutoApproveBalanced(e.target.checked)}
              className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            <span>{t.settings.autoApproveBalanced}</span>
          </label>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-5 dark:border-slate-800">
            <button
              type="button"
              disabled={reconciling}
              onClick={() => void handleReconcileAll()}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${reconciling ? "animate-spin" : ""}`} />
              <span>{t.settings.reconcileAllBtn}</span>
            </button>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{t.settings.saveSettings}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Demo Data Loader */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
        <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
          {t.settings.demoSectionTitle}
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          {t.settings.demoSectionDesc}
        </p>
        <button
          type="button"
          disabled={seeding}
          onClick={async () => {
            setSeeding(true);
            try {
              await loadDemoBatch();
            } finally {
              setSeeding(false);
            }
          }}
          className="mt-4 inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
        >
          <Sparkles className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
          <span>{seeding ? t.dashboard.loadingDemo : t.settings.loadDemoBtn}</span>
        </button>
      </section>
    </div>
  );
}
