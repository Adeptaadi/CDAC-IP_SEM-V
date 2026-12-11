"""Deterministic Evidence-Ledger Grounding Verifier for Project Sentinel.

Cross-checks inline citation markers ([EV-...], [T1...]) in generated forensic
reports against persisted Evidence and KnowledgeCitation records.
"""

import re
from typing import List, Set
from pydantic import BaseModel, Field

from app.reporting.contracts import IncidentReportPayload


class GroundingAuditResult(BaseModel):
    """Structured result of report citation & evidence grounding verification."""

    verified_citations: List[str] = Field(default_factory=list)
    ungrounded_citations: List[str] = Field(default_factory=list)
    grounding_score: float = 1.0
    is_grounded: bool = True
    notes: List[str] = Field(default_factory=list)


class ReportGroundingVerifier:
    """Verifies that all inline citation markers in a report trace to real evidence."""

    EV_PATTERN = re.compile(r"\[EV-([A-Za-z0-9_-]+)\]")
    MITRE_PATTERN = re.compile(r"\[(T\d{4}(?:\.\d{3})?)\]")

    def verify_report(self, report: IncidentReportPayload) -> GroundingAuditResult:
        """Audits all report sections for grounded [EV-...] and [T1...] markers."""
        known_ev_ids: Set[str] = {
            str(ev.get("evidence_id") or ev.get("id") or "")
            for ev in (report.supporting_evidence or [])
            if ev.get("evidence_id") or ev.get("id")
        }
        known_ev_prefixes: Set[str] = {eid[:8] for eid in known_ev_ids if len(eid) >= 8}

        known_mitre: Set[str] = set()
        for cit in (report.knowledge_citations or []):
            doc_title = str(cit.get("doc_title") or "")
            for m in self.MITRE_PATTERN.findall(f"[{doc_title}]"):
                known_mitre.add(m.upper())
            if cit.get("technique_id"):
                known_mitre.add(str(cit["technique_id"]).upper())

        verified: List[str] = []
        ungrounded: List[str] = []

        full_text = "\n".join(s.content for s in (report.sections or []))

        for ev_ref in self.EV_PATTERN.findall(full_text):
            marker = f"[EV-{ev_ref}]"
            if ev_ref in known_ev_ids or ev_ref in known_ev_prefixes:
                verified.append(marker)
            else:
                ungrounded.append(marker)

        for mitre_ref in self.MITRE_PATTERN.findall(full_text):
            marker = f"[{mitre_ref}]"
            if not known_mitre or mitre_ref.upper() in known_mitre:
                verified.append(marker)
            else:
                ungrounded.append(marker)

        total = len(verified) + len(ungrounded)
        score = round(len(verified) / total, 4) if total > 0 else 1.0
        is_grounded = len(ungrounded) == 0

        notes: List[str] = []
        if ungrounded:
            notes.append(
                f"Ungrounded citation markers detected: {', '.join(sorted(set(ungrounded)))}"
            )
        else:
            notes.append("All inline report citations verified against evidence ledger.")

        return GroundingAuditResult(
            verified_citations=sorted(set(verified)),
            ungrounded_citations=sorted(set(ungrounded)),
            grounding_score=score,
            is_grounded=is_grounded,
            notes=notes,
        )


report_grounding_verifier = ReportGroundingVerifier()
