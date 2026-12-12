import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Button } from './Button';

interface Props {
  children: ReactNode;
  fallbackTitle?: string;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
    errorInfo: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error, errorInfo: null };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error in component tree:', error, errorInfo);
    this.setState({ errorInfo });
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[400px] flex items-center justify-center p-6 w-full">
          <div className="max-w-xl w-full p-6 bg-zinc-900 border border-rose-800/80 rounded-2xl shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-rose-400">
              <div className="p-2 rounded-lg bg-rose-950/80 border border-rose-800">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-zinc-100">
                  {this.props.fallbackTitle || 'Component Render Error'}
                </h3>
                <span className="text-[11px] font-mono text-rose-400">
                  {this.state.error?.name || 'Error'}: {this.state.error?.message || 'Unknown error occurred'}
                </span>
              </div>
            </div>

            {this.state.error?.stack && (
              <pre className="text-[10px] font-mono text-zinc-400 bg-zinc-950 p-3 rounded-lg border border-zinc-850 overflow-x-auto max-h-48 leading-relaxed whitespace-pre-wrap">
                {this.state.error.stack}
              </pre>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-zinc-800">
              <Button
                variant="primary"
                size="sm"
                icon={<RefreshCw className="w-3.5 h-3.5" />}
                onClick={this.handleReset}
              >
                Reload Workspace
              </Button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
