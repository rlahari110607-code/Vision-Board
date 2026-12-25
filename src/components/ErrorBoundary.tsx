import React from 'react';

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    console.error('Uncaught application error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#FAF9F6] dark:bg-[#141215] px-6">
          <div className="max-w-md w-full bg-white dark:bg-[#1F1C22] border border-stone-200 dark:border-stone-800 rounded-xl p-8 text-center">
            <h1 className="text-xl font-semibold text-[#292524] dark:text-[#F5F2EB] mb-2">
              Something went wrong
            </h1>
            <p className="text-sm text-stone-600 dark:text-stone-400 mb-6">
              DREAVIQUE encountered an unexpected display error. Reload the page to continue where you left off.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-lg bg-[#292524] text-white dark:bg-[#A78BFA] dark:text-[#141215] text-sm font-medium hover:opacity-90 transition-opacity"
            >
              Reload page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
