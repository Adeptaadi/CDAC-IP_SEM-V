import asyncio
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base
import app.models  # Register all ORM models
from app.ingest.stream_service import LiveTelemetryStreamService
from app.investigation.workspace_service import workspace_projection_service_instance
from app.models.evidence import Evidence, TimelineEvent
from app.planner.engine import PlannerEngine


@pytest.fixture
def stream_db():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    SessionLocalTest = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    return SessionLocalTest


def test_continuous_stream_ingestion_and_agent_execution(stream_db, monkeypatch):
    """Verifies logs ingest continuously one-by-one and agents then process the ingested telemetry."""
    import app.llm.client as client_mod

    # Keep test fast and deterministic regardless of whether local Ollama is busy
    monkeypatch.setattr(client_mod.llm_client, "is_available", lambda force_refresh=False: False)

    service = LiveTelemetryStreamService(session_factory=stream_db)
    db = stream_db()
    try:
        async def _run():
            state = service.start_stream(
                scenario_id="infiltration",
                db=db,
                interval_ms=10,
                batch_size=1,
                auto_run_agents=False,
            )
            assert state.state == "STREAMING"
            assert state.total_events > 0
            assert state.task is not None
            await state.task
            return state

        final_state = asyncio.run(_run())
        assert final_state.state == "COMPLETED"
        assert final_state.ingested_count == final_state.total_events
        assert final_state.anomalies_flagged >= 1
        assert len(final_state.recent_logs) == final_state.total_events

        inv_id = final_state.investigation_id
        ingested_ev = db.query(Evidence).filter(
            Evidence.investigation_id == inv_id,
            Evidence.produced_by_worker == "telemetry_ingest",
        ).all()
        assert len(ingested_ev) == final_state.total_events

        timeline = db.query(TimelineEvent).filter(TimelineEvent.investigation_id == inv_id).all()
        assert len(timeline) == final_state.total_events

        # Now run agents on the continuously ingested telemetry
        planner = PlannerEngine()
        auto_res = planner.run_autonomous(inv_id, db, max_steps=6)
        assert auto_res["total_cycles"] >= 3

        projection = workspace_projection_service_instance.build_workspace_projection(inv_id, db)
        assert len(projection.orchestration_history) >= 3
        workers_executed = [s.selected_worker for s in projection.orchestration_history]
        assert any(w in workers_executed for w in ("detection", "investigation", "correlation"))
        assert any(
            s.evidence_count_gained is not None and s.evidence_count_gained >= 1
            for s in projection.orchestration_history
        )
        assert any(len(s.produced_findings) >= 1 for s in projection.orchestration_history)
    finally:
        db.close()
