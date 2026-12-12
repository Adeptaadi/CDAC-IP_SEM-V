import React, { useState, useEffect } from 'react';
import { RefreshCw, Play } from 'lucide-react';
import { systemClient } from '../api/systemClient';
import { evaluationClient } from '../api/evaluationClient';
import { SystemHealthResponse } from '../types/system';
import { AggregateEvaluationMetrics } from '../types/evaluation';
import { Card, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { LoadingState } from '../components/ui/States';

export const SystemPage: React.FC = () => {
  const [health, setHealth] = useState<SystemHealthResponse | null>(null);
  const [evalSummary, setEvalSummary] = useState<AggregateEvaluationMetrics | null>(null);
  const [isLoadingHealth, setIsLoadingHealth] = useState<boolean>(true);
  const [isLoadingEval, setIsLoadingEval] = useState<boolean>(true);
  const [isTriggeringEval, setIsTriggeringEval] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const fetchHealth = async () => {
    setIsLoadingHealth(true);
    try {
      const data = await systemClient.getHealthDependencies();
      setHealth(data);
    } catch (e: any) {
      setError(e.message || 'Failed to fetch dependency health');
    } finally {
      setIsLoadingHealth(false);
    }
  };

  const fetchEvalSummary = async () => {
    setIsLoadingEval(true);
    try {
      const data = await evaluationClient.getAggregateSummary();
      setEvalSummary(data);
    } catch (e: any) {
      console.warn('Evaluation summary empty or unseeded', e);
    } finally {
      setIsLoadingEval(false);
    }
  };

  useEffect(() => {
    fetchHealth();
    fetchEvalSummary();
  }, []);

  const handleRunEvaluation = async () => {
    setIsTriggeringEval(true);
    try {
      await evaluationClient.triggerEvaluationRun();
      await fetchEvalSummary();
    } catch (e: any) {
      setError(e.message || 'Failed to trigger evaluation run');
    } finally {
      setIsTriggeringEval(false);
    }
  };

  const capabilities = [
    { name: 'Detection Worker', id: 'detection.execute', role: 'Telemetry ingest & anomaly pattern triage', status: 'operational' },
    { name: 'Correlation Worker', id: 'correlation.execute', role: 'Entity graph linkage & timeline ordering', status: 'operational' },
    { name: 'Investigation Worker', id: 'investigation.execute', role: 'Hypothesis generation & vector search', status: 'operational' },
    { name: 'Response Worker', id: 'response.execute', role: 'Grounded containment action & blast-radius checks', status: 'operational' },
    { name: 'Reporting Worker', id: 'reporting.execute', role: 'Forensic Markdown synthesis', status: 'operational' },
  ];

  return (
    <div className="flex-1 p-6 max-w-5xl mx-auto w-full space-y-5">
      {/* Header */}
      <div className="border-b border-zinc-800 pb-3 flex items-center justify-between">
        <div>
          <h1 className="text-sm font-semibold text-zinc-100">
            System & Diagnostics
          </h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            Service dependencies, agent registry, and evaluation metrics.
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          icon={<RefreshCw className="w-3.5 h-3.5" />}
          onClick={() => {
            fetchHealth();
            fetchEvalSummary();
          }}
        >
          Refresh
        </Button>
      </div>

      {error && (
        <div className="bg-rose-950/30 border border-rose-800 text-rose-300 text-xs px-3 py-2 rounded flex items-center justify-between">
          <span>{error}</span>
          <Button variant="ghost" size="sm" onClick={() => setError(null)}>Dismiss</Button>
        </div>
      )}

      {/* 1. Services Health */}
      <div className="space-y-2">
        <h2 className="text-xs font-medium text-zinc-300">
          Services
        </h2>

        {isLoadingHealth ? (
          <LoadingState message="Checking services..." className="py-4" />
        ) : health ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {Object.entries(health.dependencies).map(([key, dep]) => {
              const isHealthy = dep.status === 'healthy' || dep.status === 'online';
              return (
                <div key={key} className="p-3 bg-zinc-900 border border-zinc-800 rounded-lg flex flex-col justify-between">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-mono font-medium text-zinc-200 capitalize">{key}</span>
                    <Badge variant={isHealthy ? 'success' : 'high'} size="sm">
                      {dep.status}
                    </Badge>
                  </div>
                  <div className="text-[10px] font-mono text-zinc-500 space-y-0.5">
                    {dep.latency_ms !== undefined && <div>Latency: {dep.latency_ms}ms</div>}
                    {dep.engine && <div>Engine: {dep.engine}</div>}
                    {dep.provider && <div>Provider: {dep.provider}</div>}
                  </div>
                </div>
              );
            })}
          </div>
        ) : null}
      </div>

      {/* 2. Agent Registry */}
      <Card>
        <CardHeader
          title="Agent Registry"
          description="Active specialized workers managed by the planner"
          action={<span className="text-xs font-mono text-zinc-400">5 active</span>}
        />
        <div className="divide-y divide-zinc-850">
          {capabilities.map((cap) => (
            <div key={cap.id} className="py-2.5 flex items-center justify-between text-xs font-mono">
              <div>
                <span className="font-medium text-zinc-200">{cap.name}</span>
                <span className="text-zinc-500 ml-2 text-[10px]">({cap.id})</span>
                <p className="text-zinc-400 font-sans text-[11px] mt-0.5">{cap.role}</p>
              </div>
              <Badge variant="success" size="sm" dot>
                {cap.status}
              </Badge>
            </div>
          ))}
        </div>
      </Card>

      {/* 3. Benchmark Metrics */}
      <Card>
        <CardHeader
          title="Benchmark Evaluation (CSE-CIC-IDS2018)"
          action={
            <Button
              variant="primary"
              size="sm"
              icon={<Play className="w-3.5 h-3.5" />}
              isLoading={isTriggeringEval}
              onClick={handleRunEvaluation}
            >
              Run evaluation
            </Button>
          }
        />

        {isLoadingEval ? (
          <LoadingState message="Loading metrics..." className="py-4" />
        ) : evalSummary ? (
          <div className="space-y-3 font-mono text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="bg-zinc-950 p-3 rounded border border-zinc-800">
                <span className="text-zinc-500 text-[10px] uppercase">Runs</span>
                <div className="text-base font-semibold text-zinc-100 mt-1">{evalSummary.total_evaluation_runs}</div>
              </div>
              <div className="bg-zinc-950 p-3 rounded border border-zinc-800">
                <span className="text-zinc-500 text-[10px] uppercase">Confidence delta</span>
                <div className="text-base font-semibold text-zinc-100 mt-1">{((evalSummary.average_confidence_delta || 0) * 100).toFixed(1)}%</div>
              </div>
              <div className="bg-zinc-950 p-3 rounded border border-zinc-800">
                <span className="text-zinc-500 text-[10px] uppercase">Avg cycles</span>
                <div className="text-base font-semibold text-zinc-100 mt-1">{(evalSummary.average_planning_cycles || 0).toFixed(1)}</div>
              </div>
              <div className="bg-zinc-950 p-3 rounded border border-zinc-800">
                <span className="text-zinc-500 text-[10px] uppercase">Worker success</span>
                <div className="text-base font-semibold text-zinc-100 mt-1">{((evalSummary.overall_worker_success_rate || 0) * 100).toFixed(0)}%</div>
              </div>
            </div>
          </div>
        ) : (
          <p className="text-xs text-zinc-500 font-mono py-2">No evaluation runs recorded yet.</p>
        )}
      </Card>
    </div>
  );
};
