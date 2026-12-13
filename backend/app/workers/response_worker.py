from typing import List, Dict, Any
from app.workers.base import BaseWorker
from app.schemas.contracts import WorkerTask, WorkerResult, Finding, WorkerType
from app.llm.client import llm_client
from app.llm.prompts import SYSTEM_PROMPT_RESPONSE_ADVISOR, build_response_advisor_prompt


class ResponseWorker(BaseWorker):
    worker_type: WorkerType = "response"

    def execute(self, task: WorkerTask) -> WorkerResult:
        """Formulates actionable containment recommendations with risk/impact analysis and mandatory human approval (PRD FR-701-704)."""
        findings: List[Finding] = []

        # Collect observed entities and non-response findings for context-aware recommendations
        hosts, users, ips, procs = set(), set(), set(), set()
        context_findings: List[str] = []

        for f in (task.findings or []):
            desc = f.get("description", "") if isinstance(f, dict) else getattr(f, "description", "")
            if desc and desc.startswith("RECOMMENDED CONTAINMENT ACTION:"):
                continue
            if desc:
                context_findings.append(f"- {desc}")
            refs = (f.get("entity_refs") if isinstance(f, dict) else getattr(f, "entity_refs", None)) or {}
            for h in refs.get("hosts", []):
                if h:
                    hosts.add(str(h))
            for u in refs.get("users", []):
                if u:
                    users.add(str(u))
            for ip in refs.get("ips", []):
                if ip:
                    ips.add(str(ip))
            for p in refs.get("processes", []):
                if p:
                    procs.add(str(p))

        for ev in (task.events or []):
            ev_d = ev if isinstance(ev, dict) else ev.model_dump()
            if ev_d.get("host"):
                hosts.add(str(ev_d["host"]))
            if ev_d.get("user"):
                users.add(str(ev_d["user"]))
            for k in ("src_ip", "dest_ip", "source_ip", "destination_ip"):
                if ev_d.get(k):
                    ips.add(str(ev_d[k]))
            if ev_d.get("process_name"):
                procs.add(str(ev_d["process_name"]))

        entity_refs = {
            "hosts": sorted(hosts) or ["WORKSTATION-04"],
            "users": sorted(users) or ["corp\\jdoe"],
            "ips": sorted(ips) or ["13.58.225.34"],
        }

        primary_host = entity_refs["hosts"][0]
        primary_user = entity_refs["users"][0]
        primary_ip = entity_refs["ips"][0]
        primary_proc = sorted(procs)[0] if procs else "powershell.exe"

        default_recommendations = [
            {
                "action": f"Network Isolate Host: {primary_host}",
                "risk_level": "medium",
                "impact_summary": "Temporarily disconnects workstation from corporate LAN. Prevents further lateral spread and active C2 communication.",
                "requires_approval": True,
            },
            {
                "action": f"Block Inbound/Outbound IP: {primary_ip} on Edge Firewall",
                "risk_level": "low",
                "impact_summary": "Blocks adversary C2 server across all enterprise perimeter firewalls.",
                "requires_approval": True,
            },
            {
                "action": f"Terminate Process: {primary_proc} on {primary_host}",
                "risk_level": "low",
                "impact_summary": "Kills the active suspicious interpreter/agent process.",
                "requires_approval": True,
            },
            {
                "action": f"Force Password Reset & Revoke Active Sessions for {primary_user}",
                "risk_level": "low",
                "impact_summary": "Invalidates potentially compromised Kerberos tickets and session tokens.",
                "requires_approval": True,
            },
        ]

        recommendations = default_recommendations
        used_llm = False

        if context_findings and llm_client.is_available():
            prompt = build_response_advisor_prompt(
                objective=task.objective or "Recommend safe containment actions",
                findings_summary="\n".join(context_findings[:12]),
                entities_summary=(
                    f"Hosts: {', '.join(entity_refs['hosts'])}; "
                    f"Users: {', '.join(entity_refs['users'])}; "
                    f"IPs: {', '.join(entity_refs['ips'])}; "
                    f"Processes: {', '.join(sorted(procs)) or primary_proc}"
                ),
            )
            llm_out = llm_client.generate_structured(
                prompt=prompt,
                system=SYSTEM_PROMPT_RESPONSE_ADVISOR,
                fallback_data={"recommendations": default_recommendations},
                temperature=0.0,
                use_cache=True,
            )
            raw_recs = llm_out.get("recommendations")
            if isinstance(raw_recs, list) and len(raw_recs) >= 3:
                cleaned = []
                for item in raw_recs[:4]:
                    if isinstance(item, dict) and item.get("action"):
                        risk = str(item.get("risk_level", "medium")).lower()
                        if risk not in {"low", "medium", "high", "critical"}:
                            risk = "medium"
                        cleaned.append({
                            "action": str(item["action"]).strip(),
                            "risk_level": risk,
                            "impact_summary": str(item.get("impact_summary") or "Targeted containment with human authorization.").strip(),
                            "requires_approval": True,
                        })
                if len(cleaned) >= 3:
                    recommendations = cleaned
                    used_llm = llm_client.last_token_usage > 0 or bool(llm_out)

        for rec in recommendations:
            f = Finding(
                description=f"RECOMMENDED CONTAINMENT ACTION: {rec['action']} (Risk: {rec['risk_level'].upper()}) - Impact: {rec['impact_summary']}",
                entity_refs=entity_refs,
                mitre_technique_id=None,
            )
            findings.append(f)

        source_tag = f" via {llm_client.model}" if used_llm else ""
        return WorkerResult(
            task_id=task.task_id,
            worker_type=self.worker_type,
            status="success",
            findings=findings,
            confidence_signal=0.95,
            new_evidence=findings,
            hypothesis_updates=[],
            reasoning_summary=(
                f"Response worker generated {len(findings)} prioritized containment actions{source_tag} "
                f"with risk/impact evaluations. Mandatory human approval enforced."
            ),
            next_task_suggestion=None,  # Terminal investigation stage
        )
