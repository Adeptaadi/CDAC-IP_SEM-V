from uuid import UUID, uuid4
from datetime import datetime
from typing import Literal, Optional, List, Dict, Any
from pydantic import BaseModel, Field, ConfigDict

WorkerType = Literal["detection", "correlation", "investigation", "verification", "reporting", "response"]


class RetrievedChunk(BaseModel):
    doc_id: UUID
    category: str
    text: str
    similarity_score: float
    reliability_weight: float


class RetrievedContext(BaseModel):
    query: str
    chunks: List[RetrievedChunk] = Field(default_factory=list)
    assembled_at: datetime = Field(default_factory=datetime.utcnow)


class WorkerTask(BaseModel):
    model_config = ConfigDict(extra="allow", from_attributes=True)

    task_id: UUID = Field(default_factory=uuid4)
    investigation_id: UUID
    worker_type: WorkerType
    objective: str  # e.g., "assess PowerShell events for T1059"
    evidence_refs: List[UUID] = Field(default_factory=list)
    events: List[Any] = Field(default_factory=list)
    findings: List[Any] = Field(default_factory=list)
    context: Optional[RetrievedContext] = None
    priority: int = 1


class Finding(BaseModel):
    description: str
    entity_refs: Dict[str, List[str]] = Field(default_factory=dict)  # {"hosts": [], "users": [], "ips": []}
    mitre_technique_id: Optional[str] = None
    supporting_evidence_ids: List[UUID] = Field(default_factory=list)


class DecisionRationale(BaseModel):
    what_is_happening: str
    why_decision_taken: str
    attack_classification: Optional[str] = None
    mitre_technique_id: Optional[str] = None
    evidence_refs: List[str] = Field(default_factory=list)
    alternatives_considered: Optional[str] = None


class WorkerResult(BaseModel):
    task_id: UUID
    worker_type: WorkerType
    status: Literal["success", "partial", "failed"]
    findings: List[Finding] = Field(default_factory=list)
    confidence_signal: float = 0.5  # worker confidence (0-1) for Worker Agreement factor
    new_evidence: List[Finding] = Field(default_factory=list)
    hypothesis_updates: List[Dict[str, Any]] = Field(default_factory=list)
    reasoning_summary: str  # 1-3 analyst-facing sentences
    next_task_suggestion: Optional[str] = None
    verification_status: Optional[Literal["verified", "needs_more_evidence", "contradicted"]] = None
    decision_rationale: Optional[DecisionRationale] = None


# Telemetry Schema
class TelemetryEvent(BaseModel):
    event_id: UUID = Field(default_factory=uuid4)
    timestamp: datetime = Field(default_factory=datetime.utcnow)
    source: str  # e.g., 'sysmon', 'winevent', 'zeek'
    event_type: str  # e.g., 'process_creation', 'network_connection', 'auth_failure'
    host: Optional[str] = None
    user: Optional[str] = None
    src_ip: Optional[str] = None
    dest_ip: Optional[str] = None
    process_name: Optional[str] = None
    command_line: Optional[str] = None
    raw_log: Dict[str, Any] = Field(default_factory=dict)


class CanonicalSecurityEvent(BaseModel):
    """Canonical event contract bridging heterogeneous telemetry sources with durable PostgreSQL persistence (Phase 4)."""
    model_config = ConfigDict(extra="allow", from_attributes=True)

    id: UUID = Field(default_factory=uuid4)
    replay_session_id: Optional[UUID] = None
    dataset_file_id: Optional[UUID] = None
    source_record_id: Optional[str] = None
    event_type: str
    event_timestamp: datetime
    ingestion_timestamp: datetime = Field(default_factory=datetime.utcnow)
    source_ip: Optional[str] = None
    destination_ip: Optional[str] = None
    source_port: Optional[int] = None
    destination_port: Optional[int] = None
    protocol: Optional[str] = None
    source_identifier: Optional[str] = None
    normalized_data: Dict[str, Any] = Field(default_factory=dict)
    normalization_version: str = "1.0.0"
    content_hash: Optional[str] = None


class RejectedRecord(BaseModel):
    """Encapsulates invalid or malformed telemetry records rejected during ingestion."""
    source_file: str
    source_record_id: Optional[str] = None
    reason: str
    raw_data: Optional[Dict[str, Any]] = None
    timestamp: datetime = Field(default_factory=datetime.utcnow)


# API response / request schemas
class InvestigationCreate(BaseModel):
    title: str
    triggering_event_id: Optional[UUID] = None
    initial_goal: Optional[str] = None


class InvestigationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    investigation_id: UUID
    title: str
    status: str
    current_confidence: float
    confidence_state: str
    current_goal: Optional[str] = None
    planning_cycle_count: int
    created_at: datetime
    updated_at: datetime
