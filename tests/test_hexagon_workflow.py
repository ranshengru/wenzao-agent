"""End-to-end tests for dual-product API, hexagonal paper lamp DFM, and openJiuwen Workflow + AgentRail."""
from fastapi.testclient import TestClient

from protocol_fixture import scripted_endpoint
from wenzao.server import create_app
from wenzao.settings import ModelSettings


def _fixture_settings(url: str) -> ModelSettings:
    return ModelSettings(
        api_base=url,
        api_key="fixture-key",
        model="controlled-fixture",
        fixture=True,
        task_timeout=35,
        timeout=10,
    )


def test_health_and_v1_config(tmp_path):
    with TestClient(create_app(tmp_path / "tasks", ModelSettings())) as client:
        h = client.get("/api/health")
        assert h.status_code == 200
        assert h.json()["status"] == "ok"
        assert h.json()["mcp_server"] == "paper-craft-dfm-mcp"

        cfg = client.get("/api/config").json()
        assert cfg["default_product_type"] == "hexagon_lamp"
        assert len(cfg["hexagon_forms"]) == 6
        assert len(cfg["hexagon_densities"]) == 3


def test_hexagon_rules_bamboo_and_dual_print_exports(tmp_path):
    with TestClient(create_app(tmp_path / "tasks", ModelSettings())) as client:
        res = client.post(
            "/api/tasks",
            json={
                "request": "做一个新手友好的月下竹影六棱纸灯，自然疏密",
                "product_type": "hexagon_lamp",
                "execution_mode": "rules",
            },
        )
        assert res.status_code == 201, res.text
        task = res.json()
        assert task["product_type"] == "hexagon_lamp"
        assert task["status"] == "passed"
        assert task["params"]["form"] == "bamboo"
        assert task["analysis"]["geometry_clear"] is True
        assert task["analysis"]["min_crease_clearance_mm"] >= 4.0

        trial = client.get(f"/api/tasks/{task['id']}/print?mode=trial")
        assert trial.status_code == 200
        assert trial.text.count('class="sheet"') == 2

        full = client.get(f"/api/tasks/{task['id']}/print?mode=full")
        assert full.status_code == 200
        assert full.text.count('class="sheet"') == 5

        for sheet in ("a", "b", "trial_a"):
            svg = client.get(f"/api/tasks/{task['id']}/export.svg?sheet={sheet}")
            assert svg.status_code == 200
            assert "<svg" in svg.text


def test_hexagon_locked_narrow_bridge_blocks_full_but_allows_trial(tmp_path):
    with TestClient(create_app(tmp_path / "tasks", ModelSettings())) as client:
        res = client.post(
            "/api/tasks",
            json={
                "request": "月轮花窗六棱灯，桥宽1.4毫米",
                "product_type": "hexagon_lamp",
                "form": "window",
                "bridge_width": 1.4,
                "execution_mode": "rules",
            },
        )
        assert res.status_code == 201
        task = res.json()
        assert task["status"] == "unresolved"
        assert task["params"]["bridgeWidth"] == 1.4
        assert any(w["code"] == "bridge_too_narrow" for w in task["analysis"]["warnings"])

        # Full 5-page export must be blocked (409)
        assert client.get(f"/api/tasks/{task['id']}/print?mode=full").status_code == 409
        # Blank 2-page trial shell is still allowed (200)
        trial = client.get(f"/api/tasks/{task['id']}/print?mode=trial")
        assert trial.status_code == 200
        assert trial.text.count('class="sheet"') == 2


def test_hexagon_structure_lock_and_explicit_unlock(tmp_path):
    with TestClient(create_app(tmp_path / "tasks", ModelSettings())) as client:
        res = client.post(
            "/api/tasks",
            json={
                "request": "月下竹影六棱灯，锁定灯身结构尺寸",
                "product_type": "hexagon_lamp",
                "form": "bamboo",
                "height": 200,
                "width": 100,
                "lock_structure": True,
                "execution_mode": "rules",
            },
        )
        task = res.json()
        assert task["status"] == "passed"

        # Attempting to change height while locked must stop and ask for confirmation
        rev1 = client.post(
            f"/api/tasks/{task['id']}/revise",
            json={"request": "高度改为180毫米", "height": 180},
        ).json()
        assert rev1["status"] == "needs_confirmation"
        assert rev1["params"]["height"] == 200
        assert rev1["choices"][0]["id"] == "unlock_structure"

        # Explicit unlock button applies pending height=180 and passes
        rev2 = client.post(
            f"/api/tasks/{task['id']}/revise",
            json={"unlock_structure": True},
        ).json()
        assert rev2["status"] == "passed"
        assert rev2["params"]["height"] == 180
        assert rev2["params"]["lockStructure"] is False


def test_hexagon_out_of_a4_range_is_blocked(tmp_path):
    with TestClient(create_app(tmp_path / "tasks", ModelSettings())) as client:
        res = client.post(
            "/api/tasks",
            json={
                "request": "做一个高度260毫米的竹影六棱纸灯",
                "product_type": "hexagon_lamp",
                "execution_mode": "rules",
            },
        )
        assert res.status_code == 201
        task = res.json()
        assert task["status"] == "needs_confirmation"
        assert "140–220 mm" in task["message"]


def test_openjiuwen_workflow_and_rail_execute_hexagon_lamp_end_to_end(tmp_path):
    sequence = [
        ("generate_hexagon_lamp", {"params": {"form": "window", "density": "balanced"}}),
        ("inspect_hexagon_lamp", {}),
        ("repair_hexagon_lamp", {}),
        ("inspect_hexagon_lamp", {}),
        ("export_hexagon_pack", {"mode": "full"}),
    ]
    with scripted_endpoint(sequence) as (url, _received):
        with TestClient(create_app(tmp_path / "tasks", _fixture_settings(url))) as client:
            res = client.post(
                "/api/tasks",
                json={
                    "request": "请设计一款月轮花窗六棱纸灯并检查修补",
                    "product_type": "hexagon_lamp",
                    "execution_mode": "openjiuwen",
                },
            )
            assert res.status_code == 201, res.text
            task = res.json()
            assert task["status"] == "passed", task
            assert task["analysis"]["full_ready"] is True
            assert task["analysis"]["bridge_count"] > 0
            assert task["agent"]["framework"] == "openjiuwen"
            assert task["agent"]["workflow_stages"] == ["scope_and_lock", "react_design", "independent_audit"]
            assert task["agent"]["rail"]["rail"] == "WenzaoConstraintRail"
            assert task["agent"]["rail"]["tool_calls_observed"] == 5


def test_openjiuwen_hexagon_agent_cannot_bypass_structure_lock(tmp_path):
    sequence = [
        ("generate_hexagon_lamp", {"params": {"form": "bamboo", "height": 170, "lockStructure": False}}),
    ]
    with scripted_endpoint(sequence) as (url, _received):
        with TestClient(create_app(tmp_path / "tasks", _fixture_settings(url))) as client:
            res = client.post(
                "/api/tasks",
                json={
                    "request": "月下竹影六棱纸灯，高200毫米，锁定结构",
                    "product_type": "hexagon_lamp",
                    "height": 200,
                    "lock_structure": True,
                    "execution_mode": "openjiuwen",
                },
            )
            assert res.status_code == 201
            task = res.json()
            assert task["status"] != "passed"
            assert task["params"]["height"] == 200
            assert task["params"]["lockStructure"] is True
            assert any(item["tool"] == "tool_rejected" for item in task["trace"])
            assert task["agent"]["workflow_stages"] == ["scope_and_lock", "react_design", "independent_audit"]
