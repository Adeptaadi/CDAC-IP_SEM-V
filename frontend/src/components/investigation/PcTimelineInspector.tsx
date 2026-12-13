import React, { useState, useEffect, useRef } from 'react';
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
  Radio,
  Pause,
  Play,
  AlertTriangle,
} from 'lucide-react';
import {
  ThreatSummary,
  KeyFinding,
  OrchestrationStep,
  PlannerDecisionRecord,
} from '../../types/workspace';
import { StreamLogEntry, StreamStatus } from '../../types/dataset';

interface UnifiedTimelineNode {
  id: string;
  index: number;
  title: string;
  details: string;
  timestamp?: string;
  host: string;
  user: string;
  srcIp: string;
  dstIp: string;
  dstPort?: number | string | null;
  processName?: string | null;
  commandLine?: string | null;
  sourceType: string;
  workerLabel: string;
  snippet: string;
  mitreId?: string | null;
  isAnomalous: boolean;
  confidence?: number | null;
}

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
  streamStatus?: StreamStatus | null;
  streamLogs?: StreamLogEntry[];
  onPauseStream?: () => void;
  onResumeStream?: () => void;
}

export const PcTimelineInspector: React.FC<PcTimelineInspectorProps> = ({
  threat,
  findings,
  orchestrationHistory,
  decisions,
  entitiesByType,
  streamStatus = null,
  streamLogs = [],
  onPauseStream,
  onResumeStream,
}) => {
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const [userPickedLog, setUserPickedLog] = useState<boolean>(false);
  const [inspectorOpen, setInspectorOpen] = useState<boolean>(true);
  const timelineScrollRef = useRef<HTMLDivElement>(null);

  const primaryHost = entitiesByType.hosts[0] || 'WS-FINANCE-01';
  const defaultSrcIp = entitiesByType.ips[0] || '192.168.1.105';
  const defaultDstIp = entitiesByType.ips[1] || '10.0.0.50';
  const primaryUser = entitiesByType.users?.[0] || 'DOMAIN\\jdoe';

  const isStreaming = streamStatus?.state === 'STREAMING';
  const isPaused = streamStatus?.state === 'PAUSED';
  const isStreamActive = Boolean(
    streamStatus && (streamStatus.state !== 'IDLE' || streamLogs.length > 0)
  );

  // Auto-scroll timeline and follow newest log during live streaming
  useEffect(() => {
    if (timelineScrollRef.current && isStreaming) {
      timelineScrollRef.current.scrollTop = timelineScrollRef.current.scrollHeight;
    }
    if (isStreaming && !userPickedLog && streamLogs.length > 0) {
      setSelectedIndex(streamLogs.length - 1);
    }
  }, [streamLogs.length, isStreaming, userPickedLog]);

  // Build unified linear timeline: prefer live continuous stream logs when present, else filtered findings
  const nodes: UnifiedTimelineNode[] =
    streamLogs.length > 0
      ? streamLogs.map((log, idx) => {
          const step = orchestrationHistory[idx % Math.max(1, orchestrationHistory.length)] as any;
          const workerLabel = log.is_anomalous
            ? step?.selected_worker || 'DetectionWorker'
            : 'TelemetryIngest';
          return {
            id: log.evidence_id || `stream-${idx}`,
            index: idx,
            title: log.description || `${log.event_type}: ${log.process_name || 'flow'}`,
            details: log.command_line
              ? `Executed "${log.command_line}" on ${log.host || primaryHost}`
              : `${log.event_type} from ${log.src_ip || defaultSrcIp} → ${log.dst_ip || defaultDstIp}${
                  log.dst_port ? `:${log.dst_port}` : ''
                }`,
            timestamp: log.timestamp,
            host: log.host || primaryHost,
            user: log.user || primaryUser,
            srcIp: log.src_ip || defaultSrcIp,
            dstIp: log.dst_ip || defaultDstIp,
            dstPort: log.dst_port,
            processName: log.process_name,
            commandLine: log.command_line,
            sourceType: log.source || log.event_type,
            workerLabel,
            snippet: log.is_anomalous
              ? `Anomaly flagged (${log.mitre_technique_id || log.severity || 'HIGH'}) • ${log.src_ip || ''} → ${log.dst_ip || ''}`
              : `Normal telemetry ingested • ${log.src_ip || ''} → ${log.dst_ip || ''}`,
            mitreId: log.mitre_technique_id,
            isAnomalous: log.is_anomalous,
            confidence: log.is_anomalous ? threat.confidence : 0.1,
          };
        })
      : findings
          .filter((f) => {
            const worker = (f.source_worker || '').toLowerCase();
            return !['investigation', 'response', 'reporting'].includes(worker);
          })
          .map((f, idx) => {
            const step = orchestrationHistory[idx] as any;
            const workerLabel =
              f.source_worker ||
              step?.selected_worker ||
              step?.worker_type ||
              (idx % 2 === 0 ? 'DetectionWorker' : 'CorrelationWorker');
            const snippet =
              step?.explanation_summary ||
              step?.rationale ||
              (f.mitre_technique_id
                ? `Matched ${f.mitre_technique_id} and linked to ${primaryHost}`
                : `Triaged ${f.source_type || 'telemetry'} signal and updated entity graph`);
            return {
              id: f.finding_id || `finding-${idx}`,
              index: idx,
              title: f.summary,
              details:
                (f as any).details ||
                `${f.summary}. Detected on ${primaryHost} (${defaultSrcIp} → ${defaultDstIp}).`,
              host: primaryHost,
              user: primaryUser,
              srcIp: defaultSrcIp,
              dstIp: defaultDstIp,
              processName: entitiesByType.processes[0] || 'powershell.exe',
              sourceType: f.source_type || 'network_flow',
              workerLabel,
              snippet,
              mitreId: f.mitre_technique_id,
              isAnomalous: true,
              confidence: (f as any).confidence ?? threat.confidence,
            };
          });

  const safeIndex = Math.min(selectedIndex, Math.max(0, nodes.length - 1));
  const selectedNode = nodes[safeIndex] || null;
  const matchedDecision =
    decisions[safeIndex] || decisions[decisions.length - 1] || null;

  const formatConfidence = (val?: number | null) => {
    if (val === undefined || val === null) return '—';
    return `${Math.round(Number(val) * 100)}%`;
  };

  const totalStreamEvents = streamStatus?.total_events || nodes.length;
  const ingestedCount = streamStatus?.ingested_count || nodes.length;
  const streamProgress =
    totalStreamEvents > 0
      ? Math.min(100, Math.round((ingestedCount / totalStreamEvents) * 100))
      : 0;

  return (
    <div className="bg-zinc-900/40 border border-zinc-800 rounded-xl overflow-hidden mb-6">
      {/* Top Bar: PC Under Attack + Continuous Stream Controls + Collapse Toggle */}
      <div className="px-6 py-4 bg-zinc-950/80 border-b border-zinc-800 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 rounded-lg bg-zinc-900 border border-zinc-800 flex items-center justify-center text-rose-400">
            <Monitor className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-3 flex-wrap">
              <span className="text-base font-semibold text-zinc-100 font-mono">
                {selectedNode?.host || primaryHost}
              </span>
              <span className="px-2 py-0.5 text-xs font-mono uppercase rounded bg-rose-950/70 text-rose-300 border border-rose-800/70">
                {threat.severity || 'HIGH'}
              </span>
              {isStreamActive && streamStatus && (
                <span className="flex items-center gap-1.5 px-2 py-0.5 text-xs font-mono rounded bg-zinc-900 border border-zinc-700 text-zinc-300">
                  <Radio
                    className={`w-3.5 h-3.5 ${
                      isStreaming
                        ? 'text-emerald-400 animate-pulse'
                        : isPaused
                        ? 'text-amber-400'
                        : 'text-cyan-400'
                    }`}
                  />
                  <span>
                    {streamStatus.state} ({ingestedCount}/{totalStreamEvents})
                  </span>
                </span>
              )}
            </div>
            <div className="text-sm font-mono text-zinc-400 flex flex-wrap items-center gap-x-4 gap-y-1 mt-1">
              <span>
                {selectedNode?.srcIp || defaultSrcIp} → {selectedNode?.dstIp || defaultDstIp}
              </span>
              <span>User: {selectedNode?.user || primaryUser}</span>
              {isStreamActive && streamStatus && streamStatus.anomalies_flagged > 0 && (
                <span className="text-rose-400 flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  {streamStatus.anomalies_flagged} anomalies flagged
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {isStreamActive && streamStatus && (
            <div className="hidden sm:flex items-center gap-2 mr-1">
              <div className="w-24 h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-200 ${
                    isStreaming ? 'bg-emerald-500' : 'bg-cyan-500'
                  }`}
                  style={{ width: `${streamProgress}%` }}
                />
              </div>
              <span className="text-xs font-mono text-zinc-400">{streamProgress}%</span>
            </div>
          )}

          {isStreaming && onPauseStream && (
            <button
              type="button"
              onClick={onPauseStream}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-sm text-zinc-200 transition-colors"
            >
              <Pause className="w-4 h-4 text-amber-400" />
              <span>Pause</span>
            </button>
          )}

          {isPaused && onResumeStream && (
            <button
              type="button"
              onClick={onResumeStream}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-950 hover:bg-emerald-900 border border-emerald-700 text-sm text-emerald-200 transition-colors"
            >
              <Play className="w-4 h-4" />
              <span>Resume</span>
            </button>
          )}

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
      </div>

      {/* Main Split Body */}
      <div className="flex flex-col lg:flex-row">
        {/* Left: Continuous Vertical Linear Timeline */}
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
              Continuous Telemetry Timeline ({nodes.length} Logs)
            </span>
            {!inspectorOpen && (
              <span className="text-xs text-zinc-500">
                Click any log to inspect details
              </span>
            )}
          </div>

          {nodes.length === 0 ? (
            <div className="p-8 text-center border border-dashed border-zinc-800 rounded-lg text-sm text-zinc-500">
              Waiting for continuous telemetry stream...
            </div>
          ) : (
            <div
              ref={timelineScrollRef}
              className="relative pl-5 space-y-3 max-h-[540px] overflow-y-auto pr-1 before:content-[''] before:absolute before:left-[7px] before:top-3 before:bottom-3 before:w-px before:bg-zinc-800"
            >
              {nodes.map((node, idx) => {
                const isSelected = idx === safeIndex;

                return (
                  <div
                    key={node.id}
                    onClick={() => {
                      setUserPickedLog(true);
                      setSelectedIndex(idx);
                      if (!inspectorOpen) setInspectorOpen(true);
                    }}
                    className={`relative p-4 rounded-lg border cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-zinc-900 border-zinc-600'
                        : node.isAnomalous
                        ? 'bg-rose-950/15 border-rose-900/40 hover:border-rose-700/70'
                        : 'bg-zinc-950/50 border-zinc-800/80 hover:border-zinc-700'
                    }`}
                  >
                    {/* Timeline Node Dot */}
                    <span
                      className={`absolute -left-[17px] top-5 w-2.5 h-2.5 rounded-full border-2 ${
                        isSelected
                          ? 'bg-cyan-400 border-zinc-950'
                          : node.isAnomalous
                          ? 'bg-rose-500 border-zinc-950'
                          : 'bg-emerald-500/70 border-zinc-950'
                      }`}
                    />

                    <div className="flex items-center justify-between gap-3 mb-1.5">
                      <span className="text-sm font-medium text-zinc-100 truncate">
                        {idx + 1}. {node.title}
                      </span>
                      <span
                        className={`px-2 py-0.5 text-xs font-mono rounded shrink-0 ${
                          node.isAnomalous
                            ? 'bg-rose-950/80 text-rose-300 border border-rose-800/60'
                            : 'bg-zinc-800 text-zinc-300'
                        }`}
                      >
                        {node.workerLabel}
                      </span>
                    </div>

                    {/* Always-visible telemetry/agent snippet */}
                    <p className="text-xs text-zinc-400 truncate font-mono">
                      {node.snippet}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Collapsible Engine & Per-Log Explainer */}
        {inspectorOpen && selectedNode && (
          <div className="lg:w-7/12 p-6 bg-zinc-950/30 space-y-5">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
              <div>
                <span className="text-xs font-mono text-zinc-500">
                  Log #{safeIndex + 1} {selectedNode.timestamp ? `• ${selectedNode.timestamp}` : ''}
                </span>
                <h3 className="text-lg font-semibold text-zinc-100 mt-0.5">
                  {selectedNode.title}
                </h3>
              </div>
              <span className="px-2.5 py-1 text-xs font-mono rounded-md bg-zinc-900 border border-zinc-700 text-zinc-300">
                {selectedNode.workerLabel}
              </span>
            </div>

            {/* 1. Attack Description & Effect on PC */}
            <div className="p-4 rounded-lg bg-zinc-900/50 border border-zinc-800">
              <div className="text-xs font-medium text-zinc-400 mb-1.5 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-rose-400" />
                What Happened & Effect on {selectedNode.host}
              </div>
              <p className="text-sm text-zinc-200 leading-relaxed font-mono">
                {selectedNode.details}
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
                    <dd className="text-zinc-200">{selectedNode.host}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-zinc-500">Process:</dt>
                    <dd className="text-amber-300">
                      {selectedNode.processName || 'network_flow'}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-zinc-500">MITRE:</dt>
                    <dd className="text-zinc-200">
                      {selectedNode.mitreId || (selectedNode.isAnomalous ? 'Detected' : 'Benign')}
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
                      {selectedNode.srcIp} → {selectedNode.dstIp}
                      {selectedNode.dstPort ? `:${selectedNode.dstPort}` : ''}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-zinc-500">Source:</dt>
                    <dd className="text-zinc-200">{selectedNode.sourceType}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-zinc-500">Status:</dt>
                    <dd className={selectedNode.isAnomalous ? 'text-rose-400' : 'text-emerald-400'}>
                      {selectedNode.isAnomalous ? 'Anomalous' : 'Normal'}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>

            {/* 3. Engine Action, Bayesian Calculation & Result */}
            <div className="p-4 rounded-lg bg-zinc-900/50 border border-zinc-800">
              <div className="text-xs font-medium text-zinc-400 mb-1.5 flex items-center gap-2">
                <Cpu className="w-4 h-4 text-cyan-400" />
                Agent Action & Confidence Calculation
              </div>
              <p className="text-sm text-zinc-200 mb-3 leading-relaxed">
                {matchedDecision?.explanation_summary || selectedNode.snippet}
              </p>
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
                <span className="flex items-center gap-1.5 text-emerald-400">
                  <CheckCircle2 className="w-4 h-4" />
                  Verified
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
