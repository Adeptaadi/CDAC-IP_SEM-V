import React from 'react';
import {
  TrendingUp,
  TrendingDown,
  Clock,
  RotateCcw,
  AlertTriangle,
} from 'lucide-react';
import { OrchestrationStep } from '../../types/workspace';

interface StorylineCycleCardProps {
  step: OrchestrationStep;
  executionCount: number;
  isRevisit: boolean;
  isReplan: boolean;
  replanReason?: string | null;
  isCurrentReplayStep?: boolean;
  onInspect?: () => void;
}

export const StorylineCycleCard: React.FC<StorylineCycleCardProps> = ({
  step,
  executionCount,
  isRevisit,
  isReplan,
  replanReason,
  isCurrentReplayStep = false,
  onInspect,
}) => {
  const workerName = step.selected_worker || 'system';

  const delta = step.confidence_delta;
  const isPositiveDelta = delta !== undefined && delta !== null && delta > 0;
  const isNegativeDelta = delta !== undefined && delta !== null && delta < 0;

  const executionSuffix =
    executionCount === 2
      ? '2nd'
      : executionCount === 3
      ? '3rd'
      : `${executionCount}th`;

  return (
    <div
      onClick={onInspect}
      className={`relative pl-7 transition-colors group ${
        onInspect ? 'cursor-pointer' : ''
      }`}
    >
      {/* Node bullet on the timeline track */}
      <div
        className={`absolute left-2.5 top-3.5 w-2 h-2 rounded-full border z-10 -translate-x-1/2 ${
          isReplan
            ? 'bg-amber-400 border-amber-300'
            : isRevisit
            ? 'bg-zinc-400 border-zinc-300'
            : 'bg-blue-400 border-blue-300'
        }`}
      />

      {/* Main cycle card */}
      <div
        className={`rounded-lg border p-3.5 transition-colors ${
          isCurrentReplayStep
            ? 'bg-zinc-850 border-blue-500/80 text-zinc-100'
            : isReplan
            ? 'bg-zinc-900 border-amber-800/60'
            : 'bg-zinc-900/60 border-zinc-800 hover:border-zinc-700'
        }`}
      >
        {/* Header: Cycle, Worker, Revisit/Replan Tags, Confidence, Duration */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-zinc-800/80 mb-2.5">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-semibold text-zinc-200">
              Cycle {String(step.cycle).padStart(2, '0')}
            </span>

            <span className="text-xs text-zinc-300 font-medium px-2 py-0.5 rounded bg-zinc-800 border border-zinc-750">
              {workerName.charAt(0).toUpperCase() + workerName.slice(1)}
            </span>

            {isCurrentReplayStep && (
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-blue-950 text-blue-300 border border-blue-800">
                Replay
              </span>
            )}

            {isRevisit && (
              <span className="inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300 border border-zinc-700">
                <RotateCcw className="w-2.5 h-2.5 text-zinc-400" />
                Revisit ({executionSuffix})
              </span>
            )}

            {isReplan && (
              <span className="inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-950/60 text-amber-300 border border-amber-800">
                <AlertTriangle className="w-2.5 h-2.5 text-amber-400" />
                Replan
              </span>
            )}
          </div>

          {/* Metrics summary */}
          <div className="flex items-center gap-3 text-xs font-mono text-zinc-400">
            {step.confidence_before !== undefined &&
              step.confidence_after !== undefined && (
                <div className="flex items-center gap-1.5">
                  <span className="text-zinc-500">Confidence:</span>
                  <span className="text-zinc-300">
                    {Math.round((step.confidence_before || 0) * 100)}% →{' '}
                    {Math.round((step.confidence_after || 0) * 100)}%
                  </span>
                  {delta !== undefined && delta !== null && (
                    <span
                      className={`inline-flex items-center gap-0.5 text-[11px] ${
                        isPositiveDelta
                          ? 'text-emerald-400'
                          : isNegativeDelta
                          ? 'text-rose-400'
                          : 'text-zinc-400'
                      }`}
                    >
                      {isPositiveDelta ? (
                        <TrendingUp className="w-3 h-3" />
                      ) : isNegativeDelta ? (
                        <TrendingDown className="w-3 h-3" />
                      ) : null}
                      {delta >= 0 ? '+' : ''}
                      {(delta * 100).toFixed(0)}%
                    </span>
                  )}
                </div>
              )}

            {step.latency_ms !== undefined && step.latency_ms !== null && (
              <div className="flex items-center gap-1 text-zinc-500">
                <Clock className="w-3 h-3 text-zinc-600" />
                <span>{step.latency_ms}ms</span>
              </div>
            )}
          </div>
        </div>

        {/* Replan Alert Banner (if replan detected) */}
        {isReplan && (
          <div className="mb-2.5 p-2 rounded bg-amber-950/30 border border-amber-800/50 text-xs text-amber-200">
            <span className="font-medium text-amber-300 block mb-0.5">
              Replanning triggered
            </span>
            <p className="text-zinc-300 text-[11px]">
              {replanReason ||
                step.rationale ||
                'Planner detected anomalous or contradictory evidence, adjusting worker selection.'}
            </p>
          </div>
        )}

        {/* Rationale */}
        <div className="space-y-1 mb-2">
          <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-wider block">
            Rationale
          </span>
          <p className="text-xs text-zinc-300 bg-zinc-950/70 p-2 rounded border border-zinc-850 font-mono text-[11px] leading-relaxed">
            {step.rationale ||
              `Planner selected '${workerName}' based on state uncertainty and capability utility.`}
          </p>
        </div>

        {/* Outcome */}
        <div className="space-y-1">
          <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-wider block">
            Outcome
          </span>
          <p className="text-xs text-zinc-200 leading-relaxed">
            {step.observation ||
              `Executed capability '${step.selected_capability || `${workerName}.execute`}' and incorporated findings into state.`}
          </p>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between mt-2.5 pt-2 border-t border-zinc-800/50 text-[11px] font-mono text-zinc-500">
          <span>
            Evidence gained:{' '}
            <strong className="text-zinc-300 font-medium">
              +{step.evidence_count_gained ?? 0}
            </strong>
          </span>

          <span className="text-zinc-400 group-hover:text-zinc-200 transition-colors text-[11px]">
            Inspect details →
          </span>
        </div>
      </div>
    </div>
  );
};
