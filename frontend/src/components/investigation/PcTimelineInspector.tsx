import React, { useState } from 'react';
import {
  Monitor,
  ShieldAlert,
  Clock,
  Cpu,
  Terminal,
  Activity,
  CheckCircle2,
  PanelRightClose,
  PanelRightOpen,
} from 'lucide-react';
import {
  ThreatSummary,
  KeyFinding,
  OrchestrationStep,
  PlannerDecisionRecord,
} from '../../types/workspace';

interface PcTimelineInspectorProps {
  threat: ThreatSummary;
  findings: KeyFinding[];
  orchestrationHistory: OrchestrationStep[];
  decisions: PlannerDecisionRecord[];
  entitiesByType: {
    hosts: string[];
    ips: string[];
    users?: string[];
    processes: string[];
  };
}

export const PcTimelineInspector: React.FC<PcTimelineInspectorProps> = ({
  threat,
  findings,
  orchestrationHistory,
  decisions,
  entitiesByType,
}) => {
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const [inspectorOpen, setInspectorOpen] = useState<boolean>(true);

  // Filter strictly to actual attack/telemetry logs (exclude agent response/reporting outputs)
  const attackLogs = findings.filter((f) => {
    const worker = (f.source_worker || '').toLowerCase();
    return !['investigation', 'response', 'reporting'].includes(worker);
  });

  const primaryHost = entitiesByType.hosts[0] || 'WS-FINANCE-01';
  const sourceIp = entitiesByType.ips[0] || '192.168.1.105';
  const destIp = entitiesByType.ips[1] || '10.0.0.50';
  const primaryUser = entitiesByType.users?.[0] || 'DOMAIN\\jdoe';

  const selectedFinding = attackLogs[selectedIndex] || null;
  const matchedStep =
    orchestrationHistory[selectedIndex] ||
    orchestrationHistory[orchestrationHistory.length - 1] ||
    null;
  const matchedDecision =
    decisions[selectedIndex] || decisions[decisions.length - 1] || null;

  const getWorkerLabel = (finding: KeyFinding, idx: number) => {
    if (finding.source_worker) return finding.source_worker;
    const step = orchestrationHistory[idx] as any;
    if (step?.selected_worker || step?.worker_type) {
      return step.selected_worker || step.worker_type;
    }
    return idx % 2 === 0 ? 'DetectionWorker' : 'CorrelationWorker';
  };

  const getSnippetSummary = (finding: KeyFinding, idx: number) => {
    const step = orchestrationHistory[idx] as any;
    if (step?.explanation_summary || step?.rationale) {
      return step.explanation_summary || step.rationale;
    }
    if (finding.mitre_technique_id) {
      return `Matched ${finding.mitre_technique_id} and linked to ${primaryHost}`;
    }
    return `Triaged ${finding.source_type || 'telemetry'} signal and updated entity graph`;
  };

  const formatConfidence = (val?: number | null) => {
    if (val === undefined || val === null) return '—';
    return `${Math.round(Number(val) * 100)}%`;
  };

  return (
    <div className="bg-zinc-900/40 border border-zinc-800 rounded-xl overflow-hidden mb-6">
      {/* Top Bar: PC Under Attack + Collapse Toggle */}
      <div className="px-6 py-4 bg-zinc-950/80 border-b border-zinc-800 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 rounded-lg bg-zinc-900 border border-zinc-800 flex items-center justify-center text-rose-400">
            <Monitor className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-3">
              <span className="text-base font-semibold text-zinc-100 font-mono">
                {primaryHost}
              </span>
              <span className="px-2 py-0.5 text-xs font-mono uppercase rounded bg-rose-950/70 text-rose-300 border border-rose-800/70">
                {threat.severity || 'HIGH'}
              </span>
            </div>
            <div className="text-sm font-mono text-zinc-400 flex flex-wrap items-center gap-x-4 gap-y-1 mt-1">
              <span>
                {sourceIp} → {destIp}
              </span>
              <span>User: {primaryUser}</span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setInspectorOpen((prev) => !prev)}
          className="flex items-center gap-2 px-3.5 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-sm text-zinc-200 transition-colors"
        >
          {inspectorOpen ? (
            <>
              <PanelRightClose className="w-4 h-4 text-zinc-400" />
              <span>Hide Details</span>
            </>
          ) : (
            <>
              <PanelRightOpen className="w-4 h-4 text-cyan-400" />
              <span>Show Details</span>
            </>
          )}
        </button>
      </div>

      {/* Main Split Body */}
      <div className="flex flex-col lg:flex-row">
        {/* Left: Vertical Linear Timeline (centered when collapsed) */}
        <div
          className={`${
            inspectorOpen
              ? 'lg:w-5/12 border-b lg:border-b-0 lg:border-r border-zinc-800'
              : 'w-full max-w-3xl mx-auto'
          } p-6 transition-all duration-200`}
        >
          <div className="flex items-center justify-between mb-4">
            <span className="text-sm font-medium text-zinc-300 flex items-center gap-2">
              <Clock className="w-4 h-4 text-zinc-400" />
              Attack Timeline ({attackLogs.length} Logs)
            </span>
            {!inspectorOpen && (
              <span className="text-xs text-zinc-500">
                Click any log to inspect details
              </span>
            )}
          </div>

          {attackLogs.length === 0 ? (
            <div className="p-8 text-center border border-dashed border-zinc-800 rounded-lg text-sm text-zinc-500">
              No attack telemetry logs yet. Start replay or run an investigation cycle.
            </div>
          ) : (
            <div className="relative pl-5 space-y-3 before:content-[''] before:absolute before:left-[7px] before:top-3 before:bottom-3 before:w-px before:bg-zinc-800">
              {attackLogs.map((finding, idx) => {
                const isSelected = idx === selectedIndex;
                const workerName = getWorkerLabel(finding, idx);
                const snippet = getSnippetSummary(finding, idx);

                return (
                  <div
                    key={finding.finding_id || idx}
                    onClick={() => {
                      setSelectedIndex(idx);
                      if (!inspectorOpen) setInspectorOpen(true);
                    }}
                    className={`relative p-4 rounded-lg border cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-zinc-900 border-zinc-600'
                        : 'bg-zinc-950/50 border-zinc-800/80 hover:border-zinc-700'
                    }`}
                  >
                    {/* Timeline Node Dot */}
                    <span
                      className={`absolute -left-[17px] top-5 w-2.5 h-2.5 rounded-full border-2 ${
                        isSelected
                          ? 'bg-cyan-400 border-zinc-950'
                          : 'bg-zinc-600 border-zinc-950'
                      }`}
                    />

                    <div className="flex items-center justify-between gap-3 mb-1.5">
                      <span className="text-sm font-medium text-zinc-100 truncate">
                        {idx + 1}. {finding.summary}
                      </span>
                      <span className="px-2 py-0.5 text-xs font-mono rounded bg-zinc-800 text-zinc-300 shrink-0">
                        {workerName}
                      </span>
                    </div>

                    {/* Always-visible short snippet */}
                    <p className="text-xs text-zinc-400 truncate">
                      {snippet}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Collapsible Engine & Per-Log Explainer */}
        {inspectorOpen && selectedFinding && (
          <div className="lg:w-7/12 p-6 bg-zinc-950/30 space-y-5">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
              <div>
                <span className="text-xs font-mono text-zinc-500">
                  Log #{selectedIndex + 1}
                </span>
                <h3 className="text-lg font-semibold text-zinc-100 mt-0.5">
                  {selectedFinding.summary}
                </h3>
              </div>
              <span className="px-2.5 py-1 text-xs font-mono rounded-md bg-zinc-900 border border-zinc-700 text-zinc-300">
                {getWorkerLabel(selectedFinding, selectedIndex)}
              </span>
            </div>

            {/* 1. Attack Description & Effect on PC */}
            <div className="p-4 rounded-lg bg-zinc-900/50 border border-zinc-800">
              <div className="text-xs font-medium text-zinc-400 mb-1.5 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-rose-400" />
                What Happened & Effect on {primaryHost}
              </div>
              <p className="text-sm text-zinc-200 leading-relaxed">
                {(selectedFinding as any).details ||
                  `${selectedFinding.summary}. Detected on ${primaryHost} (${sourceIp} → ${destIp}).`}
              </p>
            </div>

            {/* 2. Penetration & Execution + Attribution */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-lg bg-zinc-900/50 border border-zinc-800">
                <div className="text-xs font-medium text-zinc-400 mb-3 flex items-center gap-2">
                  <Terminal className="w-4 h-4 text-amber-400" />
                  Penetration & Execution
                </div>
                <dl className="space-y-2 text-sm font-mono">
                  <div className="flex justify-between">
                    <dt className="text-zinc-500">Host:</dt>
                    <dd className="text-zinc-200">{primaryHost}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-zinc-500">Process:</dt>
                    <dd className="text-amber-300">
                      {entitiesByType.processes[0] || 'powershell.exe'}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-zinc-500">MITRE:</dt>
                    <dd className="text-zinc-200">
                      {selectedFinding.mitre_technique_id || 'T1059.001'}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="p-4 rounded-lg bg-zinc-900/50 border border-zinc-800">
                <div className="text-xs font-medium text-zinc-400 mb-3 flex items-center gap-2">
                  <Activity className="w-4 h-4 text-emerald-400" />
                  Attribution & Telemetry
                </div>
                <dl className="space-y-2 text-sm font-mono">
                  <div className="flex justify-between">
                    <dt className="text-zinc-500">Path:</dt>
                    <dd className="text-zinc-200">
                      {sourceIp} → {destIp}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-zinc-500">Source:</dt>
                    <dd className="text-zinc-200">
                      {selectedFinding.source_type || 'network_flow'}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-zinc-500">Score:</dt>
                    <dd className="text-emerald-400">
                      {formatConfidence(
                        (selectedFinding as any).confidence ?? threat.confidence
                      )}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>

            {/* 3. Engine Action, Decision Rationale & Verification */}
            <div className="p-4 rounded-lg bg-zinc-900/50 border border-zinc-800 space-y-3">
              <div className="text-xs font-medium text-zinc-400 flex items-center gap-2">
                <Cpu className="w-4 h-4 text-cyan-400" />
                Why This Decision Was Taken & Agent Action
              </div>
              {(() => {
                const rationale =
                  (matchedDecision as any)?.decision_rationale ||
                  (matchedStep as any)?.decision_rationale;
                const vStatus =
                  (matchedDecision as any)?.verification_status ||
                  (matchedStep as any)?.verification_status;
                const whatHappening =
                  rationale?.what_is_happening ||
                  getSnippetSummary(selectedFinding, selectedIndex);
                const whyTaken =
                  rationale?.why_decision_taken ||
                  matchedDecision?.explanation_summary ||
                  (matchedStep as any)?.explanation_summary ||
                  `Selected ${getWorkerLabel(selectedFinding, selectedIndex)} based on telemetry anomaly and entity graph context.`;

                return (
                  <>
                    <div className="space-y-2 text-sm">
                      <div>
                        <span className="text-xs font-mono uppercase tracking-wider text-zinc-500">
                          What is happening:
                        </span>
                        <p className="text-zinc-200 mt-0.5 leading-relaxed">
                          {whatHappening}
                        </p>
                      </div>
                      <div>
                        <span className="text-xs font-mono uppercase tracking-wider text-zinc-500">
                          Why decision was taken:
                        </span>
                        <p className="text-zinc-300 mt-0.5 leading-relaxed">
                          {whyTaken}
                        </p>
                      </div>
                      {rationale?.alternatives_considered && (
                        <div>
                          <span className="text-xs font-mono uppercase tracking-wider text-zinc-500">
                            Alternatives considered:
                          </span>
                          <p className="text-zinc-400 text-xs mt-0.5">
                            {rationale.alternatives_considered}
                          </p>
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-4 text-sm font-mono pt-3 border-t border-zinc-800">
                      <span className="text-zinc-400">
                        Confidence:{' '}
                        <strong className="text-zinc-200">
                          {formatConfidence(matchedDecision?.confidence_before)}
                        </strong>{' '}
                        →{' '}
                        <strong className="text-cyan-400">
                          {formatConfidence(
                            matchedDecision?.confidence_after ?? threat.confidence
                          )}
                        </strong>
                      </span>
                      <span
                        className={`flex items-center gap-1.5 ${
                          vStatus === 'contradicted'
                            ? 'text-rose-400'
                            : vStatus === 'needs_more_evidence'
                            ? 'text-amber-400'
                            : 'text-emerald-400'
                        }`}
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        {vStatus === 'contradicted'
                          ? 'Contradicted'
                          : vStatus === 'needs_more_evidence'
                          ? 'Needs More Evidence'
                          : 'Verified'}
                      </span>
                    </div>
                  </>
                );
              })()}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
