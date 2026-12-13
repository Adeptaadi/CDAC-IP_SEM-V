import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import {
  ReactFlow,
  Background,
  MarkerType,
  Position,
  Handle,
  useNodesState,
  useEdgesState,
  type Node,
  type Edge,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  Brain,
  Zap,
  Network,
  Search,
  ShieldCheck,
  FileCheck2,
  ClipboardCheck,
  Filter,
  RotateCcw,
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
  shortName: string;
  subLabel: string;
  defaultCapability: string;
  position: { x: number; y: number };
  plannerHandle: string;
  plannerHandlePos: Position;
  targetPos: Position;
  ringSourcePos: Position;
  ringTargetPos: Position;
  icon: React.ComponentType<{ className?: string }>;
}

const PLANNER_INITIAL_POS = { x: 380, y: 192 };

const WORKER_DEFS: WorkerDef[] = [
  {
    type: 'detection',
    shortName: 'Detection',
    subLabel: 'Rules + ML',
    defaultCapability: 'analyze_events',
    position: { x: 380, y: 12 },
    plannerHandle: 'src-top',
    plannerHandlePos: Position.Top,
    targetPos: Position.Bottom,
    ringSourcePos: Position.Right,
    ringTargetPos: Position.Left,
    icon: Zap,
  },
  {
    type: 'correlation',
    shortName: 'Correlation',
    subLabel: 'Entity Graph',
    defaultCapability: 'analyze_entities',
    position: { x: 740, y: 92 },
    plannerHandle: 'src-top-right',
    plannerHandlePos: Position.Right,
    targetPos: Position.Left,
    ringSourcePos: Position.Bottom,
    ringTargetPos: Position.Top,
    icon: Network,
  },
  {
    type: 'investigation',
    shortName: 'Investigation',
    subLabel: 'RAG + Qwen',
    defaultCapability: 'collect_evidence',
    position: { x: 740, y: 292 },
    plannerHandle: 'src-bottom-right',
    plannerHandlePos: Position.Right,
    targetPos: Position.Left,
    ringSourcePos: Position.Bottom,
    ringTargetPos: Position.Top,
    icon: Search,
  },
  {
    type: 'verification',
    shortName: 'Verification',
    subLabel: 'Audit Gate',
    defaultCapability: 'audit_evidence',
    position: { x: 380, y: 372 },
    plannerHandle: 'src-bottom',
    plannerHandlePos: Position.Bottom,
    targetPos: Position.Top,
    ringSourcePos: Position.Left,
    ringTargetPos: Position.Right,
    icon: ClipboardCheck,
  },
  {
    type: 'reporting',
    shortName: 'Reporting',
    subLabel: 'Qwen Report',
    defaultCapability: 'generate_report',
    position: { x: 20, y: 292 },
    plannerHandle: 'src-bottom-left',
    plannerHandlePos: Position.Left,
    targetPos: Position.Right,
    ringSourcePos: Position.Top,
    ringTargetPos: Position.Bottom,
    icon: FileCheck2,
  },
  {
    type: 'response',
    shortName: 'Response',
    subLabel: 'HITL Action',
    defaultCapability: 'simulate_action',
    position: { x: 20, y: 92 },
    plannerHandle: 'src-top-left',
    plannerHandlePos: Position.Left,
    targetPos: Position.Right,
    ringSourcePos: Position.Top,
    ringTargetPos: Position.Bottom,
    icon: ShieldCheck,
  },
];

type PlannerNodeData = {
  isHighlighted: boolean;
  statusText: string;
  cyclesCount: number;
};

type AgentNodeData = {
  workerType: string;
  shortName: string;
  subLabel: string;
  capability: string;
  isHighlighted: boolean;
  isWorking: boolean;
  isSelected: boolean;
  hasBeenCalled: boolean;
  callsCount: number;
  totalEvidence: number;
  targetPos: Position;
  ringSourcePos: Position;
  ringTargetPos: Position;
  onSelect: (workerType: string) => void;
};

type PlannerFlowNode = Node<PlannerNodeData, 'planner'>;
type AgentFlowNode = Node<AgentNodeData, 'agent'>;

const ICON_BY_TYPE: Record<string, React.ComponentType<{ className?: string }>> = {
  detection: Zap,
  correlation: Network,
  investigation: Search,
  verification: ClipboardCheck,
  reporting: FileCheck2,
  response: ShieldCheck,
};

const AGENT_FUNCTIONALITY_INFO: Record<
  string,
  { title: string; capability: string; working: string; outputs: string }
> = {
  planner: {
    title: 'Dynamic Planner Coordinator',
    capability: 'LangGraph State-Driven Selection',
    working:
      'Evaluates the evolving investigation state each cycle, scores all 6 specialized workers by expected information gain, updates Bayesian logit confidence, and replans dynamically when gaps or contradictions appear.',
    outputs: 'Next worker dispatch, utility scores & confidence update',
  },
  detection: {
    title: 'Detection Worker',
    capability: 'detection.analyze_events',
    working:
      'Runs hybrid signature rules (PowerShell obfuscation, SQLi, SSH brute force) alongside Z-score statistical flow anomaly detection to triage raw telemetry without ground-truth leakage.',
    outputs: 'Detection findings, severity & rule/ML confidence',
  },
  correlation: {
    title: 'Correlation Worker',
    capability: 'correlation.analyze_entities',
    working:
      'Resolves hosts, IP addresses, users, and processes into a shared entity graph, clusters events across sliding time windows, and computes correlation score C = w_t*T + w_e*E + w_s*S.',
    outputs: 'Entity relationships, temporal clusters & incident candidates',
  },
  investigation: {
    title: 'Investigation Worker (RAG)',
    capability: 'investigation.collect_evidence',
    working:
      'Queries security-filtered ChromaDB collections (MITRE ATT&CK, playbooks, historical cases), formulates or refines attack hypotheses, and grounds every claim in retrieved evidence.',
    outputs: 'Active/confirmed hypotheses & MITRE ATT&CK citations',
  },
  verification: {
    title: 'Verification & Critic Gate',
    capability: 'verification.audit_evidence',
    working:
      'Acts as an adversarial reviewer before completion—auditing evidence diversity, cross-telemetry corroboration, and citation grounding to keep hallucination rate at 0% and trigger replans if gaps exist.',
    outputs: 'Critic audit pass/fail & replan trigger on gaps',
  },
  reporting: {
    title: 'Reporting Worker',
    capability: 'reporting.generate_report',
    working:
      'Compiles a structured 7-section twin-tier forensic report (executive summary, attack narrative, timeline, MITRE matrix, containment & confidence) validated against the evidence ledger.',
    outputs: 'Verified 7-section forensic incident report',
  },
  response: {
    title: 'Response Simulation Worker (HITL)',
    capability: 'response.simulate_action',
    working:
      'Proposes safe containment actions (isolate endpoint, block IP, suspend user) and simulates blast radius and rollback plans. Strict Human-in-the-Loop approval is required before any action proceeds.',
    outputs: 'Blast-radius simulation & pending HITL review request',
  },
};

const PlannerNodeComponent: React.FC<NodeProps<PlannerFlowNode>> = ({ data }) => {
  const { isHighlighted, statusText, cyclesCount } = data;
  return (
    <div
      className={`w-[216px] rounded-xl border px-3.5 py-2.5 transition-all select-none ${
        isHighlighted
          ? 'bg-cyan-950/60 border-cyan-400 shadow-[0_0_20px_rgba(34,211,238,0.2)]'
          : 'bg-zinc-900 border-zinc-700'
      }`}
    >
      {/* Radial source handles connecting Planner -> each outer Agent */}
      <Handle
        id="src-top"
        type="source"
        position={Position.Top}
        style={{ opacity: 0, pointerEvents: 'none' }}
      />
      <Handle
        id="src-top-right"
        type="source"
        position={Position.Right}
        style={{ top: '30%', opacity: 0, pointerEvents: 'none' }}
      />
      <Handle
        id="src-bottom-right"
        type="source"
        position={Position.Right}
        style={{ top: '70%', opacity: 0, pointerEvents: 'none' }}
      />
      <Handle
        id="src-bottom"
        type="source"
        position={Position.Bottom}
        style={{ opacity: 0, pointerEvents: 'none' }}
      />
      <Handle
        id="src-bottom-left"
        type="source"
        position={Position.Left}
        style={{ top: '70%', opacity: 0, pointerEvents: 'none' }}
      />
      <Handle
        id="src-top-left"
        type="source"
        position={Position.Left}
        style={{ top: '30%', opacity: 0, pointerEvents: 'none' }}
      />

      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Brain
            className={`w-4 h-4 ${
              isHighlighted ? 'text-cyan-300 animate-pulse' : 'text-zinc-400'
            }`}
          />
          <span
            className={`text-xs font-semibold ${
              isHighlighted ? 'text-cyan-100' : 'text-zinc-200'
            }`}
          >
            Planner
          </span>
        </div>
        <span
          className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
            isHighlighted
              ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
              : 'bg-zinc-800 text-zinc-400'
          }`}
        >
          {statusText}
        </span>
      </div>
      <div className="mt-1.5 text-[11px] font-mono text-zinc-400 flex items-center justify-between whitespace-nowrap">
        <span>Orchestrator</span>
        <span>{cyclesCount} cyc</span>
      </div>
    </div>
  );
};

const AgentNodeComponent: React.FC<NodeProps<AgentFlowNode>> = ({ data }) => {
  const IconComp = ICON_BY_TYPE[data.workerType] || Zap;
  const {
    workerType,
    shortName,
    subLabel,
    isHighlighted,
    isWorking,
    isSelected,
    hasBeenCalled,
    callsCount,
    totalEvidence,
    targetPos,
    ringSourcePos,
    ringTargetPos,
    onSelect,
  } = data;

  return (
    <div
      onClick={() => onSelect(workerType)}
      className={`w-[216px] rounded-xl border px-3.5 py-2.5 cursor-pointer transition-all select-none ${
        isHighlighted
          ? 'bg-cyan-950/55 border-cyan-400 shadow-[0_0_18px_rgba(34,211,238,0.18)]'
          : isSelected
          ? 'bg-zinc-850 border-zinc-500'
          : hasBeenCalled
          ? 'bg-zinc-900/95 border-zinc-700/80 hover:border-zinc-500'
          : 'bg-zinc-950/90 border-zinc-800 hover:border-zinc-700'
      }`}
    >
      {/* Spoke target handle from Planner */}
      <Handle
        id="from-planner"
        type="target"
        position={targetPos}
        style={{ opacity: 0, pointerEvents: 'none' }}
      />
      {/* Perimeter ring handles */}
      <Handle
        id="ring-in"
        type="target"
        position={ringTargetPos}
        style={{ opacity: 0, pointerEvents: 'none' }}
      />
      <Handle
        id="ring-out"
        type="source"
        position={ringSourcePos}
        style={{ opacity: 0, pointerEvents: 'none' }}
      />

      <div className="flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <IconComp
            className={`w-3.5 h-3.5 shrink-0 ${
              isHighlighted
                ? 'text-cyan-300'
                : hasBeenCalled
                ? 'text-zinc-300'
                : 'text-zinc-500'
            }`}
          />
          <span
            className={`text-xs font-semibold truncate ${
              isHighlighted
                ? 'text-cyan-100'
                : hasBeenCalled
                ? 'text-zinc-200'
                : 'text-zinc-400'
            }`}
          >
            {shortName}
          </span>
        </div>

        {isWorking ? (
          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 flex items-center gap-1 shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-ping" />
            working
          </span>
        ) : isHighlighted ? (
          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 shrink-0">
            active
          </span>
        ) : hasBeenCalled ? (
          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-400 shrink-0">
            {callsCount}x
          </span>
        ) : (
          <span className="text-[10px] font-mono text-zinc-600 shrink-0">idle</span>
        )}
      </div>

      <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] font-mono whitespace-nowrap">
        <span className={isHighlighted ? 'text-cyan-200/80' : 'text-zinc-500'}>
          {subLabel}
        </span>
        <span className={isHighlighted ? 'text-cyan-300' : 'text-zinc-500'}>
          {hasBeenCalled ? `+${totalEvidence} ev` : 'ready'}
        </span>
      </div>
    </div>
  );
};

const nodeTypes = {
  planner: PlannerNodeComponent,
  agent: AgentNodeComponent,
};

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
  const [layoutResetNonce, setLayoutResetNonce] = useState<number>(0);
  const [inspectedAgentType, setInspectedAgentType] = useState<string | null>(null);
  const [popoverCoords, setPopoverCoords] = useState<{ top: number; left: number } | null>(null);
  const canvasWrapperRef = useRef<HTMLDivElement>(null);

  // Close info block when clicking anywhere outside the graph canvas
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (
        inspectedAgentType &&
        canvasWrapperRef.current &&
        !canvasWrapperRef.current.contains(e.target as HTMLElement)
      ) {
        setInspectedAgentType(null);
        setPopoverCoords(null);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [inspectedAgentType]);

  const currentStepIndex = useMemo(() => {
    if (selectedCycleNumber !== null) {
      const idx = orchestrationHistory.findIndex((s) => s.cycle === selectedCycleNumber);
      if (idx !== -1) return idx;
    }
    return -1;
  }, [orchestrationHistory, selectedCycleNumber]);

  const activeStep = currentStepIndex >= 0 ? orchestrationHistory[currentStepIndex] : null;

  const workerCallMap = useMemo(() => {
    const map: Record<
      string,
      {
        calls: OrchestrationStep[];
        latestCapability: string | null;
        totalEvidence: number;
      }
    > = {};

    WORKER_DEFS.forEach((w) => {
      map[w.type] = { calls: [], latestCapability: null, totalEvidence: 0 };
    });

    orchestrationHistory.forEach((step) => {
      const w = step.selected_worker?.toLowerCase() || '';
      if (map[w]) {
        map[w].calls.push(step);
        map[w].latestCapability = step.selected_capability || map[w].latestCapability;
        map[w].totalEvidence += step.evidence_count_gained || 0;
      }
    });

    return map;
  }, [orchestrationHistory]);

  const activeWorkerNorm = activeWorker?.toLowerCase() || null;

  const highlightedWorker = useMemo(() => {
    if (isRunningAutonomous) {
      if (activeWorkerNorm && activeWorkerNorm !== 'planner') {
        return activeWorkerNorm;
      }
      return null;
    }
    if (selectedCycleNumber !== null && activeStep?.selected_worker) {
      return activeStep.selected_worker.toLowerCase();
    }
    if (selectedAgentFilter) {
      return selectedAgentFilter.toLowerCase();
    }
    return null;
  }, [isRunningAutonomous, activeWorkerNorm, selectedCycleNumber, selectedAgentFilter, activeStep]);

  const isPlannerHighlighted = isRunningAutonomous || Boolean(highlightedWorker);
  const highlightedDef = WORKER_DEFS.find((w) => w.type === highlightedWorker) || null;

  const handleSelectAgent = useCallback((_workerType: string) => {
    // Handled via ReactFlow onNodeClick so we have exact node coordinates for popover placement
  }, []);

  const buildNodes = useCallback(
    (existingPositions?: Record<string, { x: number; y: number }>): Node[] => {
      const plannerStatus =
        isRunningAutonomous && activeWorkerNorm === 'planner'
          ? 'selecting'
          : highlightedDef
          ? 'dispatching'
          : 'idle';

      const plannerNode: PlannerFlowNode = {
        id: 'planner',
        type: 'planner',
        position: existingPositions?.planner || PLANNER_INITIAL_POS,
        data: {
          isHighlighted: isPlannerHighlighted,
          statusText: plannerStatus,
          cyclesCount: orchestrationHistory.length,
        },
      };

      const agentNodes: AgentFlowNode[] = WORKER_DEFS.map((w) => {
        const stats = workerCallMap[w.type] || {
          calls: [],
          latestCapability: null,
          totalEvidence: 0,
        };
        const isHighlighted = highlightedWorker === w.type;
        const isWorking = isRunningAutonomous && isHighlighted;
        const capClean = (
          (isHighlighted && activeStep?.selected_worker?.toLowerCase() === w.type
            ? activeStep?.selected_capability
            : stats.latestCapability || w.defaultCapability) || ''
        )
          .split('.')
          .pop() || w.defaultCapability;

        return {
          id: w.type,
          type: 'agent',
          position: existingPositions?.[w.type] || w.position,
          data: {
            workerType: w.type,
            shortName: w.shortName,
            subLabel: w.subLabel,
            capability: capClean,
            isHighlighted,
            isWorking,
            isSelected: selectedAgentFilter === w.type,
            hasBeenCalled: stats.calls.length > 0,
            callsCount: stats.calls.length,
            totalEvidence: stats.totalEvidence,
            targetPos: w.targetPos,
            ringSourcePos: w.ringSourcePos,
            ringTargetPos: w.ringTargetPos,
            onSelect: handleSelectAgent,
          },
        };
      });

      return [plannerNode, ...agentNodes];
    },
    [
      isRunningAutonomous,
      activeWorkerNorm,
      highlightedDef,
      isPlannerHighlighted,
      orchestrationHistory.length,
      workerCallMap,
      highlightedWorker,
      activeStep,
      selectedAgentFilter,
      handleSelectAgent,
    ]
  );

  const buildEdges = useCallback((): Edge[] => {
    const spokeEdges: Edge[] = WORKER_DEFS.map((w) => {
      const isHighlighted = highlightedWorker === w.type;
      return {
        id: `planner-to-${w.type}`,
        source: 'planner',
        sourceHandle: w.plannerHandle,
        target: w.type,
        targetHandle: 'from-planner',
        type: 'straight',
        animated: isHighlighted,
        label:
          isHighlighted && activeStep?.selected_worker?.toLowerCase() === w.type
            ? `Cycle #${activeStep.cycle}`
            : isHighlighted && isRunningAutonomous && activeCycleNumber
            ? `Cycle #${activeCycleNumber}`
            : undefined,
        labelStyle: {
          fill: '#67e8f9',
          fontSize: 10,
          fontFamily: 'monospace',
          fontWeight: 600,
        },
        labelBgStyle: {
          fill: '#09090b',
          fillOpacity: 0.9,
        },
        labelBgPadding: [4, 2],
        labelBgBorderRadius: 4,
        style: {
          stroke: isHighlighted ? '#22d3ee' : '#3f3f46',
          strokeWidth: isHighlighted ? 2.5 : 1.25,
          opacity: isHighlighted ? 1 : 0.65,
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: isHighlighted ? '#22d3ee' : '#52525b',
          width: isHighlighted ? 16 : 12,
          height: isHighlighted ? 16 : 12,
        },
      };
    });

    const ringEdges: Edge[] = WORKER_DEFS.map((w, idx) => {
      const next = WORKER_DEFS[(idx + 1) % WORKER_DEFS.length];
      return {
        id: `ring-${w.type}-${next.type}`,
        source: w.type,
        sourceHandle: 'ring-out',
        target: next.type,
        targetHandle: 'ring-in',
        type: 'straight',
        style: {
          stroke: '#27272a',
          strokeWidth: 1,
          strokeDasharray: '4 4',
          opacity: 0.75,
        },
      };
    });

    return [...ringEdges, ...spokeEdges];
  }, [highlightedWorker, activeStep, isRunningAutonomous, activeCycleNumber]);

  const [nodes, setNodes, onNodesChange] = useNodesState<Node>(buildNodes());
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(buildEdges());

  useEffect(() => {
    setNodes((prev) => {
      const posMap: Record<string, { x: number; y: number }> = {};
      if (layoutResetNonce === 0) {
        prev.forEach((n) => {
          posMap[n.id] = n.position;
        });
      }
      return buildNodes(layoutResetNonce > 0 ? undefined : posMap);
    });
  }, [buildNodes, setNodes, layoutResetNonce]);

  useEffect(() => {
    setEdges(buildEdges());
  }, [buildEdges, setEdges]);

  return (
    <div className="bg-zinc-900/60 border border-zinc-800 rounded-xl p-4 mb-5">
      {/* 1. Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/80 pb-3 mb-3">
        <div className="flex items-center gap-2">
          <Brain className="w-4 h-4 text-cyan-400" />
          <h2 className="text-xs font-semibold text-zinc-200">
            Agent Orchestration Graph
          </h2>
          <span className="text-zinc-600">/</span>
          <span className="text-[11px] font-mono text-zinc-400">
            {orchestrationHistory.length} dispatched cycles
          </span>
          {selectedAgentFilter && (
            <button
              type="button"
              onClick={() => onSelectAgentFilter?.(null)}
              className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300 hover:text-white flex items-center gap-1 ml-1"
            >
              <Filter className="w-2.5 h-2.5" />
              Clear filter
            </button>
          )}
        </div>

        {/* Live Dispatch Readout & Reset */}
        <div className="flex items-center gap-3 text-xs font-mono text-zinc-400">
          {isRunningAutonomous && activeWorkerNorm === 'planner' ? (
            <div className="flex items-center gap-1.5 text-cyan-300">
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-ping" />
              <span>Planner evaluating cycle {activeCycleNumber || '...'}</span>
            </div>
          ) : highlightedDef ? (
            <div className="flex items-center gap-1.5 text-cyan-300">
              <span
                className={`w-1.5 h-1.5 rounded-full bg-cyan-400 ${
                  isRunningAutonomous ? 'animate-ping' : ''
                }`}
              />
              <span>
                Planner → {highlightedDef.shortName}
                {isRunningAutonomous && activeCycleNumber ? ` (Cycle #${activeCycleNumber})` : ''}
              </span>
            </div>
          ) : (
            <span className="text-zinc-500">Idle</span>
          )}
          <span className="text-zinc-700">|</span>
          <span className="text-zinc-500">
            Confidence:{' '}
            <span className="text-zinc-200 font-medium">
              {Math.round(threatConfidence * 100)}%
            </span>
          </span>
          <button
            type="button"
            onClick={() => setLayoutResetNonce((n) => n + 1)}
            title="Reset node positions"
            className="p-1 rounded bg-zinc-950 border border-zinc-800 text-zinc-400 hover:text-zinc-200 hover:border-zinc-700 transition-colors"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* 2. Radial React Flow Canvas */}
      <div
        ref={canvasWrapperRef}
        className="relative w-full h-[460px] rounded-lg border border-zinc-800/80 bg-zinc-950/70 overflow-hidden"
      >
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onPaneClick={() => {
            setInspectedAgentType(null);
            setPopoverCoords(null);
          }}
          onNodeClick={(evt, node) => {
            const agentKey =
              node.id === 'planner'
                ? 'planner'
                : ((node.data as any)?.workerType as string) || node.id;

            if (inspectedAgentType === agentKey) {
              setInspectedAgentType(null);
              setPopoverCoords(null);
              return;
            }

            if (canvasWrapperRef.current) {
              const wrapperRect = canvasWrapperRef.current.getBoundingClientRect();
              const nodeEl =
                (evt.target as HTMLElement).closest('.react-flow__node') ||
                (evt.currentTarget as HTMLElement);
              const nodeRect = nodeEl.getBoundingClientRect();

              const popoverWidth = 310;
              const popoverHeight = 230;
              const nodeLeft = nodeRect.left - wrapperRect.left;
              const nodeRight = nodeRect.right - wrapperRect.left;
              const nodeTop = nodeRect.top - wrapperRect.top;
              const nodeCenterX = (nodeLeft + nodeRight) / 2;

              const left =
                nodeCenterX > wrapperRect.width * 0.52
                  ? Math.max(12, nodeLeft - popoverWidth - 14)
                  : Math.min(wrapperRect.width - popoverWidth - 12, nodeRight + 14);

              const top = Math.max(
                12,
                Math.min(wrapperRect.height - popoverHeight - 12, nodeTop - 12)
              );

              setPopoverCoords({ top, left });
            }

            setInspectedAgentType(agentKey);
          }}
          nodeTypes={nodeTypes}
          fitView
          fitViewOptions={{ padding: 0.16 }}
          nodesConnectable={false}
          elementsSelectable={false}
          zoomOnScroll={false}
          panOnScroll={false}
          panOnDrag={false}
          zoomOnPinch={false}
          zoomOnDoubleClick={false}
          preventScrolling={false}
          proOptions={{ hideAttribution: true }}
        >
          <Background color="#27272a" gap={20} size={1} />
        </ReactFlow>

        {/* Agent Functionality Info Block (opens right beside the selected agent) */}
        {inspectedAgentType && AGENT_FUNCTIONALITY_INFO[inspectedAgentType] && (
          <div
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            style={
              popoverCoords
                ? { top: `${popoverCoords.top}px`, left: `${popoverCoords.left}px`, width: '310px' }
                : { bottom: '12px', right: '12px', width: '310px' }
            }
            className="absolute z-20 max-h-[240px] overflow-y-auto rounded-lg bg-zinc-900/95 border border-cyan-500/60 shadow-2xl p-3.5 backdrop-blur space-y-2"
          >
            <div className="flex items-center justify-between border-b border-zinc-800 pb-1.5">
              <span className="text-xs font-semibold text-zinc-100">
                {AGENT_FUNCTIONALITY_INFO[inspectedAgentType].title}
              </span>
              <span className="text-[10px] font-mono text-cyan-400">
                {AGENT_FUNCTIONALITY_INFO[inspectedAgentType].capability}
              </span>
            </div>
            <p className="text-xs text-zinc-300 leading-relaxed">
              {AGENT_FUNCTIONALITY_INFO[inspectedAgentType].working}
            </p>
            <div className="text-[11px] font-mono text-zinc-400 pt-1 border-t border-zinc-800/80">
              <strong className="text-zinc-200">Outputs:</strong>{' '}
              {AGENT_FUNCTIONALITY_INFO[inspectedAgentType].outputs}
            </div>
          </div>
        )}
      </div>

      {/* 3. Cycle Bar (Click a cycle to highlight Planner -> Agent for that step) */}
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
                onClick={() =>
                  setSelectedCycleNumber((prev) => (prev === step.cycle ? null : step.cycle))
                }
                className={`px-2 py-0.5 rounded text-[11px] font-mono border transition-colors shrink-0 ${
                  isCurrent
                    ? 'bg-cyan-950/60 border-cyan-500/60 text-cyan-200 font-medium'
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
