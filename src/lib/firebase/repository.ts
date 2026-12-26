import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "./client";
import {
  DEFAULT_FISCAL_SETTINGS,
  type ClaimRecord,
  type ClaimStatus,
  type FiscalDocument,
  type FiscalSettings,
  type PriceCatalogEntry,
  type Supplier,
  type UserWorkspace,
} from "../../types/domain";

function tsToIso(value: unknown): string {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === "string") return value;
  return new Date().toISOString();
}

function clampStr(value: string | null | undefined, max: number): string {
  return (value ?? "").trim().slice(0, max);
}

function clampNullableStr(
  value: string | null | undefined,
  max: number
): string | null {
  const trimmed = (value ?? "").trim();
  return trimmed ? trimmed.slice(0, max) : null;
}

function sanitizeDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : null;
}

export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now()}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
}

export async function ensureUserWorkspace(
  uid: string,
  displayName: string
): Promise<{ workspace: UserWorkspace; settings: FiscalSettings }> {
  const userPath = `users/${uid}`;
  const settingsPath = `users/${uid}/settings/fiscal`;

  try {
    const userRef = doc(db, "users", uid);
    const settingsRef = doc(db, "users", uid, "settings", "fiscal");

    const [userSnap, settingsSnap] = await Promise.all([
      getDoc(userRef),
      getDoc(settingsRef),
    ]);

    let workspace: UserWorkspace;
    if (!userSnap.exists()) {
      const initialLocale: "es" | "en" =
        typeof navigator !== "undefined" && navigator.language.startsWith("en")
          ? "en"
          : "es";
      const initialTheme: "light" | "dark" =
        typeof document !== "undefined" &&
        document.documentElement.classList.contains("dark")
          ? "dark"
          : "light";

      const payload = {
        ownerId: uid,
        displayName: clampStr(displayName || "Usuario", 120),
        locale: initialLocale,
        theme: initialTheme,
        demoSeeded: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(userRef, payload);
      const now = new Date().toISOString();
      workspace = {
        ownerId: uid,
        displayName: payload.displayName,
        locale: initialLocale,
        theme: initialTheme,
        demoSeeded: false,
        createdAt: now,
        updatedAt: now,
      };
    } else {
      const d = userSnap.data();
      workspace = {
        ownerId: d.ownerId,
        displayName: d.displayName ?? displayName,
        locale: d.locale === "en" ? "en" : "es",
        theme: d.theme === "dark" ? "dark" : "light",
        demoSeeded: Boolean(d.demoSeeded),
        createdAt: tsToIso(d.createdAt),
        updatedAt: tsToIso(d.updatedAt),
      };
    }

    let settings: FiscalSettings;
    if (!settingsSnap.exists()) {
      const payload = {
        ownerId: uid,
        ...DEFAULT_FISCAL_SETTINGS,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(settingsRef, payload);
      const now = new Date().toISOString();
      settings = {
        ownerId: uid,
        ...DEFAULT_FISCAL_SETTINGS,
        createdAt: now,
        updatedAt: now,
      };
    } else {
      const s = settingsSnap.data();
      settings = {
        ownerId: s.ownerId,
        priceHikeThresholdPct: Number(s.priceHikeThresholdPct ?? 2),
        mathToleranceCents: Number(s.mathToleranceCents ?? 5),
        dateWindowDays: Number(s.dateWindowDays ?? 35),
        autoApproveBalanced: Boolean(s.autoApproveBalanced ?? true),
        currency:
          s.currency === "USD" || s.currency === "GBP" ? s.currency : "EUR",
        companyName: String(s.companyName ?? "Mi Empresa"),
        createdAt: tsToIso(s.createdAt),
        updatedAt: tsToIso(s.updatedAt),
      };
    }

    return { workspace, settings };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${userPath} / ${settingsPath}`);
  }
}

export async function updateWorkspacePreferences(
  uid: string,
  patch: Partial<Pick<UserWorkspace, "displayName" | "locale" | "theme" | "demoSeeded">>
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.displayName !== undefined)
      clean.displayName = clampStr(patch.displayName, 120);
    if (patch.locale !== undefined) clean.locale = patch.locale;
    if (patch.theme !== undefined) clean.theme = patch.theme;
    if (patch.demoSeeded !== undefined) clean.demoSeeded = patch.demoSeeded;
    await updateDoc(doc(db, "users", uid), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveFiscalSettings(
  uid: string,
  settings: Omit<FiscalSettings, "ownerId" | "createdAt" | "updatedAt">
): Promise<void> {
  const path = `users/${uid}/settings/fiscal`;
  try {
    await updateDoc(doc(db, "users", uid, "settings", "fiscal"), {
      priceHikeThresholdPct: Math.min(100, Math.max(0, Number(settings.priceHikeThresholdPct))),
      mathToleranceCents: Math.min(1000, Math.max(0, Math.round(Number(settings.mathToleranceCents)))),
      dateWindowDays: Math.min(365, Math.max(1, Math.round(Number(settings.dateWindowDays)))),
      autoApproveBalanced: Boolean(settings.autoApproveBalanced),
      currency: settings.currency,
      companyName: clampStr(settings.companyName, 160),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchAllWorkspaceData(uid: string): Promise<{
  suppliers: Supplier[];
  priceCatalog: PriceCatalogEntry[];
  documents: FiscalDocument[];
  claims: ClaimRecord[];
}> {
  const base = `users/${uid}`;
  try {
    const [supSnap, priceSnap, docSnap, claimSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, "users", uid, "suppliers"),
          where("ownerId", "==", uid),
          limit(200)
        )
      ),
      getDocs(
        query(
          collection(db, "users", uid, "priceCatalog"),
          where("ownerId", "==", uid),
          limit(500)
        )
      ),
      getDocs(
        query(
          collection(db, "users", uid, "documents"),
          where("ownerId", "==", uid),
          limit(300)
        )
      ),
      getDocs(
        query(
          collection(db, "users", uid, "claims"),
          where("ownerId", "==", uid),
          limit(200)
        )
      ),
    ]);

    const suppliers: Supplier[] = supSnap.docs.map((snap) => {
      const d = snap.data();
      return {
        id: snap.id,
        ownerId: d.ownerId,
        name: d.name,
        taxId: d.taxId ?? null,
        contactEmail: d.contactEmail ?? null,
        contactPhone: d.contactPhone ?? null,
        category: d.category ?? "",
        notes: d.notes ?? "",
        createdAt: tsToIso(d.createdAt),
        updatedAt: tsToIso(d.updatedAt),
      };
    });

    const priceCatalog: PriceCatalogEntry[] = priceSnap.docs.map((snap) => {
      const d = snap.data();
      return {
        id: snap.id,
        ownerId: d.ownerId,
        supplierId: d.supplierId,
        supplierSku: d.supplierSku ?? null,
        description: d.description,
        unit: d.unit ?? "ud",
        unitPrice: Number(d.unitPrice ?? 0),
        effectiveDate: d.effectiveDate,
        sourceDocId: d.sourceDocId ?? null,
        createdAt: tsToIso(d.createdAt),
        updatedAt: tsToIso(d.updatedAt),
      };
    });

    const documents: FiscalDocument[] = docSnap.docs
      .map((snap) => {
        const d = snap.data();
        return {
          id: snap.id,
          ownerId: d.ownerId,
          supplierId: d.supplierId ?? null,
          supplierName: d.supplierName ?? "",
          supplierTaxId: d.supplierTaxId ?? null,
          docType: d.docType,
          docNumber: d.docNumber ?? null,
          docDate: d.docDate ?? null,
          totalAmount: d.totalAmount ?? null,
          isCreditNote: Boolean(d.isCreditNote),
          matchedInvoiceId: d.matchedInvoiceId ?? null,
          linkedAlbaranIds: Array.isArray(d.linkedAlbaranIds) ? d.linkedAlbaranIds : [],
          taxBreakdown: Array.isArray(d.taxBreakdown) ? d.taxBreakdown : [],
          globalDiscountAmount: d.globalDiscountAmount ?? null,
          shippingOrChargesAmount: d.shippingOrChargesAmount ?? null,
          withholdingAmount: d.withholdingAmount ?? null,
          fileUrl: d.fileUrl ?? "",
          fileMimeType: d.fileMimeType ?? "image/svg+xml",
          fileHash: d.fileHash ?? "",
          status: d.status ?? "needs_review",
          handwrittenNotes: d.handwrittenNotes ?? null,
          lines: Array.isArray(d.lines) ? d.lines : [],
          alerts: Array.isArray(d.alerts) ? d.alerts : [],
          aiModel: d.aiModel ?? null,
          aiLatencyMs: d.aiLatencyMs ?? null,
          createdAt: tsToIso(d.createdAt),
          updatedAt: tsToIso(d.updatedAt),
        } as FiscalDocument;
      })
      .sort((a, b) => (b.docDate ?? b.createdAt).localeCompare(a.docDate ?? a.createdAt));

    const claims: ClaimRecord[] = claimSnap.docs
      .map((snap) => {
        const d = snap.data();
        return {
          id: snap.id,
          ownerId: d.ownerId,
          documentId: d.documentId,
          docNumber: d.docNumber ?? "",
          supplierId: d.supplierId ?? null,
          supplierName: d.supplierName ?? "",
          status: d.status as ClaimStatus,
          claimedAmount: Number(d.claimedAmount ?? 0),
          recoveredAmount: Number(d.recoveredAmount ?? 0),
          summary: d.summary ?? "",
          claimMessage: d.claimMessage ?? "",
          notes: d.notes ?? "",
          createdAt: tsToIso(d.createdAt),
          updatedAt: tsToIso(d.updatedAt),
        };
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

    return { suppliers, priceCatalog, documents, claims };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, base);
  }
}

export async function createSupplier(
  uid: string,
  input: Omit<Supplier, "id" | "ownerId" | "createdAt" | "updatedAt">
): Promise<Supplier> {
  const id = makeSafeId("sup");
  const path = `users/${uid}/suppliers/${id}`;
  try {
    const payload = {
      ownerId: uid,
      name: clampStr(input.name, 160) || "Proveedor sin nombre",
      taxId: clampNullableStr(input.taxId, 40),
      contactEmail: clampNullableStr(input.contactEmail, 160),
      contactPhone: clampNullableStr(input.contactPhone, 40),
      category: clampStr(input.category, 80),
      notes: clampStr(input.notes, 1000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, "users", uid, "suppliers", id), payload);
    const now = new Date().toISOString();
    return {
      id,
      ownerId: uid,
      name: payload.name,
      taxId: payload.taxId,
      contactEmail: payload.contactEmail,
      contactPhone: payload.contactPhone,
      category: payload.category,
      notes: payload.notes,
      createdAt: now,
      updatedAt: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSupplierRecord(
  uid: string,
  supplierId: string,
  patch: Pick<Supplier, "name" | "taxId" | "contactEmail" | "contactPhone" | "category" | "notes">
): Promise<void> {
  const path = `users/${uid}/suppliers/${supplierId}`;
  try {
    await updateDoc(doc(db, "users", uid, "suppliers", supplierId), {
      name: clampStr(patch.name, 160) || "Proveedor sin nombre",
      taxId: clampNullableStr(patch.taxId, 40),
      contactEmail: clampNullableStr(patch.contactEmail, 160),
      contactPhone: clampNullableStr(patch.contactPhone, 40),
      category: clampStr(patch.category, 80),
      notes: clampStr(patch.notes, 1000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSupplierRecord(uid: string, supplierId: string): Promise<void> {
  const path = `users/${uid}/suppliers/${supplierId}`;
  try {
    await deleteDoc(doc(db, "users", uid, "suppliers", supplierId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createPriceEntry(
  uid: string,
  input: Omit<PriceCatalogEntry, "id" | "ownerId" | "createdAt" | "updatedAt">
): Promise<PriceCatalogEntry> {
  const id = makeSafeId("prc");
  const path = `users/${uid}/priceCatalog/${id}`;
  const effectiveDate = sanitizeDate(input.effectiveDate) ?? new Date().toISOString().slice(0, 10);
  try {
    const payload = {
      ownerId: uid,
      supplierId: input.supplierId,
      supplierSku: clampNullableStr(input.supplierSku, 80),
      description: clampStr(input.description, 240) || "Artículo",
      unit: clampStr(input.unit || "ud", 32),
      unitPrice: Math.min(1_000_000, Math.max(0, Number(input.unitPrice))),
      effectiveDate,
      sourceDocId: clampNullableStr(input.sourceDocId, 128),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, "users", uid, "priceCatalog", id), payload);
    const now = new Date().toISOString();
    return {
      id,
      ownerId: uid,
      supplierId: payload.supplierId,
      supplierSku: payload.supplierSku,
      description: payload.description,
      unit: payload.unit,
      unitPrice: payload.unitPrice,
      effectiveDate: payload.effectiveDate,
      sourceDocId: payload.sourceDocId,
      createdAt: now,
      updatedAt: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updatePriceEntry(
  uid: string,
  entryId: string,
  patch: Pick<PriceCatalogEntry, "supplierSku" | "description" | "unit" | "unitPrice" | "effectiveDate" | "sourceDocId">
): Promise<void> {
  const path = `users/${uid}/priceCatalog/${entryId}`;
  try {
    await updateDoc(doc(db, "users", uid, "priceCatalog", entryId), {
      supplierSku: clampNullableStr(patch.supplierSku, 80),
      description: clampStr(patch.description, 240) || "Artículo",
      unit: clampStr(patch.unit || "ud", 32),
      unitPrice: Math.min(1_000_000, Math.max(0, Number(patch.unitPrice))),
      effectiveDate: sanitizeDate(patch.effectiveDate) ?? new Date().toISOString().slice(0, 10),
      sourceDocId: clampNullableStr(patch.sourceDocId, 128),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePriceEntry(uid: string, entryId: string): Promise<void> {
  const path = `users/${uid}/priceCatalog/${entryId}`;
  try {
    await deleteDoc(doc(db, "users", uid, "priceCatalog", entryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createFiscalDocument(
  uid: string,
  docData: Omit<FiscalDocument, "ownerId" | "createdAt" | "updatedAt">,
  albaranesToLink: string[] = []
): Promise<FiscalDocument> {
  const path = `users/${uid}/documents/${docData.id}`;
  try {
    const batch = writeBatch(db);
    const payload = {
      ownerId: uid,
      supplierId: clampNullableStr(docData.supplierId, 128),
      supplierName: clampStr(docData.supplierName, 160),
      supplierTaxId: clampNullableStr(docData.supplierTaxId, 40),
      docType: docData.docType,
      docNumber: clampNullableStr(docData.docNumber, 80),
      docDate: sanitizeDate(docData.docDate),
      totalAmount: docData.totalAmount,
      isCreditNote: Boolean(docData.isCreditNote),
      matchedInvoiceId: clampNullableStr(docData.matchedInvoiceId, 128),
      linkedAlbaranIds: docData.linkedAlbaranIds.slice(0, 50),
      taxBreakdown: docData.taxBreakdown.slice(0, 20),
      globalDiscountAmount: docData.globalDiscountAmount,
      shippingOrChargesAmount: docData.shippingOrChargesAmount,
      withholdingAmount: docData.withholdingAmount,
      fileUrl: docData.fileUrl.slice(0, 200_000),
      fileMimeType: clampStr(docData.fileMimeType || "image/jpeg", 80),
      fileHash: clampStr(docData.fileHash, 128),
      status: docData.status,
      handwrittenNotes: clampNullableStr(docData.handwrittenNotes, 1000),
      lines: docData.lines.slice(0, 200),
      alerts: docData.alerts.slice(0, 100),
      aiModel: clampNullableStr(docData.aiModel, 80),
      aiLatencyMs: docData.aiLatencyMs,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    batch.set(doc(db, "users", uid, "documents", docData.id), payload);

    for (const albId of albaranesToLink) {
      batch.update(doc(db, "users", uid, "documents", albId), {
        matchedInvoiceId: docData.id,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    const now = new Date().toISOString();
    return {
      ...docData,
      ownerId: uid,
      createdAt: now,
      updatedAt: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateFiscalDocument(
  uid: string,
  docId: string,
  patch: Pick<
    FiscalDocument,
    | "supplierId"
    | "supplierName"
    | "supplierTaxId"
    | "docNumber"
    | "docDate"
    | "totalAmount"
    | "isCreditNote"
    | "linkedAlbaranIds"
    | "taxBreakdown"
    | "globalDiscountAmount"
    | "shippingOrChargesAmount"
    | "withholdingAmount"
    | "handwrittenNotes"
    | "lines"
    | "alerts"
    | "status"
  >
): Promise<void> {
  const path = `users/${uid}/documents/${docId}`;
  try {
    await updateDoc(doc(db, "users", uid, "documents", docId), {
      supplierId: clampNullableStr(patch.supplierId, 128),
      supplierName: clampStr(patch.supplierName, 160),
      supplierTaxId: clampNullableStr(patch.supplierTaxId, 40),
      docNumber: clampNullableStr(patch.docNumber, 80),
      docDate: sanitizeDate(patch.docDate),
      totalAmount: patch.totalAmount,
      isCreditNote: Boolean(patch.isCreditNote),
      linkedAlbaranIds: patch.linkedAlbaranIds.slice(0, 50),
      taxBreakdown: patch.taxBreakdown.slice(0, 20),
      globalDiscountAmount: patch.globalDiscountAmount,
      shippingOrChargesAmount: patch.shippingOrChargesAmount,
      withholdingAmount: patch.withholdingAmount,
      handwrittenNotes: clampNullableStr(patch.handwrittenNotes, 1000),
      lines: patch.lines.slice(0, 200),
      alerts: patch.alerts.slice(0, 100),
      status: patch.status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function reopenApprovedDocument(
  uid: string,
  docId: string,
  nextStatus: "needs_review" | "disputed",
  alerts: FiscalDocument["alerts"]
): Promise<void> {
  const path = `users/${uid}/documents/${docId}`;
  try {
    await updateDoc(doc(db, "users", uid, "documents", docId), {
      status: nextStatus,
      alerts: alerts.slice(0, 100),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteFiscalDocument(uid: string, docId: string): Promise<void> {
  const path = `users/${uid}/documents/${docId}`;
  try {
    await deleteDoc(doc(db, "users", uid, "documents", docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createClaimRecord(
  uid: string,
  input: Omit<ClaimRecord, "id" | "ownerId" | "createdAt" | "updatedAt">
): Promise<ClaimRecord> {
  const id = makeSafeId("clm");
  const path = `users/${uid}/claims/${id}`;
  try {
    const payload = {
      ownerId: uid,
      documentId: input.documentId,
      docNumber: clampStr(input.docNumber, 80),
      supplierId: clampNullableStr(input.supplierId, 128),
      supplierName: clampStr(input.supplierName, 160),
      status: input.status,
      claimedAmount: Math.min(10_000_000, Math.max(0, Number(input.claimedAmount))),
      recoveredAmount: Math.min(10_000_000, Math.max(0, Number(input.recoveredAmount))),
      summary: clampStr(input.summary, 500),
      claimMessage: clampStr(input.claimMessage, 4000),
      notes: clampStr(input.notes, 2000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, "users", uid, "claims", id), payload);
    const now = new Date().toISOString();
    return {
      id,
      ownerId: uid,
      documentId: payload.documentId,
      docNumber: payload.docNumber,
      supplierId: payload.supplierId,
      supplierName: payload.supplierName,
      status: payload.status,
      claimedAmount: payload.claimedAmount,
      recoveredAmount: payload.recoveredAmount,
      summary: payload.summary,
      claimMessage: payload.claimMessage,
      notes: payload.notes,
      createdAt: now,
      updatedAt: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateClaimRecord(
  uid: string,
  claimId: string,
  patch: Pick<
    ClaimRecord,
    "status" | "claimedAmount" | "recoveredAmount" | "summary" | "claimMessage" | "notes"
  >
): Promise<void> {
  const path = `users/${uid}/claims/${claimId}`;
  try {
    await updateDoc(doc(db, "users", uid, "claims", claimId), {
      status: patch.status,
      claimedAmount: Math.min(10_000_000, Math.max(0, Number(patch.claimedAmount))),
      recoveredAmount: Math.min(10_000_000, Math.max(0, Number(patch.recoveredAmount))),
      summary: clampStr(patch.summary, 500),
      claimMessage: clampStr(patch.claimMessage, 4000),
      notes: clampStr(patch.notes, 2000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteClaimRecord(uid: string, claimId: string): Promise<void> {
  const path = `users/${uid}/claims/${claimId}`;
  try {
    await deleteDoc(doc(db, "users", uid, "claims", claimId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
