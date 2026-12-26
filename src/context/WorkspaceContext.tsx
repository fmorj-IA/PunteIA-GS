import * as React from "react";
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import { auth, googleProvider } from "../lib/firebase/client";
import {
  ensureUserWorkspace,
  fetchAllWorkspaceData,
  updateFiscalDocument,
  updateWorkspacePreferences,
} from "../lib/firebase/repository";
import { seedDemoDataset } from "../lib/firebase/demoSeeder";
import {
  DEFAULT_FISCAL_SETTINGS,
  type ClaimRecord,
  type FiscalDocument,
  type FiscalSettings,
  type PriceCatalogEntry,
  type Supplier,
  type UserWorkspace,
} from "../types/domain";
import { TRANSLATIONS, type Dictionary, type Locale } from "../lib/i18n/translations";
import { reconcileInvoice } from "../lib/reconciliation/engine";
import { ToastContainer, type ToastItem } from "../components/ToastContainer";

interface WorkspaceContextValue {
  user: User | null;
  authReady: boolean;
  loadingData: boolean;
  workspace: UserWorkspace | null;
  settings: FiscalSettings;
  suppliers: Supplier[];
  priceCatalog: PriceCatalogEntry[];
  documents: FiscalDocument[];
  claims: ClaimRecord[];
  locale: Locale;
  theme: "light" | "dark";
  t: Dictionary;
  signInGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  setLocale: (next: Locale) => void;
  setTheme: (next: "light" | "dark") => void;
  refreshData: () => Promise<void>;
  loadDemoBatch: () => Promise<void>;
  reconcileAllPending: () => Promise<number>;
  setSettingsLocal: React.Dispatch<React.SetStateAction<FiscalSettings>>;
  setSuppliers: React.Dispatch<React.SetStateAction<Supplier[]>>;
  setPriceCatalog: React.Dispatch<React.SetStateAction<PriceCatalogEntry[]>>;
  setDocuments: React.Dispatch<React.SetStateAction<FiscalDocument[]>>;
  setClaims: React.Dispatch<React.SetStateAction<ClaimRecord[]>>;
  notify: (tone: ToastItem["tone"], message: string) => void;
}

const WorkspaceContext = React.createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = React.useState<User | null>(null);
  const [authReady, setAuthReady] = React.useState(false);
  const [loadingData, setLoadingData] = React.useState(false);
  const [workspace, setWorkspace] = React.useState<UserWorkspace | null>(null);
  const [settings, setSettings] = React.useState<FiscalSettings>({
    ownerId: "",
    ...DEFAULT_FISCAL_SETTINGS,
  });
  const [suppliers, setSuppliers] = React.useState<Supplier[]>([]);
  const [priceCatalog, setPriceCatalog] = React.useState<PriceCatalogEntry[]>([]);
  const [documents, setDocuments] = React.useState<FiscalDocument[]>([]);
  const [claims, setClaims] = React.useState<ClaimRecord[]>([]);

  const [locale, setLocaleState] = React.useState<Locale>(() => {
    if (typeof window === "undefined") return "es";
    return localStorage.getItem("punteia-locale") === "en" ? "en" : "es";
  });

  const [theme, setThemeState] = React.useState<"light" | "dark">(() => {
    if (typeof document === "undefined") return "light";
    return document.documentElement.classList.contains("dark") ? "dark" : "light";
  });

  const [toasts, setToasts] = React.useState<ToastItem[]>([]);

  const notify = React.useCallback((tone: ToastItem["tone"], message: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, tone, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  const applyTheme = React.useCallback((next: "light" | "dark") => {
    setThemeState(next);
    document.documentElement.classList.toggle("dark", next === "dark");
    try {
      localStorage.setItem("punteia-theme", next);
    } catch {
      // Ignore storage error
    }
  }, []);

  const setTheme = React.useCallback(
    (next: "light" | "dark") => {
      applyTheme(next);
      if (user) {
        void updateWorkspacePreferences(user.uid, { theme: next }).catch(() => {});
      }
    },
    [applyTheme, user]
  );

  const setLocale = React.useCallback(
    (next: Locale) => {
      setLocaleState(next);
      try {
        localStorage.setItem("punteia-locale", next);
      } catch {
        // Ignore storage error
      }
      if (user) {
        void updateWorkspacePreferences(user.uid, { locale: next }).catch(() => {});
      }
    },
    [user]
  );

  const refreshData = React.useCallback(async () => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    setLoadingData(true);
    try {
      const data = await fetchAllWorkspaceData(uid);
      setSuppliers(data.suppliers);
      setPriceCatalog(data.priceCatalog);
      setDocuments(data.documents);
      setClaims(data.claims);
    } finally {
      setLoadingData(false);
    }
  }, []);

  React.useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setWorkspace(null);
        setSuppliers([]);
        setPriceCatalog([]);
        setDocuments([]);
        setClaims([]);
        setAuthReady(true);
        return;
      }

      setLoadingData(true);
      try {
        const { workspace: ws, settings: st } = await ensureUserWorkspace(
          nextUser.uid,
          nextUser.displayName || nextUser.email?.split("@")[0] || "Usuario"
        );
        setWorkspace(ws);
        setSettings(st);
        setLocaleState(ws.locale);
        applyTheme(ws.theme);

        const data = await fetchAllWorkspaceData(nextUser.uid);
        setSuppliers(data.suppliers);
        setPriceCatalog(data.priceCatalog);
        setDocuments(data.documents);
        setClaims(data.claims);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Error al cargar los datos del espacio.";
        notify("error", msg);
      } finally {
        setLoadingData(false);
        setAuthReady(true);
      }
    });
    return unsubscribe;
  }, [applyTheme, notify]);

  const signInGoogle = React.useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "No se pudo completar el acceso con Google.";
      notify("error", msg);
    }
  }, [notify]);

  const signOutUser = React.useCallback(async () => {
    await signOut(auth);
  }, []);

  const loadDemoBatch = React.useCallback(async () => {
    if (!user) return;
    setLoadingData(true);
    try {
      await seedDemoDataset(user.uid, settings);
      await refreshData();
      setWorkspace((prev) => (prev ? { ...prev, demoSeeded: true } : prev));
      notify(
        "success",
        locale === "es"
          ? "Lote demo cargado con 2 proveedores, albaranes, facturas y una reclamación activa."
          : "Demo batch loaded with 2 suppliers, delivery notes, invoices, and an active claim."
      );
    } catch (err) {
      notify(
        "error",
        err instanceof Error ? err.message : "No se pudo cargar el lote demo."
      );
    } finally {
      setLoadingData(false);
    }
  }, [locale, notify, refreshData, settings, user]);

  const reconcileAllPending = React.useCallback(async (): Promise<number> => {
    if (!user) return 0;
    const albaranes = documents.filter((d) => d.docType === "albaran");
    const pendingInvoices = documents.filter(
      (d) => d.docType === "factura" && d.status !== "approved"
    );

    let updatedCount = 0;
    for (const inv of pendingInvoices) {
      const preserveResolved = new Map<string, boolean>();
      for (const a of inv.alerts) {
        const sig = `${a.alertType}:${a.albaranId ?? "none"}:${a.message.slice(0, 60)}`;
        preserveResolved.set(sig, a.resolved);
      }
      const res = reconcileInvoice({
        invoice: inv,
        existingDocuments: documents,
        candidateAlbaranes: albaranes,
        priceCatalog,
        settings,
        preserveResolvedMap: preserveResolved,
      });

      await updateFiscalDocument(user.uid, inv.id, {
        supplierId: inv.supplierId,
        supplierName: inv.supplierName,
        supplierTaxId: inv.supplierTaxId,
        docNumber: inv.docNumber,
        docDate: inv.docDate,
        totalAmount: inv.totalAmount,
        isCreditNote: inv.isCreditNote,
        linkedAlbaranIds: inv.linkedAlbaranIds,
        taxBreakdown: inv.taxBreakdown,
        globalDiscountAmount: inv.globalDiscountAmount,
        shippingOrChargesAmount: inv.shippingOrChargesAmount,
        withholdingAmount: inv.withholdingAmount,
        handwrittenNotes: inv.handwrittenNotes,
        lines: inv.lines,
        alerts: res.alerts,
        status: inv.status,
      });
      updatedCount += 1;
    }

    await refreshData();
    return updatedCount;
  }, [documents, priceCatalog, refreshData, settings, user]);

  const value: WorkspaceContextValue = {
    user,
    authReady,
    loadingData,
    workspace,
    settings,
    suppliers,
    priceCatalog,
    documents,
    claims,
    locale,
    theme,
    t: TRANSLATIONS[locale],
    signInGoogle,
    signOutUser,
    setLocale,
    setTheme,
    refreshData,
    loadDemoBatch,
    reconcileAllPending,
    setSettingsLocal: setSettings,
    setSuppliers,
    setPriceCatalog,
    setDocuments,
    setClaims,
    notify,
  };

  return (
    <WorkspaceContext.Provider value={value}>
      {children}
      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((item) => item.id !== id))}
      />
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace(): WorkspaceContextValue {
  const ctx = React.useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error("useWorkspace debe usarse dentro de WorkspaceProvider");
  }
  return ctx;
}
