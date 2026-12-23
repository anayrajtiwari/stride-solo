import { Component, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || 'Unexpected error' };
  }

  componentDidCatch(): void {
    // Error captured cleanly by UI state
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="h-full w-full flex flex-col items-center justify-center bg-[#08090b] text-[#f4f4f2] p-6 text-center">
          <h1 className="font-display text-2xl font-semibold tracking-tight">Something went wrong</h1>
          <p className="text-sm text-[#8b919d] mt-2 max-w-sm">{this.state.message}</p>
          <button
            onClick={() => window.location.reload()}
            className="mt-6 h-10 px-5 rounded-full bg-[#f4f4f2] text-[#08090b] text-sm font-medium hover:opacity-90 transition-opacity"
          >
            Reload Stride
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
