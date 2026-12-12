import React, { useState, useMemo } from 'react';
import {
  Brain,
  Zap,
  Network,
  Search,
  ShieldCheck,
  FileCheck2,
  Filter,
} from 'lucide-react';
import { OrchestrationStep } from '../../types/workspace';

interface AgentOrchestrationGraphProps {
  orchestrationHistory: OrchestrationStep[];
  decisions?: any[];
  activeWorker: string | null;
  isRunningAutonomous: boolean;
  activeCycleNumber?: number;
  threatConfidence?: number;
  utilityScores?: Record<string, number> | null;
  onSelectAgentFilter?: (workerType: string | null) => void;
  selectedAgentFilter?: string | null;
}

interface WorkerDef {
  type: string;
  name: string;
  shortName: string;
  defaultCapability: string;
  icon: React.ComponentType<{ className?: string }>;
}

const WORKER_DEFS: WorkerDef[] = [
  {
    type: 'detection',
    name: 'Detection',
    shortName: 'Detection',
    defaultCapability: 'extract_features',
    icon: Zap,
  },
  {
    type: 'correlation',
    name: 'Correlation',
    shortName: 'Correlation',
    defaultCapability: 'correlate_entities',
    icon: Network,
  },
  {
    type: 'investigation',
    name: 'Investigation',
    shortName: 'Investigation',
    defaultCapability: 'query_rag',
    icon: Search,
  },
  {
    type: 'response',
    name: 'Response',
    shortName: 'Response',
    defaultCapability: 'isolate_host',
    icon: ShieldCheck,
  },
  {
    type: 'reporting',
    name: 'Reporting',
    shortName: 'Reporting',
    defaultCapability: 'generate_synthesis',
    icon: FileCheck2,
  },
];

export const AgentOrchestrationGraph: React.FC<AgentOrchestrationGraphProps> = ({
  orchestrationHistory = [],
  decisions: _decisions = [],
  activeWorker,
  isRunningAutonomous,
  activeCycleNumber,
  threatConfidence = 0.15,
  onSelectAgentFilter,
  selectedAgentFilter,
}) => {
  const [selectedCycleNumber, setSelectedCycleNumber] = useState<number | null>(null);

  const currentStepIndex = useMemo(() => {
    if (selectedCycleNumber !== null) {
      const idx = orchestrationHistory.findIndex((s) => s.cycle === selectedCycleNumber);
      if (idx !== -1) return idx;
    }
    return orchestrationHistory.length > 0 ? orchestrationHistory.length - 1 : -1;
  }, [orchestrationHistory, selectedCycleNumber]);

  const activeStep = currentStepIndex >= 0 ? orchestrationHistory[currentStepIndex] : null;

  // Aggregate stats per worker
  const workerCallMap = useMemo(() => {
    const map: Record<
      string,
      {
        calls: OrchestrationStep[];
        latestCapability: string | null;
        totalEvidence: number;
        totalConfidenceDelta: number;
      }
    > = {};

    WORKER_DEFS.forEach((w) => {
      map[w.type] = {
        calls: [],
        latestCapability: null,
        totalEvidence: 0,
        totalConfidenceDelta: 0,
      };
    });

    orchestrationHistory.forEach((step) => {
      const w = step.selected_worker?.toLowerCase() || '';
      if (map[w]) {
        map[w].calls.push(step);
        map[w].latestCapability = step.selected_capability || map[w].latestCapability;
        map[w].totalEvidence += step.evidence_count_gained || 0;
        map[w].totalConfidenceDelta += step.confidence_delta || 0;
      }
    });

    return map;
  }, [orchestrationHistory]);

  const activeWorkerNorm = activeWorker?.toLowerCase() || null;

  return (
    <div className="bg-zinc-900/60 border border-zinc-800 rounded-lg p-4 mb-5">
      {/* 1. Header Bar: Minimal title & controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/80 pb-3 mb-3">
        <div className="flex items-center gap-2">
          <Brain className="w-4 h-4 text-zinc-400" />
          <h2 className="text-xs font-semibold text-zinc-200">
            Agent Orchestration
          </h2>
          <span className="text-zinc-600">/</span>
          <span className="text-[11px] font-mono text-zinc-400">
            {orchestrationHistory.length} dispatched cycles
          </span>
          {selectedAgentFilter && (
            <button
              type="button"
              onClick={() => onSelectAgentFilter?.(null)}
              className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300 hover:text-white flex items-center gap-1 ml-2"
            >
              <Filter className="w-2.5 h-2.5" />
              Clear filter
            </button>
          )}
        </div>

        {/* Status / Active State */}
        <div className="flex items-center gap-3 text-xs font-mono text-zinc-400">
          {isRunningAutonomous && (
            <div className="flex items-center gap-1.5 text-blue-400">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
              <span>Running cycle {activeCycleNumber || '...'}</span>
            </div>
          )}
          <span className="text-zinc-500">
            Confidence: <span className="text-zinc-200 font-medium">{Math.round(threatConfidence * 100)}%</span>
          </span>
        </div>
      </div>

      {/* 2. Worker Capability Pipeline Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
        {WORKER_DEFS.map((worker) => {
          const data = workerCallMap[worker.type] || {
            calls: [],
            latestCapability: null,
            totalEvidence: 0,
            totalConfidenceDelta: 0,
          };
          const isDispatchedInActiveCycle =
            activeStep?.selected_worker?.toLowerCase() === worker.type;
          const isCurrentlyRunning = activeWorkerNorm === worker.type;
          const isSelected = selectedAgentFilter === worker.type;
          const hasBeenCalled = data.calls.length > 0;
          const IconComp = worker.icon;

          const capabilityClean = (
            (isDispatchedInActiveCycle
              ? activeStep?.selected_capability
              : data.latestCapability || worker.defaultCapability) || ''
          ).split('.').pop();

          return (
            <div
              key={worker.type}
              onClick={() => {
                onSelectAgentFilter?.(isSelected ? null : worker.type);
                if (data.calls.length > 0) {
                  setSelectedCycleNumber(data.calls[data.calls.length - 1].cycle);
                }
              }}
              className={`p-3 rounded-md border text-left cursor-pointer transition-colors select-none flex flex-col justify-between ${
                isDispatchedInActiveCycle || isSelected
                  ? 'bg-zinc-850 border-zinc-600 text-zinc-100'
                  : isCurrentlyRunning
                  ? 'bg-zinc-850 border-blue-500/80 text-zinc-100'
                  : hasBeenCalled
                  ? 'bg-zinc-900/90 border-zinc-800 text-zinc-300 hover:border-zinc-700'
                  : 'bg-zinc-950/40 border-zinc-850/60 text-zinc-500 hover:text-zinc-400 hover:border-zinc-800'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-1 mb-2">
                  <div className="flex items-center gap-1.5">
                    <IconComp className="w-3.5 h-3.5 text-zinc-400" />
                    <span className="text-xs font-medium text-zinc-200">
                      {worker.shortName}
                    </span>
                  </div>
                  {hasBeenCalled ? (
                    <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-zinc-800 text-zinc-400">
                      {data.calls.length}x
                    </span>
                  ) : (
                    <span className="text-[10px] font-mono text-zinc-600">idle</span>
                  )}
                </div>

                <div className="text-[11px] font-mono text-zinc-400 truncate">
                  {capabilityClean}
                </div>
              </div>

              <div className="mt-3 pt-2 border-t border-zinc-800/60 flex items-center justify-between text-[10px] font-mono text-zinc-500">
                <span>+{data.totalEvidence} ev</span>
                <span>
                  {data.totalConfidenceDelta >= 0 ? '+' : ''}
                  {(data.totalConfidenceDelta * 100).toFixed(0)}%
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* 3. Cycle Bar (When steps exist) */}
      {orchestrationHistory.length > 0 && (
        <div className="mt-3 pt-2.5 border-t border-zinc-800/60 flex items-center gap-1.5 overflow-x-auto scrollbar-none">
          <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-wider shrink-0 mr-1">
            Cycles:
          </span>
          {orchestrationHistory.map((step) => {
            const isCurrent = activeStep?.cycle === step.cycle;
            return (
              <button
                key={step.cycle}
                type="button"
                onClick={() => setSelectedCycleNumber(step.cycle)}
                className={`px-2 py-0.5 rounded text-[11px] font-mono border transition-colors shrink-0 ${
                  isCurrent
                    ? 'bg-zinc-800 border-zinc-600 text-zinc-100 font-medium'
                    : 'bg-zinc-950 border-zinc-850 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                }`}
              >
                #{step.cycle} {step.selected_worker}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
