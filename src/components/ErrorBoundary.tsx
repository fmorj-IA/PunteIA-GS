import * as React from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || "Se ha producido un error inesperado en la aplicación.",
    };
  }

  componentDidCatch(error: Error) {
    console.error("PunteIA ErrorBoundary caught:", error);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    let parsedSummary = this.state.message;
    try {
      const parsed = JSON.parse(this.state.message);
      if (parsed?.error) {
        parsedSummary = `${parsed.error}${parsed.path ? ` (${parsed.operationType}: ${parsed.path})` : ""}`;
      }
    } catch {
      // Plain error text
    }

    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6 dark:bg-[#0B1120]">
        <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-8 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex items-center gap-3 text-red-600 dark:text-red-400">
            <AlertTriangle className="h-5 w-5 shrink-0" />
            <h1 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              No se pudo completar la operación
            </h1>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {parsedSummary}
          </p>
          <div className="mt-6 flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: "" });
                window.location.reload();
              }}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-emerald-700 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-4 w-4" />
              Recargar aplicación
            </button>
          </div>
        </div>
      </div>
    );
  }
}
