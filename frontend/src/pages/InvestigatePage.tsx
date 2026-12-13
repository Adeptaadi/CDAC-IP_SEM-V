import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ShieldAlert,
  Play,
} from 'lucide-react';
import { workspaceClient } from '../api/workspaceClient';
import { datasetClient } from '../api/datasetClient';
import { API_BASE_URL } from '../api/client';
import { reviewClient } from '../api/reviewClient';
import { StreamLogEntry, StreamStatus } from '../types/dataset';
import {
  InvestigationWorkspaceProjection,
  KeyFinding,
  OrchestrationStep,
  PlannerDecisionRecord,
  PlannerWorkspaceState,
  ThreatSummary,
} from '../types/workspace';
import { Button } from '../components/ui/Button';
import { Badge, BadgeVariant } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { LoadingState, ErrorState, EmptyState } from '../components/ui/States';
import { StorylineCycleCard } from '../components/investigation/StorylineCycleCard';
import { ForensicDrawer } from '../components/investigation/ForensicDrawer';
import { ReplayController } from '../components/investigation/ReplayController';
import { EvidenceLedgerView } from '../components/investigation/EvidenceLedgerView';
import { PcTimelineInspector } from '../components/investigation/PcTimelineInspector';
import { AgentOrchestrationGraph } from '../components/investigation/AgentOrchestrationGraph';
import { AgentExecutionSummary } from '../components/investigation/AgentExecutionSummary';

export const InvestigatePage: React.FC = () => {
  const { id: routeInvestigationId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [showAgentGraph, setShowAgentGraph] = useState<boolean>(true);
  const [showEvidenceLedger, setShowEvidenceLedger] = useState<boolean>(false);
  const [showTimeline, setShowTimeline] = useState<boolean>(false);
  const [actionToastExpanded, setActionToastExpanded] = useState<boolean>(false);
  const isReplayMode = searchParams.get('mode') === 'replay';
  const paramCycle = searchParams.get('cycle');

  // Continuous Stream State
  const [streamStatus, setStreamStatus] = useState<StreamStatus | null>(null);
  const [streamLoaded, setStreamLoaded] = useState<boolean>(false);
  const [streamLogs, setStreamLogs] = useState<StreamLogEntry[]>([]);
  const pendingAutoRunRef = React.useRef<boolean>(false);

  // Workspace Data State
  const [workspace, setWorkspace] = useState<InvestigationWorkspaceProjection | null>(null);
  const [decisions, setDecisions] = useState<PlannerDecisionRecord[]>([]);
  const consoleView = 'canvas';
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Review & Execution Action State
  const isExecutingStep = false;
  const [isRunningAutonomous, setIsRunningAutonomous] = useState<boolean>(false);
  const [selectedAgentFilter, setSelectedAgentFilter] = useState<string | null>(null);
  const [activeCycleInfo, setActiveCycleInfo] = useState<{
    cycle: number;
    worker: string;
    status: string;
  } | null>(null);
  const autoStartedRef = React.useRef<boolean>(false);

  const [isSubmittingReview, setIsSubmittingReview] = useState<boolean>(false);
  const [reviewModalOpen, setReviewModalOpen] = useState<boolean>(false);
  const [selectedReviewDecision, setSelectedReviewDecision] = useState<'approved' | 'rejected'>('approved');
  const [analystComment, setAnalystComment] = useState<string>('');

  // Level-2 Drawer State
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const [selectedFinding, setSelectedFinding] = useState<KeyFinding | null>(null);
  const [selectedStep, setSelectedStep] = useState<OrchestrationStep | null>(null);

  // Replay State
  const [replayCycle, setReplayCycle] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [replaySpeed, setReplaySpeed] = useState<number>(1500);

  const fetchWorkspace = useCallback(async (investigationId: string, silent: boolean = false) => {
    if (!silent) setIsLoading(true);
    setError(null);
    try {
      const [projData, decData] = await Promise.all([
        workspaceClient.getWorkspace(investigationId),
        workspaceClient.getDecisions(investigationId).catch(() => [] as PlannerDecisionRecord[]),
      ]);
      setWorkspace(projData);
      setDecisions(decData || []);
    } catch (err: any) {
      setError(err?.message || 'Failed to load investigation workspace');
    } finally {
      if (!silent) setIsLoading(false);
    }
  }, []);

  // If no ID is provided in route, pick the most recent investigation
  useEffect(() => {
    if (routeInvestigationId) {
      setStreamStatus(null);
      setStreamLoaded(false);
      setStreamLogs([]);
      autoStartedRef.current = false;
      pendingAutoRunRef.current = searchParams.get('auto') === 'true';
      fetchWorkspace(routeInvestigationId);
      datasetClient
        .getStreamStatus(routeInvestigationId)
        .then((st) => {
          if (st && st.state !== 'IDLE') {
            setStreamStatus(st);
            if (st.recent_logs?.length) setStreamLogs(st.recent_logs);
          }
        })
        .catch(() => {})
        .finally(() => setStreamLoaded(true));
    } else {
      workspaceClient
        .listInvestigations(1)
        .then((list) => {
          if (list.length > 0) {
            navigate(`/investigate/${list[0].investigation_id}`, { replace: true });
          } else {
            setIsLoading(false);
          }
        })
        .catch((e) => {
          setError(e?.message || 'Failed to list investigations');
          setIsLoading(false);
        });
    }
  }, [routeInvestigationId, fetchWorkspace, navigate]);

  // Live WebSocket stream for TELEMETRY_INGESTED, STREAM_COMPLETED, and PLANNER_DECISION
  useEffect(() => {
    if (!routeInvestigationId || isReplayMode) return;
    const wsUrl = API_BASE_URL.replace(/^http/, 'ws') + `/ws/investigations/${routeInvestigationId}`;
    let ws: WebSocket | null = null;
    try {
      ws = new WebSocket(wsUrl);
      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'TELEMETRY_INGESTED' && data.event) {
            const entry = data.event as StreamLogEntry;
            setStreamLogs((prev) => {
              if (prev.some((l) => l.evidence_id === entry.evidence_id)) return prev;
              return [...prev.slice(-119), entry];
            });
            setStreamStatus((prev) => ({
              ...(prev || {
                investigation_id: routeInvestigationId,
                recent_logs: [],
              }),
              state: data.stream_state || 'STREAMING',
              total_events: data.total_events ?? prev?.total_events ?? 0,
              ingested_count: data.event_index ?? prev?.ingested_count ?? 0,
              anomalies_flagged: data.anomalies_flagged ?? prev?.anomalies_flagged ?? 0,
              progress_percent: data.progress_percent ?? prev?.progress_percent ?? 0,
              latest_event: entry,
              recent_logs: [],
            }));
          } else if (data.type === 'STREAM_COMPLETED') {
            setStreamStatus((prev) =>
              prev
                ? {
                    ...prev,
                    state: 'COMPLETED',
                    ingested_count: data.ingested_count ?? prev.ingested_count,
                    total_events: data.total_events ?? prev.total_events,
                    anomalies_flagged: data.anomalies_flagged ?? prev.anomalies_flagged,
                    progress_percent: 100,
                  }
                : null
            );
            fetchWorkspace(routeInvestigationId, true);
          } else if (data.type === 'PLANNER_DECISION') {
            fetchWorkspace(routeInvestigationId, true);
          }
        } catch {
          // ignore non-JSON WS frames
        }
      };
    } catch {
      // fallback polling handles updates
    }
    return () => {
      if (ws) ws.close();
    };
  }, [routeInvestigationId, isReplayMode, fetchWorkspace]);

  // Poll continuous stream status & workspace while telemetry is actively streaming
  useEffect(() => {
    if (!routeInvestigationId || isReplayMode) return;
    if (streamStatus?.state !== 'STREAMING' && streamStatus?.state !== 'PAUSED') return;

    const timer = setInterval(async () => {
      try {
        const st = await datasetClient.getStreamStatus(routeInvestigationId);
        if (st && st.state !== 'IDLE') {
          setStreamStatus(st);
          if (st.recent_logs?.length) {
            setStreamLogs(st.recent_logs);
          }
        }
        await fetchWorkspace(routeInvestigationId, true);
      } catch {
        // ignore transient poll errors
      }
    }, 600);

    return () => clearInterval(timer);
  }, [routeInvestigationId, isReplayMode, streamStatus?.state, fetchWorkspace]);

  // Sync replay cycle state when replay mode or cycle param changes
  useEffect(() => {
    if (isReplayMode && workspace) {
      const total = workspace.orchestration_history.length;
      if (paramCycle !== null && paramCycle !== undefined) {
        const parsed = parseInt(paramCycle, 10);
        if (!isNaN(parsed) && parsed >= 0 && parsed <= total) {
          setReplayCycle(parsed);
          return;
        }
      }
      setReplayCycle((prev) => (prev > 0 && prev <= total ? prev : total > 0 ? 1 : 0));
    }
  }, [isReplayMode, workspace, paramCycle]);

  // Replay playback timer loop
  useEffect(() => {
    let timer: any = null;
    if (isReplayMode && isPlaying && workspace) {
      const total = workspace.orchestration_history.length;
      timer = setInterval(() => {
        setReplayCycle((prev) => {
          if (prev >= total) {
            setIsPlaying(false);
            return prev;
          }
          const next = prev + 1;
          setSearchParams({ mode: 'replay', cycle: String(next) });
          return next;
        });
      }, replaySpeed);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [isReplayMode, isPlaying, workspace, replaySpeed, setSearchParams]);

  // Auto-launch autonomous execution when navigated with ?auto=true,
  // waiting for continuous ingestion to finish if a stream is active.
  useEffect(() => {
    const wantsAuto = searchParams.get('auto') === 'true' || pendingAutoRunRef.current;
    if (!wantsAuto || !workspace || autoStartedRef.current) return;

    if (searchParams.get('stream') === 'true' && !streamLoaded) {
      pendingAutoRunRef.current = true;
      return;
    }

    const isStillStreaming =
      streamStatus?.state === 'STREAMING' || streamStatus?.state === 'PAUSED';
    if (isStillStreaming) {
      pendingAutoRunRef.current = true;
      return;
    }

    autoStartedRef.current = true;
    pendingAutoRunRef.current = false;
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('auto');
    nextParams.delete('stream');
    setSearchParams(nextParams, { replace: true });
    if (workspace.threat.status === 'investigating') {
      handleRunAutonomous();
    }
  }, [searchParams, workspace, streamStatus?.state, streamLoaded]);

  // Replay Controller Handlers
  const handleSelectCycle = (cycle: number) => {
    setReplayCycle(cycle);
    setIsPlaying(false);
    setSearchParams({ mode: 'replay', cycle: String(cycle) });
  };

  const handlePreviousCycle = () => {
    if (replayCycle > 0) {
      handleSelectCycle(replayCycle - 1);
    }
  };

  const handleNextCycle = () => {
    const total = workspace?.orchestration_history.length || 0;
    if (replayCycle < total) {
      handleSelectCycle(replayCycle + 1);
    }
  };

  const handleTogglePlay = () => {
    const total = workspace?.orchestration_history.length || 0;
    if (replayCycle >= total && !isPlaying) {
      setReplayCycle(0);
      setSearchParams({ mode: 'replay', cycle: '0' });
    }
    setIsPlaying(!isPlaying);
  };

  const handleExitReplay = () => {
    setIsPlaying(false);
    setSearchParams({});
  };

  const handleEnterReplay = () => {
    const total = workspace?.orchestration_history.length || 0;
    setSearchParams({ mode: 'replay', cycle: String(total > 0 ? 1 : 0) });
  };

  // Live execution handlers
  const handleRunAutonomous = async () => {
    if (isReplayMode || !workspace?.threat.investigation_id || isRunningAutonomous || isExecutingStep) return;

    const invId = workspace.threat.investigation_id;
    let currentStatus = workspace.threat.status;
    let currentCycle = workspace.threat.current_cycle;
    // Dynamic Agentic Loop: runs until the agent swarm achieves goal convergence or initiates escalation.
    // Uses safety bound (MAX_SAFETY_CYCLES = 15) purely as an emergency circuit-breaker.
    const MAX_SAFETY_CYCLES = 15;

    // If already completed or closed, switch to chronological replay
    if (currentStatus === 'completed' || currentStatus === 'closed' || currentStatus === 'escalated') {
      handleEnterReplay();
      setIsPlaying(true);
      return;
    }

    setIsRunningAutonomous(true);
    setError(null);

    try {
      while (currentStatus === 'investigating' && currentCycle < MAX_SAFETY_CYCLES) {
        setActiveCycleInfo({
          cycle: currentCycle + 1,
          worker: 'planner',
          status: 'Evaluating evidence graph and selecting optimal specialized agent...',
        });

        await new Promise((resolve) => setTimeout(resolve, 500));

        const stepRes = await workspaceClient.executeStep(invId);
        const selectedWorker = stepRes?.selected_worker || 'worker';

        setActiveCycleInfo({
          cycle: stepRes?.cycle_number || currentCycle + 1,
          worker: selectedWorker,
          status: `Active Worker: ${selectedWorker.toUpperCase()} executed capability and published findings.`,
        });

        await fetchWorkspace(invId, true);
        currentCycle = stepRes?.cycle_number ?? (currentCycle + 1);

        if (stepRes?.status && stepRes.status !== 'investigating') {
          currentStatus = stepRes.status;
          break;
        }

        // Visual pacing between cycles (1.3s) so analyst observes findings in real-time
        await new Promise((resolve) => setTimeout(resolve, 1300));
      }
    } catch (err: any) {
      setError(err?.message || 'Autonomous execution failed');
    } finally {
      setActiveCycleInfo(null);
      setIsRunningAutonomous(false);
    }
  };

  const handleSubmitReviewDecision = async () => {
    if (isReplayMode || !workspace?.human_review?.review_id) return;
    setIsSubmittingReview(true);
    try {
      await reviewClient.submitDecision(workspace.human_review.review_id, {
        decision: selectedReviewDecision,
        analyst_comments: analystComment
          ? `${analystComment} [SOC Analyst Review]`
          : 'Authorized by SOC Analyst via Sentinel Agentic Workspace',
      });
      setReviewModalOpen(false);
      await fetchWorkspace(workspace.threat.investigation_id, true);
    } catch (err: any) {
      setError(err?.message || 'Failed to submit review decision');
    } finally {
      setIsSubmittingReview(false);
    }
  };

  // Drawer handlers
  const handleSelectFinding = (finding: KeyFinding) => {
    setSelectedFinding(finding);
    setSelectedStep(null);
    setDrawerOpen(true);
  };

  const handleInspectStep = (step: OrchestrationStep) => {
    setSelectedStep(step);
    setSelectedFinding(null);
    setDrawerOpen(true);
  };

  // Sliced projection for Replay Mode
  const displayedWorkspace = useMemo(() => {
    if (!workspace) return null;
    if (!isReplayMode) return workspace;

    const totalSteps = workspace.orchestration_history.length;
    const K = Math.min(replayCycle, totalSteps);
    const historicalSteps = workspace.orchestration_history.slice(0, K);

    let historicalConfidence = workspace.threat.confidence;
    if (K === 0) {
      historicalConfidence = workspace.orchestration_history[0]?.confidence_before ?? 0.15;
    } else if (K > 0 && historicalSteps.length >= K) {
      historicalConfidence = historicalSteps[K - 1]?.confidence_after ?? workspace.threat.confidence;
    }

    const historicalThreat: ThreatSummary = {
      ...workspace.threat,
      current_cycle: K,
      confidence: historicalConfidence,
      status: K < totalSteps ? 'investigating' : workspace.threat.status,
    };

    const activeDecisions = decisions.filter((d) => d.cycle_number <= K);
    const activeDecisionIds = new Set(activeDecisions.map((d) => d.decision_id));

    const historicalFindings = workspace.key_findings.filter((f) => {
      if (!f.provenance.planner_decision_id) return true;
      return activeDecisionIds.has(f.provenance.planner_decision_id);
    });

    const activeStep = K > 0 ? historicalSteps[K - 1] : null;
    const historicalPlanner: PlannerWorkspaceState = {
      ...workspace.planner,
      current_observation:
        activeStep?.observation ||
        'Baseline telemetry ingested. Autonomous Planner ready to evaluate evidence.',
      decision_rationale: activeStep?.rationale || null,
      is_replanning: activeStep ? Boolean(activeStep.is_replanning) : false,
      active_capability: activeStep
        ? {
            name: activeStep.selected_capability || `${activeStep.selected_worker}.execute`,
            worker_type: activeStep.selected_worker || 'system',
            status: 'completed',
          }
        : null,
    };

    return {
      ...workspace,
      threat: historicalThreat,
      planner: historicalPlanner,
      key_findings: historicalFindings,
      orchestration_history: historicalSteps,
    };
  }, [workspace, isReplayMode, replayCycle, decisions]);

  const enrichedSteps = useMemo(() => {
    if (!displayedWorkspace) return [];
    const workerCountsSoFar: Record<string, number> = {};
    return (displayedWorkspace.orchestration_history || []).map((step) => {
      const worker = step.selected_worker || 'system';
      workerCountsSoFar[worker] = (workerCountsSoFar[worker] || 0) + 1;
      const executionCount = workerCountsSoFar[worker];
      const isRevisit = executionCount > 1;
      const isReplan =
        Boolean(step.is_replanning) ||
        step.decision_type === 'replan' ||
        Boolean(step.replan_reason) ||
        (displayedWorkspace.planner.is_replanning && step.cycle === displayedWorkspace.orchestration_history.length);

      return {
        step,
        executionCount,
        isRevisit,
        isReplan,
        replanReason: step.replan_reason || null,
      };
    });
  }, [displayedWorkspace]);

  // Filter enriched steps if agent filter is selected
  const displayedEnrichedSteps = useMemo(() => {
    if (!selectedAgentFilter) return enrichedSteps;
    return enrichedSteps.filter(
      (s) => s.step.selected_worker?.toLowerCase() === selectedAgentFilter.toLowerCase()
    );
  }, [enrichedSteps, selectedAgentFilter]);

  // Aggregate entities by type for the Attack Surface Card
  const entitiesByType = useMemo(() => {
    const hosts = new Set<string>();
    const ips = new Set<string>();
    const procs = new Set<string>();

    if (!displayedWorkspace) {
      return { hosts: ['WORKSTATION-04'], ips: ['13.58.225.34 (C2 Node)'], processes: [] };
    }

    (displayedWorkspace.threat.affected_entities || []).forEach((ent: any) => {
      if (ent.type === 'host') hosts.add(ent.label);
      else if (ent.type === 'ip') ips.add(ent.label);
      else if (ent.type === 'process') procs.add(ent.label);
    });

    const addEntities = (targetSet: Set<string>, val: any) => {
      if (!val) return;
      if (Array.isArray(val)) {
        val.forEach((item) => {
          if (typeof item === 'string' && item.trim()) targetSet.add(item.trim());
        });
      } else if (typeof val === 'string' && val.trim()) {
        val.split(/\s+/).forEach((item) => {
          if (item.trim()) targetSet.add(item.trim());
        });
      }
    };

    (displayedWorkspace.key_findings || []).forEach((f) => {
      const refs = (f.entity_refs as any) || {};
      addEntities(hosts, refs.hosts);
      addEntities(ips, refs.ips);
      addEntities(procs, refs.processes);
    });

    if (hosts.size === 0) hosts.add('WORKSTATION-04');
    if (ips.size === 0) ips.add('13.58.225.34 (C2 Node)');

    return {
      hosts: Array.from(hosts),
      ips: Array.from(ips),
      processes: Array.from(procs),
    };
  }, [displayedWorkspace]);

  if (isLoading) {
    return <LoadingState message="Loading agentic investigation workspace..." className="min-h-[500px]" />;
  }

  if (error && !workspace) {
    return (
      <div className="p-8 max-w-2xl mx-auto">
        <ErrorState
          title="Investigation Error"
          message={error}
          onRetry={() => routeInvestigationId && fetchWorkspace(routeInvestigationId)}
        />
      </div>
    );
  }

  if (!displayedWorkspace) {
    return (
      <EmptyState
        title="No Investigation Found"
        description="Select a threat scenario from the Simulate page to launch an investigation."
        action={
          <Button variant="primary" onClick={() => navigate('/simulate')}>
            Go to Simulate
          </Button>
        }
      />
    );
  }

  const { threat, planner: _planner, key_findings, orchestration_history, recommendation } = displayedWorkspace;

  const severityBadgeVariant: BadgeVariant =
    threat.severity === 'critical'
      ? 'critical'
      : threat.severity === 'high'
      ? 'high'
      : threat.severity === 'medium'
      ? 'medium'
      : 'low';

  const latestStep = orchestration_history.length > 0 ? orchestration_history[orchestration_history.length - 1] : null;
  const latestDecision = decisions.length > 0 ? decisions[decisions.length - 1] : null;
  const currentUtilityScores = latestDecision?.utility_scores || null;

  return (
    <div className="flex-1 flex flex-col w-full bg-zinc-950 overflow-hidden">
      {/* Replay Controller Toolbar (When in Replay Mode) */}
      {isReplayMode && (
        <ReplayController
          currentCycle={replayCycle}
          totalCycles={workspace?.orchestration_history.length || 0}
          steps={workspace?.orchestration_history || []}
          isPlaying={isPlaying}
          replaySpeed={replaySpeed}
          onPrevious={handlePreviousCycle}
          onNext={handleNextCycle}
          onTogglePlay={handleTogglePlay}
          onSelectCycle={handleSelectCycle}
          onChangeSpeed={setReplaySpeed}
          onExitReplay={handleExitReplay}
        />
      )}

      {/* Header Bar */}
      <section className={`border-b px-5 py-3 shrink-0 ${
        isReplayMode ? 'border-amber-700/40 bg-amber-950/20' : 'bg-zinc-950 border-zinc-800'
      }`}>
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          {/* Left: Incident Title & Meta */}
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded border border-zinc-800 bg-zinc-900 flex items-center justify-center text-zinc-300 shrink-0">
              <ShieldAlert className="w-4 h-4 text-zinc-300" />
            </div>

            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-sm font-semibold text-zinc-100">{threat.title}</h1>
                <Badge variant={severityBadgeVariant} size="sm">
                  {threat.severity}
                </Badge>
                <span className="text-xs text-zinc-400 font-mono">
                  {threat.status === 'investigating'
                    ? 'Investigating'
                    : threat.status === 'completed'
                    ? 'Completed'
                    : threat.status}
                </span>
                {isReplayMode && (
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-800">
                    Replay #{replayCycle}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 text-xs text-zinc-500 font-mono mt-0.5">
                <span>Target: {threat.affected_entities?.[0]?.label || 'WORKSTATION-04'}</span>
                <span>·</span>
                <span>Cycle {threat.current_cycle}</span>
              </div>
            </div>
          </div>

          {/* Right: Confidence & Actions */}
          <div className="flex items-center gap-4">
            {/* Confidence */}
            <div className="flex items-center gap-2.5 bg-zinc-900 border border-zinc-800 px-3 py-1.5 rounded text-xs font-mono">
              <span className="text-zinc-500">Confidence</span>
              <div className="w-16 bg-zinc-800 h-1.5 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-200 ${
                    threat.confidence >= 0.8
                      ? 'bg-emerald-500'
                      : threat.confidence >= 0.5
                      ? 'bg-blue-500'
                      : 'bg-zinc-500'
                  }`}
                  style={{ width: `${Math.round(threat.confidence * 100)}%` }}
                />
              </div>
              <span className="font-semibold text-zinc-200">
                {Math.round(threat.confidence * 100)}%
              </span>
            </div>

            {/* Actions */}
            {!isReplayMode ? (
              <div className="flex items-center gap-1.5">
                <Button
                  variant="primary"
                  size="sm"
                  icon={<Play className="w-3.5 h-3.5 fill-current" />}
                  isLoading={isRunningAutonomous}
                  disabled={isExecutingStep}
                  onClick={handleRunAutonomous}
                >
                  {threat.status === 'completed' || threat.status === 'closed' || threat.status === 'escalated'
                    ? 'Replay'
                    : 'Run autonomous'}
                </Button>
              </div>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                onClick={handleExitReplay}
              >
                Exit replay
              </Button>
            )}

          </div>
        </div>
      </section>

      {/* Main Workspace Stage */}
      <div className="flex-1 overflow-y-auto p-5 pb-24 max-w-7xl mx-auto w-full">
        {/* Quick Access View Toggles Above Agent Graph */}
        <div className="mb-4 flex flex-wrap items-center justify-start gap-2">
          <button
            type="button"
            onClick={() => setShowTimeline((prev) => !prev)}
            className="px-3.5 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-sm text-zinc-300 transition-colors"
          >
            {showTimeline ? 'Hide Ingestion Timeline' : 'Show Ingestion Timeline'}
          </button>
          <button
            type="button"
            onClick={() => setShowEvidenceLedger((prev) => !prev)}
            className="px-3.5 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-sm text-zinc-300 transition-colors"
          >
            {showEvidenceLedger
              ? `Hide Evidence (${key_findings.length})`
              : `Show Evidence (${key_findings.length})`}
          </button>
          <button
            type="button"
            onClick={() => setShowAgentGraph((prev) => !prev)}
            className="px-3.5 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-sm text-zinc-300 transition-colors"
          >
            {showAgentGraph ? 'Hide Agent Graph' : 'Show Agent Graph'}
          </button>
        </div>

        {showEvidenceLedger && (
          <div className="mb-5">
            <EvidenceLedgerView
              findings={key_findings}
              onSelectFinding={handleSelectFinding}
              selectedFindingId={selectedFinding?.finding_id}
              newFindingIds={new Set()}
            />
          </div>
        )}

        {showTimeline && (
          consoleView === 'canvas' ? (
          <div className="mb-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* COLUMN 1: Storyline Feed */}
            <div className="lg:col-span-12 space-y-3">
              {isRunningAutonomous && activeCycleInfo && (
                <div className="p-2.5 bg-zinc-900 border border-blue-500/50 rounded-lg flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                    <span className="font-mono text-zinc-200">
                      Cycle {activeCycleInfo.cycle} · {activeCycleInfo.worker}
                    </span>
                    <span className="text-zinc-400">({activeCycleInfo.status})</span>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between border-b border-zinc-800/80 pb-2">
                <div className="flex items-center gap-2">
                  <h2 className="text-xs font-medium text-zinc-200">
                    Investigation timeline
                  </h2>
                  {selectedAgentFilter && (
                    <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-zinc-800 text-zinc-300">
                      Filter: {selectedAgentFilter}
                    </span>
                  )}
                </div>
                <span className="text-[11px] font-mono text-zinc-500">
                  {displayedEnrichedSteps.length} of {orchestration_history.length} cycles
                </span>
              </div>

              {displayedEnrichedSteps.length === 0 ? (
                <EmptyState
                  title={selectedAgentFilter ? `No cycles for ${selectedAgentFilter}` : 'Telemetry ingested'}
                  description={
                    selectedAgentFilter
                      ? 'The selected specialized worker was not dispatched for this scenario.'
                      : "Telemetry loaded. Click 'Run autonomous' to begin."
                  }
                  action={
                    selectedAgentFilter ? (
                      <Button variant="secondary" size="sm" onClick={() => setSelectedAgentFilter(null)}>
                        Clear filter
                      </Button>
                    ) : (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={handleRunAutonomous}
                        icon={<Play className="w-3.5 h-3.5 fill-current" />}
                      >
                        Start autonomous run
                      </Button>
                    )
                  }
                />
              ) : (
                <div className="space-y-3 relative before:absolute before:inset-0 before:left-3.5 before:w-px before:bg-zinc-800">
                  {displayedEnrichedSteps.map(({ step, executionCount, isRevisit, isReplan, replanReason }) => (
                    <StorylineCycleCard
                      key={`${step.cycle}-${step.selected_worker}-${executionCount}`}
                      step={step}
                      executionCount={executionCount}
                      isRevisit={isRevisit}
                      isReplan={isReplan}
                      replanReason={replanReason}
                      isCurrentReplayStep={isReplayMode && replayCycle === step.cycle}
                      onInspect={() => handleInspectStep(step)}
                    />
                  ))}
                </div>
              )}
            </div>

          </div>
        ) : (
          <div className="mb-5">
            <EvidenceLedgerView
              findings={key_findings}
              onSelectFinding={handleSelectFinding}
              selectedFindingId={selectedFinding?.finding_id}
              newFindingIds={new Set()}
            />
          </div>
        ))}

        {/* Priority #1: Agent Graph denoting which agent is actively working */}
        {showAgentGraph && (
          <AgentOrchestrationGraph
            orchestrationHistory={orchestration_history}
            decisions={decisions}
            activeWorker={
              isRunningAutonomous
                ? activeCycleInfo?.worker || null
                : isReplayMode && replayCycle > 0
                ? (orchestration_history[replayCycle - 1]?.selected_worker || null)
                : (latestStep?.selected_worker || null)
            }
            isRunningAutonomous={isRunningAutonomous}
            activeCycleNumber={activeCycleInfo?.cycle}
            threatConfidence={threat.confidence}
            utilityScores={currentUtilityScores}
            onSelectAgentFilter={setSelectedAgentFilter}
            selectedAgentFilter={selectedAgentFilter}
          />
        )}

        {/* Priority #2: Continuous Attack Timeline & Collapsible Engine Inspector */}
        <PcTimelineInspector
          threat={threat}
          findings={key_findings}
          orchestrationHistory={orchestration_history}
          decisions={decisions}
          entitiesByType={entitiesByType}
          streamStatus={streamStatus}
          streamLogs={streamLogs}
          onPauseStream={() =>
            routeInvestigationId &&
            datasetClient.pauseStream(routeInvestigationId).then(setStreamStatus).catch(() => {})
          }
          onResumeStream={() =>
            routeInvestigationId &&
            datasetClient.resumeStream(routeInvestigationId).then(setStreamStatus).catch(() => {})
          }
        />

        {/* Everything Else Follows: What Agents Performed on Ingested Telemetry */}
        <AgentExecutionSummary
          steps={orchestration_history}
          decisions={decisions}
          activeCycleInfo={activeCycleInfo}
          isRunningAutonomous={isRunningAutonomous}
          ingestedCount={streamStatus?.ingested_count || key_findings.length}
          onInspectStep={handleInspectStep}
        />
      </div>

      {/* Forensic Drawer */}
      <ForensicDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        finding={selectedFinding}
        step={selectedStep}
        decision={selectedStep ? decisions.find((d) => d.cycle_number === selectedStep.cycle) : null}
      />

      {/* Persistent Right-Side "Take Action" Toast when review/action is pending */}
      {workspace &&
        (workspace.human_review?.status === 'pending' ||
          (threat.status === 'completed' &&
            Boolean(workspace.recommendation) &&
            workspace.human_review?.status !== 'approved' &&
            workspace.human_review?.status !== 'rejected')) && (
        <div className="fixed bottom-12 right-6 z-40">
          {!actionToastExpanded ? (
            <button
              type="button"
              onClick={() => setActionToastExpanded(true)}
              className="flex items-center gap-2.5 px-4 py-2.5 rounded-full bg-amber-950/90 hover:bg-amber-900 border border-amber-700/80 text-amber-200 text-sm font-medium shadow-lg backdrop-blur transition-all"
            >
              <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
              <span>Take Action</span>
            </button>
          ) : (
            <div className="w-80 rounded-xl bg-zinc-900 border border-zinc-700 shadow-2xl p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-zinc-800 pb-2">
                <span className="text-xs font-mono uppercase text-amber-400">
                  Recommended Action
                </span>
                <button
                  type="button"
                  onClick={() => setActionToastExpanded(false)}
                  className="text-xs text-zinc-400 hover:text-zinc-200 px-1.5 py-0.5 rounded hover:bg-zinc-800"
                >
                  Close
                </button>
              </div>
              <p className="text-sm text-zinc-200 leading-snug">
                {workspace.recommendation?.action ||
                  'Isolate affected host and block C2 IP'}
              </p>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedReviewDecision('approved');
                    setReviewModalOpen(true);
                  }}
                  className="flex-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium transition-colors"
                >
                  Approve
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedReviewDecision('rejected');
                    setReviewModalOpen(true);
                  }}
                  className="flex-1 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-medium border border-zinc-700 transition-colors"
                >
                  Reject
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Human Review Modal */}
      <Modal
        isOpen={reviewModalOpen}
        onClose={() => setReviewModalOpen(false)}
        title="Confirm Operational Action"
      >
        <div className="space-y-4 text-xs">
          <p className="text-zinc-300">
            You are about to{' '}
            <strong className={selectedReviewDecision === 'approved' ? 'text-emerald-400' : 'text-rose-400'}>
              {selectedReviewDecision.toUpperCase()}
            </strong>{' '}
            the recommended response:
          </p>
          <div className="p-3 bg-zinc-950 rounded border border-zinc-800 font-semibold text-zinc-100">
            {recommendation?.action}
          </div>
          <div>
            <label className="text-zinc-400 block mb-1">Analyst Justification / Comments:</label>
            <textarea
              value={analystComment}
              onChange={(e) => setAnalystComment(e.target.value)}
              placeholder="e.g. Authorized host isolation following validated Ares C2 outbound connections."
              className="w-full bg-zinc-950 border border-zinc-800 rounded p-2 text-zinc-200 focus:outline-none focus:border-blue-500"
              rows={3}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setReviewModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant={selectedReviewDecision === 'approved' ? 'primary' : 'danger'}
              isLoading={isSubmittingReview}
              onClick={handleSubmitReviewDecision}
            >
              Confirm {selectedReviewDecision === 'approved' ? 'Approval' : 'Rejection'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
