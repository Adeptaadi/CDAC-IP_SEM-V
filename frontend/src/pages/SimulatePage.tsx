import React, { useState, useEffect } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import {
  Play,
  Radio,
  Server,
  Globe,
  Eye,
  EyeOff,
  ArrowRight,
  Cpu,
  ShieldCheck,
  BookOpen,
} from 'lucide-react';
import { datasetClient } from '../api/datasetClient';
import { ScenarioMetadata } from '../types/dataset';
import { Button } from '../components/ui/Button';
import { LoadingState, ErrorState } from '../components/ui/States';

const SCENARIO_GROUPS = [
  {
    category: 'Continuous Multi-Stage Stream',
    ids: ['real_world'],
  },
  {
    category: 'Endpoint & Lateral Movement',
    ids: ['infiltration', 'botnet_c2'],
  },
  {
    category: 'Credential & Perimeter',
    ids: ['brute_force', 'dos_goldeneye'],
  },
  {
    category: 'Web & Application',
    ids: ['web_attacks'],
  },
];

export const SimulatePage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [scenarios, setScenarios] = useState<ScenarioMetadata[]>([]);
  const [selectedScenarioId, setSelectedScenarioId] = useState<string>(
    searchParams.get('scenario') || 'real_world'
  );
  const [selectedAttackIdx, setSelectedAttackIdx] = useState<number>(0);
  const [showGroundTruth, setShowGroundTruth] = useState<boolean>(false);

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

  const selectedScenario =
    scenarios.find((s) => s.scenario_id === selectedScenarioId) || scenarios[0] || null;

  const handleSelectScenario = (scenarioId: string) => {
    setSelectedScenarioId(scenarioId);
    setSelectedAttackIdx(0);
    setShowGroundTruth(false);
  };

  const handleLaunchInvestigation = async (scen: ScenarioMetadata) => {
    if (isLaunching) return;
    setIsLaunching(true);
    setError(null);

    try {
      await datasetClient.prepareScenario(scen.scenario_id);
      const attacks = scen.attacks;
      const selectedGroup =
        scen.scenario_id === 'real_world' && selectedAttackIdx > 0 && attacks?.[selectedAttackIdx - 1]
          ? attacks[selectedAttackIdx - 1].name
          : undefined;

      const streamRes = await datasetClient.startStream(
        scen.scenario_id,
        selectedGroup,
        350,
        1,
        false
      );

      const newInvId = streamRes?.investigation_id;
      if (!newInvId) {
        throw new Error('Failed to obtain investigation ID from backend');
      }

      navigate(`/investigate/${newInvId}?auto=true&stream=true`);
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

  const selectedSegment =
    selectedScenario?.scenario_id === 'real_world' &&
    selectedAttackIdx > 0 &&
    selectedScenario.attacks?.[selectedAttackIdx - 1]
      ? selectedScenario.attacks[selectedAttackIdx - 1]
      : null;

  const expectedLogCount = selectedSegment
    ? selectedSegment.log_count
    : selectedScenario?.log_count || 0;

  return (
    <div className="flex-1 p-6 max-w-5xl mx-auto w-full space-y-5">
      {/* Header + 3-Step Workflow Cue */}
      <div className="border-b border-zinc-800 pb-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-base font-semibold text-zinc-100">
            Threat Simulation & Live Telemetry
          </h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            Pick a telemetry stream to ingest continuously and watch the autonomous agents investigate it.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-zinc-400">
          <span className="px-2 py-1 rounded bg-zinc-900 border border-zinc-800 flex items-center gap-1.5 text-zinc-200">
            <Radio className="w-3 h-3 text-emerald-400" />
            1. Stream Logs
          </span>
          <ArrowRight className="w-3 h-3 text-zinc-600" />
          <span className="px-2 py-1 rounded bg-zinc-900 border border-zinc-800 flex items-center gap-1.5 text-zinc-200">
            <Cpu className="w-3 h-3 text-cyan-400" />
            2. Agents Analyze (Qwen 2.5)
          </span>
          <ArrowRight className="w-3 h-3 text-zinc-600" />
          <span className="px-2 py-1 rounded bg-zinc-900 border border-zinc-800 flex items-center gap-1.5 text-zinc-200">
            <ShieldCheck className="w-3 h-3 text-amber-400" />
            3. Approve Action
          </span>
        </div>
      </div>

      {error && (
        <div className="bg-rose-950/30 border border-rose-800 text-rose-300 text-xs px-3 py-2 rounded flex items-center justify-between">
          <span className="truncate">{error}</span>
          <Button variant="ghost" size="sm" onClick={() => setError(null)}>
            Dismiss
          </Button>
        </div>
      )}

      {/* Clean Two-Column Layout: Scenario Picker (Left) + Complete Briefing (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Simple Scenario List */}
        <div className="lg:col-span-5 space-y-4">
          {SCENARIO_GROUPS.map((group) => {
            const groupScenarios = scenarios.filter((s) => group.ids.includes(s.scenario_id));
            if (groupScenarios.length === 0) return null;

            return (
              <div key={group.category} className="space-y-1.5">
                <h2 className="text-[11px] font-mono uppercase tracking-wider text-zinc-500 px-1">
                  {group.category}
                </h2>
                <div className="space-y-1.5">
                  {groupScenarios.map((scen) => {
                    const isSelected = scen.scenario_id === selectedScenario?.scenario_id;
                    return (
                      <button
                        key={scen.scenario_id}
                        type="button"
                        onClick={() => handleSelectScenario(scen.scenario_id)}
                        className={`w-full text-left p-3 rounded-lg border transition-colors ${
                          isSelected
                            ? 'bg-zinc-900 border-blue-500/70 text-zinc-100'
                            : 'bg-zinc-900/40 border-zinc-800/80 text-zinc-300 hover:border-zinc-700 hover:bg-zinc-900/70'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-zinc-100">
                            {scen.name}
                          </span>
                          {scen.log_count ? (
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-950 border border-zinc-800 text-zinc-400 shrink-0">
                              {scen.log_count} logs
                            </span>
                          ) : null}
                        </div>
                        <p className="text-xs text-zinc-400 line-clamp-1 mt-1">
                          {scen.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Right Column: Analyst Briefing & Launch Controls */}
        {selectedScenario && (
          <div className="lg:col-span-7 bg-zinc-900/50 border border-zinc-800 rounded-xl p-5 space-y-5">
            {/* Title & Source Meta */}
            <div className="border-b border-zinc-800 pb-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-zinc-100">
                  {selectedScenario.name}
                </h2>
                <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-zinc-950 border border-zinc-800 text-zinc-400">
                  {selectedScenario.dataset_source} · {selectedScenario.day}
                </span>
              </div>
              <p className="text-sm text-zinc-300 leading-relaxed mt-2">
                {selectedScenario.description}
              </p>
            </div>

            {/* Monitored Scope (Hosts, IPs, Log Volume) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3 rounded-lg bg-zinc-950/60 border border-zinc-800/80">
                <div className="text-[11px] font-mono text-zinc-500 flex items-center gap-1.5 mb-1">
                  <Server className="w-3.5 h-3.5 text-zinc-400" />
                  Target Hosts
                </div>
                <div className="text-xs font-mono text-zinc-200 space-y-0.5">
                  {(selectedScenario.victim_hosts && selectedScenario.victim_hosts.length > 0
                    ? selectedScenario.victim_hosts
                    : ['WORKSTATION-04']
                  ).map((h) => (
                    <div key={h}>{h}</div>
                  ))}
                </div>
              </div>

              <div className="p-3 rounded-lg bg-zinc-950/60 border border-zinc-800/80">
                <div className="text-[11px] font-mono text-zinc-500 flex items-center gap-1.5 mb-1">
                  <Globe className="w-3.5 h-3.5 text-zinc-400" />
                  Observed External IPs
                </div>
                <div className="text-xs font-mono text-zinc-200 space-y-0.5">
                  {(selectedScenario.attacker_ips && selectedScenario.attacker_ips.length > 0
                    ? selectedScenario.attacker_ips
                    : ['External IP']
                  ).map((ip) => (
                    <div key={ip}>{ip}</div>
                  ))}
                </div>
              </div>

              <div className="p-3 rounded-lg bg-zinc-950/60 border border-zinc-800/80">
                <div className="text-[11px] font-mono text-zinc-500 flex items-center gap-1.5 mb-1">
                  <Radio className="w-3.5 h-3.5 text-emerald-400" />
                  Stream Volume
                </div>
                <div className="text-xs font-mono text-zinc-200">
                  {expectedLogCount > 0 ? `${expectedLogCount} telemetry logs` : 'Synthetic stream'}
                </div>
                <div className="text-[11px] text-zinc-500 mt-0.5">
                  Continuous 1-by-1 ingestion
                </div>
              </div>
            </div>

            {/* MITRE Tactics in Scope */}
            {selectedScenario.mitre_tactics?.length > 0 && (
              <div>
                <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-500 block mb-2">
                  Threat Tactics in Telemetry
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {selectedScenario.mitre_tactics.map((tactic) => (
                    <span
                      key={tactic}
                      className="px-2 py-0.5 rounded text-xs font-mono bg-zinc-950 border border-zinc-800 text-zinc-300"
                    >
                      {tactic}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Real-World Continuous Stream Segment Selector */}
            {selectedScenario.scenario_id === 'real_world' &&
              selectedScenario.attacks &&
              selectedScenario.attacks.length > 0 && (
                <div className="space-y-2">
                  <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-500 block">
                    Select Stream Segment
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedAttackIdx(0)}
                      className={`px-3 py-2 rounded-lg border text-left text-xs flex items-center justify-between transition-colors ${
                        selectedAttackIdx === 0
                          ? 'bg-zinc-800 border-blue-500/70 text-zinc-100'
                          : 'bg-zinc-950/60 border-zinc-800 text-zinc-400 hover:border-zinc-700'
                      }`}
                    >
                      <span>Full Continuous Stream</span>
                      <span className="font-mono text-[11px] text-zinc-400">
                        {selectedScenario.log_count ?? 87} logs
                      </span>
                    </button>
                    {selectedScenario.attacks.map((atk, aIdx) => (
                      <button
                        key={atk.attack_id}
                        type="button"
                        onClick={() => setSelectedAttackIdx(aIdx + 1)}
                        className={`px-3 py-2 rounded-lg border text-left text-xs flex items-center justify-between transition-colors ${
                          selectedAttackIdx === aIdx + 1
                            ? 'bg-zinc-800 border-blue-500/70 text-zinc-100'
                            : 'bg-zinc-950/60 border-zinc-800 text-zinc-400 hover:border-zinc-700'
                        }`}
                      >
                        <span>{atk.name}</span>
                        <span className="font-mono text-[11px] text-zinc-400">
                          {atk.log_count} logs
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

            {/* Optional Ground Truth / Benchmark Answer Key (Collapsed by default) */}
            <div className="border-t border-zinc-800 pt-3">
              <button
                type="button"
                onClick={() => setShowGroundTruth((prev) => !prev)}
                className="text-xs font-mono text-zinc-400 hover:text-zinc-200 flex items-center gap-1.5 transition-colors"
              >
                {showGroundTruth ? (
                  <>
                    <EyeOff className="w-3.5 h-3.5" />
                    <span>Hide Benchmark Target</span>
                  </>
                ) : (
                  <>
                    <Eye className="w-3.5 h-3.5" />
                    <span>Show Benchmark Target & MITRE IDs (Optional)</span>
                  </>
                )}
              </button>

              {showGroundTruth && (
                <div className="mt-2.5 p-3 rounded-lg bg-zinc-950 border border-zinc-800 space-y-2 text-xs">
                  <p className="text-zinc-300 font-mono">
                    "{selectedScenario.gold_hypothesis}"
                  </p>
                  {selectedScenario.mitre_techniques?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {selectedScenario.mitre_techniques.map((tech) => (
                        <span
                          key={tech}
                          className="px-1.5 py-0.5 rounded bg-zinc-900 border border-zinc-700 text-zinc-300 font-mono text-[11px]"
                        >
                          {tech}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Primary CTA & Knowledge Link */}
            <div className="pt-3 border-t border-zinc-800 flex flex-wrap items-center justify-between gap-3">
              <Link
                to={`/knowledge?attack=${encodeURIComponent(selectedScenario.scenario_id)}`}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-400 hover:text-cyan-300 transition-colors"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Know more about this attack in Knowledge Base</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <Button
                variant="primary"
                size="md"
                icon={<Play className="w-3.5 h-3.5 fill-current" />}
                isLoading={isLaunching}
                onClick={() => handleLaunchInvestigation(selectedScenario)}
              >
                {isLaunching ? 'Starting stream...' : 'Start investigation'}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
