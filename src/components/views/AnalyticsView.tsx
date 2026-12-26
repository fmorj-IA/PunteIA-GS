import * as React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BarChart3 } from "lucide-react";
import type { AlertType } from "../../types/domain";
import { useWorkspace } from "../../context/WorkspaceContext";
import { formatCurrency } from "../../lib/utils/format";

export function AnalyticsView() {
  const { documents, claims, settings, locale, theme, t } = useWorkspace();

  const analytics = React.useMemo(() => {
    const byType = new Map<AlertType, { count: number; impact: number }>();
    const bySupplier = new Map<
      string,
      { name: string; invoices: number; spend: number; alerts: number; impact: number }
    >();

    let totalInvoiced = 0;
    let totalDetectedImpact = 0;
    let totalAlerts = 0;

    for (const doc of documents) {
      const supKey = doc.supplierId ?? doc.supplierName;
      const curSup = bySupplier.get(supKey) ?? {
        name: doc.supplierName,
        invoices: 0,
        spend: 0,
        alerts: 0,
        impact: 0,
      };

      if (doc.docType === "factura") {
        curSup.invoices += 1;
        curSup.spend += doc.totalAmount ?? 0;
        totalInvoiced += doc.totalAmount ?? 0;
      }

      for (const a of doc.alerts) {
        totalAlerts += 1;
        totalDetectedImpact += a.financialImpact || 0;
        curSup.alerts += 1;
        curSup.impact += a.financialImpact || 0;

        const curType = byType.get(a.alertType) ?? { count: 0, impact: 0 };
        curType.count += 1;
        curType.impact = Math.round((curType.impact + (a.financialImpact || 0)) * 100) / 100;
        byType.set(a.alertType, curType);
      }

      bySupplier.set(supKey, curSup);
    }

    const totalRecovered = claims.reduce((s, c) => s + (c.recoveredAmount || 0), 0);

    const alertChartData = Array.from(byType.entries())
      .map(([type, data]) => ({
        type,
        label: t.alertTypes[type],
        count: data.count,
        impact: data.impact,
      }))
      .sort((a, b) => b.impact - a.impact || b.count - a.count);

    const supplierRows = Array.from(bySupplier.values()).sort(
      (a, b) => b.impact - a.impact || b.alerts - a.alerts
    );

    return {
      totalInvoiced,
      totalDetectedImpact,
      totalRecovered,
      totalAlerts,
      alertChartData,
      supplierRows,
    };
  }, [claims, documents, t]);

  const axisColor = theme === "dark" ? "#94A3B8" : "#64748B";
  const gridColor = theme === "dark" ? "#1E293B" : "#E2E8F0";

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          {t.analytics.title}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          {t.analytics.subtitle}
        </p>
      </div>

      {documents.length === 0 ? (
        <section className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center dark:border-slate-800 dark:bg-[#111827]">
          <BarChart3 className="mx-auto h-10 w-10 text-slate-400" />
          <p className="mt-4 text-sm text-slate-600 dark:text-slate-400">
            {t.analytics.noData}
          </p>
        </section>
      ) : (
        <>
          {/* Summary Strip */}
          <section className="grid grid-cols-1 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white sm:grid-cols-2 sm:divide-y-0 sm:divide-x lg:grid-cols-4 dark:divide-slate-800 dark:border-slate-800 dark:bg-[#111827]">
            <div className="p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {locale === "es" ? "Volumen facturado analizado" : "Total invoiced volume"}
              </p>
              <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums dark:text-white">
                {formatCurrency(analytics.totalInvoiced, locale, settings.currency)}
              </p>
            </div>
            <div className="p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {locale === "es" ? "Desviaciones detectadas" : "Detected overbilling"}
              </p>
              <p className="mt-2 font-mono text-2xl font-semibold text-red-600 tabular-nums dark:text-red-400">
                {formatCurrency(analytics.totalDetectedImpact, locale, settings.currency)}
              </p>
            </div>
            <div className="p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {locale === "es" ? "Ahorro recuperado" : "Recovered savings"}
              </p>
              <p className="mt-2 font-mono text-2xl font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">
                {formatCurrency(analytics.totalRecovered, locale, settings.currency)}
              </p>
            </div>
            <div className="p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {locale === "es" ? "Alertas totales detectadas" : "Total alerts caught"}
              </p>
              <p className="mt-2 font-mono text-2xl font-semibold text-amber-600 tabular-nums dark:text-amber-400">
                {analytics.totalAlerts}
              </p>
            </div>
          </section>

          <div className="grid gap-6 lg:grid-cols-12">
            {/* Bar chart: Financial impact by alert type */}
            <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-6 dark:border-slate-800 dark:bg-[#111827]">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                {t.analytics.alertsByType}
              </h2>
              {analytics.alertChartData.length === 0 ? (
                <p className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                  {locale === "es"
                    ? "Sin alertas registradas todavía."
                    : "No alerts recorded yet."}
                </p>
              ) : (
                <div className="mt-4 h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={analytics.alertChartData}
                      layout="vertical"
                      margin={{ top: 4, right: 20, bottom: 4, left: 10 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={gridColor} horizontal={false} />
                      <XAxis
                        type="number"
                        tick={{ fill: axisColor, fontSize: 11 }}
                        tickFormatter={(v) => `${v}€`}
                      />
                      <YAxis
                        type="category"
                        dataKey="label"
                        width={130}
                        tick={{ fill: axisColor, fontSize: 11 }}
                      />
                      <Tooltip
                        formatter={(val) =>
                          formatCurrency(
                            typeof val === "number" ? val : Number(val ?? 0),
                            locale,
                            settings.currency
                          )
                        }
                        contentStyle={{
                          backgroundColor: theme === "dark" ? "#111827" : "#FFFFFF",
                          borderColor: theme === "dark" ? "#334155" : "#E2E8F0",
                          borderRadius: 8,
                          fontSize: 12,
                        }}
                      />
                      <Bar dataKey="impact" radius={[0, 4, 4, 0]}>
                        {analytics.alertChartData.map((entry, idx) => (
                          <Cell
                            key={entry.type}
                            fill={idx === 0 ? "#DC2626" : idx === 1 ? "#D97706" : "#059669"}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>

            {/* Supplier Risk Ranking */}
            <section className="rounded-xl border border-slate-200 bg-white lg:col-span-6 dark:border-slate-800 dark:bg-[#111827]">
              <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  {t.analytics.supplierRisk}
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      <th className="px-4 py-3">{t.dashboard.colSupplier}</th>
                      <th className="px-4 py-3 text-right">{t.dashboard.typeInvoice}</th>
                      <th className="px-4 py-3 text-right">{t.suppliers.totalSpend}</th>
                      <th className="px-4 py-3 text-right">{t.dashboard.colAlerts}</th>
                      <th className="px-4 py-3 text-right">
                        {locale === "es" ? "Impacto" : "Impact"}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {analytics.supplierRows.map((row) => (
                      <tr key={row.name}>
                        <td className="px-4 py-3.5 font-medium text-slate-900 dark:text-slate-100">
                          {row.name}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          {row.invoices}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                          {formatCurrency(row.spend, locale, settings.currency)}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono tabular-nums text-amber-700 dark:text-amber-400">
                          {row.alerts}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono font-semibold tabular-nums text-red-600 dark:text-red-400">
                          {formatCurrency(row.impact, locale, settings.currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
