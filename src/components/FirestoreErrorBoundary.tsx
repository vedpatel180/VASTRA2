import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class FirestoreErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    let friendly = 'Something went wrong while loading this section.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string; operationType?: string };
      if (parsed.error && parsed.operationType) {
        friendly = 'Database permission or connection issue. Please try signing in again.';
      }
    } catch {
      if (error.message) friendly = error.message;
    }
    return { hasError: true, message: friendly };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('UI ErrorBoundary caught:', error.message, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="mx-auto my-12 max-w-lg border border-[#E07A7A]/50 bg-[#261818] p-6 text-center text-xs text-[#F2B8B8]">
          <p className="font-medium text-[#F5F2EC]">Unable to display this view</p>
          <p className="mt-2 leading-relaxed">{this.state.message}</p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, message: '' })}
            className="mt-4 border border-[#F2B8B8]/40 px-4 py-2 text-[11px] text-[#F5F2EC] hover:border-[#F5F2EC]"
          >
            Try again
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
