import { request } from './client';
import { SystemHealthResponse, KnowledgeStats } from '../types/system';

export const systemClient = {
  /**
   * Inspects connectivity and responsiveness of DB, Redis, ChromaDB, and Ollama
   * GET /health/dependencies
   */
  getHealthDependencies: (): Promise<SystemHealthResponse> => {
    return request<SystemHealthResponse>({
      method: 'GET',
      url: '/health/dependencies',
    });
  },

  /**
   * General liveness probe
   * GET /health/live
   */
  getHealthLive: (): Promise<{ status: string; service: string }> => {
    return request<{ status: string; service: string }>({
      method: 'GET',
      url: '/health/live',
    });
  },

  /**
   * Returns vector counts stored across all knowledge collections
   * GET /api/knowledge/stats
   */
  getKnowledgeStats: (): Promise<KnowledgeStats> => {
    return request<KnowledgeStats>({
      method: 'GET',
      url: '/api/knowledge/stats',
    });
  },

  /**
   * Queries knowledge store semantically
   * POST /api/knowledge/query
   */
  queryKnowledge: (query: string, topK: number = 4): Promise<any> => {
    return request<any>({
      method: 'POST',
      url: '/api/knowledge/query',
      data: { query, top_k: topK },
    });
  },

  /**
   * Retrieves the structured catalog of MITRE techniques, playbooks, and historical incident cases
   * GET /api/knowledge/catalog
   */
  getKnowledgeCatalog: (): Promise<{
    mitre_techniques: any[];
    playbooks: any[];
    historical_cases: any[];
  }> => {
    return request<any>({
      method: 'GET',
      url: '/api/knowledge/catalog',
    });
  },

  /**
   * Seeds MITRE techniques, playbooks, and historical incidents into ChromaDB vector index
   * POST /api/knowledge/seed
   */
  seedKnowledge: (): Promise<any> => {
    return request<any>({
      method: 'POST',
      url: '/api/knowledge/seed',
    });
  },

  /**
   * Ingests a new verified cybersecurity document/case into the RAG knowledge layer
   * POST /api/knowledge/ingest
   */
  ingestKnowledge: (payload: {
    title: string;
    category: string;
    source: string;
    content: string;
    reliability_weight?: number;
    metadata?: Record<string, any>;
  }): Promise<any> => {
    return request<any>({
      method: 'POST',
      url: '/api/knowledge/ingest',
      data: payload,
    });
  },
};
