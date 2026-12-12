import React from 'react';
import {
  Search,
  Zap,
  Network,
  ShieldCheck,
  FileCheck2,
  Cpu,
  Sparkles,
} from 'lucide-react';
import { OrchestrationStep } from '../../types/workspace';

interface AgentFleetVisualizationProps {
  activeWorker: string | null;
  isRunningAutonomous: boolean;
  activeCycleNumber?: number;
  orchestrationHistory: OrchestrationStep[];
  utilityScores?: Record<string, number> | null;
  onSelectAgentFilter?: (workerType: string | null) => void;
  selectedAgentFilter?: string | null;
}

interface WorkerDef {
  type: string;
  name: string;
  role: string;
  icon: React.ComponentType<{ className?: string }>;
  accentColor: string;
  badgeBg: string;
  borderActive: string;
}

const WORKER_DEFS: WorkerDef[] = [
  {
    type: 'investigation',
    name: 'Investigation Agent',
    role: 'Hypothesis & Root-Cause Forensic Analysis',
    icon: Search,
    accentColor: 'text-sky-400',
    badgeBg: 'bg-sky-500/10 text-sky-400 border-sky-500/30',
    borderActive: 'border-sky-500 shadow-sky-950/50 shadow-lg ring-1 ring-sky-500/50',
  },
  {
    type: 'detection',
    name: 'Detection Agent',
    role: 'Telemetry Heuristics & ATT&CK Indicator Triage',
    icon: Zap,
    accentColor: 'text-amber-400',
    badgeBg: 'bg-amber-500/10 text-amber-400 border-amber-500/30',
    borderActive: 'border-amber-500 shadow-amber-950/50 shadow-lg ring-1 ring-amber-500/50',
  },
  {
    type: 'correlation',
    name: 'Correlation Agent',
    role: 'Multi-Sensor Entity Graph & Attack Progression',
    icon: Network,
    accentColor: 'text-violet-400',
    badgeBg: 'bg-violet-500/10 text-violet-400 border-violet-500/30',
    borderActive: 'border-violet-500 shadow-violet-950/50 shadow-lg ring-1 ring-violet-500/50',
  },
  {
    type: 'response',
    name: 'Response Agent',
    role: 'Containment Action & Blast Radius Evaluation',
    icon: ShieldCheck,
    accentColor: 'text-emerald-400',
    badgeBg: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
    borderActive: 'border-emerald-500 shadow-emerald-950/50 shadow-lg ring-1 ring-emerald-500/50',
  },
  {
    type: 'reporting',
    name: 'Reporting Agent',
    role: 'Executive Summary & Forensic Dossier Synthesis',
    icon: FileCheck2,
    accentColor: 'text-indigo-400',
    badgeBg: 'bg-indigo-500/10 text-indigo-400 border-indigo-500/30',
    borderActive: 'border-indigo-500 shadow-indigo-950/50 shadow-lg ring-1 ring-indigo-500/50',
  },
];

export const AgentFleetVisualization: React.FC<AgentFleetVisualizationProps> = ({
  activeWorker,
  isRunningAutonomous,
  activeCycleNumber,
  orchestrationHistory,
  utilityScores,
  onSelectAgentFilter,
  selectedAgentFilter,
}) => {
  // Aggregate stats per worker from history
  const workerStats = React.useMemo(() => {
    const stats: Record<string, {
      cycles: number[];
      evidenceCount: number;
      confidenceDelta: number;
      lastObservation: string | null;
    }> = {};

    WORKER_DEFS.forEach((w) => {
      stats[w.type] = {
        cycles: [],
        evidenceCount: 0,
        confidenceDelta: 0,
        lastObservation: null,
      };
    });

    const history = orchestrationHistory || [];
    history.forEach((step) => {
      const wKey = step.selected_worker?.toLowerCase() || '';
      if (stats[wKey]) {
        stats[wKey].cycles.push(step.cycle);
        stats[wKey].evidenceCount += step.evidence_count_gained || 0;
        stats[wKey].confidenceDelta += step.confidence_delta || 0;
        if (step.observation) {
          stats[wKey].lastObservation = step.observation;
        }
      }
    });

    return stats;
  }, [orchestrationHistory]);

  const normalizedActiveWorker = activeWorker?.toLowerCase() || null;

  return (
    <div className="bg-zinc-950/90 border border-zinc-800/90 rounded-2xl p-4 shadow-xl mb-5 backdrop-blur-sm">
      {/* Topology Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/80 pb-3 mb-3.5">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-lg bg-blue-950/80 border border-blue-600/40 text-blue-400">
            <Cpu className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-100">
                AI Agent Fleet & Dynamic Orchestration Topology
              </span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-zinc-800 border border-zinc-700 text-zinc-400">
                1 Planner · 5 Specialized Workers · Dynamic Goal Seeking
              </span>
            </div>
            <p className="text-[11px] text-zinc-400 mt-0.5">
              Autonomous Planner continuously evaluates state gaps, scores utility, and dispatches to specialized workers.
            </p>
          </div>
        </div>

        {/* Live Swarm Status Indicator */}
        <div className="flex items-center gap-2">
          {isRunningAutonomous ? (
            <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-blue-950/80 border border-blue-500/50 text-blue-300 text-xs font-mono">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-blue-500" />
              </span>
              <span>
                DISPATCHING CYCLE {activeCycleNumber || 'LIVE'}
              </span>
            </div>
          ) : orchestrationHistory.length > 0 ? (
            <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-950/40 border border-emerald-600/40 text-emerald-300 text-xs font-mono">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{orchestrationHistory.length} CYCLES EXECUTED</span>
            </div>
          ) : (
            <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-zinc-900 border border-zinc-800 text-zinc-400 text-xs font-mono">
              <span>FLEET STANDBY</span>
            </div>
          )}

          {selectedAgentFilter && (
            <button
              type="button"
              onClick={() => onSelectAgentFilter?.(null)}
              className="text-[10px] font-mono text-zinc-400 hover:text-zinc-200 underline ml-2"
            >
              Clear Filter
            </button>
          )}
        </div>
      </div>

      {/* 5 Worker Agent Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
        {WORKER_DEFS.map((worker) => {
          const stats = workerStats[worker.type] || {
            cycles: [],
            evidenceCount: 0,
            confidenceDelta: 0,
            lastObservation: null,
          };
          const isActive = normalizedActiveWorker === worker.type;
          const isSelected = selectedAgentFilter === worker.type;
          const hasExecuted = stats.cycles.length > 0;
          const utility = utilityScores?.[worker.type];
          const IconComponent = worker.icon;

          return (
            <div
              key={worker.type}
              onClick={() => onSelectAgentFilter?.(isSelected ? null : worker.type)}
              className={`p-3 rounded-xl border transition-all duration-200 cursor-pointer select-none relative flex flex-col justify-between ${
                isActive
                  ? `${worker.borderActive} bg-zinc-900/90`
                  : isSelected
                  ? 'border-blue-500 bg-blue-950/20 shadow-md ring-1 ring-blue-500/40'
                  : hasExecuted
                  ? 'bg-zinc-900/60 border-zinc-800/90 hover:border-zinc-700 hover:bg-zinc-900'
                  : 'bg-zinc-950/50 border-zinc-850/60 opacity-75 hover:opacity-100 hover:border-zinc-800'
              }`}
            >
              {/* Card Top: Icon & Live Status Badge */}
              <div>
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div className={`p-2 rounded-lg bg-zinc-900 border border-zinc-800 ${worker.accentColor}`}>
                    <IconComponent className="w-4 h-4" />
                  </div>

                  {isActive ? (
                    <span className="flex items-center gap-1 text-[9px] font-mono px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/50 animate-pulse font-bold">
                      <span className="w-1.5 h-1.5 rounded-full bg-blue-400" />
                      ACTIVE
                    </span>
                  ) : hasExecuted ? (
                    <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300 border border-zinc-700">
                      {stats.cycles.length}x RUN
                    </span>
                  ) : (
                    <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-zinc-900 text-zinc-500 border border-zinc-850">
                      STANDBY
                    </span>
                  )}
                </div>

                {/* Agent Title & Role Description */}
                <h4 className="text-xs font-bold text-zinc-100 leading-tight">
                  {worker.name}
                </h4>
                <p className="text-[10px] text-zinc-400 mt-1 line-clamp-2 leading-relaxed">
                  {worker.role}
                </p>
              </div>

              {/* Card Bottom: Metrics & Planner Utility Score */}
              <div className="pt-2.5 mt-2.5 border-t border-zinc-800/70 space-y-1.5">
                {/* Findings & Confidence Delta */}
                {hasExecuted ? (
                  <div className="flex items-center justify-between text-[10px] font-mono">
                    <span className="text-zinc-400">Yield:</span>
                    <span className="text-emerald-400 font-semibold">
                      +{stats.evidenceCount} finding{stats.evidenceCount !== 1 ? 's' : ''}
                    </span>
                  </div>
                ) : null}

                {/* Planner Utility Score Bar */}
                {typeof utility === 'number' && (
                  <div>
                    <div className="flex items-center justify-between text-[9px] font-mono text-zinc-400 mb-0.5">
                      <span>Utility:</span>
                      <span className="text-zinc-200">{(utility * 100).toFixed(0)}%</span>
                    </div>
                    <div className="w-full bg-zinc-800 h-1 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          utility > 0.6 ? 'bg-blue-400' : utility > 0.3 ? 'bg-amber-400' : 'bg-zinc-600'
                        }`}
                        style={{ width: `${Math.min(100, Math.round(utility * 100))}%` }}
                      />
                    </div>
                  </div>
                )}

                {/* Cycles Run Indicator */}
                {stats.cycles.length > 0 && (
                  <div className="text-[9px] font-mono text-zinc-500 truncate">
                    Cycles: {stats.cycles.join(', ')}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
