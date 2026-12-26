import * as React from "react";
import { Building2, Plus, Save, Search, Trash2, X } from "lucide-react";
import type { Supplier } from "../../types/domain";
import { useWorkspace } from "../../context/WorkspaceContext";
import {
  createPriceEntry,
  createSupplier,
  deletePriceEntry,
  deleteSupplierRecord,
  updateSupplierRecord,
} from "../../lib/firebase/repository";
import { formatCurrency, formatDate } from "../../lib/utils/format";

export function SuppliersView() {
  const {
    user,
    suppliers,
    priceCatalog,
    documents,
    settings,
    locale,
    t,
    refreshData,
    notify,
  } = useWorkspace();

  const [search, setSearch] = React.useState("");
  const [selectedId, setSelectedId] = React.useState<string | null>(
    suppliers[0]?.id ?? null
  );
  const [showNewModal, setShowNewModal] = React.useState(false);

  // New supplier form
  const [newName, setNewName] = React.useState("");
  const [newTaxId, setNewTaxId] = React.useState("");
  const [newEmail, setNewEmail] = React.useState("");
  const [newPhone, setNewPhone] = React.useState("");
  const [newCategory, setNewCategory] = React.useState("");
  const [newNotes, setNewNotes] = React.useState("");

  // Edit selected supplier state
  const selectedSupplier = suppliers.find((s) => s.id === selectedId) ?? suppliers[0] ?? null;
  const [editForm, setEditForm] = React.useState({
    name: "",
    taxId: "",
    contactEmail: "",
    contactPhone: "",
    category: "",
    notes: "",
  });

  // New price catalog item form
  const [priceSku, setPriceSku] = React.useState("");
  const [priceDesc, setPriceDesc] = React.useState("");
  const [priceUnit, setPriceUnit] = React.useState("ud");
  const [priceAmount, setPriceAmount] = React.useState("");
  const [priceDate, setPriceDate] = React.useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (!selectedSupplier) return;
    setSelectedId(selectedSupplier.id);
    setEditForm({
      name: selectedSupplier.name,
      taxId: selectedSupplier.taxId ?? "",
      contactEmail: selectedSupplier.contactEmail ?? "",
      contactPhone: selectedSupplier.contactPhone ?? "",
      category: selectedSupplier.category ?? "",
      notes: selectedSupplier.notes ?? "",
    });
  }, [selectedSupplier]);

  const supplierMetrics = React.useMemo(() => {
    const map = new Map<string, { docs: number; spend: number; alerts: number }>();
    for (const d of documents) {
      if (!d.supplierId) continue;
      const cur = map.get(d.supplierId) ?? { docs: 0, spend: 0, alerts: 0 };
      cur.docs += 1;
      if (d.docType === "factura" && d.totalAmount) cur.spend += d.totalAmount;
      cur.alerts += d.alerts.filter((a) => !a.resolved).length;
      map.set(d.supplierId, cur);
    }
    return map;
  }, [documents]);

  const filteredSuppliers = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return suppliers.filter(
      (s) =>
        !q ||
        s.name.toLowerCase().includes(q) ||
        (s.taxId ?? "").toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q)
    );
  }, [search, suppliers]);

  const selectedPrices = React.useMemo(() => {
    if (!selectedSupplier) return [];
    return priceCatalog
      .filter((p) => p.supplierId === selectedSupplier.id)
      .sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate));
  }, [priceCatalog, selectedSupplier]);

  async function handleCreateSupplier(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !newName.trim()) return;
    setBusy(true);
    try {
      const created = await createSupplier(user.uid, {
        name: newName.trim(),
        taxId: newTaxId.trim() || null,
        contactEmail: newEmail.trim() || null,
        contactPhone: newPhone.trim() || null,
        category: newCategory.trim() || "General",
        notes: newNotes.trim(),
      });
      await refreshData();
      setSelectedId(created.id);
      setShowNewModal(false);
      setNewName("");
      setNewTaxId("");
      setNewEmail("");
      setNewPhone("");
      setNewCategory("");
      setNewNotes("");
      notify("success", locale === "es" ? "Proveedor creado." : "Supplier created.");
    } catch (err) {
      notify("error", err instanceof Error ? err.message : "Error al crear proveedor.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveSupplier(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !selectedSupplier) return;
    setBusy(true);
    try {
      await updateSupplierRecord(user.uid, selectedSupplier.id, {
        name: editForm.name,
        taxId: editForm.taxId || null,
        contactEmail: editForm.contactEmail || null,
        contactPhone: editForm.contactPhone || null,
        category: editForm.category,
        notes: editForm.notes,
      });
      await refreshData();
      notify("success", locale === "es" ? "Ficha de proveedor actualizada." : "Supplier updated.");
    } catch (err) {
      notify("error", err instanceof Error ? err.message : "Error al actualizar.");
    } finally {
      setBusy(false);
    }
  }

  async function handleAddPrice(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !selectedSupplier || !priceDesc.trim()) return;
    const numPrice = Number(priceAmount.replace(",", "."));
    if (Number.isNaN(numPrice) || numPrice < 0) return;

    setBusy(true);
    try {
      await createPriceEntry(user.uid, {
        supplierId: selectedSupplier.id,
        supplierSku: priceSku.trim() || null,
        description: priceDesc.trim(),
        unit: priceUnit.trim() || "ud",
        unitPrice: numPrice,
        effectiveDate: priceDate,
        sourceDocId: null,
      });
      setPriceSku("");
      setPriceDesc("");
      setPriceAmount("");
      await refreshData();
      notify("success", locale === "es" ? "Tarifa añadida al catálogo." : "Rate added to catalog.");
    } catch (err) {
      notify("error", err instanceof Error ? err.message : "Error al añadir tarifa.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDeletePrice(entryId: string) {
    if (!user) return;
    try {
      await deletePriceEntry(user.uid, entryId);
      await refreshData();
      notify("info", locale === "es" ? "Tarifa eliminada." : "Rate deleted.");
    } catch (err) {
      notify("error", err instanceof Error ? err.message : "Error al eliminar tarifa.");
    }
  }

  async function handleDeleteSupplier(sup: Supplier) {
    if (!user) return;
    try {
      await deleteSupplierRecord(user.uid, sup.id);
      await refreshData();
      setSelectedId(null);
      notify("info", locale === "es" ? "Proveedor eliminado." : "Supplier deleted.");
    } catch (err) {
      notify("error", err instanceof Error ? err.message : "Error al eliminar proveedor.");
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t.suppliers.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {t.suppliers.subtitle}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowNewModal(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          <span>{t.suppliers.newSupplier}</span>
        </button>
      </div>

      {suppliers.length === 0 ? (
        <section className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center dark:border-slate-800 dark:bg-[#111827]">
          <Building2 className="mx-auto h-10 w-10 text-slate-400" />
          <h2 className="mt-4 font-display text-lg font-semibold text-slate-900 dark:text-white">
            {t.suppliers.emptyTitle}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-600 dark:text-slate-400">
            {t.suppliers.emptyDesc}
          </p>
        </section>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left: Suppliers List */}
          <section className="rounded-xl border border-slate-200 bg-white lg:col-span-4 dark:border-slate-800 dark:bg-[#111827]">
            <div className="border-b border-slate-200 p-3 dark:border-slate-800">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t.suppliers.searchPlaceholder}
                  className="w-full rounded-lg border border-slate-200 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {filteredSuppliers.map((sup) => {
                const m = supplierMetrics.get(sup.id) ?? { docs: 0, spend: 0, alerts: 0 };
                const active = selectedSupplier?.id === sup.id;
                return (
                  <button
                    key={sup.id}
                    type="button"
                    onClick={() => setSelectedId(sup.id)}
                    className={`block w-full px-4 py-3.5 text-left transition-colors ${
                      active
                        ? "bg-emerald-50/70 dark:bg-emerald-950/30"
                        : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-medium text-slate-900 dark:text-white">
                        {sup.name}
                      </p>
                      <span className="font-mono text-xs font-medium text-slate-700 tabular-nums dark:text-slate-300">
                        {formatCurrency(m.spend, locale, settings.currency)}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono">{sup.taxId || "Sin NIF"}</span>
                      <span>·</span>
                      <span className="tabular-nums">{m.docs} docs</span>
                      {m.alerts > 0 && (
                        <>
                          <span>·</span>
                          <span className="font-medium text-red-600 dark:text-red-400">
                            {m.alerts} {locale === "es" ? "alertas" : "alerts"}
                          </span>
                        </>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Right: Supplier Details + Agreed Price Catalog */}
          {selectedSupplier && (
            <div className="space-y-6 lg:col-span-8">
              <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
                <form onSubmit={handleSaveSupplier} className="space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
                    <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                      {selectedSupplier.name}
                    </h2>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleDeleteSupplier(selectedSupplier)}
                        aria-label="Eliminar proveedor"
                        className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-red-600 dark:hover:bg-slate-800"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                      <button
                        type="submit"
                        disabled={busy}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
                      >
                        <Save className="h-3.5 w-3.5" />
                        <span>{locale === "es" ? "Guardar ficha" : "Save profile"}</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-500 dark:text-slate-400">
                        {locale === "es" ? "Razón social" : "Legal name"}
                      </label>
                      <input
                        type="text"
                        required
                        value={editForm.name}
                        onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-500 dark:text-slate-400">
                        NIF / CIF
                      </label>
                      <input
                        type="text"
                        value={editForm.taxId}
                        onChange={(e) => setEditForm({ ...editForm, taxId: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-500 dark:text-slate-400">
                        {locale === "es" ? "Categoría" : "Category"}
                      </label>
                      <input
                        type="text"
                        value={editForm.category}
                        onChange={(e) => setEditForm({ ...editForm, category: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                      />
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-slate-500 dark:text-slate-400">
                        Email de facturación / incidencias
                      </label>
                      <input
                        type="email"
                        value={editForm.contactEmail}
                        onChange={(e) =>
                          setEditForm({ ...editForm, contactEmail: e.target.value })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-500 dark:text-slate-400">
                        {locale === "es" ? "Teléfono / WhatsApp" : "Phone / WhatsApp"}
                      </label>
                      <input
                        type="text"
                        value={editForm.contactPhone}
                        onChange={(e) =>
                          setEditForm({ ...editForm, contactPhone: e.target.value })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-900"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-500 dark:text-slate-400">
                      {locale === "es" ? "Condiciones y notas comerciales" : "Commercial terms & notes"}
                    </label>
                    <input
                      type="text"
                      value={editForm.notes}
                      onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>
                </form>
              </section>

              {/* Price Catalog Table */}
              <section className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827]">
                <div className="border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
                  <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    {t.suppliers.catalogTitle} ·{" "}
                    <span className="font-mono tabular-nums">{selectedPrices.length}</span>
                  </h2>
                </div>

                <form
                  onSubmit={handleAddPrice}
                  className="grid grid-cols-12 gap-2 border-b border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/40"
                >
                  <input
                    type="text"
                    placeholder="SKU"
                    value={priceSku}
                    onChange={(e) => setPriceSku(e.target.value)}
                    className="col-span-6 rounded-lg border border-slate-200 bg-white px-2.5 py-2 font-mono text-xs sm:col-span-2 dark:border-slate-700 dark:bg-slate-900"
                  />
                  <input
                    type="text"
                    required
                    placeholder={t.review.colDesc}
                    value={priceDesc}
                    onChange={(e) => setPriceDesc(e.target.value)}
                    className="col-span-12 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs sm:col-span-4 dark:border-slate-700 dark:bg-slate-900"
                  />
                  <input
                    type="text"
                    placeholder={t.review.colUnit}
                    value={priceUnit}
                    onChange={(e) => setPriceUnit(e.target.value)}
                    className="col-span-4 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs sm:col-span-1 dark:border-slate-700 dark:bg-slate-900"
                  />
                  <input
                    type="text"
                    required
                    placeholder="0.00"
                    value={priceAmount}
                    onChange={(e) => setPriceAmount(e.target.value)}
                    className="col-span-4 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-right font-mono text-xs sm:col-span-2 dark:border-slate-700 dark:bg-slate-900"
                  />
                  <input
                    type="date"
                    required
                    value={priceDate}
                    onChange={(e) => setPriceDate(e.target.value)}
                    className="col-span-4 rounded-lg border border-slate-200 bg-white px-2 py-2 font-mono text-xs sm:col-span-2 dark:border-slate-700 dark:bg-slate-900"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="col-span-12 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 sm:col-span-1 whitespace-nowrap"
                  >
                    +
                  </button>
                </form>

                {selectedPrices.length === 0 ? (
                  <p className="px-5 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                    {t.suppliers.noPrices}
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                          <th className="px-4 py-2.5">SKU</th>
                          <th className="px-4 py-2.5">{t.review.colDesc}</th>
                          <th className="px-4 py-2.5">{t.review.colUnit}</th>
                          <th className="px-4 py-2.5 text-right">{t.review.colPrice}</th>
                          <th className="px-4 py-2.5">{t.dashboard.colDate}</th>
                          <th className="w-10 px-4 py-2.5" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                        {selectedPrices.map((entry) => (
                          <tr key={entry.id}>
                            <td className="px-4 py-3 font-mono text-slate-500 dark:text-slate-400">
                              {entry.supplierSku || "—"}
                            </td>
                            <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">
                              {entry.description}
                            </td>
                            <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                              {entry.unit}
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums dark:text-white">
                              {formatCurrency(entry.unitPrice, locale, settings.currency)}
                            </td>
                            <td className="px-4 py-3 font-mono text-slate-500 tabular-nums dark:text-slate-400">
                              {formatDate(entry.effectiveDate, locale)}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <button
                                type="button"
                                onClick={() => void handleDeletePrice(entry.id)}
                                aria-label="Eliminar tarifa"
                                className="p-1 text-slate-400 hover:text-red-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          )}
        </div>
      )}

      {/* New Supplier Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                {t.suppliers.newSupplier}
              </h2>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="rounded p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSupplier} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  {locale === "es" ? "Nombre / Razón social *" : "Company name *"}
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                    NIF / CIF
                  </label>
                  <input
                    type="text"
                    value={newTaxId}
                    onChange={(e) => setNewTaxId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                    {locale === "es" ? "Categoría" : "Category"}
                  </label>
                  <input
                    type="text"
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Email
                  </label>
                  <input
                    type="email"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                    {locale === "es" ? "Teléfono" : "Phone"}
                  </label>
                  <input
                    type="text"
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  {locale === "es" ? "Notas" : "Notes"}
                </label>
                <input
                  type="text"
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm dark:border-slate-700"
                >
                  {locale === "es" ? "Cancelar" : "Cancel"}
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
                >
                  {t.suppliers.newSupplier}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
