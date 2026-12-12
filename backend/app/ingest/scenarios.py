import json
import os
from typing import Dict, List, Optional
from pydantic import BaseModel


class AttackSegment(BaseModel):
    attack_id: str
    name: str
    log_count: int


class ScenarioMetadata(BaseModel):
    scenario_id: str
    name: str
    dataset_source: str
    day: str
    description: str
    mitre_tactics: List[str]
    mitre_techniques: List[str]
    gold_hypothesis: str
    victim_hosts: List[str]
    attacker_ips: List[str]
    raw_filename: str
    normalized_filename: str
    log_count: int = 0
    attacks: List[AttackSegment] = []


SCENARIO_REGISTRY: Dict[str, ScenarioMetadata] = {
    "infiltration": ScenarioMetadata(
        scenario_id="infiltration",
        name="Infiltration & Lateral Movement",
        dataset_source="CSE-CIC-IDS2018",
        day="Thursday-01-03-2018",
        description="Victim workstation downloads malicious payload via web browser, executing a reverse shell followed by local privilege discovery and lateral port scanning against internal servers.",
        mitre_tactics=["Initial Access", "Execution", "Discovery", "Lateral Movement"],
        mitre_techniques=["T1566.001", "T1059.001", "T1046", "T1021.002"],
        gold_hypothesis="Malicious macro/payload executed powershell.exe establishing a reverse shell, subsequently scanning subnet 192.168.1.0/24 for lateral movement.",
        victim_hosts=["WORKSTATION-04", "FILESERVER-01"],
        attacker_ips=["13.58.225.34", "192.168.1.104"],
        raw_filename="Thurs-01-03-2018_Infiltration.csv",
        normalized_filename="infiltration_normalized.jsonl",
    ),
    "brute_force": ScenarioMetadata(
        scenario_id="brute_force",
        name="SSH & FTP Credential Brute Force",
        dataset_source="CSE-CIC-IDS2018",
        day="Wednesday-14-02-2018",
        description="High-velocity automated authentication attempts against SSH (port 22) and FTP (port 21) services, leading to successful password guessing and remote login session.",
        mitre_tactics=["Credential Access", "Initial Access"],
        mitre_techniques=["T1110.001", "T1078"],
        gold_hypothesis="External attacker executed dictionary attack against SSH/FTP, resulting in successful unauthorized authentication.",
        victim_hosts=["UBUNTU-SRV-01", "UBUNTU-SRV-02"],
        attacker_ips=["18.218.115.60", "18.219.9.1"],
        raw_filename="Wed-14-02-2018_BruteForce.csv",
        normalized_filename="brute_force_normalized.jsonl",
    ),
    "web_attacks": ScenarioMetadata(
        scenario_id="web_attacks",
        name="Web Application Exploitation (SQLi / XSS)",
        dataset_source="CSE-CIC-IDS2018",
        day="Thursday-22-02-2018",
        description="Targeted SQL injection queries and Cross-Site Scripting payloads delivered over HTTP port 80 against enterprise web applications, attempting database extraction.",
        mitre_tactics=["Initial Access", "Exfiltration"],
        mitre_techniques=["T1190", "T1041"],
        gold_hypothesis="Attacker exploited input validation vulnerabilities in web app, attempting SQL injection to extract backend records.",
        victim_hosts=["WEB-SRV-01"],
        attacker_ips=["18.218.115.60"],
        raw_filename="Thurs-22-02-2018_WebAttacks.csv",
        normalized_filename="web_attacks_normalized.jsonl",
    ),
    "botnet_c2": ScenarioMetadata(
        scenario_id="botnet_c2",
        name="Botnet Command & Control (Ares C2)",
        dataset_source="CSE-CIC-IDS2018",
        day="Friday-02-03-2018",
        description="Workstations infected with Ares Botnet initiating periodic encrypted beaconing to external C2 nodes and executing received instructions.",
        mitre_tactics=["Command and Control", "Exfiltration"],
        mitre_techniques=["T1071.001", "T1573.001"],
        gold_hypothesis="Internal nodes compromised by Ares botnet establishing periodic C2 beaconing connections to remote IP.",
        victim_hosts=["WORKSTATION-10", "WORKSTATION-12"],
        attacker_ips=["18.219.211.138"],
        raw_filename="Fri-02-03-2018_Botnet.csv",
        normalized_filename="botnet_c2_normalized.jsonl",
    ),
    "dos_goldeneye": ScenarioMetadata(
        scenario_id="dos_goldeneye",
        name="Denial of Service (GoldenEye & Slowloris)",
        dataset_source="CSE-CIC-IDS2018",
        day="Thursday-15-02-2018",
        description="Application-layer DoS keeping HTTP server sockets open indefinitely with incomplete headers, exhausting server connection pools.",
        mitre_tactics=["Impact"],
        mitre_techniques=["T1498.001", "T1499.003"],
        gold_hypothesis="Distributed nodes conducted Slowloris/GoldenEye HTTP starvation attack against port 80.",
        victim_hosts=["WEB-SRV-01"],
        attacker_ips=["18.218.115.60", "18.219.9.1"],
        raw_filename="Thurs-15-02-2018_DoS.csv",
        normalized_filename="dos_goldeneye_normalized.jsonl",
    ),
    "real_world": ScenarioMetadata(
        scenario_id="real_world",
        name="Real-World Continuous Telemetry Stream",
        dataset_source="Synthetic Continuous",
        day="Continuous-Stream",
        description="Continuous multi-stage enterprise telemetry stream blending normal activity with sequential security incidents.",
        mitre_tactics=["Credential Access", "Execution", "Lateral Movement", "Command and Control"],
        mitre_techniques=["T1110.001", "T1059.001", "T1071.001"],
        gold_hypothesis="Multi-stage intrusion across authentication, endpoint execution, and outbound network telemetry.",
        victim_hosts=["SRV-AUTH-01", "WS-FINANCE-01"],
        attacker_ips=["192.168.1.105", "198.51.100.22"],
        raw_filename="RealWorld_Continuous.csv",
        normalized_filename="real_world_continuous_normalized.jsonl",
    ),
}


def _inspect_normalized_file(filename: str) -> tuple[int, List[AttackSegment]]:
    datasets_dir = os.getenv("DATASETS_DIR") or os.path.abspath(
        os.path.join(os.path.dirname(__file__), "../../../datasets")
    )
    path = os.path.join(datasets_dir, "normalized", filename)
    if not os.path.exists(path):
        return 0, []

    records = []
    with open(path, "r", encoding="utf-8") as f:
        for line in f:
            if line.strip():
                try:
                    records.append(json.loads(line))
                except json.JSONDecodeError:
                    continue

    # Dynamically group logs by AttackGroup (for continuous stream) or signature
    grouped: Dict[str, int] = {}
    for rec in records:
        raw_log = rec.get("raw_log") or {}
        if raw_log.get("AttackGroup"):
            key = str(raw_log["AttackGroup"])
            grouped[key] = grouped.get(key, 0) + 1
            continue

        label = rec.get("label") or raw_log.get("Label")
        ev_type = rec.get("event_type") or "telemetry"
        proc = rec.get("process_name") or ""
        cmd = rec.get("command_line") or ""

        if label and label != "Infiltration" and not label.startswith("Web Attack"):
            key = f"{label}"
        elif ev_type == "http_request" and "<script>" in cmd.lower():
            key = "XSS Payload Injection"
        elif ev_type == "http_request":
            key = "SQL Injection Probe"
        elif ev_type == "process_creation" and "powershell" in proc.lower():
            key = "Encoded PowerShell Execution"
        elif ev_type == "process_creation":
            key = "Initial Application / Macro Launch"
        elif ev_type == "network_connection" and raw_log.get("Dst Port") == 443:
            key = "External C2 Channel (Port 443)"
        elif ev_type == "network_connection" and raw_log.get("Dst Port") == 445:
            key = "Internal SMB Lateral Scan (Port 445)"
        elif ev_type == "auth_failure":
            key = "SSH Brute-Force Failures"
        elif ev_type == "auth_success":
            key = "Successful Compromised Login"
        else:
            key = ev_type.replace("_", " ").title()

        grouped[key] = grouped.get(key, 0) + 1

    segments: List[AttackSegment] = []
    attack_num = 1
    for label_name, cnt in grouped.items():
        if label_name.startswith("Attack "):
            display_name = label_name
        elif label_name.upper() == "BENIGN":
            display_name = "Background — Benign Enterprise Traffic"
        else:
            display_name = f"Attack {attack_num} — {label_name}"
            attack_num += 1
        segments.append(
            AttackSegment(
                attack_id=f"seg_{len(segments) + 1}",
                name=display_name,
                log_count=cnt,
            )
        )

    return len(records), segments


def get_scenario(scenario_id: str) -> Optional[ScenarioMetadata]:
    scen = SCENARIO_REGISTRY.get(scenario_id)
    if scen:
        cnt, attacks = _inspect_normalized_file(scen.normalized_filename)
        scen.log_count = cnt
        scen.attacks = attacks
    return scen


def list_scenarios() -> List[ScenarioMetadata]:
    items = list(SCENARIO_REGISTRY.values())
    for scen in items:
        cnt, attacks = _inspect_normalized_file(scen.normalized_filename)
        scen.log_count = cnt
        scen.attacks = attacks
    return items
