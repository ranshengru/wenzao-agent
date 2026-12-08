"""Phase A product-chain tests: versioning, manual 2D edit, rollback, stale-SHA 409, failure recovery, kill-switch."""
from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from wenzao.ops import OpsMonitor
from wenzao.server import create_app
from wenzao.settings import ModelSettings
from wenzao.store import TaskStore
from wenzao.geometry import GeometryWorker
from wenzao.vector_agent import VectorAgentEngine


def _seed_passing_vector_task(data_dir: Path) -> tuple[str, str]:
    worker = GeometryWorker()
    store = TaskStore(data_dir)
    try:
        eng = VectorAgentEngine(worker, store, ModelSettings())
        elements = [
            {"id": "moon_hero", "label": "弯月主体", "type": "arc_band", "role": "hero", "sheet": "A", "cx": 75, "cy": 80, "r_outer": 14, "r_inner": 8, "start_deg": 200, "end_deg": 340},
            {"id": "star_bg", "label": "星芒点缀", "type": "circle", "role": "background", "sheet": "A", "cx": 30, "cy": 72, "r": 4},
        ]
        task = {
            "id": "a" * 32,
            "product_type": "hexagon_vector",
            "title": "测试弯月纸灯",
            "request": "测试弯月纸灯",
            "status": "unresolved",
            "mode": "openjiuwen",
            "version": 1,
            "params": {"height": 200, "width": 100, "paper_grade": "180g", "lockStructure": True},
            "trace": [],
            "choices": [],
            "created_at": "2026-12-08T00:00:00Z",
            "_anchor": {"structure": "hexagon", "height": 200, "width": 100},
            "_locked": [],
            "_protected_ids": ["moon_hero"],
            "_history": [],
            "agent": {"framework": "openjiuwen", "model": "test", "rail": {"blocked_count": 0}},
        }
        res = eng._apply_eval(task, elements, "初始版本", "ai_create")
        store.save(task)
        return task["id"], res["snapshot_sha256"]
    finally:
        worker.close()


def test_versioned_manual_edit_rollback_stale_export_and_delete(tmp_path: Path):
    data_dir = tmp_path / "tasks"
    tid, sha_v1 = _seed_passing_vector_task(data_dir)
    ops = OpsMonitor(pause_file=tmp_path / "AI_PAUSED")
    app = create_app(data_dir=data_dir, model_settings=ModelSettings(), ops_monitor=ops)

    with TestClient(app) as client:
        # 1. Draft box lists and loads v1
        listed = client.get("/api/vector/tasks").json()["tasks"]
        assert len(listed) == 1 and listed[0]["id"] == tid and listed[0]["version"] == 1

        # 2. Manual 2D edit moves non-protected star -> v2 with new SHA (0 LLM call)
        r_v2 = client.patch(f"/api/vector/tasks/{tid}/elements", json={"op": "move", "element_id": "star_bg", "dx": 2, "dy": -3})
        assert r_v2.status_code == 200
        t2 = r_v2.json()
        assert t2["version"] == 2
        assert t2["snapshot_sha256"] != sha_v1
        assert len(t2["history_versions"]) == 2

        # 3. Protected hero deletion is blocked (HTTP 422)
        r_del_hero = client.patch(f"/api/vector/tasks/{tid}/elements", json={"op": "delete", "element_id": "moon_hero"})
        assert r_del_hero.status_code == 422

        # 4. Stale SHA export is rejected (HTTP 409); current SHA export succeeds (HTTP 200)
        r_stale = client.get(f"/api/vector/tasks/{tid}/print?mode=full&expected_sha={sha_v1[:12]}")
        assert r_stale.status_code == 409
        r_ok = client.get(f"/api/vector/tasks/{tid}/print?mode=full&expected_sha={t2['snapshot_sha256'][:12]}")
        assert r_ok.status_code == 200
        assert t2["snapshot_sha256"] in r_ok.text

        # 5. Rollback to v1 restores exact v1 geometry as v3
        r_rb = client.post(f"/api/vector/tasks/{tid}/rollback/1")
        assert r_rb.status_code == 200
        t3 = r_rb.json()
        assert t3["version"] == 3
        assert t3["snapshot_sha256"] == sha_v1
        assert len(t3["history_versions"]) == 3

        # 6. Ops metrics reflect manual edit, rollback, and denied export
        m = client.get("/api/ops/metrics").json()
        assert m["manual_edits"] == 1
        assert m["rollbacks"] == 1
        assert m["export_denied_total"] == 1

        # 7. Delete draft removes it cleanly
        assert client.delete(f"/api/vector/tasks/{tid}").status_code == 200
        assert client.get(f"/api/vector/tasks/{tid}").status_code == 404


def test_ai_kill_switch_pauses_ai_without_breaking_manual_edit(tmp_path: Path):
    data_dir = tmp_path / "tasks"
    tid, _ = _seed_passing_vector_task(data_dir)
    pause_file = tmp_path / "AI_PAUSED"
    pause_file.write_text("maintenance", encoding="utf-8")
    ops = OpsMonitor(pause_file=pause_file)
    app = create_app(data_dir=data_dir, model_settings=ModelSettings(), ops_monitor=ops)

    with TestClient(app) as client:
        # AI create & revise are paused (HTTP 503)
        assert client.post("/api/vector/tasks", json={"request": "画一弯月亮"}).status_code == 503
        assert client.post(f"/api/vector/tasks/{tid}/revise", json={"request": "改一下"}).status_code == 503

        # Manual 2D edit & ops metrics STILL WORK 100%!
        assert client.patch(f"/api/vector/tasks/{tid}/elements", json={"op": "set_paper_grade", "paper_grade": "250g"}).status_code == 200
        assert client.get("/api/ops/metrics").json()["ai_paused"] is True
