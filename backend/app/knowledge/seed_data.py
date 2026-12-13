from typing import List, Dict, Any

MITRE_TECHNIQUES_SEED: List[Dict[str, Any]] = [
    {
        "id": "T1566.001",
        "technique_id": "T1566.001",
        "name": "Phishing: Spearphishing Attachment",
        "tactic": "Initial Access",
        "category": "mitre",
        "description": "Adversaries may send spearphishing emails with a malicious attachment in an attempt to gain access to victim systems. Common file types include Office documents with VBA macros (.docm, .xlsm), PDF files, or ISO containers.",
        "detection": "Monitor for anomalous child processes spawned from email clients or document readers (e.g. WINWORD.EXE spawning powershell.exe or cmd.exe).",
        "mitigation": "Block macro execution in Office documents from untrusted sources. Use email filtering for executable attachments.",
        "reliability_weight": 1.0,
    },
    {
        "id": "T1059.001",
        "technique_id": "T1059.001",
        "name": "Command and Scripting Interpreter: PowerShell",
        "tactic": "Execution",
        "category": "mitre",
        "description": "Adversaries may abuse PowerShell commands and scripts for execution. PowerShell can download payloads, execute in-memory shellcode, and bypass execution policies via -Enc (encoded commands) or -ExecutionPolicy Bypass.",
        "detection": "Enable Script Block Logging (Event ID 4104) and Module Logging (Event ID 4103). Flag command-lines with base64 encoded strings (-Enc, -EncodedCommand) or hidden window styles (-W Hidden).",
        "mitigation": "Enforce PowerShell Constrained Language Mode and AppLocker script rules.",
        "reliability_weight": 1.0,
    },
    {
        "id": "T1046",
        "technique_id": "T1046",
        "name": "Network Service Discovery",
        "tactic": "Discovery",
        "category": "mitre",
        "description": "Adversaries may attempt to get a listing of services running on remote hosts to identify vulnerable systems or pivot targets. This includes TCP/UDP port scans against internal subnets.",
        "detection": "Detect high-frequency SYN packets or rapid sequential connection attempts to ports 445, 139, 3389, 22 across multiple internal IPs from a single workstation.",
        "mitigation": "Segment networks with internal firewalls and disable unused services.",
        "reliability_weight": 1.0,
    },
    {
        "id": "T1021.002",
        "technique_id": "T1021.002",
        "name": "Remote Services: SMB/Windows Admin Shares",
        "tactic": "Lateral Movement",
        "category": "mitre",
        "description": "Adversaries may use SMB to interact with administrative shares (C$, ADMIN$) to copy payloads and execute code remotely using PsExec or WMI.",
        "detection": "Monitor for SMB session setups followed immediately by service installations (Event ID 7045).",
        "mitigation": "Disable SMBv1 and restrict admin share access via group policy.",
        "reliability_weight": 1.0,
    },
    {
        "id": "T1110.001",
        "technique_id": "T1110.001",
        "name": "Brute Force: Password Guessing",
        "tactic": "Credential Access",
        "category": "mitre",
        "description": "Adversaries may systematically guess passwords for valid user accounts on protocols like SSH (port 22), FTP (port 21), or RDP (port 3389).",
        "detection": "Correlate multiple failed authentications (Event ID 4625 / auth.log failure) from a single IP within a short time window followed by an auth success (Event ID 4624).",
        "mitigation": "Enforce multi-factor authentication (MFA) and account lockout thresholds.",
        "reliability_weight": 1.0,
    },
    {
        "id": "T1190",
        "technique_id": "T1190",
        "name": "Exploit Public-Facing Application",
        "tactic": "Initial Access",
        "category": "mitre",
        "description": "Adversaries may take advantage of a weakness in an Internet-facing computer or program using software, data, or commands in order to cause unintended behavior (e.g. SQL Injection, RCE).",
        "detection": "Inspect web application logs and WAF alerts for SQL syntax (' OR 1=1, UNION SELECT, sqlmap signatures) or cross-site scripting tags.",
        "mitigation": "Use parameterized SQL queries, input sanitization, and regular security patching.",
        "reliability_weight": 1.0,
    },
    {
        "id": "T1071.001",
        "technique_id": "T1071.001",
        "name": "Application Layer Protocol: Web Protocols",
        "tactic": "Command and Control",
        "category": "mitre",
        "description": "Adversaries may communicate using application layer protocols (HTTP/HTTPS) to avoid detection by blending with existing network traffic. Botnets like Ares utilize periodic HTTP GET/POST beacons.",
        "detection": "Identify regular, periodic outbound connection intervals (jitter analysis) to untrusted or newly registered domain names and external IP addresses.",
        "mitigation": "Use web proxies with SSL inspection and domain reputation filtering.",
        "reliability_weight": 1.0,
    },
    {
        "id": "T1499.003",
        "technique_id": "T1499.003",
        "name": "Endpoint Denial of Service: Application Exhaustion",
        "tactic": "Impact",
        "category": "mitre",
        "description": "Adversaries may exhaust application resources by keeping connections open (Slowloris) or overwhelming web servers with concurrent requests (GoldenEye).",
        "detection": "Monitor server connection pools, thread starvation, and abnormally high ratios of partial HTTP headers.",
        "mitigation": "Implement aggressive timeout thresholds for slow connections and deploy reverse proxy rate limiting.",
        "reliability_weight": 1.0,
    },
]

RESPONSE_PLAYBOOKS_SEED: List[Dict[str, Any]] = [
    {
        "id": "PB-CRED-01",
        "name": "Credential Compromise & Password Spray Playbook",
        "category": "playbook",
        "target_threat": "T1110 - Brute Force",
        "description": "Containment and recovery steps when anomalous password spraying or successful brute force is detected on SSH/FTP/RDP.",
        "containment_steps": [
            "Block offending source IP address at border firewall.",
            "Temporarily lock or disable compromised user account.",
            "Terminate all active SSH/RDP sessions associated with the user.",
            "Enforce immediate password reset and verify MFA registration."
        ],
        "reliability_weight": 0.9,
    },
    {
        "id": "PB-INFIL-01",
        "name": "Workstation Infiltration & Reverse Shell Playbook",
        "category": "playbook",
        "target_threat": "T1566 / T1059 - Spearphishing & Scripting",
        "description": "Response workflow for suspicious document macro execution spawning command-line interpreters with outbound C2 connections.",
        "containment_steps": [
            "Network isolate the affected host (WORKSTATION-04) immediately.",
            "Terminate malicious PowerShell / parent process tree.",
            "Block external C2 destination IP / domain at corporate DNS and firewall.",
            "Collect memory dump and prefetch artifacts for forensics."
        ],
        "reliability_weight": 0.9,
    },
    {
        "id": "PB-WEB-01",
        "name": "Web Application SQL Injection Playbook",
        "category": "playbook",
        "target_threat": "T1190 - Exploit Public-Facing Application",
        "description": "Remediation workflow for SQL Injection and unauthorized database interrogation.",
        "containment_steps": [
            "Add offending IP address to WAF blacklist with 24-hour block rule.",
            "Inspect database transaction logs for extracted table names.",
            "Isolate the web application backend if database modification occurred.",
            "Apply security patch or parameterized query fix in code."
        ],
        "reliability_weight": 0.9,
    },
    {
        "id": "PB-C2-01",
        "name": "Botnet Command and Control Playbook",
        "category": "playbook",
        "target_threat": "T1071 - Application Layer C2",
        "description": "Containment protocol for recurring outbound botnet beacons.",
        "containment_steps": [
            "Sinkhole C2 server IP address on internal DNS/gateway.",
            "Isolate infected host from internal subnet.",
            "Identify persistence mechanism (Registry run keys, Scheduled tasks).",
            "Wipe and re-image the infected workstation."
        ],
        "reliability_weight": 0.9,
    },
]

HISTORICAL_CASES_SEED: List[Dict[str, Any]] = [
    {
        "id": "HIST-2025-081",
        "title": "Macro-Initiated PowerShell Beacon to Foreign Host",
        "category": "historical",
        "outcome": "confirmed_incident",
        "outcome_accuracy": 1.0,
        "mitre_techniques": ["T1566.001", "T1059.001", "T1071.001"],
        "summary": "Phishing email containing invoice.docm was opened. Word spawned PowerShell with base64 encoded payload, communicating with C2 server. Host was isolated within 12 minutes.",
        "reliability_weight": 0.8,
    },
    {
        "id": "HIST-2025-044",
        "title": "Automated SSH Password Spray Against Bastion",
        "category": "historical",
        "outcome": "confirmed_incident",
        "outcome_accuracy": 0.95,
        "mitre_techniques": ["T1110.001"],
        "summary": "External IP attempted 500+ logins across 30 usernames on port 22 within 3 minutes. Firewall IP block rule mitigated attack.",
        "reliability_weight": 0.8,
    },
]

ATTACK_GUIDES_SEED: List[Dict[str, Any]] = [
    {
        "id": "real_world",
        "scenario_id": "real_world",
        "title": "Multi-Stage Enterprise Intrusion",
        "severity": "critical",
        "category_label": "Multi-Stage Kill Chain",
        "summary": (
            "Blends benign baseline traffic with sequential intrusion phases: external credential probing, "
            "encoded endpoint execution, and outbound command-and-control communication across multiple hosts."
        ),
        "kill_chain": [
            "1. Reconnaissance & Brute Force against exposed auth server (SRV-AUTH-01)",
            "2. Valid account compromise followed by encoded script execution on endpoint",
            "3. Internal lateral probing and outbound C2 channel establishment",
        ],
        "telemetry_indicators": [
            "Burst of EventID 4625 auth_failure followed by EventID 4624 auth_success",
            "powershell.exe spawned with -Enc / -W Hidden flags",
            "Repeated outbound TCP flows to external IPs on ports 443 / 8080",
        ],
        "mitre_techniques": ["T1110.001", "T1059.001", "T1071.001"],
        "playbook_id": "PB-INFIL-01",
        "key_defenses": [
            "Correlate identity logs with endpoint process trees rather than triaging alerts in isolation.",
            "Enforce MFA and isolate compromised workstations before lateral SMB probing begins.",
        ],
    },
    {
        "id": "infiltration",
        "scenario_id": "infiltration",
        "title": "Spearphishing Macro & PowerShell Lateral Movement",
        "severity": "critical",
        "category_label": "Endpoint & Lateral Movement",
        "summary": (
            "A malicious Office document triggers an obfuscated PowerShell download cradle, establishes an "
            "encrypted reverse shell, and scans internal subnets over SMB (port 445) for pivot targets."
        ),
        "kill_chain": [
            "1. User opens macro-enabled attachment (WINWORD.EXE)",
            "2. Word spawns powershell.exe with Base64 -Enc download cradle",
            "3. Outbound C2 socket opens on port 443 to external infrastructure",
            "4. Compromised host probes 192.168.1.0/24 on TCP/445 (SMB)",
        ],
        "telemetry_indicators": [
            "Sysmon EventID 1: ParentProcess=WINWORD.EXE -> Process=powershell.exe",
            "Command line arguments: -NoP -NonI -W Hidden -Enc",
            "Sequential outbound SYN flows to internal IPs on Dst Port 445",
        ],
        "mitre_techniques": ["T1566.001", "T1059.001", "T1046", "T1021.002"],
        "playbook_id": "PB-INFIL-01",
        "key_defenses": [
            "Block Office VBA macros from Internet zones and enable PowerShell Constrained Language Mode.",
            "Restrict workstation-to-workstation SMB traffic via host firewall rules.",
        ],
    },
    {
        "id": "botnet_c2",
        "scenario_id": "botnet_c2",
        "title": "Botnet Command & Control (Ares C2 Beaconing)",
        "severity": "high",
        "category_label": "Command & Control",
        "summary": (
            "Infected endpoints run a persistent botnet agent that sends periodic heartbeat beacons over "
            "HTTP/custom ports to retrieve tasking and exfiltrate host data."
        ),
        "kill_chain": [
            "1. Botnet binary (e.g. ares_agent.exe) achieves persistence on workstation",
            "2. Agent initiates regular, fixed-interval outbound beacons (port 8080/443)",
            "3. Operator issues remote shell or data staging commands via C2 responses",
        ],
        "telemetry_indicators": [
            "Periodic outbound connections with uniform flow duration and low jitter",
            "Suspicious process names or unsigned binaries initiating HTTP traffic",
            "Repeated connections to rare external IPs on non-standard port 8080",
        ],
        "mitre_techniques": ["T1071.001"],
        "playbook_id": "PB-C2-01",
        "key_defenses": [
            "Sinkhole confirmed C2 IPs/domains at perimeter firewall and internal DNS.",
            "Inspect scheduled tasks, Run keys, and re-image persistently infected hosts.",
        ],
    },
    {
        "id": "brute_force",
        "scenario_id": "brute_force",
        "title": "SSH & FTP Credential Brute Force",
        "severity": "high",
        "category_label": "Credential Access",
        "summary": (
            "High-velocity automated dictionary or password-spray attacks against exposed authentication "
            "services (SSH port 22, FTP port 21) aiming to obtain a valid remote session."
        ),
        "kill_chain": [
            "1. Attacker enumerates exposed SSH/FTP login banners",
            "2. Automated tool cycles through username/password pairs at high rate",
            "3. Weak or reused credential succeeds, granting interactive access",
        ],
        "telemetry_indicators": [
            "High frequency of EventID 4625 / sshd auth_failure from one external IP",
            "Multiple distinct usernames targeted within seconds",
            "auth_success (EventID 4624, LogonType 10) immediately following failures",
        ],
        "mitre_techniques": ["T1110.001"],
        "playbook_id": "PB-CRED-01",
        "key_defenses": [
            "Disable password-based SSH in favor of key/certificate authentication and MFA.",
            "Enforce progressive account lockouts and rate-limit auth endpoints.",
        ],
    },
    {
        "id": "web_attacks",
        "scenario_id": "web_attacks",
        "title": "Web Application Exploitation (SQLi & XSS)",
        "severity": "high",
        "category_label": "Web & Application",
        "summary": (
            "Attackers inject malicious SQL clauses or script payloads into HTTP query parameters and form "
            "inputs to bypass authentication, dump backend databases, or hijack user sessions."
        ),
        "kill_chain": [
            "1. Probing input parameters (/search.php, /login.php) for unsanitized reflection",
            "2. Delivering boolean/UNION SQL injection payloads to extract schema and rows",
            "3. Injecting <script> XSS payloads to steal session cookies or tokens",
        ],
        "telemetry_indicators": [
            "HTTP GET/POST URIs containing ' OR '1'='1, UNION SELECT, --, or %27",
            "Script tags (<script>, onerror=) inside query parameters",
            "Automated scanner User-Agents or bursts of 500/200 responses on search endpoints",
        ],
        "mitre_techniques": ["T1190"],
        "playbook_id": "PB-WEB-01",
        "key_defenses": [
            "Always use parameterized SQL queries / ORM bindings and strict output encoding.",
            "Deploy WAF rules to block SQLi/XSS payloads and audit DB query logs.",
        ],
    },
    {
        "id": "dos_goldeneye",
        "scenario_id": "dos_goldeneye",
        "title": "Application-Layer Denial of Service (GoldenEye & Slowloris)",
        "severity": "medium",
        "category_label": "Availability & Impact",
        "summary": (
            "Exhausts web server worker pools and memory by flooding HTTP requests with keep-alive headers "
            "(GoldenEye) or holding sockets open with incomplete headers (Slowloris)."
        ),
        "kill_chain": [
            "1. Attacker opens hundreds of concurrent TCP connections to port 80/443",
            "2. Requests intentionally stall or cycle cache-busting HTTP headers",
            "3. Web server thread pool saturates, dropping legitimate client traffic",
        ],
        "telemetry_indicators": [
            "Abnormal spike in concurrent HTTP flows with long flow durations",
            "High count of incomplete HTTP headers or connection-pool exhaustion alerts",
            "Repeated requests from distributed or single external IPs targeting port 80",
        ],
        "mitre_techniques": ["T1499.003"],
        "playbook_id": "PB-WEB-01",
        "key_defenses": [
            "Configure reverse proxy request timeouts, connection limits per IP, and SYN cookies.",
            "Place public web applications behind DDoS-mitigating CDN/WAF edges.",
        ],
    },
]
