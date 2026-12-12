import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { datasetClient } from '../api/datasetClient';
import { evaluationClient } from '../api/evaluationClient';
import { ScenarioMetadata } from '../types/dataset';
import { Button } from '../components/ui/Button';
import { LoadingState, ErrorState } from '../components/ui/States';

export const SimulatePage: React.FC = () => {
  const navigate = useNavigate();
  const [scenarios, setScenarios] = useState<ScenarioMetadata[]>([]);
  const [selectedScenarioId, setSelectedScenarioId] = useState<string>('botnet_c2');
  const [selectedAttackIdx, setSelectedAttackIdx] = useState<number>(0);
  const executionMode = 'autonomous' as const;

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isLaunching, setIsLaunching] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const fetchScenarios = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await datasetClient.getScenarios();
      setScenarios(data);
      if (data.length > 0 && !data.some((s) => s.scenario_id === selectedScenarioId)) {
        setSelectedScenarioId(data[0].scenario_id);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load scenarios');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchScenarios();
  }, []);

  const handleLaunchInvestigation = async (scen: ScenarioMetadata) => {
    if (isLaunching) return;
    setIsLaunching(true);
    setError(null);

    try {
      await datasetClient.prepareScenario(scen.scenario_id);
      const evalRes = await evaluationClient.triggerEvaluationRun(scen.scenario_id, 0);

      const newInvId =
        evalRes?.results?.[0]?.investigation?.investigation_id ||
        evalRes?.result?.investigation?.investigation_id ||
        evalRes?.investigation?.investigation_id;

      if (!newInvId) {
        throw new Error('Failed to obtain investigation ID from backend');
      }

      if (executionMode === 'autonomous') {
        navigate(`/investigate/${newInvId}?auto=true`);
      } else {
        navigate(`/investigate/${newInvId}`);
      }
    } catch (err: any) {
      const errMsg =
        typeof err?.response?.data?.message === 'string'
          ? err.response.data.message
          : err?.response?.data?.detail
          ? typeof err.response.data.detail === 'string'
            ? err.response.data.detail
            : JSON.stringify(err.response.data.detail)
          : err?.message || 'Failed to launch investigation';
      setError(errMsg);
      setIsLaunching(false);
    }
  };

  if (isLoading) {
    return (
      <LoadingState
        message="Loading threat scenarios..."
        className="min-h-[400px]"
      />
    );
  }

  if (error && scenarios.length === 0) {
    return (
      <div className="p-8 max-w-xl mx-auto">
        <ErrorState
          title="Service Unavailable"
          message={error}
          onRetry={fetchScenarios}
        />
      </div>
    );
  }

  return (
    <div className="flex-1 p-6 max-w-3xl mx-auto w-full space-y-4">
      {/* Header */}
      <div className="border-b border-zinc-800 pb-3 flex items-center justify-between">
        <div>
          <h1 className="text-sm font-semibold text-zinc-100">
            Threat Scenarios
          </h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            Select a benchmark scenario to simulate an investigation.
          </p>
        </div>
        <span className="text-xs font-mono text-zinc-500">
          CSE-CIC-IDS2018
        </span>
      </div>

      {error && (
        <div className="bg-rose-950/30 border border-rose-800 text-rose-300 text-xs px-3 py-2 rounded flex items-center justify-between">
          <span className="truncate">{error}</span>
          <Button variant="ghost" size="sm" onClick={() => setError(null)}>
            Dismiss
          </Button>
        </div>
      )}

      {/* Categorized Scenario List */}
      <div className="space-y-6">
        {[
          {
            category: 'Real-World Continuous Stream',
            ids: ['real_world'],
          },
          {
            category: 'Endpoint & Lateral Movement',
            ids: ['infiltration', 'botnet_c2'],
          },
          {
            category: 'Credential & Perimeter Attacks',
            ids: ['brute_force', 'dos_goldeneye'],
          },
          {
            category: 'Web & Application Attacks',
            ids: ['web_attacks'],
          },
        ].map((group) => {
          const groupScenarios = scenarios.filter((s) =>
            group.ids.includes(s.scenario_id)
          );
          if (groupScenarios.length === 0) return null;

          return (
            <div key={group.category} className="space-y-2.5">
              <h2 className="text-xs font-mono uppercase tracking-wider text-zinc-400 px-1">
                {group.category}
              </h2>
              <div className="space-y-2">
                {groupScenarios.map((scen) => {
          const isSelected = scen.scenario_id === selectedScenarioId;

          return (
            <div
              key={scen.scenario_id}
              className={`rounded-lg border transition-colors overflow-hidden ${
                isSelected
                  ? 'bg-zinc-900 border-zinc-700'
                  : 'bg-zinc-900/40 border-zinc-800/80 hover:border-zinc-700'
              }`}
            >
              {/* Row Header */}
              <div
                onClick={() => setSelectedScenarioId(isSelected ? '' : scen.scenario_id)}
                className="p-3 flex items-center justify-between gap-3 cursor-pointer select-none"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-xs font-medium text-zinc-200">{scen.name}</h3>
                  </div>
                  <p className="text-xs text-zinc-400 line-clamp-1 mt-0.5">
                    {scen.description}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {isSelected ? (
                    <ChevronUp className="w-4 h-4 text-zinc-400" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-zinc-600" />
                  )}
                </div>
              </div>

              {/* Detail drawer (when selected) */}
              {isSelected && (
                <div className="border-t border-zinc-800 bg-zinc-950/60 p-3.5 space-y-3">
                  <div>
                    <span className="text-[10px] font-mono uppercase text-zinc-500 block mb-1">
                      Hypothesis target
                    </span>
                    <p className="text-xs text-zinc-300 bg-zinc-900 p-2 rounded border border-zinc-800 font-mono">
                      "{scen.gold_hypothesis}"
                    </p>
                  </div>

                  {/* Real-World Continuous Stream Attack Selector (Only for real_world scenario) */}
                  {scen.scenario_id === 'real_world' && (scen as any).attacks?.length > 0 && (
                    <div className="space-y-1.5">
                      <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                        Select Stream Segment ({(scen as any).log_count ?? 87} total logs)
                      </span>
                      <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
                        <button
                          type="button"
                          onClick={() => setSelectedAttackIdx(0)}
                          className={`w-full px-3 py-2 rounded border text-left text-xs flex items-center justify-between transition-colors ${
                            selectedAttackIdx === 0
                              ? 'bg-zinc-800 border-zinc-600 text-zinc-100'
                              : 'bg-zinc-950/60 border-zinc-850 text-zinc-400 hover:border-zinc-700'
                          }`}
                        >
                          <span>Full Continuous Stream</span>
                          <span className="font-mono text-[11px] text-zinc-400">
                            {(scen as any).log_count ?? 87} logs
                          </span>
                        </button>
                        {((scen as any).attacks as Array<{ attack_id: string; name: string; log_count: number }>).map(
                          (atk, aIdx) => (
                            <button
                              key={atk.attack_id}
                              type="button"
                              onClick={() => setSelectedAttackIdx(aIdx + 1)}
                              className={`w-full px-3 py-2 rounded border text-left text-xs flex items-center justify-between transition-colors ${
                                selectedAttackIdx === aIdx + 1
                                  ? 'bg-zinc-800 border-zinc-600 text-zinc-100'
                                  : 'bg-zinc-950/60 border-zinc-850 text-zinc-400 hover:border-zinc-700'
                              }`}
                            >
                              <span>{atk.name}</span>
                              <span className="font-mono text-[11px] text-zinc-400">
                                {atk.log_count} logs
                              </span>
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  )}

                  {/* Launch Action */}
                  <div className="pt-2 border-t border-zinc-850 flex items-center justify-end">
                    <Button
                      variant="primary"
                      size="sm"
                      isLoading={isLaunching}
                      onClick={() => handleLaunchInvestigation(scen)}
                    >
                      {isLaunching ? 'Initializing...' : 'Start investigation'}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
