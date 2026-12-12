import React, { useState, useEffect } from 'react';
import {
  Search,
  RefreshCw,
  Plus,
  CheckCircle2,
  Database,
  ArrowRight,
} from 'lucide-react';
import { systemClient } from '../api/systemClient';
import { KnowledgeStats } from '../types/system';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { LoadingState } from '../components/ui/States';

export const KnowledgePage: React.FC = () => {
  const [stats, setStats] = useState<KnowledgeStats | null>(null);
  const [activeTab, setActiveTab] = useState<'mitre' | 'playbooks' | 'learning' | 'search'>('mitre');
  const [catalog, setCatalog] = useState<{
    mitre_techniques: any[];
    playbooks: any[];
    historical_cases: any[];
  } | null>(null);

  // Search State
  const [query, setQuery] = useState<string>('');
  const [queryResult, setQueryResult] = useState<any | null>(null);
  const [isSearching, setIsSearching] = useState<boolean>(false);

  // Ingest Modal State
  const [isIngestModalOpen, setIsIngestModalOpen] = useState<boolean>(false);
  const [ingestTitle, setIngestTitle] = useState<string>('');
  const [ingestCategory, setIngestCategory] = useState<string>('threat_intel');
  const [ingestContent, setIngestContent] = useState<string>('');
  const [isIngesting, setIsIngesting] = useState<boolean>(false);
  const [ingestSuccess, setIngestSuccess] = useState<string | null>(null);

  // Selected item modal / detail view
  const [selectedMitre, setSelectedMitre] = useState<any | null>(null);

  // Seeding State
  const [isSeeding, setIsSeeding] = useState<boolean>(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [statsData, catalogData] = await Promise.all([
        systemClient.getKnowledgeStats().catch(() => null),
        systemClient.getKnowledgeCatalog().catch(() => null),
      ]);
      setStats(statsData);
      setCatalog(catalogData);
    } catch (e) {
      console.warn('Failed to load knowledge data', e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSeedKnowledge = async () => {
    setIsSeeding(true);
    setActionMessage(null);
    try {
      await systemClient.seedKnowledge();
      setActionMessage('Knowledge layer indexed and seeded into ChromaDB successfully.');
      await loadData();
      setTimeout(() => setActionMessage(null), 4000);
    } catch (e: any) {
      setActionMessage('Failed to seed knowledge base: ' + (e?.message || 'Unknown error'));
    } finally {
      setIsSeeding(false);
    }
  };

  const executeQuery = async (searchQuery: string) => {
    if (!searchQuery.trim()) return;
    setIsSearching(true);
    try {
      const res = await systemClient.queryKnowledge(searchQuery, 4);
      setQueryResult(res);
      setActiveTab('search');
    } catch (e: any) {
      console.error('Knowledge query failed', e);
    } finally {
      setIsSearching(false);
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    executeQuery(query);
  };

  const handleSelectSample = (sample: string) => {
    setQuery(sample);
    executeQuery(sample);
  };

  const handleIngestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ingestTitle || !ingestContent) return;
    setIsIngesting(true);
    setIngestSuccess(null);
    try {
      await systemClient.ingestKnowledge({
        title: ingestTitle,
        category: ingestCategory,
        source: 'threat_intel',
        content: ingestContent,
        reliability_weight: 0.9,
      });
      setIngestSuccess('Document successfully vectorized and indexed into Sentinel vector memory.');
      setIngestTitle('');
      setIngestContent('');
      await loadData();
      setTimeout(() => {
        setIngestSuccess(null);
        setIsIngestModalOpen(false);
      }, 1500);
    } catch (err: any) {
      setIngestSuccess('Ingestion failed: ' + (err?.message || 'Error'));
    } finally {
      setIsIngesting(false);
    }
  };

  return (
    <div className="flex-1 p-6 max-w-5xl mx-auto w-full space-y-5">
      {/* Header */}
      <div className="border-b border-zinc-800 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-sm font-semibold text-zinc-100">
            Knowledge Base
          </h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            MITRE ATT&CK techniques, containment playbooks, and incident memory.
          </p>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <Button
            variant="secondary"
            size="sm"
            icon={<RefreshCw className={`w-3.5 h-3.5 ${isSeeding ? 'animate-spin' : ''}`} />}
            isLoading={isSeeding}
            onClick={handleSeedKnowledge}
          >
            Re-index
          </Button>

          <Button
            variant="primary"
            size="sm"
            icon={<Plus className="w-3.5 h-3.5" />}
            onClick={() => setIsIngestModalOpen(true)}
          >
            Add document
          </Button>
        </div>
      </div>

      {actionMessage && (
        <div className="p-2.5 rounded bg-zinc-900 border border-zinc-800 text-zinc-300 text-xs flex items-center justify-between">
          <span>{actionMessage}</span>
          <Button variant="ghost" size="sm" onClick={() => setActionMessage(null)}>
            Dismiss
          </Button>
        </div>
      )}

      {/* Vector Store Counts */}
      {isLoading ? (
        <LoadingState message="Loading knowledge base..." />
      ) : stats ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="p-3 bg-zinc-900 border border-zinc-800 rounded-lg">
            <span className="text-[10px] font-mono text-zinc-500 uppercase">
              Techniques
            </span>
            <div className="text-lg font-medium text-zinc-200 font-mono mt-0.5">
              {stats.mitre_techniques_count || 8}
            </div>
            <span className="text-[10px] text-zinc-500 mt-0.5 block font-mono">ATT&CK v14</span>
          </div>

          <div className="p-3 bg-zinc-900 border border-zinc-800 rounded-lg">
            <span className="text-[10px] font-mono text-zinc-500 uppercase">
              Playbooks
            </span>
            <div className="text-lg font-medium text-zinc-200 font-mono mt-0.5">
              {stats.playbooks_count || 4}
            </div>
            <span className="text-[10px] text-zinc-500 mt-0.5 block font-mono">SOC playbooks</span>
          </div>

          <div className="p-3 bg-zinc-900 border border-zinc-800 rounded-lg">
            <span className="text-[10px] font-mono text-zinc-500 uppercase">
              Cases
            </span>
            <div className="text-lg font-medium text-zinc-200 font-mono mt-0.5">
              {stats.historical_cases_count || 2}
            </div>
            <span className="text-[10px] text-zinc-500 mt-0.5 block font-mono">Incident cases</span>
          </div>

          <div className="p-3 bg-zinc-900 border border-zinc-800 rounded-lg">
            <span className="text-[10px] font-mono text-zinc-500 uppercase">
              Vectors
            </span>
            <div className="text-lg font-medium text-zinc-200 font-mono mt-0.5">
              {stats.total_vectors || 14}
            </div>
            <span className="text-[10px] text-zinc-500 mt-0.5 block font-mono">Embeddings</span>
          </div>
        </div>
      ) : null}

      {/* Tabs */}
      <div className="border-b border-zinc-800 flex items-center gap-1 text-xs font-mono">
        <button
          type="button"
          onClick={() => setActiveTab('mitre')}
          className={`px-3 py-2 border-b-2 transition-colors ${
            activeTab === 'mitre'
              ? 'border-zinc-300 text-zinc-100 font-medium'
              : 'border-transparent text-zinc-400 hover:text-zinc-200'
          }`}
        >
          MITRE ATT&CK ({catalog?.mitre_techniques?.length || 8})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('playbooks')}
          className={`px-3 py-2 border-b-2 transition-colors ${
            activeTab === 'playbooks'
              ? 'border-zinc-300 text-zinc-100 font-medium'
              : 'border-transparent text-zinc-400 hover:text-zinc-200'
          }`}
        >
          Playbooks ({catalog?.playbooks?.length || 4})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('learning')}
          className={`px-3 py-2 border-b-2 transition-colors ${
            activeTab === 'learning'
              ? 'border-zinc-300 text-zinc-100 font-medium'
              : 'border-transparent text-zinc-400 hover:text-zinc-200'
          }`}
        >
          Cases ({catalog?.historical_cases?.length || 2})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('search')}
          className={`px-3 py-2 border-b-2 transition-colors ${
            activeTab === 'search'
              ? 'border-zinc-300 text-zinc-100 font-medium'
              : 'border-transparent text-zinc-400 hover:text-zinc-200'
          }`}
        >
          Vector search
        </button>
      </div>

      {/* ========================================================================= */}
      {/* TAB 1: MITRE ATT&CK MATRIX                                                */}
      {/* ========================================================================= */}
      {activeTab === 'mitre' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(catalog?.mitre_techniques || []).map((tec: any) => (
              <div
                key={tec.technique_id}
                onClick={() => setSelectedMitre(tec)}
                className="p-4 rounded-xl border border-zinc-800 bg-zinc-900/60 hover:bg-zinc-900 hover:border-zinc-700 cursor-pointer transition-all space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono font-bold bg-blue-950 text-blue-300 px-2 py-0.5 rounded border border-blue-800">
                      {tec.technique_id}
                    </span>
                    <h3 className="text-sm font-semibold text-zinc-100">{tec.name}</h3>
                  </div>
                  <Badge variant="neutral" size="sm">
                    {tec.tactic}
                  </Badge>
                </div>

                <p className="text-xs text-zinc-300 leading-relaxed line-clamp-2">
                  {tec.description}
                </p>

                <div className="pt-2 border-t border-zinc-850 flex items-center justify-between text-[11px] font-mono text-zinc-400">
                  <span>Reliability: {tec.reliability_weight * 100}%</span>
                  <span className="text-blue-400 flex items-center gap-1 hover:underline">
                    Inspect Intelligence <ArrowRight className="w-3 h-3" />
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: RESPONSE PLAYBOOKS                                                 */}
      {/* ========================================================================= */}
      {activeTab === 'playbooks' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(catalog?.playbooks || []).map((pb: any) => (
              <div
                key={pb.id}
                className="p-4 rounded-xl border border-zinc-800 bg-zinc-900/60 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono font-bold bg-emerald-950 text-emerald-300 px-2 py-0.5 rounded border border-emerald-800">
                      {pb.id}
                    </span>
                    <h3 className="text-sm font-semibold text-zinc-100">{pb.name}</h3>
                  </div>
                  <Badge variant="high" size="sm">
                    {pb.target_threat}
                  </Badge>
                </div>

                <p className="text-xs text-zinc-300 leading-relaxed">
                  {pb.description}
                </p>

                <div className="bg-zinc-950/70 p-3 rounded-lg border border-zinc-850 space-y-1.5">
                  <span className="text-[10px] font-mono text-zinc-400 uppercase tracking-wider block font-bold">
                    Automated Containment Procedures:
                  </span>
                  <ul className="space-y-1 text-xs text-zinc-300 font-mono">
                    {(pb.containment_steps || []).map((step: string, sIdx: number) => (
                      <li key={sIdx} className="flex items-start gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                        <span>{step}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: INCIDENT CASES                                                     */}
      {/* ========================================================================= */}
      {activeTab === 'learning' && (
        <div className="space-y-4">
          <div className="p-3 rounded-lg bg-zinc-900 border border-zinc-800 text-xs text-zinc-400">
            Validated case decisions and outcomes are indexed into vector memory for hypothesis retrieval.
          </div>

          {/* Historical Incident Corpus */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold text-zinc-200 uppercase tracking-wider">
              Validated Historical Incident Cases ({catalog?.historical_cases?.length || 2})
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(catalog?.historical_cases || []).map((c: any) => (
                <div
                  key={c.id}
                  className="p-4 rounded-xl border border-zinc-800 bg-zinc-900/60 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-mono font-bold bg-amber-950 text-amber-300 px-2 py-0.5 rounded border border-amber-800">
                      {c.id}
                    </span>
                    <Badge variant="success" size="sm">
                      Accuracy: {c.outcome_accuracy * 100}%
                    </Badge>
                  </div>

                  <h4 className="text-sm font-semibold text-zinc-100">{c.title}</h4>
                  <p className="text-xs text-zinc-300 leading-relaxed bg-zinc-950/60 p-2.5 rounded border border-zinc-850">
                    {c.summary}
                  </p>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[10px] font-mono text-zinc-500 uppercase mr-1">Correlated MITRE:</span>
                    {(c.mitre_techniques || []).map((t: string) => (
                      <span key={t} className="text-[10px] font-mono bg-zinc-900 px-2 py-0.5 rounded border border-zinc-700 text-zinc-300">
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 4: SEMANTIC VECTOR QUERY (RAG SEARCH)                                 */}
      {/* ========================================================================= */}
      {activeTab === 'search' && (
        <div className="space-y-4">
          <Card>
            <form onSubmit={handleSearch} className="flex gap-2 p-1">
              <div className="flex-1 flex items-center gap-2 bg-zinc-950 border border-zinc-800 rounded px-3 py-2 text-xs">
                <Search className="w-4 h-4 text-zinc-500 shrink-0" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="e.g. PowerShell base64 encoded command execution, Ares C2 beaconing, Slowloris HTTP DoS..."
                  className="w-full bg-transparent focus:outline-none placeholder:text-zinc-600 text-xs"
                />
              </div>
              <Button type="submit" variant="primary" size="md" isLoading={isSearching}>
                Search Vectors
              </Button>
            </form>

            {/* Quick Sample Query Suggestions for Demonstration */}
            <div className="flex flex-wrap items-center gap-1.5 pt-3 p-1">
              <span className="text-[10px] font-mono text-zinc-500 uppercase mr-1">Demo Queries:</span>
              {[
                'PowerShell encoded download cradle',
                'Ares botnet periodic HTTP beaconing',
                'GoldenEye application denial of service',
                'SSH brute force authentication failure',
                'Lateral movement SMB port 445',
              ].map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => handleSelectSample(sample)}
                  className="text-[10px] font-mono bg-zinc-950 text-zinc-400 hover:text-blue-300 hover:border-blue-500/60 px-2 py-0.5 rounded border border-zinc-800 transition-colors"
                >
                  {sample}
                </button>
              ))}
            </div>

            {queryResult && (
              <div className="mt-4 pt-4 border-t border-zinc-800 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">
                    Retrieved RAG Context ({queryResult.chunks?.length || 0} chunks)
                  </h4>
                  <span className="text-[10px] font-mono text-zinc-500">
                    Query: "{queryResult.query}"
                  </span>
                </div>

                <div className="space-y-2">
                  {(queryResult.chunks || []).map((chunk: any, idx: number) => (
                    <div key={idx} className="bg-zinc-950 p-3.5 rounded-xl border border-zinc-800 text-xs text-zinc-300 space-y-2">
                      <div className="flex items-center justify-between text-[10px] font-mono text-zinc-400">
                        <span className="bg-zinc-900 px-2 py-0.5 rounded border border-zinc-800 uppercase font-semibold text-blue-300">
                          {chunk.category || 'mitre'}
                        </span>
                        <div className="flex items-center gap-3">
                          <span>Similarity: {((chunk.similarity_score || 0.85) * 100).toFixed(1)}%</span>
                          <span>Reliability: {((chunk.reliability_weight || 1.0) * 100).toFixed(0)}%</span>
                        </div>
                      </div>
                      <p className="leading-relaxed text-zinc-200">{chunk.text || chunk.content}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* MITRE Details Modal */}
      {selectedMitre && (
        <Modal
          isOpen={Boolean(selectedMitre)}
          onClose={() => setSelectedMitre(null)}
          title={`MITRE ATT&CK: ${selectedMitre.technique_id} - ${selectedMitre.name}`}
        >
          <div className="space-y-4 text-xs">
            <div>
              <span className="text-[10px] font-mono text-zinc-500 uppercase block mb-1">Tactic</span>
              <Badge variant="high">{selectedMitre.tactic}</Badge>
            </div>

            <div>
              <span className="text-[10px] font-mono text-zinc-500 uppercase block mb-1">Adversary Behavior Description</span>
              <p className="text-zinc-300 bg-zinc-950 p-3 rounded-lg border border-zinc-800 leading-relaxed">
                {selectedMitre.description}
              </p>
            </div>

            <div>
              <span className="text-[10px] font-mono text-zinc-500 uppercase block mb-1">Detection Heuristics</span>
              <p className="text-amber-300 bg-amber-950/20 p-3 rounded-lg border border-amber-800/40 leading-relaxed">
                {selectedMitre.detection}
              </p>
            </div>

            <div>
              <span className="text-[10px] font-mono text-zinc-500 uppercase block mb-1">Mitigation Strategy</span>
              <p className="text-emerald-300 bg-emerald-950/20 p-3 rounded-lg border border-emerald-800/40 leading-relaxed">
                {selectedMitre.mitigation}
              </p>
            </div>

            <div className="pt-2 flex justify-end gap-2 border-t border-zinc-800">
              <Button
                variant="primary"
                size="sm"
                icon={<Search className="w-3.5 h-3.5" />}
                onClick={() => {
                  const queryTerm = `${selectedMitre.technique_id} ${selectedMitre.name}`;
                  setSelectedMitre(null);
                  setQuery(queryTerm);
                  executeQuery(queryTerm);
                }}
              >
                Search in Vector Store
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Ingest / Teach Agent Modal */}
      <Modal
        isOpen={isIngestModalOpen}
        onClose={() => setIsIngestModalOpen(false)}
        title="Teach Sentinel: Ingest Security Intelligence"
      >
        <form onSubmit={handleIngestSubmit} className="space-y-4 text-xs">
          {ingestSuccess && (
            <div className="p-2.5 rounded bg-emerald-950/40 border border-emerald-600/40 text-emerald-300 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{ingestSuccess}</span>
            </div>
          )}

          <div>
            <label className="text-[10px] font-mono text-zinc-400 uppercase block mb-1">
              Document / Intelligence Title
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Cobalt Strike DNS Beaconing Signature"
              value={ingestTitle}
              onChange={(e) => setIngestTitle(e.target.value)}
              className="w-full bg-zinc-950 border border-zinc-800 rounded px-3 py-2 text-xs focus:outline-none focus:border-blue-500 text-zinc-200"
            />
          </div>

          <div>
            <label className="text-[10px] font-mono text-zinc-400 uppercase block mb-1">
              Intelligence Category
            </label>
            <select
              value={ingestCategory}
              onChange={(e) => setIngestCategory(e.target.value)}
              className="w-full bg-zinc-950 border border-zinc-800 rounded px-3 py-2 text-xs focus:outline-none focus:border-blue-500 text-zinc-200"
            >
              <option value="threat_intel">Threat Intelligence (IOCs & Tactics)</option>
              <option value="playbook">Response Playbook Procedure</option>
              <option value="historical">Historical Incident Investigation Report</option>
              <option value="sigma">Sigma / Detection Rule Heuristic</option>
            </select>
          </div>

          <div>
            <label className="text-[10px] font-mono text-zinc-400 uppercase block mb-1">
              Content / Forensic Analysis Body
            </label>
            <textarea
              required
              rows={5}
              placeholder="Enter technical intelligence details, indicators, and containment recommendations..."
              value={ingestContent}
              onChange={(e) => setIngestContent(e.target.value)}
              className="w-full bg-zinc-950 border border-zinc-800 rounded px-3 py-2 text-xs focus:outline-none focus:border-blue-500 text-zinc-200 font-mono"
            />
          </div>

          <div className="pt-2 flex justify-end gap-2 border-t border-zinc-800">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setIsIngestModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              isLoading={isIngesting}
              icon={<Database className="w-3.5 h-3.5" />}
            >
              Save document
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
