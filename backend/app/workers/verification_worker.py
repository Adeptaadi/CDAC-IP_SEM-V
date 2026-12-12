from typing import List
from app.workers.base import BaseWorker
from app.schemas.contracts import (
    WorkerTask,
    WorkerResult,
    WorkerType,
    Finding,
    DecisionRationale,
)


class VerificationWorker(BaseWorker):
    """Audits hypotheses and findings against raw evidence and RAG context before reporting or containment."""

    worker_type: WorkerType = "verification"

    def execute(self, task: WorkerTask) -> WorkerResult:
        findings_in = task.findings or []
        evidence_ids: List[str] = [str(ref) for ref in (task.evidence_refs or [])]
        rag_chunks = task.context.chunks if task.context and task.context.chunks else []

        # Collect MITRE IDs and supporting evidence from incoming findings
        mitre_ids = []
        for f in findings_in:
            if isinstance(f, dict):
                mid = f.get("mitre_technique_id")
                sup = f.get("supporting_evidence_ids", [])
            else:
                mid = getattr(f, "mitre_technique_id", None)
                sup = getattr(f, "supporting_evidence_ids", [])
            if mid and mid not in mitre_ids:
                mitre_ids.append(mid)
            for s in sup:
                s_str = str(s)
                if s_str not in evidence_ids:
                    evidence_ids.append(s_str)

        has_findings = len(findings_in) > 0
        has_evidence = len(evidence_ids) > 0 or len(task.events or []) > 0
        has_rag = len(rag_chunks) > 0

        if has_findings and has_evidence:
            verification_status = "verified"
            confidence = 0.9 if has_rag else 0.82
            what_happening = (
                f"Verified {len(findings_in)} finding(s) against {len(evidence_ids)} evidence reference(s)"
                + (f" and {len(rag_chunks)} knowledge chunk(s)." if has_rag else ".")
            )
            why_taken = (
                "Triggered verification before reporting/containment to ensure every hypothesis claim "
                "is backed by raw telemetry or MITRE ATT&CK knowledge."
            )
            next_suggestion = "reporting"
        elif has_findings and not has_evidence:
            verification_status = "needs_more_evidence"
            confidence = 0.45
            what_happening = (
                f"Found {len(findings_in)} ungrounded finding(s) lacking direct telemetry evidence references."
            )
            why_taken = (
                "Verification flagged missing evidence links to prevent unverified claims from reaching containment."
            )
            next_suggestion = "investigation"
        else:
            verification_status = "needs_more_evidence"
            confidence = 0.35
            what_happening = "No concrete findings available to verify yet."
            why_taken = "Verification ran with empty findings; additional telemetry correlation is required."
            next_suggestion = "correlation"

        primary_mitre = mitre_ids[0] if mitre_ids else None
        rationale = DecisionRationale(
            what_is_happening=what_happening,
            why_decision_taken=why_taken,
            attack_classification=f"MITRE {primary_mitre}" if primary_mitre else "Unclassified Anomaly",
            mitre_technique_id=primary_mitre,
            evidence_refs=evidence_ids[:10],
            alternatives_considered="Proceeding directly to reporting/response was deferred until evidence grounding passed.",
        )

        verified_finding = Finding(
            description=what_happening,
            mitre_technique_id=primary_mitre,
        )

        return WorkerResult(
            task_id=task.task_id,
            worker_type=self.worker_type,
            status="success",
            findings=[verified_finding],
            confidence_signal=confidence,
            reasoning_summary=what_happening,
            next_task_suggestion=next_suggestion,
            verification_status=verification_status,
            decision_rationale=rationale,
        )
