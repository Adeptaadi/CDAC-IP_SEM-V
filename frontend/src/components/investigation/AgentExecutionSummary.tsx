import React, { useState } from 'react';
import {
  Bot,
  Cpu,
  Sparkles,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { OrchestrationStep, PlannerDecisionRecord } from '../../types/workspace';

interface AgentExecutionSummaryProps {
  steps: OrchestrationStep[];
  decisions: PlannerDecisionRecord[];
  activeCycleInfo?: {
    cycle: number;
    worker: string;
    status: string;
  } | null;
  isRunningAutonomous?: boolean;
  ingestedCount?: number;
  onInspectStep?: (step: OrchestrationStep) => void;
}

const WORKER_ROLE_LABELS: Record<string, string> = {
  detection: 'Detection Agent (Rules + Flow ML)',
  correlation: 'Correlation Agent (Entity Graph)',
  investigation: 'Investigation Agent (RAG + Qwen 2.5)',
  verification: 'Verification Agent (Evidence Audit)',
  reporting: 'Reporting Agent (Qwen 2.5)',
  response: 'Response Agent (Qwen 2.5 + HITL)',
};

export const AgentExecutionSummary: React.FC<AgentExecutionSummaryProps> = ({
  steps,
  decisions,
  activeCycleInfo,
  isRunningAutonomous = false,
  ingestedCount = 0,
  onInspectStep,
}) => {
  const [expandedOutputs, setExpandedOutputs] = useState<Record<number, boolean>>({});

  const toggleOutputs = (e: React.MouseEvent, cycle: number) => {
    e.stopPropagation();
    setExpandedOutputs((prev) => ({ ...prev, [cycle]: !prev[cycle] }));
  };

  return (
    <div className="bg-zinc-900/40 border border-zinc-800 rounded-xl overflow-hidden mb-5">
      <div className="px-5 py-4 bg-zinc-950/80 border-b border-zinc-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Bot className="w-5 h-5 text-cyan-400" />
          <h2 className="text-sm font-mono uppercase tracking-wider font-semibold text-zinc-100">
            What Agents Performed on Ingested Telemetry
          </h2>
          {ingestedCount > 0 && (
            <span className="text-xs font-mono text-zinc-400">
              ({ingestedCount} logs evaluated)
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 text-sm font-mono text-zinc-300">
          {isRunningAutonomous && activeCycleInfo ? (
            <span className="flex items-center gap-1.5 text-cyan-300">
              <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping" />
              Cycle #{activeCycleInfo.cycle}: {activeCycleInfo.worker.toUpperCase()}
            </span>
          ) : (
            <span>{steps.length} agent cycle(s) executed</span>
          )}
        </div>
      </div>

      <div className="p-5 space-y-4">
        {isRunningAutonomous && activeCycleInfo && (
          <div className="p-3.5 rounded-lg bg-cyan-950/25 border border-cyan-800/60 flex items-center justify-between gap-3 text-sm font-mono">
            <div className="flex items-center gap-2 text-cyan-200">
              <Cpu className="w-4 h-4 text-cyan-400 animate-pulse" />
              <span>
                Running Cycle #{activeCycleInfo.cycle} —{' '}
                <strong>{activeCycleInfo.worker.toUpperCase()}</strong>
              </span>
            </div>
            <span className="text-zinc-400 truncate">{activeCycleInfo.status}</span>
          </div>
        )}

        {steps.length === 0 ? (
          <div className="p-6 text-center border border-dashed border-zinc-800 rounded-lg text-sm text-zinc-400 font-mono">
            {isRunningAutonomous
              ? 'Planner is dispatching the first agent onto the ingested logs...'
              : 'No agent cycles executed yet. Once ingestion completes, agents will process the telemetry here.'}
          </div>
        ) : (
          <div className="space-y-4">
            {steps.map((step, idx) => {
              const workerKey = (step.selected_worker || 'system').toLowerCase();
              const roleLabel = WORKER_ROLE_LABELS[workerKey] || `${workerKey.toUpperCase()} Agent`;
              const decision = decisions.find((d) => d.cycle_number === step.cycle);
              const tokens = step.llm_token_usage ?? decision?.llm_token_usage ?? 0;
              const produced = step.produced_findings || [];
              const confBefore =
                step.confidence_before !== undefined && step.confidence_before !== null
                  ? `${Math.round(step.confidence_before * 100)}%`
                  : '—';
              const confAfter =
                step.confidence_after !== undefined && step.confidence_after !== null
                  ? `${Math.round(step.confidence_after * 100)}%`
                  : '—';
              const factorEntries = Object.entries(
                (decision?.factor_contributions || {}) as Record<string, number>
              ).filter(([, v]) => Math.abs(Number(v)) > 0.0001);
              const selectionScore = decision?.selection_score ?? (step as any).selection_score;
              const briefing = step.briefing;
              const showRaw = Boolean(expandedOutputs[step.cycle]);

              return (
                <div
                  key={`${step.cycle}-${workerKey}-${idx}`}
                  onClick={() => onInspectStep && onInspectStep(step)}
                  className="p-5 rounded-xl bg-zinc-950/60 border border-zinc-800/90 hover:border-zinc-700 transition-colors cursor-pointer space-y-4"
                >
                  {/* Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-800/70">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="px-2.5 py-1 rounded text-xs font-mono font-semibold bg-zinc-900 border border-zinc-700 text-cyan-300">
                        Cycle #{step.cycle}
                      </span>
                      <span className="text-base font-semibold text-zinc-100">{roleLabel}</span>
                      {tokens > 0 && (
                        <span className="px-2 py-0.5 rounded text-xs font-mono bg-emerald-950/70 text-emerald-300 border border-emerald-800/70 flex items-center gap-1">
                          <Sparkles className="w-3.5 h-3.5" />
                          Qwen 2.5 · {tokens} tok
                        </span>
                      )}
                      {step.is_replanning && (
                        <span className="px-2 py-0.5 rounded text-xs font-mono bg-amber-950/70 text-amber-300 border border-amber-800/70">
                          REPLAN
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3 text-sm font-mono text-zinc-400">
                      <span className="flex items-center gap-1.5">
                        {confBefore} <ArrowRight className="w-3.5 h-3.5" />{' '}
                        <strong className="text-cyan-300">{confAfter}</strong>
                      </span>
                      {step.latency_ms !== undefined && step.latency_ms !== null && (
                        <span>{step.latency_ms}ms</span>
                      )}
                      {step.status === 'success' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <AlertCircle className="w-4 h-4 text-amber-400" />
                      )}
                    </div>
                  </div>

                  {/* Stacked Detailed Analyst Briefing (Headerless Professional Layout) */}
                  {briefing ? (
                    <div className="flex flex-col gap-3">
                      <div className="pl-4 pr-4 py-3 rounded-r-lg bg-zinc-900/45 border border-zinc-800/70 border-l-2 border-l-rose-500/70">
                        <p className="text-[15px] sm:text-base text-zinc-100 leading-7">
                          {briefing.what_happened}
                        </p>
                      </div>

                      <div className="pl-4 pr-4 py-3 rounded-r-lg bg-zinc-900/45 border border-zinc-800/70 border-l-2 border-l-cyan-500/70">
                        <p className="text-[15px] sm:text-base text-zinc-100 leading-7">
                          {briefing.what_we_did}
                        </p>
                      </div>

                      <div className="pl-4 pr-4 py-3 rounded-r-lg bg-zinc-900/45 border border-zinc-800/70 border-l-2 border-l-amber-500/70">
                        <p className="text-[15px] sm:text-base text-zinc-100 leading-7">
                          {briefing.metrics_and_result}
                        </p>
                        {factorEntries.length > 0 && (
                          <div className="flex flex-wrap gap-2 pt-2.5 mt-2.5 border-t border-zinc-800/70">
                            {factorEntries.map(([factorKey, factorVal]) => (
                              <span
                                key={factorKey}
                                className="px-2.5 py-1 rounded bg-zinc-950 border border-zinc-800 text-xs font-mono text-zinc-300"
                              >
                                {factorKey}: {Number(factorVal) >= 0 ? `+${Number(factorVal).toFixed(2)}` : Number(factorVal).toFixed(2)}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="pl-4 pr-4 py-3 rounded-r-lg bg-zinc-900/45 border border-zinc-800/70 border-l-2 border-l-emerald-500/70">
                        <p className="text-[15px] sm:text-base text-zinc-100 leading-7">
                          {briefing.next_step}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 rounded-lg bg-zinc-900/50 border border-zinc-800/80 text-[15px] sm:text-base text-zinc-100 leading-7">
                      {decision?.explanation_summary || step.rationale || step.observation}
                      {selectionScore !== undefined && selectionScore !== null && (
                        <span className="ml-2 font-mono text-sm text-zinc-400">
                          (U={Number(selectionScore).toFixed(2)})
                        </span>
                      )}
                    </div>
                  )}

                  {/* Collapsible Raw Technical Output */}
                  {produced.length > 0 && (
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={(e) => toggleOutputs(e, step.cycle)}
                        className="flex items-center gap-2 text-sm font-mono text-zinc-400 hover:text-zinc-100 transition-colors"
                      >
                        {showRaw ? (
                          <ChevronUp className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                        <span>
                          {showRaw
                            ? `Hide Technical Outputs (${produced.length})`
                            : `View Technical Outputs (${produced.length})`}
                        </span>
                      </button>

                      {showRaw && (
                        <ul className="mt-2.5 space-y-2">
                          {produced.map((desc, fIdx) => (
                            <li
                              key={fIdx}
                              className="text-sm font-mono text-zinc-200 bg-zinc-900/70 border border-zinc-800 rounded-lg px-3.5 py-2.5 leading-relaxed whitespace-normal break-words"
                            >
                              {desc}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
