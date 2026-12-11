"""Adversarial Critic / Reviewer Gate for Project Sentinel.

Challenges the leading investigation hypothesis before allowing autonomous
completion, ensuring cross-telemetry corroboration and evidence diversity.
"""

from typing import List, Optional
from pydantic import BaseModel, Field

from app.planner.selection import InvestigationStateSnapshot
from app.models import Evidence, Hypothesis


class CriticAuditResult(BaseModel):
    """Structured outcome of the pre-completion adversarial critic audit."""

    passed: bool
    gaps: List[str] = Field(default_factory=list)
    recommended_capability: Optional[str] = None
    audit_summary: str = ""


class InvestigationCritic:
    """Audits investigation state before allowing autonomous completion."""

    def __init__(self, min_evidence_count: int = 2):
        self.min_evidence_count = min_evidence_count

    def audit_investigation(
        self,
        state: InvestigationStateSnapshot,
        evidence: List[Evidence],
        hypotheses: List[Hypothesis],
    ) -> CriticAuditResult:
        """Evaluates whether the investigation has sufficient corroboration to conclude."""
        gaps: List[str] = []
        recommended_capability: Optional[str] = None

        # 1. Check minimum evidence diversity
        distinct_sources = {
            (e.source_type or "unknown").lower() for e in evidence if e.source_type
        }
        if len(evidence) < self.min_evidence_count:
            gaps.append(
                f"Insufficient evidence count ({len(evidence)} < {self.min_evidence_count})."
            )
            recommended_capability = "investigation.collect_evidence"

        # 2. Check cross-telemetry corroboration when multiple source types are expected
        if len(evidence) >= self.min_evidence_count and len(distinct_sources) < 2:
            gaps.append(
                "Single-source telemetry only; cross-telemetry corroboration recommended."
            )
            recommended_capability = recommended_capability or "correlation.analyze_entities"

        # 3. Check unresolved contradictions
        if state.has_unresolved_contradictions:
            gaps.append("Unresolved contradicting evidence links remain open.")
            recommended_capability = "investigation.collect_evidence"

        # 4. Check that at least one hypothesis is active/confirmed with reasonable confidence
        strong_hypos = [
            h for h in hypotheses if float(h.confidence or 0.0) >= 0.65
        ]
        if not strong_hypos:
            gaps.append("No hypothesis has reached >= 65% empirical confidence.")
            recommended_capability = recommended_capability or "knowledge.retrieve_context"

        passed = len(gaps) == 0
        summary = (
            "Critic audit passed: hypothesis corroborated across evidence."
            if passed
            else f"Critic audit flagged {len(gaps)} gap(s): " + "; ".join(gaps)
        )

        return CriticAuditResult(
            passed=passed,
            gaps=gaps,
            recommended_capability=recommended_capability,
            audit_summary=summary,
        )


investigation_critic_instance = InvestigationCritic()
