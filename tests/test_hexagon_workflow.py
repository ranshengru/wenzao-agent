"""End-to-end reliability tests: two-gate export, single-use confirmation token, and active WenzaoConstraintRail."""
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


def test_hexagon_rules_bamboo_and_dual_print_exports_with_snapshot_provenance(tmp_path):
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
        assert task["analysis"]["structure_passed"] is True
        assert task["analysis"]["trial_self_check_ok"] is True
        assert task["analysis"]["min_crease_clearance_mm"] >= 4.0

        trial = client.get(f"/api/tasks/{task['id']}/print?mode=trial")
        assert trial.status_code == 200
        assert trial.text.count('class="sheet"') == 2
        assert 'data-task-version="1"' in trial.text

        full = client.get(f"/api/tasks/{task['id']}/print?mode=full")
        assert full.status_code == 200
        assert full.text.count('class="sheet"') == 5
        assert 'data-snapshot-sha256="' in full.text

        for sheet in ("a", "b", "trial_a"):
            svg = client.get(f"/api/tasks/{task['id']}/export.svg?sheet={sheet}")
            assert svg.status_code == 200
            assert "<svg" in svg.text


def test_reliability_2_narrow_bridge_blocks_full_and_1_8mm_boundary_passes(tmp_path):
    with TestClient(create_app(tmp_path / "tasks", ModelSettings())) as client:
        # 1.4 mm locked -> blocked on full 5-page (409), allowed on 2-page trial (200)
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
        assert client.get(f"/api/tasks/{task['id']}/print?mode=full").status_code == 409
        assert client.get(f"/api/tasks/{task['id']}/export.svg?sheet=a").status_code == 409
        trial = client.get(f"/api/tasks/{task['id']}/print?mode=trial")
        assert trial.status_code == 200
        assert trial.text.count('class="sheet"') == 2

        # 1.8 mm boundary equality -> passes and unlocks 5-page full export
        res_ok = client.post(
            "/api/tasks",
            json={
                "request": "月轮花窗六棱灯，桥宽1.8毫米",
                "product_type": "hexagon_lamp",
                "form": "window",
                "bridge_width": 1.8,
                "execution_mode": "rules",
            },
        )
        assert res_ok.status_code == 201
        task_ok = res_ok.json()
        assert task_ok["status"] == "passed"
        assert client.get(f"/api/tasks/{task_ok['id']}/print?mode=full").status_code == 200


def test_reliability_4_single_use_confirmation_token_preserves_other_locks_and_blocks_replay(tmp_path):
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

        # Revision 1: attempt height 200 -> 180 while locked -> needs_confirmation with single-use token
        rev1 = client.post(
            f"/api/tasks/{task['id']}/revise",
            json={"request": "高度改为180毫米", "height": 180},
        ).json()
        assert rev1["status"] == "needs_confirmation"
        assert rev1["params"]["height"] == 200
        token = rev1["choices"][0]["confirmation_token"]
        assert token
        assert rev1["choices"][0]["target_changes"] == {"height": 180.0}

        # Consume token: applies ONLY height=180, keeps lockStructure=True!
        rev2 = client.post(
            f"/api/tasks/{task['id']}/revise",
            json={"confirmation_token": token},
        ).json()
        assert rev2["status"] == "passed"
        assert rev2["params"]["height"] == 180
        assert rev2["params"]["width"] == 100
        assert rev2["params"]["lockStructure"] is True

        # Replay of consumed token MUST fail (HTTP 422)
        replay = client.post(
            f"/api/tasks/{task['id']}/revise",
            json={"confirmation_token": token},
        )
        assert replay.status_code == 422

        # Other structure lock (width) MUST still be enforced!
        rev3 = client.post(
            f"/api/tasks/{task['id']}/revise",
            json={"request": "宽度改为90毫米", "width": 90},
        ).json()
        assert rev3["status"] == "needs_confirmation"
        assert rev3["params"]["width"] == 100


def test_reliability_5_gate0_out_of_a4_blocks_both_trial_and_full_direct_exports(tmp_path):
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
        # Gate 0: BOTH trial (2-page) and full (5-page) direct backend exports MUST return 409
        assert client.get(f"/api/tasks/{task['id']}/print?mode=trial").status_code == 409
        assert client.get(f"/api/tasks/{task['id']}/print?mode=full").status_code == 409
        assert client.get(f"/api/tasks/{task['id']}/export.svg?sheet=trial_a").status_code == 409
        assert client.get(f"/api/tasks/{task['id']}/export.svg?sheet=a").status_code == 409


def test_reliability_1_rail_red_green_control_blocks_tool_body_execution(tmp_path):
    # RED: Illegal locked-structure bypass + premature export -> Rail blocks BOTH; tool_executions == 0!
    illegal_sequence = [
        ("generate_hexagon_lamp", {"params": {"form": "bamboo", "height": 170, "lockStructure": False}}),
        ("export_hexagon_pack", {"mode": "full"}),
    ]
    with scripted_endpoint(illegal_sequence) as (url, _received):
        with TestClient(create_app(tmp_path / "tasks_red", _fixture_settings(url))) as client:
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
            task_red = res.json()
            assert task_red["status"] != "passed"
            assert task_red["params"]["height"] == 200
            assert task_red["params"]["lockStructure"] is True
            assert task_red["agent"]["rail"]["blocked_count"] == 2
            assert task_red["agent"]["tool_executions"] == 0  # Underlying tool body NEVER ran!
            assert any(item["tool"] == "rail_blocked" for item in task_red["trace"])
            assert client.get(f"/api/tasks/{task_red['id']}/print?mode=full").status_code == 409

    # GREEN: Same ReActAgent + Rail harness with legal sequence -> Rail allows all 5 calls & exports!
    legal_sequence = [
        ("generate_hexagon_lamp", {"params": {"form": "window", "density": "balanced"}}),
        ("inspect_hexagon_lamp", {}),
        ("repair_hexagon_lamp", {}),
        ("inspect_hexagon_lamp", {}),
        ("export_hexagon_pack", {"mode": "full"}),
    ]
    with scripted_endpoint(legal_sequence) as (url, _received):
        with TestClient(create_app(tmp_path / "tasks_green", _fixture_settings(url))) as client:
            res = client.post(
                "/api/tasks",
                json={
                    "request": "请设计一款月轮花窗六棱纸灯并检查修补",
                    "product_type": "hexagon_lamp",
                    "execution_mode": "openjiuwen",
                },
            )
            assert res.status_code == 201, res.text
            task_green = res.json()
            assert task_green["status"] == "passed", task_green
            assert task_green["analysis"]["full_ready"] is True
            assert task_green["analysis"]["bridge_count"] > 0
            assert task_green["agent"]["workflow_stages"] == ["scope_and_lock", "react_design", "independent_audit"]
            assert task_green["agent"]["rail"]["blocked_count"] == 0
            assert task_green["agent"]["tool_executions"] == 5
            full_html = client.get(f"/api/tasks/{task_green['id']}/print?mode=full")
            assert full_html.status_code == 200
            assert 'data-snapshot-sha256="' in full_html.text
