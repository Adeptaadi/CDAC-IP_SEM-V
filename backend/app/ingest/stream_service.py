"""Continuous Telemetry Stream Ingestion Service for Project Sentinel.

Streams scenario telemetry logs incrementally into an active investigation,
persisting Evidence and TimelineEvent records in real time, tagging live anomalies,
and broadcasting WebSocket events so the frontend and autonomous agents operate on
a genuine continuous log feed.
"""

import asyncio
import logging
import uuid
from datetime import datetime, timezone
from typing import Any, Callable, Dict, List, Optional

from sqlalchemy.orm import Session

from app.api.ws import ws_manager
from app.database import SessionLocal
from app.detection import hybrid_detection_engine_instance
from app.ingest.downloader import generate_synthetic_scenario_events
from app.ingest.scenarios import get_scenario
from app.models.evidence import Evidence, TimelineEvent, compute_evidence_fingerprint
from app.models.investigation import Investigation, InvestigationEvent
from app.planner.engine import planner_engine

logger = logging.getLogger("sentinel.stream")


class StreamSessionState:
    """In-memory state for an active or completed continuous telemetry stream."""

    def __init__(
        self,
        investigation_id: uuid.UUID,
        scenario_id: str,
        scenario_name: str,
        events: List[Dict[str, Any]],
        interval_ms: int = 350,
        batch_size: int = 1,
        auto_run_agents: bool = False,
        attack_group: Optional[str] = None,
    ):
        self.investigation_id = investigation_id
        self.scenario_id = scenario_id
        self.scenario_name = scenario_name
        self.events = events
        self.total_events = len(events)
        self.interval_ms = max(0, interval_ms)
        self.batch_size = max(1, batch_size)
        self.auto_run_agents = auto_run_agents
        self.attack_group = attack_group

        self.state: str = "IDLE"  # IDLE | STREAMING | PAUSED | COMPLETED | CANCELLED | FAILED
        self.ingested_count: int = 0
        self.anomalies_flagged: int = 0
        self.recent_logs: List[Dict[str, Any]] = []
        self.latest_event: Optional[Dict[str, Any]] = None
        self.error: Optional[str] = None
        self.started_at: str = datetime.now(timezone.utc).isoformat()
        self.completed_at: Optional[str] = None
        self.task: Optional[asyncio.Task] = None

    def to_status_dict(self) -> Dict[str, Any]:
        return {
            "investigation_id": str(self.investigation_id),
            "scenario_id": self.scenario_id,
            "scenario_name": self.scenario_name,
            "attack_group": self.attack_group,
            "state": self.state,
            "total_events": self.total_events,
            "ingested_count": self.ingested_count,
            "anomalies_flagged": self.anomalies_flagged,
            "progress_percent": round((self.ingested_count / max(1, self.total_events)) * 100, 1),
            "interval_ms": self.interval_ms,
            "batch_size": self.batch_size,
            "latest_event": self.latest_event,
            "recent_logs": self.recent_logs[-50:],
            "started_at": self.started_at,
            "completed_at": self.completed_at,
            "error": self.error,
        }


class LiveTelemetryStreamService:
    """Manages continuous background log ingestion streams per investigation."""

    def __init__(self, session_factory: Callable[[], Session] = SessionLocal):
        self._session_factory = session_factory
        self._streams: Dict[str, StreamSessionState] = {}

    def start_stream(
        self,
        scenario_id: str,
        db: Session,
        attack_group: Optional[str] = None,
        interval_ms: int = 350,
        batch_size: int = 1,
        auto_run_agents: bool = False,
        investigation_id: Optional[uuid.UUID] = None,
    ) -> StreamSessionState:
        """Creates/attaches an Investigation and launches continuous telemetry ingestion."""
        scenario = get_scenario(scenario_id)
        if not scenario:
            raise ValueError(f"Unknown scenario ID: '{scenario_id}'")

        events = generate_synthetic_scenario_events(scenario_id)
        if attack_group:
            events = [
                e for e in events
                if (e.get("raw_log") or {}).get("AttackGroup") == attack_group
            ]

        if investigation_id is not None:
            inv = db.query(Investigation).filter(Investigation.investigation_id == investigation_id).first()
            if not inv:
                raise ValueError(f"Investigation {investigation_id} not found")
        else:
            title_suffix = f" ({attack_group})" if attack_group else ""
            inv = Investigation(
                investigation_id=uuid.uuid4(),
                title=f"[Live Stream] {scenario.name}{title_suffix}",
                status="investigating",
                current_confidence=0.15,
                confidence_state="very_low",
                current_goal=f"Ingest continuous telemetry stream for {scenario.name} and coordinate autonomous agent analysis",
                planning_cycle_count=0,
                state_version=1,
            )
            db.add(inv)
            db.flush()
            db.add(
                InvestigationEvent(
                    id=uuid.uuid4(),
                    investigation_id=inv.investigation_id,
                    event_type="stream_initialized",
                    summary=f"Initialized continuous telemetry ingestion for {scenario.name} ({len(events)} log records queued).",
                )
            )
            db.commit()
            db.refresh(inv)

        inv_key = str(inv.investigation_id)
        existing = self._streams.get(inv_key)
        if existing and existing.task and not existing.task.done():
            existing.task.cancel()

        stream_state = StreamSessionState(
            investigation_id=inv.investigation_id,
            scenario_id=scenario_id,
            scenario_name=scenario.name,
            events=events,
            interval_ms=interval_ms,
            batch_size=batch_size,
            auto_run_agents=auto_run_agents,
            attack_group=attack_group,
        )
        stream_state.state = "STREAMING"
        self._streams[inv_key] = stream_state

        try:
            loop = asyncio.get_running_loop()
            stream_state.task = loop.create_task(self._run_stream_loop(stream_state, scenario.raw_filename))
        except RuntimeError:
            # Synchronous fallback if called outside an active asyncio loop
            self._ingest_batch_sync(stream_state, scenario.raw_filename, len(events))
            stream_state.state = "COMPLETED"
            stream_state.completed_at = datetime.now(timezone.utc).isoformat()

        return stream_state

    async def _run_stream_loop(self, stream_state: StreamSessionState, raw_filename: str) -> None:
        inv_id_str = str(stream_state.investigation_id)
        try:
            while stream_state.ingested_count < stream_state.total_events:
                if stream_state.state == "CANCELLED":
                    break
                if stream_state.state == "PAUSED":
                    await asyncio.sleep(0.2)
                    continue

                ingested_entries = self._ingest_batch_sync(
                    stream_state,
                    raw_filename,
                    stream_state.batch_size,
                )

                for entry in ingested_entries:
                    await ws_manager.broadcast_to_investigation(
                        inv_id_str,
                        {
                            "type": "TELEMETRY_INGESTED",
                            "investigation_id": inv_id_str,
                            "event_index": stream_state.ingested_count,
                            "total_events": stream_state.total_events,
                            "anomalies_flagged": stream_state.anomalies_flagged,
                            "progress_percent": round(
                                (stream_state.ingested_count / max(1, stream_state.total_events)) * 100, 1
                            ),
                            "stream_state": stream_state.state,
                            "event": entry,
                        },
                    )

                if stream_state.ingested_count < stream_state.total_events and stream_state.interval_ms > 0:
                    await asyncio.sleep(stream_state.interval_ms / 1000.0)
                else:
                    await asyncio.sleep(0)

            if stream_state.state != "CANCELLED":
                stream_state.state = "COMPLETED"
                stream_state.completed_at = datetime.now(timezone.utc).isoformat()
                self._record_stream_completion(stream_state)
                await ws_manager.broadcast_to_investigation(
                    inv_id_str,
                    {
                        "type": "STREAM_COMPLETED",
                        "investigation_id": inv_id_str,
                        "total_events": stream_state.total_events,
                        "ingested_count": stream_state.ingested_count,
                        "anomalies_flagged": stream_state.anomalies_flagged,
                        "stream_state": stream_state.state,
                    },
                )

                if stream_state.auto_run_agents:
                    db = self._session_factory()
                    try:
                        planner_engine.run_autonomous(stream_state.investigation_id, db, max_steps=10)
                    finally:
                        db.close()

        except asyncio.CancelledError:
            if stream_state.state == "STREAMING":
                stream_state.state = "CANCELLED"
        except Exception as exc:
            logger.exception("Continuous stream ingestion failed for %s", inv_id_str)
            stream_state.state = "FAILED"
            stream_state.error = str(exc)

    def _ingest_batch_sync(
        self,
        stream_state: StreamSessionState,
        raw_filename: str,
        count: int,
    ) -> List[Dict[str, Any]]:
        """Ingests up to `count` events synchronously in a short-lived DB session."""
        start_idx = stream_state.ingested_count
        end_idx = min(stream_state.total_events, start_idx + max(1, count))
        if start_idx >= end_idx:
            return []

        batch_entries: List[Dict[str, Any]] = []
        db = self._session_factory()
        try:
            for idx in range(start_idx, end_idx):
                evt = stream_state.events[idx]
                desc = (
                    f"{evt.get('event_type')}: "
                    f"{evt.get('command_line') or evt.get('process_name') or 'telemetry flow'}"
                )
                entity_refs = {
                    "hosts": [evt.get("host")] if evt.get("host") else [],
                    "ips": [ip for ip in [evt.get("src_ip"), evt.get("dest_ip")] if ip],
                    "users": [evt.get("user")] if evt.get("user") else [],
                    "processes": [evt.get("process_name")] if evt.get("process_name") else [],
                }
                ev_hash = compute_evidence_fingerprint(desc, entity_refs)
                ev_id = uuid.uuid4()
                ev = Evidence(
                    evidence_id=ev_id,
                    investigation_id=stream_state.investigation_id,
                    source_type=evt.get("source", "log"),
                    source_ref=f"{raw_filename}#evt-{idx + 1}",
                    description=desc,
                    content_hash=ev_hash,
                    is_novel=True,
                    is_duplicate=False,
                    entity_refs=entity_refs,
                    produced_by_worker="telemetry_ingest",
                    created_at=datetime.now(timezone.utc),
                )
                db.add(ev)
                db.flush()

                # Tag anomaly inline for live ingestion feed visibility
                inline_findings = hybrid_detection_engine_instance.analyze_event(evt)
                is_anomalous = len(inline_findings) > 0
                matched_tech = (
                    inline_findings[0].mitre_techniques[0]
                    if inline_findings and inline_findings[0].mitre_techniques
                    else None
                )
                severity = inline_findings[0].severity if inline_findings else "info"

                tle = TimelineEvent(
                    event_id=uuid.uuid4(),
                    investigation_id=stream_state.investigation_id,
                    evidence_id=ev_id,
                    occurred_at=datetime.now(timezone.utc),
                    event_summary=desc,
                    mitre_technique_id=matched_tech,
                    sequence_position=idx + 1,
                )
                db.add(tle)

                raw_log = evt.get("raw_log") or {}
                entry = {
                    "index": idx + 1,
                    "evidence_id": str(ev_id),
                    "timestamp": evt.get("timestamp") or datetime.now(timezone.utc).isoformat(),
                    "source": evt.get("source", "log"),
                    "event_type": evt.get("event_type", "telemetry"),
                    "host": evt.get("host"),
                    "user": evt.get("user"),
                    "src_ip": evt.get("src_ip"),
                    "dst_ip": evt.get("dest_ip"),
                    "dst_port": raw_log.get("Dst Port") or evt.get("destination_port"),
                    "process_name": evt.get("process_name"),
                    "command_line": evt.get("command_line"),
                    "description": desc,
                    "is_anomalous": is_anomalous,
                    "mitre_technique_id": matched_tech,
                    "severity": severity,
                }
                if is_anomalous:
                    stream_state.anomalies_flagged += 1
                stream_state.recent_logs.append(entry)
                if len(stream_state.recent_logs) > 120:
                    stream_state.recent_logs = stream_state.recent_logs[-120:]
                stream_state.latest_event = entry
                stream_state.ingested_count = idx + 1
                batch_entries.append(entry)

            db.commit()
        finally:
            db.close()

        return batch_entries

    def _record_stream_completion(self, stream_state: StreamSessionState) -> None:
        db = self._session_factory()
        try:
            db.add(
                InvestigationEvent(
                    id=uuid.uuid4(),
                    investigation_id=stream_state.investigation_id,
                    event_type="stream_completed",
                    summary=(
                        f"Completed continuous ingestion of {stream_state.ingested_count} telemetry log(s) "
                        f"({stream_state.anomalies_flagged} inline anomalies flagged)."
                    ),
                )
            )
            db.commit()
        except Exception:
            db.rollback()
        finally:
            db.close()

    def get_status(self, investigation_id: uuid.UUID) -> Optional[Dict[str, Any]]:
        state = self._streams.get(str(investigation_id))
        return state.to_status_dict() if state else None

    def pause(self, investigation_id: uuid.UUID) -> Optional[Dict[str, Any]]:
        state = self._streams.get(str(investigation_id))
        if not state:
            return None
        if state.state == "STREAMING":
            state.state = "PAUSED"
        return state.to_status_dict()

    def resume(self, investigation_id: uuid.UUID) -> Optional[Dict[str, Any]]:
        state = self._streams.get(str(investigation_id))
        if not state:
            return None
        if state.state == "PAUSED":
            state.state = "STREAMING"
        return state.to_status_dict()

    def cancel(self, investigation_id: uuid.UUID) -> Optional[Dict[str, Any]]:
        state = self._streams.get(str(investigation_id))
        if not state:
            return None
        state.state = "CANCELLED"
        if state.task and not state.task.done():
            state.task.cancel()
        return state.to_status_dict()


live_stream_service = LiveTelemetryStreamService()
