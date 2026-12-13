import pytest
from app.llm.client import LLMClient
from app.llm.prompts import (
    build_hypothesis_prompt,
    build_forensic_report_prompt,
    SYSTEM_PROMPT_THREAT_HUNTER,
    SYSTEM_PROMPT_FORENSIC_REPORTER
)


def test_prompt_builders():
    hypo_prompt = build_hypothesis_prompt(
        telemetry_summary="powershell.exe -Enc base64 executed on WORKSTATION-04",
        rag_context="T1059.001 PowerShell command execution"
    )
    assert "OBSERVED TELEMETRY SUMMARY" in hypo_prompt
    assert "powershell.exe" in hypo_prompt
    assert "T1059.001" in hypo_prompt

    rep_prompt = build_forensic_report_prompt(
        investigation_title="Infiltration Attack Hunt",
        confidence_pct=92.5,
        timeline_summary="10:00 WINWORD.EXE -> 10:01 powershell.exe",
        evidence_summary="Outbound connection to 13.58.225.34",
        hypotheses_summary="Adversary Infiltration"
    )
    assert "Infiltration Attack Hunt" in rep_prompt
    assert "92.5%" in rep_prompt
    assert "ATTACK TIMELINE" in rep_prompt


def test_llm_client_fallback_mode():
    # Test client pointing to dummy unreachable port
    client = LLMClient(host="http://127.0.0.1:59999", model="test-model")
    assert client.is_available() is False

    # Should fall back cleanly without raising exception
    completion = client.generate_completion(prompt="Analyze PowerShell threat")
    assert "[Offline AI Summary]" in completion or len(completion) > 0

    fallback = {
        "label": "Fallback Threat Hypothesis",
        "confidence": 0.85,
        "mitre_technique_ids": ["T1059.001"]
    }
    structured = client.generate_structured(prompt="Synthesize JSON", fallback_data=fallback)
    assert structured["label"] == "Fallback Threat Hypothesis"
    assert structured["confidence"] == 0.85
    assert "T1059.001" in structured["mitre_technique_ids"]


def test_llm_client_candidate_hosts_and_model_matching():
    docker_client = LLMClient(model="qwen2.5:latest")
    docker_client._explicit_host = False
    docker_client.host = "http://host.docker.internal:11434"
    candidates = docker_client._candidate_hosts()
    assert candidates == ["http://host.docker.internal:11434", "http://localhost:11434"]

    explicit_client = LLMClient(host="http://127.0.0.1:59999", model="qwen2.5:latest")
    assert explicit_client._candidate_hosts() == ["http://127.0.0.1:59999"]
    assert explicit_client._model_matches(["qwen2.5:latest"]) is True
    assert explicit_client._model_matches(["llama3:latest"]) is False


def test_workers_consume_llm_output_when_online(monkeypatch):
    from uuid import uuid4
    from app.schemas.contracts import WorkerTask, Finding
    from app.workers.reporting_worker import ReportingWorker
    from app.workers.response_worker import ResponseWorker
    from app.hypothesis.discovery import BottomUpHypothesisGenerator
    import app.llm.client as client_mod

    monkeypatch.setattr(client_mod.llm_client, "is_available", lambda force_refresh=False: True)

    def fake_generate_structured(prompt, system=None, fallback_data=None, temperature=0.1, use_cache=False):
        client_mod.llm_client._last_token_usage = 42
        client_mod.llm_client._total_tokens_used += 42
        if "executive_summary" in (fallback_data or {}):
            return {
                "executive_summary": "Qwen synthesized executive risk summary for host SRV-APP-09.",
                "technical_body": "# Attack Narrative\nQwen technical forensic breakdown.",
            }
        if "recommendations" in (fallback_data or {}):
            return {
                "recommendations": [
                    {"action": "Isolate host SRV-APP-09", "risk_level": "high", "impact_summary": "Stops lateral spread."},
                    {"action": "Block C2 IP 203.0.113.77", "risk_level": "low", "impact_summary": "Drops egress C2."},
                    {"action": "Disable user svc_deploy", "risk_level": "medium", "impact_summary": "Revokes compromised token."},
                ]
            }
        return {
            "label": "Novel Credential Dumping via LSASS Access",
            "confidence": 0.81,
            "mitre_technique_ids": ["T1003.001"],
            "rationale": "Observed suspicious memory read against lsass.exe on SRV-APP-09.",
        }

    monkeypatch.setattr(client_mod.llm_client, "generate_structured", fake_generate_structured)

    # 1. ReportingWorker must actually include LLM output in findings
    rep_res = ReportingWorker().execute(
        WorkerTask(investigation_id=uuid4(), worker_type="reporting", objective="Draft report")
    )
    assert any("Qwen synthesized executive risk summary" in f.description for f in rep_res.findings)
    assert any("Qwen technical forensic breakdown" in f.description for f in rep_res.findings)

    # 2. ResponseWorker must use LLM recommendations when context findings exist
    resp_res = ResponseWorker().execute(
        WorkerTask(
            investigation_id=uuid4(),
            worker_type="response",
            objective="Contain compromised server",
            findings=[Finding(description="Suspicious activity on SRV-APP-09", entity_refs={"hosts": ["SRV-APP-09"], "ips": ["203.0.113.77"]})],
        )
    )
    assert any("SRV-APP-09" in f.description for f in resp_res.findings)
    assert any("203.0.113.77" in f.description for f in resp_res.findings)

    # 3. Hypothesis discovery produces LLM_ASSISTED candidate for novel evidence
    gen = BottomUpHypothesisGenerator(enable_rag=True, enable_llm=True)
    cands = gen.generate_candidates([
        Finding(description="procdump.exe accessed lsass.exe memory on SRV-APP-09", entity_refs={"hosts": ["SRV-APP-09"]})
    ])
    assert len(cands) >= 1
    assert cands[0].generation_source == "LLM_ASSISTED"
    assert "T1003.001" in cands[0].mitre_technique_ids
