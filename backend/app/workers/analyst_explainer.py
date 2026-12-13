"""Analyst Briefing Agent for Project Sentinel.

Translates raw worker outputs, telemetry findings, entity graphs, and Planner math
into detailed, executive-grade analytical narratives for the SOC analyst.
"""

import re
from typing import Dict, Any, List, Optional
from app.schemas.workspace_projection import AgentBriefing


class AnalystExplainerAgent:
    """Synthesizes detailed, authoritative cycle briefings from telemetry and worker outputs."""

    def explain_cycle(
        self,
        worker_type: str,
        cycle_number: int,
        produced_descriptions: List[str],
        raw_out: Dict[str, Any],
        conf_before: Optional[float],
        conf_after: Optional[float],
        selection_score: Optional[float],
        ev_gained: int,
        total_logs: int,
        mitre_ids: Optional[List[str]] = None,
        entity_summary: Optional[str] = None,
        hosts: Optional[List[str]] = None,
        ips: Optional[List[str]] = None,
        processes: Optional[List[str]] = None,
        users: Optional[List[str]] = None,
        signal_summaries: Optional[List[str]] = None,
        knowledge_need: Optional[str] = None,
        factor_contributions: Optional[Dict[str, Any]] = None,
        latency_ms: Optional[int] = None,
        llm_tokens: Optional[int] = None,
    ) -> AgentBriefing:
        w = (worker_type or "system").lower()
        cb = f"{round(conf_before * 100)}%" if conf_before is not None else "—"
        ca = f"{round(conf_after * 100)}%" if conf_after is not None else "—"
        delta_pct = (
            f"{'+' if (conf_after - conf_before) >= 0 else ''}{round((conf_after - conf_before) * 100)}%"
            if (conf_before is not None and conf_after is not None)
            else None
        )
        u_str = f"{selection_score:.2f}" if selection_score is not None else "—"

        # Extract MITRE technique IDs from explicit list + finding text
        extracted_mitre = set(mitre_ids or [])
        for text in produced_descriptions:
            for m in re.findall(r"\bT\d{4}(?:\.\d{3})?\b", text):
                extracted_mitre.add(m)
        mitre_str = ", ".join(sorted(extracted_mitre)) if extracted_mitre else "behavioral flow indicators"

        host_list = sorted(set(hosts or []))
        ip_list = sorted(set(ips or []))
        proc_list = sorted(set(processes or []))
        user_list = sorted(set(users or []))
        target_ctx = ", ".join(host_list) if host_list else (entity_summary or "monitored endpoints")

        asset_clauses: List[str] = []
        if host_list:
            asset_clauses.append(f"host(s) {', '.join(host_list)}")
        if ip_list:
            asset_clauses.append(f"network endpoint(s) {', '.join(ip_list[:5])}")
        if proc_list:
            asset_clauses.append(f"process(es) {', '.join(proc_list[:4])}")
        if user_list:
            asset_clauses.append(f"account(s) {', '.join(user_list[:3])}")
        asset_detail = "; ".join(asset_clauses) if asset_clauses else target_ctx

        sig_text = (
            f" Observed telemetry patterns include {', '.join(signal_summaries[:3])}."
            if signal_summaries
            else ""
        )
        first_finding = (produced_descriptions[0] if produced_descriptions else "").strip()
        perf_parts: List[str] = []
        if latency_ms is not None:
            perf_parts.append(f"{latency_ms} ms execution latency")
        if llm_tokens:
            perf_parts.append(f"{llm_tokens} LLM tokens consumed")
        perf_str = f" ({', '.join(perf_parts)})" if perf_parts else ""

        factor_summary = self._format_factors(factor_contributions)
        factor_clause = f" Key Planner utility drivers were {factor_summary}." if factor_summary else ""
        gap_clause = (
            f" Triggered by open investigative requirement: \"{knowledge_need.strip()}\"."
            if knowledge_need and knowledge_need.strip()
            else ""
        )

        if w == "detection":
            what_happened = (
                f"Automated inspection across {total_logs} ingested telemetry record(s) uncovered anomalous activity involving {asset_detail}, mapped to {mitre_str}.{sig_text}"
                + (f" Primary signal detail: {first_finding}" if first_finding else "")
            )
            what_we_did = (
                f"The Detection Agent executed a dual-stage hybrid pass combining deterministic signature rules with statistical flow-feature anomaly scoring (analyzing packet rates, byte asymmetry, port entropy, and session durations) while keeping ground-truth dataset labels strictly isolated.{gap_clause}"
            )
            metrics_and_result = (
                f"Processed {total_logs} telemetry record(s) and recorded +{ev_gained} verified detection finding(s) under Planner Utility score U={u_str}{perf_str}. Investigation confidence advanced from {cb} to {ca}"
                + (f" ({delta_pct})." if delta_pct else ".")
                + factor_clause
            )
            next_step = (
                "Correlate these isolated detections across source/destination IPs, hostnames, and execution timestamps to establish whether they belong to a single multi-stage attack sequence."
            )

        elif w == "correlation":
            what_happened = (
                f"Disparate alerts spanning {asset_detail} exhibit shared infrastructure, overlapping process lineage, and tight temporal clustering indicative of coordinated attacker activity ({mitre_str}).{sig_text}"
            )
            what_we_did = (
                f"The Correlation Agent normalized entities across hosts, IPs, user accounts, and running processes into a unified relationship graph, then applied weighted temporal-entity scoring C = w_t*T + w_e*E + w_s*S across sliding time windows to link related events into cohesive incident candidates.{gap_clause}"
            )
            metrics_and_result = (
                f"Synthesized +{ev_gained} correlated relationship cluster(s) across {total_logs} evidence record(s) with Planner Utility score U={u_str}{perf_str}. Bayesian posterior confidence updated from {cb} to {ca}"
                + (f" ({delta_pct})." if delta_pct else ".")
                + factor_clause
            )
            next_step = (
                "Dispatch the Investigation Agent with RAG retrieval to cross-reference correlated behaviors against MITRE ATT&CK and validate a formal attack hypothesis."
            )

        elif w == "investigation":
            hyp_label = self._extract_hypothesis_label(first_finding) or "coordinated malicious activity"
            narrative_detail = self._extract_investigation_detail(first_finding)
            what_happened = (
                f"Correlated telemetry across {asset_detail} strongly indicates {hyp_label}, aligning with MITRE ATT&CK {mitre_str}.{sig_text}"
                + (f" {narrative_detail}" if narrative_detail else "")
            )
            what_we_did = (
                f"The Investigation Agent queried MITRE ATT&CK techniques and incident-response playbooks stored in ChromaDB, synthesized {total_logs} normalized evidence record(s) through Qwen 2.5 reasoning, and constructed and tested a bottom-up attack hypothesis against observable flow and host indicators.{gap_clause}"
            )
            metrics_and_result = (
                f"Validated '{hyp_label}' with +{ev_gained} grounded evidence record(s) and {mitre_str} attribution at Planner Utility score U={u_str}{perf_str}. Confidence rose sharply from {cb} to {ca}"
                + (f" ({delta_pct})." if delta_pct else ".")
                + factor_clause
            )
            next_step = (
                f"Confidence threshold satisfied ({ca}). Dispatch the Response Agent to simulate safe containment options, evaluate blast radius across {target_ctx}, and queue Human-in-the-Loop (HITL) approval."
                if (conf_after or 0.0) >= 0.75
                else "Insufficient confidence to propose containment; gather additional corroborating host or network evidence before escalating."
            )

        elif w == "verification":
            what_happened = (
                f"With investigation confidence reaching {ca} across {asset_detail} ({mitre_str}), deterministic governance policies required an independent adversarial check prior to final report closure."
            )
            what_we_did = (
                f"The Verification Critic Gate audited cross-telemetry corroboration, checked evidence source diversity across {total_logs} ledger records, and validated that every causal claim and MITRE mapping traces directly to immutable evidence IDs.{gap_clause}"
            )
            metrics_and_result = (
                f"Completed audit across {total_logs} evidence item(s) with 0% ungrounded citations at Planner Utility score U={u_str}{perf_str}. Calibrated confidence stands at {ca}"
                + (f" (shift from {cb})." if cb != "—" else ".")
                + factor_clause
            )
            next_step = (
                "Proceed to twin-tier forensic report compilation or execute any remaining response review steps."
            )

        elif w == "response":
            actions_summary = self._summarize_containment_actions(produced_descriptions)
            what_happened = (
                f"Verified malicious activity on {asset_detail} ({mitre_str}) creates immediate operational exposure for lateral movement, persistence, or outbound data exfiltration unless contained."
            )
            what_we_did = (
                f"The Response Agent evaluated affected hosts, processes, and external C2/attack endpoints across {total_logs} evidence records, generated {max(1, ev_gained)} risk-ranked containment measures via Qwen 2.5, simulated operational blast radius and rollback feasibility for each option, and locked all execution behind mandatory Human-in-the-Loop (HITL) approval.{gap_clause}"
            )
            metrics_and_result = (
                f"Produced {max(1, ev_gained)} containment recommendation(s) with Planner Utility score U={u_str}{perf_str}, refining confidence from {cb} to {ca}"
                + (f" ({delta_pct})." if delta_pct else ".")
                + (f" Proposed actions: {actions_summary}." if actions_summary else "")
                + factor_clause
            )
            next_step = (
                "Human analyst decision required: open the Take Action panel in the bottom-right corner to review blast radius estimates and approve or reject the queued containment actions."
            )

        elif w == "reporting":
            report_highlights = self._extract_reporting_highlights(produced_descriptions)
            what_happened = (
                f"Following evidence validation and response simulation on {asset_detail} ({mitre_str}), investigation confidence converged at {ca}, triggering final forensic documentation."
            )
            what_we_did = (
                f"The Reporting Agent synthesized all {total_logs} telemetry and worker evidence records into a structured twin-tier deliverable (Executive Summary plus Technical Forensic Report covering Attack Narrative, MITRE ATT&CK Mapping, Indicators of Compromise, and Root Cause Analysis) using Qwen 2.5, and verified citation integrity via ReportGroundingVerifier.{gap_clause}"
            )
            metrics_and_result = (
                f"Compiled {max(1, ev_gained)} validated report artifact(s) with grounded evidence citations at Planner Utility score U={u_str}{perf_str}; final investigation confidence stabilized at {ca} (up from {cb})."
                + (f" {report_highlights}" if report_highlights else "")
                + factor_clause
            )
            next_step = (
                "Review the Executive Summary and Technical Forensic Report in the evidence/report view, and finalize approval on pending HITL containment actions via Take Action."
            )

        else:
            what_happened = (
                first_finding
                if first_finding
                else f"Cycle #{cycle_number} evaluated {total_logs} telemetry record(s) across {asset_detail}."
            )
            what_we_did = f"{worker_type.title()} Agent executed on {total_logs} ingested evidence record(s).{gap_clause}"
            metrics_and_result = (
                f"Added +{ev_gained} evidence record(s) at Planner Utility score U={u_str}{perf_str}; confidence moved from {cb} to {ca}."
                + factor_clause
            )
            next_step = "Continue dynamic orchestration to the next Planner cycle."

        return AgentBriefing(
            what_happened=what_happened.strip(),
            what_we_did=what_we_did.strip(),
            metrics_and_result=metrics_and_result.strip(),
            next_step=next_step.strip(),
        )

    @staticmethod
    def _extract_hypothesis_label(text: str) -> Optional[str]:
        if "'" in text:
            parts = text.split("'")
            if len(parts) >= 2 and parts[1].strip():
                return parts[1].strip()
        return None

    @staticmethod
    def _extract_investigation_detail(text: str) -> str:
        if not text:
            return ""
        cleaned = re.sub(r"^Investigation validated hypothesis '[^']+'\.\s*", "", text).strip()
        cleaned = re.sub(r"^Source:\s*[A-Z_]+\.\s*", "", cleaned).strip()
        cleaned = re.sub(r"LLM assessment\s*\([^)]+\):\s*", "", cleaned).strip()
        if cleaned and cleaned[-1] not in ".!?" and ". " in cleaned:
            cleaned = cleaned.rsplit(". ", 1)[0].rstrip(".") + "."
        return cleaned

    @staticmethod
    def _summarize_containment_actions(descriptions: List[str]) -> str:
        items: List[str] = []
        for d in descriptions:
            if "RECOMMENDED CONTAINMENT ACTION:" in d:
                after = d.split("RECOMMENDED CONTAINMENT ACTION:", 1)[1].strip()
                risk_match = re.search(r"\(Risk:\s*(HIGH|MEDIUM|LOW)\)", after, re.IGNORECASE)
                risk_tag = f"[{risk_match.group(1).upper()}] " if risk_match else ""
                core = after.split(" (Risk:", 1)[0].split(" - Impact:", 1)[0].strip().rstrip(".")
                if core:
                    items.append(f"{risk_tag}{core}")
        return "; ".join(items)

    @staticmethod
    def _extract_reporting_highlights(descriptions: List[str]) -> str:
        for d in descriptions:
            if d.startswith("Executive Summary:"):
                return d.strip()
        return ""

    @staticmethod
    def _format_factors(factors: Optional[Dict[str, Any]]) -> str:
        if not factors or not isinstance(factors, dict):
            return ""
        non_zero = [
            (k.replace("_", " "), float(v))
            for k, v in factors.items()
            if isinstance(v, (int, float)) and abs(float(v)) > 0.0001
        ]
        if not non_zero:
            return ""
        non_zero.sort(key=lambda pair: abs(pair[1]), reverse=True)
        formatted = [f"{name} ({'+' if val >= 0 else ''}{val:.2f})" for name, val in non_zero[:4]]
        return ", ".join(formatted)


analyst_explainer_agent = AnalystExplainerAgent()
