import React, { useEffect, useRef } from 'react';
import { Radio, Pause, Play, AlertTriangle, CheckCircle2, Activity } from 'lucide-react';
import { StreamLogEntry, StreamStatus } from '../../types/dataset';

interface ContinuousIngestionPanelProps {
  streamStatus: StreamStatus | null;
  logs: StreamLogEntry[];
  onPause?: () => void;
  onResume?: () => void;
  isAgentRunning?: boolean;
}

export const ContinuousIngestionPanel: React.FC<ContinuousIngestionPanelProps> = ({
  streamStatus,
  logs,
  onPause,
  onResume,
  isAgentRunning = false,
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current && streamStatus?.state === 'STREAMING') {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [logs.length, streamStatus?.state]);

  if (!streamStatus || (streamStatus.state === 'IDLE' && logs.length === 0)) {
    return null;
  }

  const total = streamStatus.total_events || logs.length;
  const ingested = streamStatus.ingested_count || logs.length;
  const progress = total > 0 ? Math.min(100, Math.round((ingested / total) * 100)) : 0;
  const isStreaming = streamStatus.state === 'STREAMING';
  const isPaused = streamStatus.state === 'PAUSED';
  const isCompleted = streamStatus.state === 'COMPLETED';

  return (
    <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl overflow-hidden mb-5">
      {/* Header & Progress */}
      <div className="px-4 py-3 bg-zinc-950/80 border-b border-zinc-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Radio
            className={`w-4 h-4 ${
              isStreaming
                ? 'text-emerald-400 animate-pulse'
                : isPaused
                ? 'text-amber-400'
                : 'text-cyan-400'
            }`}
          />
          <span className="text-xs font-mono uppercase tracking-wider font-semibold text-zinc-200">
            Continuous Telemetry Ingestion
          </span>
          <span
            className={`px-2 py-0.5 rounded text-[10px] font-mono border ${
              isStreaming
                ? 'bg-emerald-950/70 text-emerald-300 border-emerald-800'
                : isPaused
                ? 'bg-amber-950/70 text-amber-300 border-amber-800'
                : isCompleted
                ? 'bg-cyan-950/70 text-cyan-300 border-cyan-800'
                : 'bg-zinc-900 text-zinc-400 border-zinc-700'
            }`}
          >
            {streamStatus.state}
          </span>
          {streamStatus.anomalies_flagged > 0 && (
            <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-rose-950/70 text-rose-300 border border-rose-800/80 flex items-center gap-1">
              <AlertTriangle className="w-3 h-3" />
              {streamStatus.anomalies_flagged} inline anomalies
            </span>
          )}
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 text-xs font-mono text-zinc-400">
            <span>
              {ingested} / {total} logs ({progress}%)
            </span>
            <div className="w-24 h-1.5 bg-zinc-800 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-200 ${
                  isCompleted ? 'bg-cyan-500' : 'bg-emerald-500'
                }`}
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>

          {isStreaming && onPause && (
            <button
              type="button"
              onClick={onPause}
              className="px-2.5 py-1 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs text-zinc-200 flex items-center gap-1"
            >
              <Pause className="w-3 h-3" />
              Pause
            </button>
          )}
          {isPaused && onResume && (
            <button
              type="button"
              onClick={onResume}
              className="px-2.5 py-1 rounded bg-emerald-950 hover:bg-emerald-900 border border-emerald-700 text-xs text-emerald-200 flex items-center gap-1"
            >
              <Play className="w-3 h-3" />
              Resume
            </button>
          )}
        </div>
      </div>

      {/* Live Streamed Log Rows */}
      <div
        ref={scrollRef}
        className="max-h-52 overflow-y-auto divide-y divide-zinc-800/60 bg-zinc-950/40 font-mono text-xs"
      >
        {logs.length === 0 ? (
          <div className="p-4 text-zinc-500 flex items-center gap-2">
            <Activity className="w-4 h-4 animate-spin text-emerald-400" />
            <span>Waiting for first telemetry log event...</span>
          </div>
        ) : (
          logs.map((log) => (
            <div
              key={`${log.evidence_id}-${log.index}`}
              className={`px-4 py-2 flex items-center justify-between gap-3 ${
                log.is_anomalous ? 'bg-rose-950/15' : ''
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="text-zinc-500 w-7 shrink-0">#{log.index}</span>
                <span className="px-1.5 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-zinc-400 text-[10px] shrink-0">
                  {log.source}
                </span>
                <span className="text-zinc-300 shrink-0">
                  {log.host || log.src_ip || 'endpoint'}
                </span>
                {log.src_ip && log.dst_ip && (
                  <span className="text-zinc-500 shrink-0 hidden sm:inline">
                    {log.src_ip} → {log.dst_ip}
                    {log.dst_port ? `:${log.dst_port}` : ''}
                  </span>
                )}
                <span className="text-zinc-300 truncate">{log.description}</span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {log.mitre_technique_id && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-950/70 text-amber-300 border border-amber-800/70 text-[10px]">
                    {log.mitre_technique_id}
                  </span>
                )}
                {log.is_anomalous ? (
                  <span className="px-1.5 py-0.5 rounded bg-rose-950 text-rose-300 border border-rose-800 text-[10px]">
                    ANOMALY
                  </span>
                ) : (
                  <span className="text-zinc-600 text-[10px]">OK</span>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Transition Footer */}
      {isCompleted && (
        <div className="px-4 py-2 bg-zinc-950/70 border-t border-zinc-800/80 flex items-center justify-between text-xs font-mono">
          <span className="text-emerald-400 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5" />
            All {ingested} telemetry logs ingested into investigation evidence ledger.
          </span>
          <span className="text-zinc-400">
            {isAgentRunning
              ? 'Autonomous agents are now analyzing the ingested logs...'
              : 'Ready for / analyzed by specialized agents below.'}
          </span>
        </div>
      )}
    </div>
  );
};
