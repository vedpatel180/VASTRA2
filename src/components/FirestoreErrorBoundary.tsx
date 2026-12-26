import { Component, type ErrorInfo, type ReactNode } from 'react';
import { isChunkLoadError } from '../lib/lazyWithRetry';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  isChunkError: boolean;
  message: string;
}

export class FirestoreErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, isChunkError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    if (isChunkLoadError(error)) {
      return {
        hasError: true,
        isChunkError: true,
        message: 'A new version of VASTRA is available or a page module failed to download. Reload to continue.',
      };
    }
    let friendly = 'Something went wrong while loading this section.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string; operationType?: string };
      if (parsed.error && parsed.operationType) {
        friendly = 'Database permission or connection issue. Please try signing in again.';
      }
    } catch {
      if (error.message) friendly = error.message;
    }
    return { hasError: true, isChunkError: false, message: friendly };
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
            onClick={() => {
              if (this.state.isChunkError) {
                window.location.reload();
                return;
              }
              this.setState({ hasError: false, isChunkError: false, message: '' });
            }}
            className="mt-4 border border-[#F2B8B8]/40 px-4 py-2 text-[11px] text-[#F5F2EC] hover:border-[#F5F2EC]"
          >
            {this.state.isChunkError ? 'Reload page' : 'Try again'}
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
