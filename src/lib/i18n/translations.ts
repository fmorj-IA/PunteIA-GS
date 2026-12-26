import type { AlertType, ClaimStatus, DocumentStatus } from "../../types/domain";

export type Locale = "es" | "en";

export interface Dictionary {
  nav: {
    dashboard: string;
    upload: string;
    suppliers: string;
    claims: string;
    analytics: string;
    export: string;
    settings: string;
    signOut: string;
    lightMode: string;
    darkMode: string;
  };
  auth: {
    headline: string;
    subtitle: string;
    signInGoogle: string;
    signingIn: string;
    feature1Title: string;
    feature1Desc: string;
    feature2Title: string;
    feature2Desc: string;
    feature3Title: string;
    feature3Desc: string;
  };
  dashboard: {
    title: string;
    subtitle: string;
    kpiAlertMoney: string;
    kpiRecovered: string;
    kpiPending: string;
    kpiApprovedMonth: string;
    searchPlaceholder: string;
    filterAll: string;
    filterReview: string;
    filterDisputed: string;
    filterApproved: string;
    typeAll: string;
    typeInvoice: string;
    typeAlbaran: string;
    colDocument: string;
    colSupplier: string;
    colDate: string;
    colTotal: string;
    colAlerts: string;
    colStatus: string;
    colAction: string;
    reviewBtn: string;
    emptyTitle: string;
    emptyDesc: string;
    loadDemoBtn: string;
    loadingDemo: string;
    uploadFirstBtn: string;
  };
  upload: {
    title: string;
    subtitle: string;
    dropzoneTitle: string;
    dropzoneHint: string;
    selectFiles: string;
    cameraCapture: string;
    manualEntryBtn: string;
    processingQueue: string;
    stageHash: string;
    stageCompress: string;
    stageExtract: string;
    stageReconcile: string;
    duplicateDetected: string;
    openReview: string;
    manualModalTitle: string;
    createManualBtn: string;
  };
  review: {
    backToDashboard: string;
    saveChanges: string;
    approveInvoice: string;
    reopenInvoice: string;
    createClaim: string;
    copyClaim: string;
    legalTotal: string;
    linesSubtotal: string;
    linkedAlbaranes: string;
    manageLinks: string;
    alertsTitle: string;
    noAlerts: string;
    resolveAlert: string;
    reopenAlert: string;
    linesTitle: string;
    addLine: string;
    colSku: string;
    colDesc: string;
    colQty: string;
    colUnit: string;
    colPrice: string;
    colDisc: string;
    colLineTotal: string;
    colRefAlb: string;
    approvedLockedNote: string;
    taxBreakdownTitle: string;
    updateCatalogPrompt: string;
  };
  suppliers: {
    title: string;
    subtitle: string;
    newSupplier: string;
    addPrice: string;
    searchPlaceholder: string;
    emptyTitle: string;
    emptyDesc: string;
    catalogTitle: string;
    noPrices: string;
    docsCount: string;
    totalSpend: string;
    openAlerts: string;
  };
  claims: {
    title: string;
    subtitle: string;
    kpiOpen: string;
    kpiClaimed: string;
    kpiRecovered: string;
    kpiRecoveryRate: string;
    emptyTitle: string;
    emptyDesc: string;
    updateClaim: string;
    copyMessage: string;
    sendWhatsApp: string;
    sendEmail: string;
    closedLocked: string;
  };
  analytics: {
    title: string;
    subtitle: string;
    alertsByType: string;
    supplierRisk: string;
    savingsOverview: string;
    noData: string;
  };
  exportPage: {
    title: string;
    subtitle: string;
    dateFrom: string;
    dateTo: string;
    statusFilter: string;
    supplierFilter: string;
    downloadCsv: string;
    downloadJson: string;
    previewCount: string;
  };
  settings: {
    title: string;
    subtitle: string;
    companyName: string;
    priceHikePct: string;
    mathToleranceCents: string;
    dateWindowDays: string;
    autoApproveBalanced: string;
    currency: string;
    saveSettings: string;
    reconcileAllBtn: string;
    demoSectionTitle: string;
    demoSectionDesc: string;
    loadDemoBtn: string;
  };
  statuses: Record<DocumentStatus, string>;
  claimStatuses: Record<ClaimStatus, string>;
  alertTypes: Record<AlertType, string>;
}

export const TRANSLATIONS: Record<Locale, Dictionary> = {
  es: {
    nav: {
      dashboard: "Panel",
      upload: "Subir",
      suppliers: "Proveedores",
      claims: "Reclamaciones",
      analytics: "Analítica",
      export: "Exportar",
      settings: "Reglas",
      signOut: "Cerrar sesión",
      lightMode: "Claro",
      darkMode: "Oscuro",
    },
    auth: {
      headline: "Control fiscal de facturas y albaranes sin pérdidas silenciosas",
      subtitle:
        "Extrae líneas y notas manuscritas con IA, cruza facturas recapitulativas al céntimo y reclama desviaciones a proveedores con trazabilidad completa.",
      signInGoogle: "Continuar con Google",
      signingIn: "Iniciando sesión...",
      feature1Title: "Cruce N:M al céntimo",
      feature1Desc: "Detecta faltas, unidades incompatibles, dobles facturaciones y multi-IVA/IRPF.",
      feature2Title: "Catálogo de tarifas",
      feature2Desc: "Compara cada línea contra tu histórico pactado por proveedor y SKU.",
      feature3Title: "Reclamación trazable",
      feature3Desc: "Genera reclamaciones listas para WhatsApp/Email y mide el ahorro recuperado.",
    },
    dashboard: {
      title: "Centro de Control",
      subtitle: "Prioriza facturas con incidencias detectadas y valida tus albaranes recibidos.",
      kpiAlertMoney: "Dinero en alertas",
      kpiRecovered: "Ahorro recuperado",
      kpiPending: "Pendientes de revisar",
      kpiApprovedMonth: "Aprobadas este mes",
      searchPlaceholder: "Buscar por proveedor, NIF o número...",
      filterAll: "Todos",
      filterReview: "Revisar",
      filterDisputed: "En disputa",
      filterApproved: "Aprobados",
      typeAll: "Todos los tipos",
      typeInvoice: "Facturas",
      typeAlbaran: "Albaranes",
      colDocument: "Documento",
      colSupplier: "Proveedor",
      colDate: "Fecha",
      colTotal: "Importe",
      colAlerts: "Alertas",
      colStatus: "Estado",
      colAction: "Acción",
      reviewBtn: "Revisar",
      emptyTitle: "Tu espacio de conciliación está listo",
      emptyDesc:
        "Sube tus primeras facturas o albaranes, o carga un lote demo realista con incidencias reales para probar todo el flujo.",
      loadDemoBtn: "Cargar lote demo realista",
      loadingDemo: "Cargando lote demo...",
      uploadFirstBtn: "Subir primer documento",
    },
    upload: {
      title: "Subida Rápida por Lotes",
      subtitle:
        "Detección instantánea de duplicados SHA-256, compresión automática de fotos y extracción fiscal con Gemini.",
      dropzoneTitle: "Arrastra facturas o albaranes aquí (PDF, JPG, PNG, WebP)",
      dropzoneHint: "Optimización automática de imágenes antes del análisis con IA.",
      selectFiles: "Seleccionar archivos",
      cameraCapture: "Foto con cámara",
      manualEntryBtn: "Registro manual",
      processingQueue: "Cola de procesamiento",
      stageHash: "Calculando SHA-256...",
      stageCompress: "Optimizando archivo...",
      stageExtract: "Extrayendo con IA...",
      stageReconcile: "Cruzando albaranes y tarifas...",
      duplicateDetected: "Archivo duplicado ya registrado",
      openReview: "Abrir revisión",
      manualModalTitle: "Registrar documento manualmente",
      createManualBtn: "Guardar y conciliar",
    },
    review: {
      backToDashboard: "Volver al panel",
      saveChanges: "Guardar cambios",
      approveInvoice: "Aprobar factura",
      reopenInvoice: "Reabrir para edición",
      createClaim: "Abrir reclamación",
      copyClaim: "Copiar reclamación",
      legalTotal: "Total legal cabecera",
      linesSubtotal: "Suma neta líneas",
      linkedAlbaranes: "Albaranes vinculados",
      manageLinks: "Vincular albaranes",
      alertsTitle: "Alertas de conciliación",
      noAlerts: "Sin incidencias abiertas en este documento.",
      resolveAlert: "Marcar resuelta",
      reopenAlert: "Reabrir",
      linesTitle: "Líneas extraídas y diagnóstico",
      addLine: "Añadir línea",
      colSku: "SKU",
      colDesc: "Descripción",
      colQty: "Cant.",
      colUnit: "Ud.",
      colPrice: "Precio ud.",
      colDisc: "Dto. %",
      colLineTotal: "Total línea",
      colRefAlb: "Albarán ref.",
      approvedLockedNote:
        "Factura aprobada y bloqueada fiscalmente. Usa «Reabrir para edición» si necesitas rectificarla.",
      taxBreakdownTitle: "Desglose fiscal (IVA / RE / IRPF)",
      updateCatalogPrompt: "Actualizar catálogo de precios con esta factura al aprobar",
    },
    suppliers: {
      title: "Proveedores y Catálogo de Precios",
      subtitle: "Gestiona tus proveedores y las tarifas pactadas que alimentan el detector de subidas.",
      newSupplier: "Nuevo proveedor",
      addPrice: "Añadir tarifa",
      searchPlaceholder: "Buscar proveedor o NIF...",
      emptyTitle: "Sin proveedores registrados",
      emptyDesc: "Añade tu primer proveedor o sube un documento para crearlo automáticamente.",
      catalogTitle: "Tarifas pactadas e histórico",
      noPrices: "Aún no hay tarifas pactadas para este proveedor.",
      docsCount: "Documentos",
      totalSpend: "Volumen facturado",
      openAlerts: "Alertas abiertas",
    },
    claims: {
      title: "Centro de Reclamaciones",
      subtitle: "Controla disputas abiertas, envíos al proveedor y abonos recuperados.",
      kpiOpen: "Disputas activas",
      kpiClaimed: "Total reclamado",
      kpiRecovered: "Total recuperado",
      kpiRecoveryRate: "Tasa de recuperación",
      emptyTitle: "No hay reclamaciones registradas",
      emptyDesc: "Cuando detectes discrepancias en una factura, pulsa «Abrir reclamación» desde la revisión.",
      updateClaim: "Guardar seguimiento",
      copyMessage: "Copiar texto",
      sendWhatsApp: "WhatsApp",
      sendEmail: "Email",
      closedLocked: "Reclamación cerrada (bloqueo definitivo de auditoría).",
    },
    analytics: {
      title: "Analítica de Ahorro y Desviaciones",
      subtitle: "Visualiza dónde se concentran las incidencias y qué proveedores generan más sobrecostes.",
      alertsByType: "Impacto económico por tipo de alerta",
      supplierRisk: "Incidencias y volumen por proveedor",
      savingsOverview: "Resumen de control financiero",
      noData: "Sube documentos o carga el lote demo para ver analíticas.",
    },
    exportPage: {
      title: "Exportación Contable Segura",
      subtitle: "CSV compatible con Excel español (UTF-8 BOM, separador punto y coma, protección anti-fórmulas).",
      dateFrom: "Desde",
      dateTo: "Hasta",
      statusFilter: "Estado",
      supplierFilter: "Proveedor",
      downloadCsv: "Descargar CSV (Excel ES)",
      downloadJson: "Descargar auditoría JSON",
      previewCount: "documentos listos para exportar",
    },
    settings: {
      title: "Reglas Fiscales y Umbrales",
      subtitle: "Personaliza la sensibilidad del motor de conciliación para adaptarlo a tu negocio.",
      companyName: "Nombre de empresa / negocio",
      priceHikePct: "Umbral de subida de precio (%)",
      mathToleranceCents: "Tolerancia aritmética (céntimos)",
      dateWindowDays: "Ventana de cruce automático (días)",
      autoApproveBalanced: "Auto-aprobar facturas cuadradas sin alertas y con albarán",
      currency: "Moneda principal",
      saveSettings: "Guardar reglas",
      reconcileAllBtn: "Re-evaluar facturas pendientes",
      demoSectionTitle: "Entorno de pruebas",
      demoSectionDesc: "Carga un escenario realista con 2 proveedores, albaranes, facturas y una reclamación abierta.",
      loadDemoBtn: "Cargar lote demo realista",
    },
    statuses: {
      processing: "Procesando",
      needs_review: "Revisar",
      approved: "Aprobado",
      disputed: "En disputa",
    },
    claimStatuses: {
      open: "Abierta",
      sent: "Enviada",
      credit_received: "Abono recibido",
      closed: "Cerrada",
    },
    alertTypes: {
      price_hike: "Subida de precio",
      qty_mismatch: "Cantidad distinta",
      handwritten_issue: "Nota manuscrita",
      missing_albaran: "Sin albarán",
      duplicate_doc: "Duplicado",
      duplicate_doc_modified: "Duplicado modificado",
      math_mismatch: "Descuadre aritmético",
      unmatched_line: "Línea sin albarán",
      unit_mismatch: "Unidad distinta",
      albaran_already_billed: "Albarán ya facturado",
    },
  },
  en: {
    nav: {
      dashboard: "Dashboard",
      upload: "Upload",
      suppliers: "Suppliers",
      claims: "Claims",
      analytics: "Analytics",
      export: "Export",
      settings: "Rules",
      signOut: "Sign out",
      lightMode: "Light",
      darkMode: "Dark",
    },
    auth: {
      headline: "Invoice & delivery-note reconciliation without silent leaks",
      subtitle:
        "Extract line items and handwritten notes with AI, cross-check N:M invoices to the cent, and track supplier dispute recovery.",
      signInGoogle: "Continue with Google",
      signingIn: "Signing in...",
      feature1Title: "Cent-accurate N:M matching",
      feature1Desc: "Catches short deliveries, unit mismatches, double billing, and multi-VAT math.",
      feature2Title: "Agreed price catalog",
      feature2Desc: "Benchmarks every line against supplier SKU history and agreed rates.",
      feature3Title: "Traceable claims",
      feature3Desc: "Generates ready-to-send WhatsApp/Email disputes and measures recovered savings.",
    },
    dashboard: {
      title: "Control Center",
      subtitle: "Prioritize invoices with detected discrepancies and validate delivery notes.",
      kpiAlertMoney: "Amount in alerts",
      kpiRecovered: "Recovered savings",
      kpiPending: "Pending review",
      kpiApprovedMonth: "Approved this month",
      searchPlaceholder: "Search by supplier, tax ID, or doc number...",
      filterAll: "All",
      filterReview: "Needs review",
      filterDisputed: "Disputed",
      filterApproved: "Approved",
      typeAll: "All types",
      typeInvoice: "Invoices",
      typeAlbaran: "Delivery notes",
      colDocument: "Document",
      colSupplier: "Supplier",
      colDate: "Date",
      colTotal: "Total",
      colAlerts: "Alerts",
      colStatus: "Status",
      colAction: "Action",
      reviewBtn: "Review",
      emptyTitle: "Your reconciliation workspace is ready",
      emptyDesc:
        "Upload your first invoices or delivery notes, or load a realistic demo batch with real discrepancies.",
      loadDemoBtn: "Load realistic demo batch",
      loadingDemo: "Loading demo batch...",
      uploadFirstBtn: "Upload first document",
    },
    upload: {
      title: "Fast Batch Upload",
      subtitle:
        "Instant SHA-256 duplicate detection, smart image compression, and Gemini fiscal extraction.",
      dropzoneTitle: "Drop invoices or delivery notes here (PDF, JPG, PNG, WebP)",
      dropzoneHint: "Images are automatically compressed before AI extraction.",
      selectFiles: "Choose files",
      cameraCapture: "Camera photo",
      manualEntryBtn: "Manual entry",
      processingQueue: "Processing queue",
      stageHash: "Hashing SHA-256...",
      stageCompress: "Optimizing file...",
      stageExtract: "Extracting with AI...",
      stageReconcile: "Matching delivery notes & prices...",
      duplicateDetected: "Duplicate file already exists",
      openReview: "Open review",
      manualModalTitle: "Register document manually",
      createManualBtn: "Save and reconcile",
    },
    review: {
      backToDashboard: "Back to dashboard",
      saveChanges: "Save changes",
      approveInvoice: "Approve invoice",
      reopenInvoice: "Reopen for editing",
      createClaim: "Open claim",
      copyClaim: "Copy claim",
      legalTotal: "Legal header total",
      linesSubtotal: "Lines net sum",
      linkedAlbaranes: "Linked delivery notes",
      manageLinks: "Link delivery notes",
      alertsTitle: "Reconciliation alerts",
      noAlerts: "No open discrepancies on this document.",
      resolveAlert: "Mark resolved",
      reopenAlert: "Reopen",
      linesTitle: "Extracted lines & diagnostics",
      addLine: "Add line",
      colSku: "SKU",
      colDesc: "Description",
      colQty: "Qty",
      colUnit: "Unit",
      colPrice: "Unit price",
      colDisc: "Disc %",
      colLineTotal: "Line total",
      colRefAlb: "Ref. note",
      approvedLockedNote:
        "Invoice is approved and fiscally locked. Use «Reopen for editing» if a correction is required.",
      taxBreakdownTitle: "Tax breakdown (VAT / Surcharge / Withholding)",
      updateCatalogPrompt: "Update supplier price catalog upon approval",
    },
    suppliers: {
      title: "Suppliers & Price Catalog",
      subtitle: "Manage suppliers and agreed unit rates powering automatic price-hike detection.",
      newSupplier: "New supplier",
      addPrice: "Add rate",
      searchPlaceholder: "Search supplier or tax ID...",
      emptyTitle: "No suppliers yet",
      emptyDesc: "Add your first supplier or upload a document to create one automatically.",
      catalogTitle: "Agreed rates & history",
      noPrices: "No agreed rates recorded for this supplier yet.",
      docsCount: "Documents",
      totalSpend: "Invoiced spend",
      openAlerts: "Open alerts",
    },
    claims: {
      title: "Claims Center",
      subtitle: "Track open supplier disputes, messages sent, and recovered credit notes.",
      kpiOpen: "Active disputes",
      kpiClaimed: "Total claimed",
      kpiRecovered: "Total recovered",
      kpiRecoveryRate: "Recovery rate",
      emptyTitle: "No claims recorded",
      emptyDesc: "When discrepancies appear on an invoice, click «Open claim» from the review screen.",
      updateClaim: "Save update",
      copyMessage: "Copy text",
      sendWhatsApp: "WhatsApp",
      sendEmail: "Email",
      closedLocked: "Claim closed (final audit lock).",
    },
    analytics: {
      title: "Savings & Deviations Analytics",
      subtitle: "Identify top discrepancy categories and suppliers driving overbilling.",
      alertsByType: "Financial impact by alert type",
      supplierRisk: "Alerts and spend by supplier",
      savingsOverview: "Financial control summary",
      noData: "Upload documents or load the demo batch to inspect analytics.",
    },
    exportPage: {
      title: "Secure Accounting Export",
      subtitle: "Excel-ready CSV (UTF-8 BOM, semicolon delimiter, CSV formula-injection protection).",
      dateFrom: "From",
      dateTo: "To",
      statusFilter: "Status",
      supplierFilter: "Supplier",
      downloadCsv: "Download CSV",
      downloadJson: "Download JSON audit",
      previewCount: "documents ready to export",
    },
    settings: {
      title: "Fiscal Rules & Thresholds",
      subtitle: "Customize reconciliation engine sensitivity to match your procurement policies.",
      companyName: "Company / business name",
      priceHikePct: "Price-hike alert threshold (%)",
      mathToleranceCents: "Arithmetic tolerance (cents)",
      dateWindowDays: "Auto-matching date window (days)",
      autoApproveBalanced: "Auto-approve balanced invoices with linked delivery notes",
      currency: "Primary currency",
      saveSettings: "Save rules",
      reconcileAllBtn: "Re-evaluate pending invoices",
      demoSectionTitle: "Testing workspace",
      demoSectionDesc: "Load a realistic scenario with 2 suppliers, delivery notes, invoices, and an active claim.",
      loadDemoBtn: "Load realistic demo batch",
    },
    statuses: {
      processing: "Processing",
      needs_review: "Needs review",
      approved: "Approved",
      disputed: "Disputed",
    },
    claimStatuses: {
      open: "Open",
      sent: "Sent",
      credit_received: "Credit received",
      closed: "Closed",
    },
    alertTypes: {
      price_hike: "Price hike",
      qty_mismatch: "Qty mismatch",
      handwritten_issue: "Handwritten note",
      missing_albaran: "Missing delivery note",
      duplicate_doc: "Duplicate",
      duplicate_doc_modified: "Modified duplicate",
      math_mismatch: "Math mismatch",
      unmatched_line: "Unmatched line",
      unit_mismatch: "Unit mismatch",
      albaran_already_billed: "Already billed note",
    },
  },
};
