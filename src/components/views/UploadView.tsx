import * as React from "react";
import {
  AlertCircle,
  ArrowUpRight,
  Camera,
  CheckCircle2,
  FilePlus2,
  FileUp,
  Loader2,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import type { DocType, DocumentLine, ExtractedDocument, FiscalDocument } from "../../types/domain";
import { useWorkspace } from "../../context/WorkspaceContext";
import { computeFileSha256, prepareFileForExtraction } from "../../lib/files/media";
import {
  createFiscalDocument,
  createSupplier,
  makeSafeId,
} from "../../lib/firebase/repository";
import { canAutoApproveInvoice, reconcileInvoice } from "../../lib/reconciliation/engine";
import { computeExpectedLineTotal, normalizeTaxId } from "../../lib/reconciliation/fiscal";
import { formatCurrency } from "../../lib/utils/format";

interface QueueItem {
  localId: string;
  fileName: string;
  stage: "hashing" | "compressing" | "extracting" | "reconciling" | "done" | "duplicate" | "error";
  detail: string;
  docId?: string;
  savingsKb?: number;
}

interface UploadViewProps {
  onOpenReview: (docId: string) => void;
}

export function UploadView({ onOpenReview }: UploadViewProps) {
  const {
    user,
    documents,
    suppliers,
    priceCatalog,
    settings,
    locale,
    t,
    refreshData,
    notify,
  } = useWorkspace();

  const [dragActive, setDragActive] = React.useState(false);
  const [queue, setQueue] = React.useState<QueueItem[]>([]);
  const [showManual, setShowManual] = React.useState(false);

  // Manual entry state
  const [manualType, setManualType] = React.useState<DocType>("factura");
  const [manualSupplierName, setManualSupplierName] = React.useState("");
  const [manualSupplierTaxId, setManualSupplierTaxId] = React.useState("");
  const [manualDocNumber, setManualDocNumber] = React.useState("");
  const [manualDate, setManualDate] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [manualTotal, setManualTotal] = React.useState("");
  const [manualNotes, setManualNotes] = React.useState("");
  const [manualLines, setManualLines] = React.useState<
    Array<{ sku: string; description: string; quantity: string; unit: string; unitPrice: string; refAlb: string }>
  >([
    { sku: "", description: "", quantity: "1", unit: "ud", unitPrice: "0", refAlb: "" },
  ]);
  const [manualBusy, setManualBusy] = React.useState(false);

  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const cameraInputRef = React.useRef<HTMLInputElement>(null);

  function updateQueue(localId: string, patch: Partial<QueueItem>) {
    setQueue((prev) =>
      prev.map((item) => (item.localId === localId ? { ...item, ...patch } : item))
    );
  }

  async function persistExtractedDocument(params: {
    extracted: ExtractedDocument;
    fileHash: string;
    fileUrl: string;
    fileMimeType: string;
    aiModel: string | null;
    aiLatencyMs: number | null;
    currentDocs: FiscalDocument[];
    currentSuppliers: typeof suppliers;
  }): Promise<FiscalDocument> {
    if (!user) throw new Error("Sesión no iniciada.");
    const { extracted, fileHash, fileUrl, fileMimeType, aiModel, aiLatencyMs, currentDocs, currentSuppliers } =
      params;

    const normTax = normalizeTaxId(extracted.supplier_tax_id);
    let supplier = currentSuppliers.find(
      (s) =>
        (normTax && normalizeTaxId(s.taxId) === normTax) ||
        s.name.toLowerCase() === extracted.supplier_name.toLowerCase()
    );

    if (!supplier) {
      supplier = await createSupplier(user.uid, {
        name: extracted.supplier_name,
        taxId: extracted.supplier_tax_id,
        contactEmail: null,
        contactPhone: null,
        category: locale === "es" ? "General" : "General",
        notes: "",
      });
      currentSuppliers.push(supplier);
    }

    const docId = makeSafeId(extracted.doc_type === "factura" ? "fac" : "alb");
    const lines: DocumentLine[] = extracted.lines.map((l, idx) => ({
      id: `ln-${docId}-${idx + 1}`,
      supplierSku: l.supplier_sku,
      description: l.description,
      orderedQty: l.ordered_qty,
      receivedQty: l.received_qty,
      quantity: extracted.doc_type === "albaran" ? (l.received_qty ?? l.quantity) : l.quantity,
      unit: l.unit || "ud",
      unitPrice: l.unit_price,
      discountPct: l.discount_pct,
      lineTotal:
        l.line_total ??
        computeExpectedLineTotal({
          quantity: extracted.doc_type === "albaran" ? (l.received_qty ?? l.quantity) : l.quantity,
          unitPrice: l.unit_price,
          discountPct: l.discount_pct,
        }),
      referencedAlbaranNumber: l.referenced_albaran_number,
      isAmbiguous: l.is_ambiguous,
    }));

    const baseDoc: FiscalDocument = {
      id: docId,
      ownerId: user.uid,
      supplierId: supplier.id,
      supplierName: supplier.name,
      supplierTaxId: extracted.supplier_tax_id ?? supplier.taxId,
      docType: extracted.doc_type,
      docNumber: extracted.doc_number,
      docDate: extracted.doc_date,
      totalAmount: extracted.total_amount,
      isCreditNote: extracted.is_credit_note,
      matchedInvoiceId: null,
      linkedAlbaranIds: [],
      taxBreakdown: extracted.tax_breakdown,
      globalDiscountAmount: extracted.global_discount_amount,
      shippingOrChargesAmount: extracted.shipping_or_charges_amount,
      withholdingAmount: extracted.withholding_amount,
      fileUrl,
      fileMimeType,
      fileHash,
      status: extracted.doc_type === "albaran" ? "approved" : "needs_review",
      handwrittenNotes: extracted.has_handwritten_notes
        ? extracted.handwritten_notes_summary
        : null,
      lines,
      alerts: [],
      aiModel,
      aiLatencyMs,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    let albaranesToLink: string[] = [];
    if (baseDoc.docType === "factura") {
      const candidateAlbaranes = currentDocs.filter((d) => d.docType === "albaran");
      const rec = reconcileInvoice({
        invoice: baseDoc,
        existingDocuments: currentDocs,
        candidateAlbaranes,
        priceCatalog,
        settings,
      });
      baseDoc.alerts = rec.alerts;
      baseDoc.linkedAlbaranIds = rec.matchedAlbaranIds;
      baseDoc.status = canAutoApproveInvoice(baseDoc, rec.matchedAlbaranIds.length, settings)
        ? "approved"
        : "needs_review";
      albaranesToLink = rec.matchedAlbaranIds.filter((albId) => {
        const target = candidateAlbaranes.find((a) => a.id === albId);
        return target && !target.matchedInvoiceId;
      });
    }

    const saved = await createFiscalDocument(user.uid, baseDoc, albaranesToLink);
    currentDocs.unshift(saved);
    return saved;
  }

  async function processFiles(fileList: FileList | File[]) {
    if (!user) return;
    const files = Array.from(fileList);
    if (files.length === 0) return;

    const workingDocs = [...documents];
    const workingSuppliers = [...suppliers];
    const seenHashes = new Set(workingDocs.map((d) => d.fileHash));

    for (const file of files) {
      const localId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setQueue((prev) => [
        {
          localId,
          fileName: file.name,
          stage: "hashing",
          detail: t.upload.stageHash,
        },
        ...prev,
      ]);

      try {
        // 1. Pre-AI SHA-256 deduplication
        const hash = await computeFileSha256(file);
        if (seenHashes.has(hash)) {
          const existing = workingDocs.find((d) => d.fileHash === hash);
          updateQueue(localId, {
            stage: "duplicate",
            detail: `${t.upload.duplicateDetected}${existing?.docNumber ? ` (${existing.docNumber})` : ""}`,
            docId: existing?.id,
          });
          continue;
        }
        seenHashes.add(hash);

        // 2. Smart compression / optimization
        updateQueue(localId, { stage: "compressing", detail: t.upload.stageCompress });
        const prepared = await prepareFileForExtraction(file);
        const savedKb = Math.max(
          0,
          Math.round((prepared.originalBytes - prepared.optimizedBytes) / 1024)
        );

        // 3. Server-side Gemini Interactions API extraction
        updateQueue(localId, {
          stage: "extracting",
          detail: t.upload.stageExtract,
          savingsKb: savedKb > 5 ? savedKb : undefined,
        });

        const response = await fetch("/api/extract", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            base64Data: prepared.aiBase64,
            mimeType: prepared.aiMimeType,
            fileName: file.name,
          }),
        });
        const payload = await response.json();
        if (!response.ok || !payload?.ok) {
          throw new Error(payload?.error || "Error al extraer el documento.");
        }

        // 4. Reconciliation & Firestore persistence
        updateQueue(localId, { stage: "reconciling", detail: t.upload.stageReconcile });
        const created = await persistExtractedDocument({
          extracted: payload.extracted as ExtractedDocument,
          fileHash: hash,
          fileUrl: prepared.previewDataUrl,
          fileMimeType: prepared.aiMimeType,
          aiModel: payload.modelUsed ?? "gemini-helium",
          aiLatencyMs: payload.latencyMs ?? null,
          currentDocs: workingDocs,
          currentSuppliers: workingSuppliers,
        });

        const openAlerts = created.alerts.filter((a) => !a.resolved).length;
        updateQueue(localId, {
          stage: "done",
          docId: created.id,
          detail: `${created.docNumber ?? created.id} · ${created.supplierName} · ${formatCurrency(
            created.totalAmount,
            locale,
            settings.currency
          )}${openAlerts > 0 ? ` · ${openAlerts} ${locale === "es" ? "alertas" : "alerts"}` : ""}`,
        });
      } catch (err) {
        updateQueue(localId, {
          stage: "error",
          detail: err instanceof Error ? err.message : "Error inesperado en el procesamiento.",
        });
      }
    }

    await refreshData();
  }

  async function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !manualSupplierName.trim()) return;
    setManualBusy(true);
    try {
      const parsedLines = manualLines
        .filter((l) => l.description.trim())
        .map((l) => {
          const qty = Number(l.quantity.replace(",", ".")) || 1;
          const price = Number(l.unitPrice.replace(",", ".")) || 0;
          return {
            supplier_sku: l.sku.trim() || null,
            description: l.description.trim(),
            ordered_qty: null,
            received_qty: null,
            quantity: qty,
            unit: l.unit.trim() || "ud",
            unit_price: price,
            discount_pct: null,
            line_total: Math.round(qty * price * 100) / 100,
            referenced_albaran_number: l.refAlb.trim() || null,
            is_ambiguous: false,
          };
        });

      const computedTotal = parsedLines.reduce((sum, l) => sum + (l.line_total ?? 0), 0);
      const parsedTotal = manualTotal.trim()
        ? Number(manualTotal.replace(",", "."))
        : Math.round(computedTotal * 100) / 100;

      const extracted: ExtractedDocument = {
        doc_type: manualType,
        supplier_name: manualSupplierName.trim(),
        supplier_tax_id: manualSupplierTaxId.trim() || null,
        doc_number: manualDocNumber.trim() || null,
        doc_date: manualDate || null,
        total_amount: Number.isFinite(parsedTotal) ? parsedTotal : null,
        is_credit_note: Number.isFinite(parsedTotal) && parsedTotal < 0,
        tax_breakdown: [],
        global_discount_amount: null,
        shipping_or_charges_amount: null,
        withholding_amount: null,
        has_handwritten_notes: Boolean(manualNotes.trim()),
        handwritten_notes_summary: manualNotes.trim() || null,
        lines: parsedLines,
      };

      const created = await persistExtractedDocument({
        extracted,
        fileHash: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        fileUrl: manualType === "factura" ? "/demo/factura-recapitulativa.svg" : "/demo/albaran-101.svg",
        fileMimeType: "image/svg+xml",
        aiModel: null,
        aiLatencyMs: null,
        currentDocs: [...documents],
        currentSuppliers: [...suppliers],
      });

      await refreshData();
      setShowManual(false);
      notify(
        "success",
        locale === "es"
          ? "Documento registrado y conciliado correctamente."
          : "Document registered and reconciled."
      );
      onOpenReview(created.id);
    } catch (err) {
      notify(
        "error",
        err instanceof Error ? err.message : "Error al guardar el documento manual."
      );
    } finally {
      setManualBusy(false);
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t.upload.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {t.upload.subtitle}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowManual(true)}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-[#111827] dark:text-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          <FilePlus2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          <span>{t.upload.manualEntryBtn}</span>
        </button>
      </div>

      {/* Dropzone */}
      <section
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          if (e.dataTransfer.files?.length) {
            void processFiles(e.dataTransfer.files);
          }
        }}
        className={`rounded-xl border-2 border-dashed p-10 text-center transition-colors ${
          dragActive
            ? "border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/20"
            : "border-slate-300 bg-white dark:border-slate-700 dark:bg-[#111827]"
        }`}
      >
        <FileUp className="mx-auto h-10 w-10 text-emerald-600 dark:text-emerald-400" />
        <h2 className="mt-4 font-display text-lg font-semibold text-slate-900 dark:text-white">
          {t.upload.dropzoneTitle}
        </h2>
        <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
          {t.upload.dropzoneHint}
        </p>

        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="application/pdf,image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) {
              void processFiles(e.target.files);
              e.target.value = "";
            }
          }}
        />
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) {
              void processFiles(e.target.files);
              e.target.value = "";
            }
          }}
        />

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 whitespace-nowrap shrink-0"
          >
            <FileUp className="h-4 w-4" />
            <span>{t.upload.selectFiles}</span>
          </button>
          <button
            type="button"
            onClick={() => cameraInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Camera className="h-4 w-4" />
            <span>{t.upload.cameraCapture}</span>
          </button>
        </div>
      </section>

      {/* Processing Queue */}
      {queue.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827]">
          <div className="border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              {t.upload.processingQueue} · <span className="font-mono tabular-nums">{queue.length}</span>
            </h2>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {queue.map((item) => {
              const isBusy =
                item.stage === "hashing" ||
                item.stage === "compressing" ||
                item.stage === "extracting" ||
                item.stage === "reconciling";
              return (
                <div
                  key={item.localId}
                  className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    {isBusy && (
                      <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-emerald-600 dark:text-emerald-400" />
                    )}
                    {item.stage === "done" && (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    )}
                    {item.stage === "duplicate" && (
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    )}
                    {item.stage === "error" && (
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900 dark:text-white">
                        {item.fileName}
                        {item.savingsKb ? (
                          <span className="ml-2 font-mono text-xs font-normal text-emerald-700 dark:text-emerald-400">
                            -{item.savingsKb} KB
                          </span>
                        ) : null}
                      </p>
                      <p
                        className={`mt-0.5 text-xs ${
                          item.stage === "error"
                            ? "text-red-600 dark:text-red-400"
                            : "text-slate-500 dark:text-slate-400"
                        }`}
                      >
                        {item.detail}
                      </p>
                    </div>
                  </div>
                  {item.docId && (
                    <button
                      type="button"
                      onClick={() => onOpenReview(item.docId!)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-emerald-500 hover:text-emerald-700 dark:border-slate-700 dark:text-slate-200 dark:hover:border-emerald-500 dark:hover:text-emerald-400 whitespace-nowrap shrink-0"
                    >
                      <span>{t.upload.openReview}</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Manual Entry Modal */}
      {showManual && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                {t.upload.manualModalTitle}
              </h2>
              <button
                type="button"
                onClick={() => setShowManual(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleManualSubmit} className="mt-5 space-y-5">
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                    {locale === "es" ? "Tipo" : "Type"}
                  </label>
                  <select
                    value={manualType}
                    onChange={(e) => setManualType(e.target.value as DocType)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                  >
                    <option value="factura">{locale === "es" ? "Factura" : "Invoice"}</option>
                    <option value="albaran">{locale === "es" ? "Albarán" : "Delivery note"}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                    {locale === "es" ? "Número de documento" : "Document number"}
                  </label>
                  <input
                    type="text"
                    required
                    value={manualDocNumber}
                    onChange={(e) => setManualDocNumber(e.target.value)}
                    placeholder="FAC-2026-0991"
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                    {locale === "es" ? "Fecha" : "Date"}
                  </label>
                  <input
                    type="date"
                    required
                    value={manualDate}
                    onChange={(e) => setManualDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="sm:col-span-1">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                    {locale === "es" ? "Proveedor" : "Supplier"}
                  </label>
                  <input
                    type="text"
                    required
                    list="existing-suppliers-list"
                    value={manualSupplierName}
                    onChange={(e) => {
                      setManualSupplierName(e.target.value);
                      const match = suppliers.find(
                        (s) => s.name.toLowerCase() === e.target.value.toLowerCase()
                      );
                      if (match?.taxId) setManualSupplierTaxId(match.taxId);
                    }}
                    placeholder="Distribuciones López S.L."
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                  />
                  <datalist id="existing-suppliers-list">
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.name} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                    NIF / CIF
                  </label>
                  <input
                    type="text"
                    value={manualSupplierTaxId}
                    onChange={(e) => setManualSupplierTaxId(e.target.value)}
                    placeholder="B84512903"
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                    {locale === "es" ? "Total cabecera (€)" : "Header total"}
                  </label>
                  <input
                    type="text"
                    value={manualTotal}
                    onChange={(e) => setManualTotal(e.target.value)}
                    placeholder={locale === "es" ? "Auto si vacío" : "Auto if empty"}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    {locale === "es" ? "Líneas del documento" : "Line items"}
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setManualLines((prev) => [
                        ...prev,
                        { sku: "", description: "", quantity: "1", unit: "ud", unitPrice: "0", refAlb: "" },
                      ])
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800 dark:text-emerald-400"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{t.review.addLine}</span>
                  </button>
                </div>

                <div className="mt-2 space-y-2">
                  {manualLines.map((line, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2">
                      <input
                        type="text"
                        placeholder="SKU"
                        value={line.sku}
                        onChange={(e) =>
                          setManualLines((prev) =>
                            prev.map((l, i) => (i === idx ? { ...l, sku: e.target.value } : l))
                          )
                        }
                        className="col-span-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                      <input
                        type="text"
                        required
                        placeholder={t.review.colDesc}
                        value={line.description}
                        onChange={(e) =>
                          setManualLines((prev) =>
                            prev.map((l, i) => (i === idx ? { ...l, description: e.target.value } : l))
                          )
                        }
                        className="col-span-4 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                      <input
                        type="text"
                        placeholder={t.review.colQty}
                        value={line.quantity}
                        onChange={(e) =>
                          setManualLines((prev) =>
                            prev.map((l, i) => (i === idx ? { ...l, quantity: e.target.value } : l))
                          )
                        }
                        className="col-span-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                      <input
                        type="text"
                        placeholder={t.review.colUnit}
                        value={line.unit}
                        onChange={(e) =>
                          setManualLines((prev) =>
                            prev.map((l, i) => (i === idx ? { ...l, unit: e.target.value } : l))
                          )
                        }
                        className="col-span-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                      <input
                        type="text"
                        placeholder={t.review.colPrice}
                        value={line.unitPrice}
                        onChange={(e) =>
                          setManualLines((prev) =>
                            prev.map((l, i) => (i === idx ? { ...l, unitPrice: e.target.value } : l))
                          )
                        }
                        className="col-span-2 rounded-lg border border-slate-200 bg-white px-2 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                      <div className="col-span-2 flex items-center gap-1">
                        <input
                          type="text"
                          placeholder="ALB-..."
                          value={line.refAlb}
                          onChange={(e) =>
                            setManualLines((prev) =>
                              prev.map((l, i) => (i === idx ? { ...l, refAlb: e.target.value } : l))
                            )
                          }
                          className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                        />
                        {manualLines.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setManualLines((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="p-1 text-slate-400 hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  {locale === "es" ? "Anotaciones manuscritas / incidencias" : "Handwritten notes / issues"}
                </label>
                <input
                  type="text"
                  value={manualNotes}
                  onChange={(e) => setManualNotes(e.target.value)}
                  placeholder={locale === "es" ? "Opcional: p. ej. Faltan 2 cajas en descarga" : "Optional note"}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                />
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowManual(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  {locale === "es" ? "Cancelar" : "Cancel"}
                </button>
                <button
                  type="submit"
                  disabled={manualBusy}
                  className="rounded-lg bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {manualBusy ? "..." : t.upload.createManualBtn}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
