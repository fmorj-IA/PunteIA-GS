import * as React from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  FileText,
  Link2,
  Lock,
  Mail,
  MessageSquare,
  Plus,
  RotateCw,
  Save,
  Trash2,
  Unlock,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { AlertRecord, DocumentLine, FiscalDocument } from "../../types/domain";
import { useWorkspace } from "../../context/WorkspaceContext";
import {
  createClaimRecord,
  createPriceEntry,
  reopenApprovedDocument,
  updateFiscalDocument,
} from "../../lib/firebase/repository";
import { computeExpectedLineTotal, validateFiscalMath } from "../../lib/reconciliation/fiscal";
import { matchCandidateAlbaranes } from "../../lib/reconciliation/matcher";
import { computeLineDiagnostics } from "../../lib/reconciliation/lineDiagnostics";
import { reconcileInvoice } from "../../lib/reconciliation/engine";
import { buildClaimMessage, formatCurrency, formatDate } from "../../lib/utils/format";

interface ReviewViewProps {
  docId: string;
  onBack: () => void;
  onOpenClaims: () => void;
}

export function ReviewView({ docId, onBack, onOpenClaims }: ReviewViewProps) {
  const {
    user,
    documents,
    priceCatalog,
    claims,
    settings,
    locale,
    t,
    refreshData,
    notify,
  } = useWorkspace();

  const doc = documents.find((d) => d.id === docId) ?? null;

  const [docNumber, setDocNumber] = React.useState(doc?.docNumber ?? "");
  const [docDate, setDocDate] = React.useState(doc?.docDate ?? "");
  const [headerTotal, setHeaderTotal] = React.useState<string>(
    doc?.totalAmount !== null && doc?.totalAmount !== undefined ? String(doc.totalAmount) : ""
  );
  const [handwrittenNotes, setHandwrittenNotes] = React.useState(doc?.handwrittenNotes ?? "");
  const [lines, setLines] = React.useState<DocumentLine[]>(doc?.lines ?? []);
  const [linkedAlbaranIds, setLinkedAlbaranIds] = React.useState<string[]>(
    doc?.linkedAlbaranIds ?? []
  );
  const [alerts, setAlerts] = React.useState<AlertRecord[]>(doc?.alerts ?? []);
  const [updateCatalogOnApprove, setUpdateCatalogOnApprove] = React.useState(false);

  const [activeViewerId, setActiveViewerId] = React.useState<string>(doc?.id ?? "");
  const [zoom, setZoom] = React.useState(1);
  const [rotation, setRotation] = React.useState(0);
  const [showLinkPicker, setShowLinkPicker] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (!doc) return;
    setDocNumber(doc.docNumber ?? "");
    setDocDate(doc.docDate ?? "");
    setHeaderTotal(doc.totalAmount !== null ? String(doc.totalAmount) : "");
    setHandwrittenNotes(doc.handwrittenNotes ?? "");
    setLines(doc.lines);
    setLinkedAlbaranIds(doc.linkedAlbaranIds);
    setAlerts(doc.alerts);
    setActiveViewerId(doc.id);
    setZoom(1);
    setRotation(0);
  }, [doc]);

  const allAlbaranes = React.useMemo(
    () => documents.filter((d) => d.docType === "albaran"),
    [documents]
  );

  const parsedHeaderTotal = React.useMemo(() => {
    if (!headerTotal.trim()) return null;
    const n = Number(headerTotal.replace(",", "."));
    return Number.isNaN(n) ? null : n;
  }, [headerTotal]);

  const draftDoc: FiscalDocument | null = React.useMemo(() => {
    if (!doc) return null;
    return {
      ...doc,
      docNumber: docNumber.trim() || null,
      docDate: docDate || null,
      totalAmount: parsedHeaderTotal,
      handwrittenNotes: handwrittenNotes.trim() || null,
      lines,
      linkedAlbaranIds,
      alerts,
    };
  }, [alerts, doc, docDate, docNumber, handwrittenNotes, lines, linkedAlbaranIds, parsedHeaderTotal]);

  const matchedAlbaranes = React.useMemo(() => {
    if (!draftDoc || draftDoc.docType !== "factura") return [];
    return matchCandidateAlbaranes(draftDoc, allAlbaranes, settings.dateWindowDays);
  }, [allAlbaranes, draftDoc, settings.dateWindowDays]);

  const diagnostics = React.useMemo(() => {
    if (!draftDoc) return {};
    return computeLineDiagnostics({
      document: draftDoc,
      lines,
      matchedAlbaranes,
      priceCatalog,
      settings,
    });
  }, [draftDoc, lines, matchedAlbaranes, priceCatalog, settings]);

  const mathReport = React.useMemo(() => {
    if (!draftDoc) return null;
    return validateFiscalMath({
      docType: draftDoc.docType,
      totalAmount: draftDoc.totalAmount,
      taxBreakdown: draftDoc.taxBreakdown,
      globalDiscountAmount: draftDoc.globalDiscountAmount,
      shippingOrChargesAmount: draftDoc.shippingOrChargesAmount,
      withholdingAmount: draftDoc.withholdingAmount,
      lines,
      mathToleranceCents: settings.mathToleranceCents,
    });
  }, [draftDoc, lines, settings.mathToleranceCents]);

  if (!doc || !draftDoc) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-[#111827]">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          {locale === "es" ? "Documento no encontrado." : "Document not found."}
        </p>
        <button
          type="button"
          onClick={onBack}
          className="mt-4 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white"
        >
          {t.review.backToDashboard}
        </button>
      </div>
    );
  }

  const isLocked = doc.docType === "factura" && doc.status === "approved";

  const viewerSources = [
    {
      id: doc.id,
      label: `${doc.docType === "factura" ? (locale === "es" ? "Factura" : "Invoice") : (locale === "es" ? "Albarán" : "Note")}: ${doc.docNumber ?? doc.id}`,
      fileUrl: doc.fileUrl,
      mime: doc.fileMimeType,
    },
    ...matchedAlbaranes.map((alb) => ({
      id: alb.id,
      label: `${locale === "es" ? "Albarán" : "Note"}: ${alb.docNumber ?? alb.id}`,
      fileUrl: alb.fileUrl,
      mime: alb.fileMimeType,
      hasNote: Boolean(alb.handwrittenNotes),
    })),
  ];

  const activeSource =
    viewerSources.find((s) => s.id === activeViewerId) ?? viewerSources[0];
  const isPdfViewer =
    activeSource.mime === "application/pdf" ||
    activeSource.fileUrl.startsWith("pdf://") ||
    activeSource.fileUrl.startsWith("data:application/pdf");

  const linesSubtotal =
    Math.round(lines.reduce((s, l) => s + (l.lineTotal ?? 0), 0) * 100) / 100;

  function updateLine(lineId: string, patch: Partial<DocumentLine>) {
    setLines((prev) =>
      prev.map((l) => {
        if (l.id !== lineId) return l;
        const next = { ...l, ...patch };
        if ("quantity" in patch || "unitPrice" in patch || "discountPct" in patch) {
          next.lineTotal =
            computeExpectedLineTotal({
              quantity: next.quantity,
              unitPrice: next.unitPrice,
              discountPct: next.discountPct,
            }) ?? next.lineTotal;
        }
        return next;
      })
    );
  }

  function addLine() {
    setLines((prev) => [
      ...prev,
      {
        id: `ln-new-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        supplierSku: null,
        description: "",
        quantity: 1,
        unit: "ud",
        unitPrice: 0,
        discountPct: null,
        lineTotal: 0,
        referencedAlbaranNumber: null,
      },
    ]);
  }

  function toggleAlertResolved(alertId: string) {
    setAlerts((prev) =>
      prev.map((a) => (a.id === alertId ? { ...a, resolved: !a.resolved } : a))
    );
  }

  function toggleManualLink(albaranId: string) {
    setLinkedAlbaranIds((prev) =>
      prev.includes(albaranId)
        ? prev.filter((id) => id !== albaranId)
        : [...prev, albaranId]
    );
  }

  function recomputeDraftAlerts(nextStatus: FiscalDocument["status"]): AlertRecord[] {
    if (draftDoc!.docType !== "factura") return alerts;
    const resolvedMap = new Map<string, boolean>();
    for (const a of alerts) {
      const sig = `${a.alertType}:${a.albaranId ?? "none"}:${a.message.slice(0, 60)}`;
      resolvedMap.set(sig, nextStatus === "approved" ? true : a.resolved);
    }
    const rec = reconcileInvoice({
      invoice: { ...draftDoc!, status: nextStatus },
      existingDocuments: documents,
      candidateAlbaranes: allAlbaranes,
      priceCatalog,
      settings,
      preserveResolvedMap: resolvedMap,
    });
    return rec.alerts;
  }

  async function handleSave(targetStatus?: FiscalDocument["status"]) {
    if (!user) return;
    setBusy(true);
    try {
      const nextStatus = targetStatus ?? doc!.status;
      const nextAlerts =
        nextStatus === "approved"
          ? recomputeDraftAlerts("approved").map((a) => ({ ...a, resolved: true }))
          : recomputeDraftAlerts(nextStatus);

      await updateFiscalDocument(user.uid, doc!.id, {
        supplierId: doc!.supplierId,
        supplierName: doc!.supplierName,
        supplierTaxId: doc!.supplierTaxId,
        docNumber: docNumber.trim() || null,
        docDate: docDate || null,
        totalAmount: parsedHeaderTotal,
        isCreditNote: doc!.isCreditNote,
        linkedAlbaranIds,
        taxBreakdown: doc!.taxBreakdown,
        globalDiscountAmount: doc!.globalDiscountAmount,
        shippingOrChargesAmount: doc!.shippingOrChargesAmount,
        withholdingAmount: doc!.withholdingAmount,
        handwrittenNotes: handwrittenNotes.trim() || null,
        lines,
        alerts: nextAlerts,
        status: nextStatus,
      });

      if (nextStatus === "approved" && updateCatalogOnApprove && doc!.supplierId) {
        for (const l of lines) {
          if (l.unitPrice !== null && l.unitPrice > 0 && l.description.trim()) {
            await createPriceEntry(user.uid, {
              supplierId: doc!.supplierId,
              supplierSku: l.supplierSku,
              description: l.description,
              unit: l.unit || "ud",
              unitPrice: l.unitPrice,
              effectiveDate: docDate || new Date().toISOString().slice(0, 10),
              sourceDocId: doc!.id,
            });
          }
        }
      }

      await refreshData();
      notify(
        "success",
        nextStatus === "approved"
          ? locale === "es"
            ? "Factura aprobada y bloqueada correctamente."
            : "Invoice approved and locked."
          : locale === "es"
          ? "Cambios guardados y conciliación actualizada."
          : "Changes saved and reconciliation updated."
      );
    } catch (err) {
      notify(
        "error",
        err instanceof Error ? err.message : "No se pudieron guardar los cambios."
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleReopen() {
    if (!user) return;
    setBusy(true);
    try {
      await reopenApprovedDocument(user.uid, doc!.id, "needs_review", alerts);
      await refreshData();
      notify(
        "info",
        locale === "es"
          ? "Factura reabierta para edición."
          : "Invoice reopened for editing."
      );
    } catch (err) {
      notify("error", err instanceof Error ? err.message : "No se pudo reabrir.");
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateClaim() {
    if (!user) return;
    setBusy(true);
    try {
      const nextAlerts = recomputeDraftAlerts("disputed");
      if (!isLocked) {
        await updateFiscalDocument(user.uid, doc!.id, {
          supplierId: doc!.supplierId,
          supplierName: doc!.supplierName,
          supplierTaxId: doc!.supplierTaxId,
          docNumber: docNumber.trim() || null,
          docDate: docDate || null,
          totalAmount: parsedHeaderTotal,
          isCreditNote: doc!.isCreditNote,
          linkedAlbaranIds,
          taxBreakdown: doc!.taxBreakdown,
          globalDiscountAmount: doc!.globalDiscountAmount,
          shippingOrChargesAmount: doc!.shippingOrChargesAmount,
          withholdingAmount: doc!.withholdingAmount,
          handwrittenNotes: handwrittenNotes.trim() || null,
          lines,
          alerts: nextAlerts,
          status: "disputed",
        });
      } else {
        await reopenApprovedDocument(user.uid, doc!.id, "disputed", nextAlerts);
      }

      const existingClaim = claims.find(
        (c) => c.documentId === doc!.id && c.status !== "closed"
      );
      if (!existingClaim) {
        const openAlerts = nextAlerts.filter((a) => !a.resolved);
        const claimedAmount =
          Math.round(openAlerts.reduce((s, a) => s + (a.financialImpact || 0), 0) * 100) /
          100;
        const summary =
          openAlerts.map((a) => t.alertTypes[a.alertType]).slice(0, 3).join(", ") ||
          (locale === "es" ? "Discrepancia en revisión" : "Review discrepancy");
        const message = buildClaimMessage(
          { ...draftDoc!, alerts: nextAlerts },
          locale,
          settings.currency
        );

        await createClaimRecord(user.uid, {
          documentId: doc!.id,
          docNumber: docNumber.trim() || doc!.id,
          supplierId: doc!.supplierId,
          supplierName: doc!.supplierName,
          status: "open",
          claimedAmount,
          recoveredAmount: 0,
          summary,
          claimMessage: message,
          notes: "",
        });
      }

      await refreshData();
      notify(
        "success",
        locale === "es"
          ? "Reclamación registrada en el Centro de Reclamaciones."
          : "Claim registered in Claims Center."
      );
      onOpenClaims();
    } catch (err) {
      notify(
        "error",
        err instanceof Error ? err.message : "No se pudo abrir la reclamación."
      );
    } finally {
      setBusy(false);
    }
  }

  const claimText = buildClaimMessage(draftDoc, locale, settings.currency);
  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(claimText)}`;
  const mailtoHref = `mailto:?subject=${encodeURIComponent(
    `${locale === "es" ? "Reclamación factura" : "Invoice claim"} ${docNumber || doc.id}`
  )}&body=${encodeURIComponent(claimText)}`;

  async function handleCopyClaim() {
    try {
      await navigator.clipboard.writeText(claimText);
      notify(
        "success",
        locale === "es"
          ? "Texto de reclamación copiado al portapapeles."
          : "Claim text copied to clipboard."
      );
    } catch {
      notify("error", "No se pudo copiar al portapapeles.");
    }
  }

  const sameSupplierAlbaranes = allAlbaranes.filter(
    (a) =>
      (doc.supplierId && a.supplierId === doc.supplierId) ||
      a.supplierName.toLowerCase() === doc.supplierName.toLowerCase()
  );

  return (
    <div className="space-y-6">
      {/* Review Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5 dark:border-slate-800">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{t.review.backToDashboard}</span>
          </button>
          <div className="mt-2 flex flex-wrap items-baseline gap-3">
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {doc.supplierName}
            </h1>
            <span className="font-mono text-sm text-slate-500 dark:text-slate-400">
              {docNumber || doc.id} · {formatDate(docDate, locale)}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void handleCopyClaim()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-[#111827] dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Copy className="h-3.5 w-3.5" />
            <span>{t.review.copyClaim}</span>
          </button>
          <a
            href={whatsappHref}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-[#111827] dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span>WhatsApp</span>
          </a>
          <a
            href={mailtoHref}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-[#111827] dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Mail className="h-3.5 w-3.5" />
            <span>Email</span>
          </a>

          {doc.docType === "factura" && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleCreateClaim()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100 disabled:opacity-60 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300 dark:hover:bg-red-950/70 whitespace-nowrap shrink-0"
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>{t.review.createClaim}</span>
            </button>
          )}

          {isLocked ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleReopen()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
            >
              <Unlock className="h-3.5 w-3.5" />
              <span>{t.review.reopenInvoice}</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSave("approved")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>{t.review.approveInvoice}</span>
            </button>
          )}
        </div>
      </div>

      {isLocked && (
        <div className="flex items-center gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200">
          <Lock className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
          <span>{t.review.approvedLockedNote}</span>
        </div>
      )}

      {/* Split-Screen Grid */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* LEFT: Document Viewer */}
        <section className="flex flex-col rounded-xl border border-slate-200 bg-white lg:col-span-5 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-1">
              {viewerSources.map((src) => (
                <button
                  key={src.id}
                  type="button"
                  onClick={() => {
                    setActiveViewerId(src.id);
                    setZoom(1);
                    setRotation(0);
                  }}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    activeSource.id === src.id
                      ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                      : "text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                  }`}
                >
                  {src.label}
                </button>
              ))}
            </div>

            {!isPdfViewer && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.2).toFixed(2))))}
                  aria-label="Alejar"
                  className="rounded p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <span className="font-mono text-xs text-slate-500 tabular-nums">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(2.4, Number((z + 0.2).toFixed(2))))}
                  aria-label="Acercar"
                  className="rounded p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setRotation((r) => (r + 90) % 360)}
                  aria-label="Rotar"
                  className="rounded p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>

          <div className="flex min-h-[460px] flex-1 items-center justify-center overflow-auto bg-slate-100/70 p-4 dark:bg-slate-950/60">
            {isPdfViewer ? (
              <div className="w-full space-y-4 text-center">
                {activeSource.fileUrl.startsWith("data:application/pdf") ? (
                  <iframe
                    src={activeSource.fileUrl}
                    title={activeSource.label}
                    className="h-[540px] w-full rounded-lg border border-slate-200 bg-white dark:border-slate-800"
                  />
                ) : (
                  <div className="mx-auto max-w-xs py-12">
                    <FileText className="mx-auto h-10 w-10 text-slate-400" />
                    <p className="mt-3 text-sm font-medium text-slate-800 dark:text-slate-200">
                      {decodeURIComponent(activeSource.fileUrl.replace(/^pdf:\/\//, ""))}
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {locale === "es"
                        ? "PDF procesado y extraído con Gemini. Todas las líneas y totales fiscales están editables a la derecha."
                        : "PDF processed with Gemini. All extracted lines and fiscal totals are editable on the right."}
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <img
                src={activeSource.fileUrl}
                alt={activeSource.label}
                referrerPolicy="no-referrer"
                style={{
                  transform: `scale(${zoom}) rotate(${rotation}deg)`,
                  transition: "transform 160ms cubic-bezier(0.16, 1, 0.3, 1)",
                }}
                className="max-h-[600px] w-auto max-w-full rounded border border-slate-200 bg-white shadow-xs dark:border-slate-800"
              />
            )}
          </div>

          {/* Manual Delivery-Note Linker */}
          {doc.docType === "factura" && (
            <div className="border-t border-slate-200 p-4 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <div className="text-xs text-slate-600 dark:text-slate-400">
                  <span className="font-medium text-slate-900 dark:text-slate-100">
                    {t.review.linkedAlbaranes}:
                  </span>{" "}
                  <span className="font-mono tabular-nums">{matchedAlbaranes.length}</span>
                </div>
                {!isLocked && (
                  <button
                    type="button"
                    onClick={() => setShowLinkPicker((v) => !v)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 hover:text-emerald-800 dark:text-emerald-400"
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    <span>{t.review.manageLinks}</span>
                  </button>
                )}
              </div>

              {showLinkPicker && (
                <div className="mt-3 space-y-1.5 border-t border-slate-200 pt-3 dark:border-slate-800">
                  {sameSupplierAlbaranes.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {locale === "es"
                        ? "No hay albaranes disponibles de este proveedor."
                        : "No delivery notes available for this supplier."}
                    </p>
                  ) : (
                    sameSupplierAlbaranes.map((alb) => {
                      const checked =
                        linkedAlbaranIds.includes(alb.id) ||
                        (linkedAlbaranIds.length === 0 &&
                          matchedAlbaranes.some((m) => m.id === alb.id));
                      return (
                        <label
                          key={alb.id}
                          className="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/60"
                        >
                          <span className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleManualLink(alb.id)}
                              className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                            />
                            <span className="font-mono font-medium text-slate-800 dark:text-slate-200">
                              {alb.docNumber ?? alb.id}
                            </span>
                            <span className="text-slate-500">
                              · {formatDate(alb.docDate, locale)}
                            </span>
                          </span>
                          <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                            {formatCurrency(alb.totalAmount, locale, settings.currency)}
                          </span>
                        </label>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          )}
        </section>

        {/* RIGHT: Fiscal Header, Alerts & Editable Lines */}
        <div className="space-y-6 lg:col-span-7">
          {/* Editable Fiscal Header */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
            <div className="grid gap-4 sm:grid-cols-4">
              <div>
                <label className="block text-xs font-medium text-slate-500 dark:text-slate-400">
                  {locale === "es" ? "Número doc." : "Doc number"}
                </label>
                <input
                  type="text"
                  disabled={isLocked}
                  value={docNumber}
                  onChange={(e) => setDocNumber(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 disabled:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 dark:text-slate-400">
                  {locale === "es" ? "Fecha emisión" : "Issue date"}
                </label>
                <input
                  type="date"
                  disabled={isLocked}
                  value={docDate}
                  onChange={(e) => setDocDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 disabled:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 dark:text-slate-400">
                  {t.review.legalTotal}
                </label>
                <input
                  type="text"
                  disabled={isLocked}
                  value={headerTotal}
                  onChange={(e) => setHeaderTotal(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm font-semibold text-slate-900 tabular-nums disabled:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <div>
                <span className="block text-xs font-medium text-slate-500 dark:text-slate-400">
                  {t.review.linesSubtotal}
                </span>
                <p className="mt-2.5 font-mono text-sm font-semibold text-slate-900 tabular-nums dark:text-white">
                  {formatCurrency(linesSubtotal, locale, settings.currency)}
                </p>
                {mathReport && !mathReport.isBalanced && (
                  <p className="mt-0.5 text-xs text-amber-700 dark:text-amber-400">
                    {locale === "es" ? "Revisar cuadre" : "Check balance"}
                  </p>
                )}
              </div>
            </div>

            {doc.taxBreakdown.length > 0 && (
              <div className="mt-4 border-t border-slate-200 pt-3 dark:border-slate-800">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {t.review.taxBreakdownTitle}
                </p>
                <div className="mt-2 flex flex-wrap gap-x-6 gap-y-1 font-mono text-xs text-slate-700 tabular-nums dark:text-slate-300">
                  {doc.taxBreakdown.map((row, idx) => (
                    <span key={idx}>
                      IVA {row.rate_pct}% · Base {formatCurrency(row.taxable_base, locale, settings.currency)} · Cuota {formatCurrency(row.tax_amount, locale, settings.currency)}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-4">
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400">
                {locale === "es" ? "Anotaciones manuscritas" : "Handwritten notes"}
              </label>
              <input
                type="text"
                disabled={isLocked}
                value={handwrittenNotes}
                onChange={(e) => setHandwrittenNotes(e.target.value)}
                placeholder={locale === "es" ? "Sin notas manuscritas" : "No handwritten notes"}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
          </section>

          {/* Reconciliation Alerts */}
          <section className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827]">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                {t.review.alertsTitle}
              </h2>
              <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                {alerts.filter((a) => !a.resolved).length} / {alerts.length}
              </span>
            </div>

            {alerts.length === 0 ? (
              <div className="flex items-center gap-2 px-5 py-4 text-sm text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{t.review.noAlerts}</span>
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {alerts.map((alert) => (
                  <div
                    key={alert.id}
                    className={`flex flex-wrap items-start justify-between gap-3 px-5 py-3.5 ${
                      alert.resolved ? "opacity-60" : ""
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className={`font-semibold ${
                            alert.resolved
                              ? "text-emerald-700 dark:text-emerald-400"
                              : alert.severity === "high"
                              ? "text-red-700 dark:text-red-400"
                              : "text-amber-700 dark:text-amber-400"
                          }`}
                        >
                          {t.alertTypes[alert.alertType]}
                        </span>
                        {alert.financialImpact > 0 && (
                          <>
                            <span className="text-slate-300 dark:text-slate-600">·</span>
                            <span className="font-mono font-semibold text-slate-900 tabular-nums dark:text-white">
                              {formatCurrency(alert.financialImpact, locale, settings.currency)}
                            </span>
                          </>
                        )}
                      </div>
                      <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">
                        {alert.message}
                      </p>
                    </div>

                    {!isLocked && (
                      <button
                        type="button"
                        onClick={() => toggleAlertResolved(alert.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>
                          {alert.resolved ? t.review.reopenAlert : t.review.resolveAlert}
                        </span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Editable Lines Table */}
          <section className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827]">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                {t.review.linesTitle}
              </h2>
              {!isLocked && (
                <button
                  type="button"
                  onClick={addLine}
                  className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800 dark:text-emerald-400"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{t.review.addLine}</span>
                </button>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <th className="px-3 py-2.5">{t.review.colDesc}</th>
                    <th className="px-2 py-2.5 text-right">{t.review.colQty}</th>
                    <th className="px-2 py-2.5">{t.review.colUnit}</th>
                    <th className="px-2 py-2.5 text-right">{t.review.colPrice}</th>
                    <th className="px-2 py-2.5 text-right">{t.review.colLineTotal}</th>
                    <th className="px-2 py-2.5">{t.review.colRefAlb}</th>
                    {!isLocked && <th className="w-8 px-2 py-2.5" />}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {lines.map((line) => {
                    const diag = diagnostics[line.id];
                    const hasIssue =
                      diag?.hasQtyMismatch ||
                      diag?.hasPriceHike ||
                      diag?.hasUnmatchedLine ||
                      diag?.hasUnitMismatch ||
                      diag?.hasMathMismatch;
                    return (
                      <tr
                        key={line.id}
                        className={
                          hasIssue
                            ? "bg-red-50/40 dark:bg-red-950/15"
                            : ""
                        }
                      >
                        <td className="px-3 py-2.5 align-top">
                          <input
                            type="text"
                            disabled={isLocked}
                            value={line.description}
                            onChange={(e) =>
                              updateLine(line.id, { description: e.target.value })
                            }
                            className="w-full min-w-[160px] rounded border border-transparent bg-transparent px-1.5 py-1 text-xs font-medium text-slate-900 hover:border-slate-200 focus:border-emerald-500 focus:bg-white focus:outline-none dark:text-slate-100 dark:hover:border-slate-700 dark:focus:bg-slate-900"
                          />
                          {line.supplierSku && (
                            <span className="block px-1.5 font-mono text-[11px] text-slate-400">
                              SKU {line.supplierSku}
                            </span>
                          )}
                          {diag?.hasUnmatchedLine && (
                            <span className="block px-1.5 text-[11px] text-red-600 dark:text-red-400">
                              {locale === "es"
                                ? "Sin correspondencia en albarán"
                                : "No delivery-note match"}
                            </span>
                          )}
                        </td>
                        <td className="px-2 py-2.5 align-top text-right">
                          <input
                            type="number"
                            step="any"
                            disabled={isLocked}
                            value={line.quantity}
                            onChange={(e) =>
                              updateLine(line.id, {
                                quantity: Number(e.target.value) || 0,
                              })
                            }
                            className="w-16 rounded border border-slate-200 bg-white px-2 py-1 text-right font-mono tabular-nums dark:border-slate-700 dark:bg-slate-900"
                          />
                          {diag?.hasQtyMismatch && diag.expectedQty !== null && (
                            <span className="mt-0.5 block font-mono text-[11px] text-red-600 dark:text-red-400">
                              Alb: {diag.expectedQty}
                            </span>
                          )}
                        </td>
                        <td className="px-2 py-2.5 align-top">
                          <input
                            type="text"
                            disabled={isLocked}
                            value={line.unit}
                            onChange={(e) =>
                              updateLine(line.id, { unit: e.target.value })
                            }
                            className="w-14 rounded border border-slate-200 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                          />
                        </td>
                        <td className="px-2 py-2.5 align-top text-right">
                          <input
                            type="number"
                            step="0.01"
                            disabled={isLocked}
                            value={line.unitPrice ?? ""}
                            onChange={(e) =>
                              updateLine(line.id, {
                                unitPrice:
                                  e.target.value === "" ? null : Number(e.target.value),
                              })
                            }
                            className="w-20 rounded border border-slate-200 bg-white px-2 py-1 text-right font-mono tabular-nums dark:border-slate-700 dark:bg-slate-900"
                          />
                          {diag?.hasPriceHike && diag.expectedUnitPrice !== null && (
                            <span className="mt-0.5 block font-mono text-[11px] text-red-600 dark:text-red-400">
                              Ref: {diag.expectedUnitPrice.toFixed(2)} €
                            </span>
                          )}
                        </td>
                        <td className="px-2 py-2.5 align-top text-right font-mono font-medium text-slate-900 tabular-nums dark:text-slate-100">
                          {formatCurrency(line.lineTotal, locale, settings.currency)}
                        </td>
                        <td className="px-2 py-2.5 align-top">
                          <input
                            type="text"
                            disabled={isLocked}
                            value={line.referencedAlbaranNumber ?? ""}
                            onChange={(e) =>
                              updateLine(line.id, {
                                referencedAlbaranNumber: e.target.value.trim() || null,
                              })
                            }
                            placeholder="—"
                            className="w-24 rounded border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-900"
                          />
                        </td>
                        {!isLocked && (
                          <td className="px-2 py-2.5 align-top text-right">
                            <button
                              type="button"
                              onClick={() =>
                                setLines((prev) => prev.filter((l) => l.id !== line.id))
                              }
                              aria-label="Eliminar línea"
                              className="p-1 text-slate-400 hover:text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {!isLocked && (
              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 px-5 py-3.5 dark:border-slate-800">
                <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                  <input
                    type="checkbox"
                    checked={updateCatalogOnApprove}
                    onChange={(e) => setUpdateCatalogOnApprove(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>{t.review.updateCatalogPrompt}</span>
                </label>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSave()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white whitespace-nowrap shrink-0"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>{t.review.saveChanges}</span>
                </button>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
