import * as React from "react";
import {
  BarChart3,
  Building2,
  Download,
  FileWarning,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  SlidersHorizontal,
  Sun,
  Upload,
  X,
} from "lucide-react";
import type { AppView } from "../types/domain";
import { useWorkspace } from "../context/WorkspaceContext";

interface AppShellProps {
  activeView: AppView;
  breadcrumbTail?: string;
  onNavigate: (view: AppView) => void;
  children: React.ReactNode;
}

export function AppShell({
  activeView,
  breadcrumbTail,
  onNavigate,
  children,
}: AppShellProps) {
  const { user, t, locale, setLocale, theme, setTheme, signOutUser, documents, claims } =
    useWorkspace();
  const [mobileOpen, setMobileOpen] = React.useState(false);

  const pendingReviewCount = documents.filter(
    (d) => d.status === "needs_review" || d.status === "disputed"
  ).length;
  const openClaimsCount = claims.filter((c) => c.status !== "closed").length;

  const navItems: Array<{
    id: AppView;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
  }> = [
    { id: "dashboard", label: t.nav.dashboard, icon: LayoutDashboard, count: pendingReviewCount || undefined },
    { id: "upload", label: t.nav.upload, icon: Upload },
    { id: "suppliers", label: t.nav.suppliers, icon: Building2 },
    { id: "claims", label: t.nav.claims, icon: FileWarning, count: openClaimsCount || undefined },
    { id: "analytics", label: t.nav.analytics, icon: BarChart3 },
    { id: "export", label: t.nav.export, icon: Download },
    { id: "settings", label: t.nav.settings, icon: SlidersHorizontal },
  ];

  const currentSectionLabel =
    activeView === "review"
      ? t.nav.dashboard
      : navItems.find((item) => item.id === activeView)?.label ?? t.nav.dashboard;

  function selectView(view: AppView) {
    onNavigate(view);
    setMobileOpen(false);
  }

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5 dark:border-slate-800">
          <button
            type="button"
            onClick={() => selectView("dashboard")}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 dark:text-white"
          >
            PunteIA
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Cerrar menú"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="space-y-1 p-3">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive =
              activeView === item.id ||
              (activeView === "review" && item.id === "dashboard");
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectView(item.id)}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100"
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.count !== undefined && (
                  <span className="font-mono text-xs font-medium text-slate-500 tabular-nums dark:text-slate-400">
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="space-y-3 border-t border-slate-200 p-4 dark:border-slate-800">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setLocale("es")}
              className={`rounded-md px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                locale === "es"
                  ? "bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white"
                  : "text-slate-600 dark:text-slate-400"
              }`}
            >
              ES
            </button>
            <button
              type="button"
              onClick={() => setLocale("en")}
              className={`rounded-md px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                locale === "en"
                  ? "bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white"
                  : "text-slate-600 dark:text-slate-400"
              }`}
            >
              EN
            </button>
          </div>
          <button
            type="button"
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            aria-label={theme === "dark" ? t.nav.lightMode : t.nav.darkMode}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            {theme === "dark" ? (
              <>
                <Sun className="h-3.5 w-3.5" />
                <span>{t.nav.lightMode}</span>
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5" />
                <span>{t.nav.darkMode}</span>
              </>
            )}
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
              {user?.displayName || "Usuario"}
            </p>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
              {user?.email}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void signOutUser()}
            title={t.nav.signOut}
            aria-label={t.nav.signOut}
            className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white shrink-0"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900 dark:bg-[#0B1120] dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden w-60 shrink-0 border-r border-slate-200 bg-white lg:block dark:border-slate-800 dark:bg-[#111827]">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-64 bg-white dark:bg-[#111827]">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-6 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-xs lg:px-8 dark:border-slate-800 dark:bg-[#111827]/95">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Abrir navegación"
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Menu className="h-5 w-5" />
            </button>
            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-sm">
              <button
                type="button"
                onClick={() => onNavigate("dashboard")}
                className="text-slate-500 transition-colors hover:text-slate-900 whitespace-nowrap dark:text-slate-400 dark:hover:text-white"
              >
                PunteIA
              </button>
              <span className="text-slate-300 dark:text-slate-600">/</span>
              <span className="truncate font-medium text-slate-900 dark:text-white">
                {breadcrumbTail || currentSectionLabel}
              </span>
            </nav>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {activeView !== "upload" && (
              <button
                type="button"
                onClick={() => onNavigate("upload")}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 whitespace-nowrap shrink-0"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>{t.nav.upload}</span>
              </button>
            )}
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
