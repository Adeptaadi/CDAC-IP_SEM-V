import React from 'react';
import { Terminal } from 'lucide-react';

interface GlobalStatusBarProps {
  isBackendHealthy: boolean;
  activeInvestigationTitle?: string | null;
  activeCycle?: number | null;
}

export const GlobalStatusBar: React.FC<GlobalStatusBarProps> = ({
  isBackendHealthy,
  activeInvestigationTitle,
  activeCycle,
}) => {
  return (
    <footer className="h-6 bg-zinc-950 border-t border-zinc-800/80 px-3 flex items-center justify-between text-[11px] font-mono text-zinc-500 select-none shrink-0 z-30">
      <div className="flex items-center gap-3">
        {/* Backend status pill */}
        <div className="flex items-center gap-1.5">
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              isBackendHealthy ? 'bg-emerald-500' : 'bg-rose-500'
            }`}
          />
          <span className={isBackendHealthy ? 'text-zinc-400' : 'text-rose-400'}>
            {isBackendHealthy ? 'api: connected' : 'api: disconnected'}
          </span>
        </div>

        <span className="text-zinc-800">/</span>

        {/* System ID */}
        <span className="text-zinc-500">sentinel v1.0</span>
      </div>

      <div className="flex items-center gap-3">
        {activeInvestigationTitle && (
          <div className="flex items-center gap-1.5 text-zinc-400 truncate max-w-sm">
            <span className="truncate">{activeInvestigationTitle}</span>
            {activeCycle !== undefined && activeCycle !== null && (
              <span className="text-zinc-600">· cycle {activeCycle}</span>
            )}
          </div>
        )}

        <span className="text-zinc-800">/</span>

        <div className="flex items-center gap-1 text-zinc-500">
          <Terminal className="w-3 h-3 text-zinc-600" />
          <span>8000</span>
        </div>
      </div>
    </footer>
  );
};
