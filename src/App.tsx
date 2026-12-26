import * as React from "react";
import { Loader2 } from "lucide-react";
import type { AppView } from "./types/domain";
import { WorkspaceProvider, useWorkspace } from "./context/WorkspaceContext";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { AuthGate } from "./components/AuthGate";
import { AppShell } from "./components/AppShell";
import { DashboardView } from "./components/views/DashboardView";
import { UploadView } from "./components/views/UploadView";
import { ReviewView } from "./components/views/ReviewView";
import { SuppliersView } from "./components/views/SuppliersView";
import { ClaimsView } from "./components/views/ClaimsView";
import { AnalyticsView } from "./components/views/AnalyticsView";
import { ExportView } from "./components/views/ExportView";
import { SettingsView } from "./components/views/SettingsView";

function PunteIAWorkspace() {
  const { user, authReady, documents } = useWorkspace();
  const [activeView, setActiveView] = React.useState<AppView>("dashboard");
  const [selectedDocId, setSelectedDocId] = React.useState<string | null>(null);

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-[#0B1120]">
        <Loader2 className="h-6 w-6 animate-spin text-emerald-600 dark:text-emerald-400" />
      </div>
    );
  }

  if (!user) {
    return <AuthGate />;
  }

  function openReview(docId: string) {
    setSelectedDocId(docId);
    setActiveView("review");
  }

  const activeDoc = selectedDocId
    ? documents.find((d) => d.id === selectedDocId)
    : null;

  return (
    <AppShell
      activeView={activeView}
      breadcrumbTail={
        activeView === "review" && activeDoc
          ? activeDoc.docNumber ?? activeDoc.id
          : undefined
      }
      onNavigate={(view) => setActiveView(view)}
    >
      {activeView === "dashboard" && (
        <DashboardView
          onOpenReview={openReview}
          onGoUpload={() => setActiveView("upload")}
        />
      )}
      {activeView === "upload" && <UploadView onOpenReview={openReview} />}
      {activeView === "review" && selectedDocId && (
        <ReviewView
          docId={selectedDocId}
          onBack={() => setActiveView("dashboard")}
          onOpenClaims={() => setActiveView("claims")}
        />
      )}
      {activeView === "suppliers" && <SuppliersView />}
      {activeView === "claims" && <ClaimsView onOpenReview={openReview} />}
      {activeView === "analytics" && <AnalyticsView />}
      {activeView === "export" && <ExportView />}
      {activeView === "settings" && <SettingsView />}
    </AppShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <WorkspaceProvider>
        <PunteIAWorkspace />
      </WorkspaceProvider>
    </ErrorBoundary>
  );
}
