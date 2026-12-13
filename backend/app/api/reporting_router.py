import uuid
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.reporting import Report
from app.reporting import (
    reporting_service_instance,
    IncidentReportPayload,
    ReportValidationResult,
)
from app.llm.client import llm_client
from app.llm.prompts import SYSTEM_PROMPT_FORENSIC_REPORTER

reporting_router = APIRouter(prefix="/api/reports", tags=["Investigation Reporting"])


@reporting_router.post("/generate/{investigation_id}", response_model=IncidentReportPayload, status_code=status.HTTP_201_CREATED)
def generate_report(
    investigation_id: uuid.UUID,
    title: Optional[str] = None,
    db: Session = Depends(get_db),
):
    """Compiles and persists a full incident report for an investigation (Phase 11)."""
    try:
        return reporting_service_instance.generate_report(investigation_id=investigation_id, db=db, title=title)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


@reporting_router.get("/{report_id}", response_model=IncidentReportPayload)
def get_report(report_id: uuid.UUID, db: Session = Depends(get_db)):
    """Retrieves an existing incident report by ID."""
    report = db.query(Report).filter(Report.report_id == report_id).first()
    if not report:
        raise HTTPException(status_code=404, detail="Report not found")

    return reporting_service_instance.generate_report(investigation_id=report.investigation_id, db=db)


@reporting_router.get("/investigation/{investigation_id}", response_model=IncidentReportPayload)
def get_report_by_investigation(investigation_id: uuid.UUID, db: Session = Depends(get_db)):
    """Retrieves or generates an incident report for an investigation."""
    try:
        return reporting_service_instance.generate_report(investigation_id=investigation_id, db=db)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


@reporting_router.post("/validate", response_model=ReportValidationResult)
def validate_report(payload: IncidentReportPayload):
    """Audits an incident report against completeness, evidence, and provenance rules."""
    return reporting_service_instance.validate_report(payload)


class ReportRevisionRequest(BaseModel):
    instruction: str
    section_title: Optional[str] = "Executive Summary"


@reporting_router.post("/investigation/{investigation_id}/revise")
def revise_report_section(
    investigation_id: uuid.UUID,
    payload: ReportRevisionRequest,
    db: Session = Depends(get_db),
):
    """Generates a before/after diff for a report section based on analyst instruction without mutating persisted state."""
    try:
        report = reporting_service_instance.generate_report(investigation_id=investigation_id, db=db)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))

    target_section = next(
        (s for s in report.sections if s.title.lower() == (payload.section_title or "").lower()),
        report.sections[0] if report.sections else None,
    )
    if not target_section:
        raise HTTPException(status_code=404, detail="No report sections available to revise")

    before_text = target_section.content
    instruction_lower = payload.instruction.lower()

    if llm_client.is_available():
        revise_prompt = (
            f"Revise ONLY the following '{target_section.title}' section of an incident report "
            f"according to the analyst instruction.\n\n"
            f"[ANALYST INSTRUCTION]\n{payload.instruction}\n\n"
            f"[ORIGINAL SECTION TEXT]\n{before_text}\n\n"
            f"Return only the revised section text, preserving all factual indicators and evidence."
        )
        candidate_text = llm_client.generate_completion(
            prompt=revise_prompt,
            system=SYSTEM_PROMPT_FORENSIC_REPORTER,
            temperature=0.1,
        )
        if candidate_text and not candidate_text.startswith("[Offline AI Summary]"):
            after_text = candidate_text
        elif "shorten" in instruction_lower or "concise" in instruction_lower or "brief" in instruction_lower:
            sentences = [s.strip() for s in before_text.split(".") if s.strip()]
            after_text = ". ".join(sentences[:2]) + ("." if sentences else "")
        else:
            after_text = f"{before_text}\n\n[Analyst Revision Applied: {payload.instruction}]"
    elif "shorten" in instruction_lower or "concise" in instruction_lower or "brief" in instruction_lower:
        sentences = [s.strip() for s in before_text.split(".") if s.strip()]
        after_text = ". ".join(sentences[:2]) + ("." if sentences else "")
    else:
        after_text = f"{before_text}\n\n[Analyst Revision Applied: {payload.instruction}]"

    return {
        "investigation_id": str(investigation_id),
        "section_title": target_section.title,
        "instruction": payload.instruction,
        "before": before_text,
        "after": after_text,
    }
