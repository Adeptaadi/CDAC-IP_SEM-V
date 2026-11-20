import uuid
from typing import Literal, Optional, List, Dict, Any
from datetime import datetime
from pydantic import BaseModel, Field, ConfigDict, model_validator

SimulationActionType = Literal[
    "isolate_endpoint",
    "block_ip",
    "suspend_user",
    "terminate_process",
    "quarantine_file",
]

ReviewDecision = Literal["approved", "rejected", "request_changes"]


class SimulationRequest(BaseModel):
    """Request to safely simulate an active response action without operational disruption."""
    model_config = ConfigDict(extra="allow")

    investigation_id: Optional[uuid.UUID] = Field(default_factory=uuid.uuid4)
    action_type: SimulationActionType
    target_identifier: str
    target_entity_id: Optional[uuid.UUID] = None
    parameters: Dict[str, Any] = Field(default_factory=dict)

    @model_validator(mode="before")
    @classmethod
    def normalize_aliases(cls, data: Any) -> Any:
        if isinstance(data, dict):
            # Support frontend alias action_name -> action_type
            if "action_name" in data and "action_type" not in data:
                data["action_type"] = data["action_name"]
            # Support frontend alias target_entities (list) -> target_identifier (str)
            if "target_entities" in data and "target_identifier" not in data:
                entities = data.get("target_entities")
                if isinstance(entities, list) and entities:
                    data["target_identifier"] = str(entities[0])
                elif entities:
                    data["target_identifier"] = str(entities)
            # Default investigation_id if missing or empty
            if not data.get("investigation_id"):
                data["investigation_id"] = uuid.uuid4()
        return data


class SimulationResult(BaseModel):
    """Calculated blast-radius and safety impact from simulated response action."""
    model_config = ConfigDict(extra="allow")

    simulation_id: uuid.UUID
    investigation_id: Optional[uuid.UUID] = None
    action: str
    target_identifier: str
    status: str = "simulated"
    blast_radius: str
    service_disruption: str
    safety_assessment: str
    rollback_plan: str
    parameters: Dict[str, Any] = Field(default_factory=dict)
    simulated_at: datetime = Field(default_factory=datetime.utcnow)


class ReviewSubmissionPayload(BaseModel):
    """Analyst review decision on a pending human review item."""
    decision: ReviewDecision
    analyst_comments: str
    analyst_id: Optional[uuid.UUID] = None
