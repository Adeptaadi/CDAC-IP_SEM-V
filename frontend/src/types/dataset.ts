/**
 * Dataset & Scenario Simulation Types
 * Directly maps to backend schemas in app.ingest.scenarios and ReplaySession
 */

export interface AttackSegment {
  attack_id: string;
  name: string;
  log_count: number;
}

export interface ScenarioMetadata {
  scenario_id: string;
  name: string;
  dataset_source: string;
  day: string;
  description: string;
  mitre_tactics: string[];
  mitre_techniques: string[];
  gold_hypothesis: string;
  victim_hosts?: string[];
  attacker_ips?: string[];
  raw_filename: string;
  normalized_filename: string;
  log_count?: number;
  attacks?: AttackSegment[];
}

export type ReplayStreamingState = 'IDLE' | 'PLAYING' | 'PAUSED' | 'COMPLETED';

export interface ReplayStatus {
  scenario: string | null;
  state: ReplayStreamingState;
  speed: number;
  total_events: number;
  dispatched_events_count: number;
  progress_percent: number;
  latest_event?: any | null;
  dispatched_in_step?: number;
}

export type StreamIngestionState = 'IDLE' | 'STREAMING' | 'PAUSED' | 'COMPLETED' | 'CANCELLED' | 'FAILED';

export interface StreamLogEntry {
  index: number;
  evidence_id: string;
  timestamp: string;
  source: string;
  event_type: string;
  host?: string | null;
  user?: string | null;
  src_ip?: string | null;
  dst_ip?: string | null;
  dst_port?: number | string | null;
  process_name?: string | null;
  command_line?: string | null;
  description: string;
  is_anomalous: boolean;
  mitre_technique_id?: string | null;
  severity?: string;
}

export interface StreamStatus {
  investigation_id: string;
  scenario_id?: string;
  scenario_name?: string;
  attack_group?: string | null;
  state: StreamIngestionState;
  total_events: number;
  ingested_count: number;
  anomalies_flagged: number;
  progress_percent: number;
  interval_ms?: number;
  batch_size?: number;
  latest_event?: StreamLogEntry | null;
  recent_logs: StreamLogEntry[];
  started_at?: string;
  completed_at?: string | null;
  error?: string | null;
}
