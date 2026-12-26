import { doc, serverTimestamp, writeBatch } from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "./client";
import type {
  DocumentLine,
  FiscalDocument,
  FiscalSettings,
  PriceCatalogEntry,
} from "../../types/domain";
import { reconcileInvoice } from "../reconciliation/engine";

function mkLine(
  id: string,
  supplierSku: string,
  description: string,
  quantity: number,
  unit: string,
  unitPrice: number,
  referencedAlbaranNumber: string | null = null
): DocumentLine {
  return {
    id,
    supplierSku,
    description,
    orderedQty: null,
    receivedQty: null,
    quantity,
    unit,
    unitPrice,
    discountPct: null,
    lineTotal: Math.round(quantity * unitPrice * 100) / 100,
    referencedAlbaranNumber,
    isAmbiguous: false,
  };
}

/**
 * Seeds a realistic Spanish HORECA / wholesale procurement demo dataset atomically
 * via writeBatch on explicit user action (never auto-run on empty mount).
 */
export async function seedDemoDataset(
  uid: string,
  settings: FiscalSettings
): Promise<void> {
  const basePath = `users/${uid}`;
  try {
    const batch = writeBatch(db);
    const nowIso = new Date().toISOString();
    const ym = nowIso.slice(0, 7);

    // 1. Suppliers
    const sup1Id = "sup-lopez-demo";
    const sup2Id = "sup-mediterraneo-demo";

    batch.set(doc(db, "users", uid, "suppliers", sup1Id), {
      ownerId: uid,
      name: "Distribuciones López S.L.",
      taxId: "B84512903",
      contactEmail: "facturacion@distlopez.es",
      contactPhone: "+34 914 280 110",
      category: "Alimentación seca y aceites",
      notes: "Entrega martes y viernes. Tarifa revisable cada trimestre.",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, "users", uid, "suppliers", sup2Id), {
      ownerId: uid,
      name: "Frigoríficos del Mediterráneo S.A.",
      taxId: "A96231048",
      contactEmail: "incidencias@frigomed.es",
      contactPhone: "+34 963 412 890",
      category: "Refrigerados y lácteos",
      notes: "Aplicar descuento pactado del 3% en pedidos superiores a 500 €.",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // 2. Price Catalog
    const catalogSeed: Array<Omit<PriceCatalogEntry, "ownerId" | "createdAt" | "updatedAt">> = [
      {
        id: "prc-demo-1",
        supplierId: sup1Id,
        supplierSku: "ACE-5L",
        description: "Aceite de Oliva Virgen Extra 5L",
        unit: "caja",
        unitPrice: 28.5,
        effectiveDate: `${ym}-01`,
        sourceDocId: null,
      },
      {
        id: "prc-demo-2",
        supplierId: sup1Id,
        supplierSku: "HAR-25K",
        description: "Harina de Fuerza Panadera 25kg",
        unit: "saco",
        unitPrice: 25.0,
        effectiveDate: `${ym}-01`,
        sourceDocId: null,
      },
      {
        id: "prc-demo-3",
        supplierId: sup1Id,
        supplierSku: "TOM-3K",
        description: "Tomate Triturado Natural Lata 3kg",
        unit: "ud",
        unitPrice: 4.2,
        effectiveDate: `${ym}-01`,
        sourceDocId: null,
      },
      {
        id: "prc-demo-4",
        supplierId: sup1Id,
        supplierSku: "LEC-6U",
        description: "Leche Entera UHT Pack 6x1L",
        unit: "caja",
        unitPrice: 5.8,
        effectiveDate: `${ym}-01`,
        sourceDocId: null,
      },
      {
        id: "prc-demo-5",
        supplierId: sup2Id,
        supplierSku: "QSO-CUR",
        description: "Queso Curado Mezcla Pieza 3kg",
        unit: "kg",
        unitPrice: 11.4,
        effectiveDate: `${ym}-01`,
        sourceDocId: null,
      },
      {
        id: "prc-demo-6",
        supplierId: sup2Id,
        supplierSku: "NAT-1L",
        description: "Nata Culinaria 35% MG Brik 1L",
        unit: "ud",
        unitPrice: 3.15,
        effectiveDate: `${ym}-01`,
        sourceDocId: null,
      },
    ];

    const catalogEntries: PriceCatalogEntry[] = catalogSeed.map((c) => ({
      ...c,
      ownerId: uid,
      createdAt: nowIso,
      updatedAt: nowIso,
    }));

    for (const c of catalogSeed) {
      batch.set(doc(db, "users", uid, "priceCatalog", c.id), {
        ownerId: uid,
        supplierId: c.supplierId,
        supplierSku: c.supplierSku,
        description: c.description,
        unit: c.unit,
        unitPrice: c.unitPrice,
        effectiveDate: c.effectiveDate,
        sourceDocId: c.sourceDocId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    // 3. Albaranes & Invoices
    const alb1: FiscalDocument = {
      id: "alb-demo-101",
      ownerId: uid,
      supplierId: sup1Id,
      supplierName: "Distribuciones López S.L.",
      supplierTaxId: "B84512903",
      docType: "albaran",
      docNumber: "ALB-2026-101",
      docDate: `${ym}-08`,
      totalAmount: 378.0,
      isCreditNote: false,
      matchedInvoiceId: "fac-demo-0842",
      linkedAlbaranIds: [],
      taxBreakdown: [],
      globalDiscountAmount: null,
      shippingOrChargesAmount: null,
      withholdingAmount: null,
      fileUrl: "/demo/albaran-101.svg",
      fileMimeType: "image/svg+xml",
      fileHash: "demo-sha256-albaran-101-lopez",
      status: "approved",
      handwrittenNotes: "Faltan 2 cajas de Aceite 5L en la descarga",
      lines: [
        mkLine("ln-a1-1", "ACE-5L", "Aceite de Oliva Virgen Extra 5L", 8, "caja", 28.5),
        mkLine("ln-a1-2", "HAR-25K", "Harina de Fuerza Panadera 25kg", 6, "saco", 25.0),
      ],
      alerts: [],
      aiModel: "gemini-helium",
      aiLatencyMs: 1120,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const alb2: FiscalDocument = {
      id: "alb-demo-102",
      ownerId: uid,
      supplierId: sup1Id,
      supplierName: "Distribuciones López S.L.",
      supplierTaxId: "B84512903",
      docType: "albaran",
      docNumber: "ALB-2026-102",
      docDate: `${ym}-15`,
      totalAmount: 142.0,
      isCreditNote: false,
      matchedInvoiceId: "fac-demo-0842",
      linkedAlbaranIds: [],
      taxBreakdown: [],
      globalDiscountAmount: null,
      shippingOrChargesAmount: null,
      withholdingAmount: null,
      fileUrl: "/demo/albaran-102.svg",
      fileMimeType: "image/svg+xml",
      fileHash: "demo-sha256-albaran-102-lopez",
      status: "approved",
      handwrittenNotes: null,
      lines: [
        mkLine("ln-a2-1", "TOM-3K", "Tomate Triturado Natural Lata 3kg", 20, "ud", 4.2),
        mkLine("ln-a2-2", "LEC-6U", "Leche Entera UHT Pack 6x1L", 10, "caja", 5.8),
      ],
      alerts: [],
      aiModel: "gemini-helium",
      aiLatencyMs: 980,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const facRecapBase: FiscalDocument = {
      id: "fac-demo-0842",
      ownerId: uid,
      supplierId: sup1Id,
      supplierName: "Distribuciones López S.L.",
      supplierTaxId: "B84512903",
      docType: "factura",
      docNumber: "FAC-2026-0842",
      docDate: `${ym}-22`,
      totalAmount: 589.0,
      isCreditNote: false,
      matchedInvoiceId: null,
      linkedAlbaranIds: [alb1.id, alb2.id],
      taxBreakdown: [],
      globalDiscountAmount: null,
      shippingOrChargesAmount: null,
      withholdingAmount: null,
      fileUrl: "/demo/factura-recapitulativa.svg",
      fileMimeType: "image/svg+xml",
      fileHash: "demo-sha256-factura-0842-lopez",
      status: "needs_review",
      handwrittenNotes: null,
      lines: [
        mkLine("ln-f1-1", "ACE-5L", "Aceite de Oliva Virgen Extra 5L", 10, "caja", 28.5, "ALB-2026-101"),
        mkLine("ln-f1-2", "HAR-25K", "Harina de Fuerza Panadera 25kg", 6, "saco", 27.0, "ALB-2026-101"),
        mkLine("ln-f1-3", "TOM-3K", "Tomate Triturado Natural Lata 3kg", 20, "ud", 4.2, "ALB-2026-102"),
        mkLine("ln-f1-4", "LEC-6U", "Leche Entera UHT Pack 6x1L", 10, "caja", 5.8, "ALB-2026-102"),
      ],
      alerts: [],
      aiModel: "gemini-helium",
      aiLatencyMs: 1490,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const recapReconciliation = reconcileInvoice({
      invoice: facRecapBase,
      existingDocuments: [alb1, alb2],
      candidateAlbaranes: [alb1, alb2],
      priceCatalog: catalogEntries,
      settings,
    });
    facRecapBase.alerts = recapReconciliation.alerts;

    const facApproved: FiscalDocument = {
      id: "fac-demo-0798",
      ownerId: uid,
      supplierId: sup1Id,
      supplierName: "Distribuciones López S.L.",
      supplierTaxId: "B84512903",
      docType: "factura",
      docNumber: "FAC-2026-0798",
      docDate: `${ym}-05`,
      totalAmount: 142.0,
      isCreditNote: false,
      matchedInvoiceId: null,
      linkedAlbaranIds: [],
      taxBreakdown: [],
      globalDiscountAmount: null,
      shippingOrChargesAmount: null,
      withholdingAmount: null,
      fileUrl: "/demo/factura-aprobada.svg",
      fileMimeType: "image/svg+xml",
      fileHash: "demo-sha256-factura-0798-lopez",
      status: "approved",
      handwrittenNotes: null,
      lines: [
        mkLine("ln-f2-1", "TOM-3K", "Tomate Triturado Natural Lata 3kg", 20, "ud", 4.2, "ALB-2026-098"),
        mkLine("ln-f2-2", "LEC-6U", "Leche Entera UHT Pack 6x1L", 10, "caja", 5.8, "ALB-2026-098"),
      ],
      alerts: [],
      aiModel: "gemini-helium",
      aiLatencyMs: 910,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const facDisputedBase: FiscalDocument = {
      id: "fac-demo-0911",
      ownerId: uid,
      supplierId: sup2Id,
      supplierName: "Frigoríficos del Mediterráneo S.A.",
      supplierTaxId: "A96231048",
      docType: "factura",
      docNumber: "FM-2026-0911",
      docDate: `${ym}-18`,
      totalAmount: 294.6,
      isCreditNote: false,
      matchedInvoiceId: null,
      linkedAlbaranIds: [],
      taxBreakdown: [],
      globalDiscountAmount: null,
      shippingOrChargesAmount: null,
      withholdingAmount: null,
      fileUrl: "/demo/factura-recapitulativa.svg",
      fileMimeType: "image/svg+xml",
      fileHash: "demo-sha256-factura-0911-med",
      status: "disputed",
      handwrittenNotes: null,
      lines: [
        mkLine("ln-f3-1", "QSO-CUR", "Queso Curado Mezcla Pieza 3kg", 15, "kg", 12.8, null),
        mkLine("ln-f3-2", "NAT-1L", "Nata Culinaria 35% MG Brik 1L", 30, "ud", 3.42, null),
      ],
      alerts: [],
      aiModel: "gemini-helium",
      aiLatencyMs: 1310,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const disputedRec = reconcileInvoice({
      invoice: facDisputedBase,
      existingDocuments: [alb1, alb2, facRecapBase, facApproved],
      candidateAlbaranes: [alb1, alb2],
      priceCatalog: catalogEntries,
      settings,
    });
    facDisputedBase.alerts = disputedRec.alerts;

    for (const d of [alb1, alb2, facRecapBase, facApproved, facDisputedBase]) {
      batch.set(doc(db, "users", uid, "documents", d.id), {
        ownerId: uid,
        supplierId: d.supplierId,
        supplierName: d.supplierName,
        supplierTaxId: d.supplierTaxId,
        docType: d.docType,
        docNumber: d.docNumber,
        docDate: d.docDate,
        totalAmount: d.totalAmount,
        isCreditNote: d.isCreditNote,
        matchedInvoiceId: d.matchedInvoiceId,
        linkedAlbaranIds: d.linkedAlbaranIds,
        taxBreakdown: d.taxBreakdown,
        globalDiscountAmount: d.globalDiscountAmount,
        shippingOrChargesAmount: d.shippingOrChargesAmount,
        withholdingAmount: d.withholdingAmount,
        fileUrl: d.fileUrl,
        fileMimeType: d.fileMimeType,
        fileHash: d.fileHash,
        status: d.status,
        handwrittenNotes: d.handwrittenNotes,
        lines: d.lines,
        alerts: d.alerts,
        aiModel: d.aiModel,
        aiLatencyMs: d.aiLatencyMs,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    // 4. Active Claim for disputed invoice
    batch.set(doc(db, "users", uid, "claims", "clm-demo-0911"), {
      ownerId: uid,
      documentId: facDisputedBase.id,
      docNumber: facDisputedBase.docNumber ?? "FM-2026-0911",
      supplierId: sup2Id,
      supplierName: "Frigoríficos del Mediterráneo S.A.",
      status: "sent",
      claimedAmount: 29.1,
      recoveredAmount: 0,
      summary: "Subida de tarifa no pactada en Queso Curado (+12.3%) y Nata 35% (+8.6%).",
      claimMessage:
        "Hola Frigoríficos del Mediterráneo S.A., revisando la factura FM-2026-0911 detectamos desviaciones de tarifa frente al catálogo vigente por importe de 29,10 €. Agradeceremos factura rectificativa o abono.",
      notes: "Enviado por correo a incidencias@frigomed.es. Pendiente de respuesta comercial.",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // Mark workspace demoSeeded
    batch.update(doc(db, "users", uid), {
      demoSeeded: true,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, basePath);
  }
}
