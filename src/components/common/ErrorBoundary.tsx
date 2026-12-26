import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, errorMessage: error?.message || 'An unexpected error occurred.' };
  }

  componentDidCatch(error: Error): void {
    console.error('QuizBond error boundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="qb-stage-bg flex min-h-screen items-center justify-center p-6">
          <div className="qb-card max-w-md rounded-2xl p-6 text-center">
            <AlertTriangle className="mx-auto mb-3 h-10 w-10 text-amber-300" />
            <h1 className="text-xl font-bold text-white">Something went wrong</h1>
            <p className="mt-2 text-sm text-slate-300">{this.state.errorMessage}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="qb-btn-gold mt-5 inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold"
            >
              <RotateCcw className="h-4 w-4" />
              Reload QuizBond
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
