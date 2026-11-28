import React from 'react';
import { RefreshCw, ShieldAlert } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

/**
 * Top-level React error boundary preventing full-screen blank crashes on unexpected render errors.
 */
export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[AirWise ErrorBoundary]', error, info.componentStack);
  }

  private handleReload = () => {
    window.location.reload();
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <main className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div
            role="alert"
            className="max-w-md w-full rounded-xl border border-slate-200 bg-white p-6 text-center shadow-xs"
          >
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-red-50 text-red-700">
              <ShieldAlert className="h-5 w-5" aria-hidden="true" />
            </div>
            <h1 className="mt-4 font-display text-lg font-semibold text-slate-900">
              Something interrupted the air quality dashboard
            </h1>
            <p className="mt-1.5 text-sm text-slate-600">
              Your city telemetry and household settings can be restored with a quick page refresh.
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Reload Dashboard</span>
            </button>
          </div>
        </main>
      );
    }

    return this.props.children;
  }
}
