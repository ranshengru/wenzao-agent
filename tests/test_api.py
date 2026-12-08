import json
import re
import xml.etree.ElementTree as ET

from fastapi.testclient import TestClient
import pytest

from wenzao.server import create_app
from wenzao.settings import ModelSettings


@pytest.fixture
def client(tmp_path):
    with TestClient(create_app(tmp_path / "tasks", ModelSettings())) as api:
        yield api


def create(client, request="做一个团花纸艺外壳", **kwargs):
    response = client.post("/api/tasks", json={"request": request, **kwargs})
    assert response.status_code == 201, response.text
    return response.json()


def test_actual_geometry_and_two_page_export(client):
    task = create(client)
    assert task["status"] == "passed"
    assert task["analysis"]["island_count"] == 0
    assert task["analysis"]["bridge_count"] > 0
    assert task["mode"] == "rules"
    assert any(item["tool"] == "repair_design" for item in task["trace"])
    svg = client.get(f"/api/tasks/{task['id']}/export.svg")
    assert svg.status_code == 200
    root = ET.fromstring(svg.text)
    assert root.attrib["width"] == "210mm"
    assert root.attrib["height"] == "297mm"
    page = client.get(f"/api/tasks/{task['id']}/print")
    assert page.text.count('<section class="sheet">') == 2
    assert "100%" in page.text
    assert "_anchor" not in json.dumps(task)


def test_protection_conflict_and_explicit_resolution(client):
    task = create(client, "团花，保留中心原来的图案")
    assert task["status"] == "needs_confirmation"
    assert task["analysis"]["protected_unchanged"] is True
    assert task["analysis"]["island_count"] > 0
    assert client.get(f"/api/tasks/{task['id']}/export.svg").status_code == 409
    exported = client.get(f"/api/tasks/{task['id']}/export.json").json()
    assert exported["physical_validation"] == "not_verified"
    response = client.post(f"/api/tasks/{task['id']}/revise", json={"unlock_protection": True})
    assert response.status_code == 200
    revised = response.json()
    assert revised["version"] == 2
    assert revised["status"] == "passed"
    assert revised["params"]["protect"] is False
    assert len(client.get(f"/api/tasks/{task['id']}/export.json").json()["history"]) == 1
    printed = client.get(f"/api/tasks/{task['id']}/print")
    assert printed.status_code == 200
    assert "本版条件：版本 2；中心保护：未锁定，允许修改" in printed.text
    assert "已确认的调整以本版条件为准" in printed.text


def test_parameter_changes_cannot_rebase_protected_center(client):
    task = create(client, "山月纹样，缩放70%，保护中心")
    original_params = task["params"]
    response = client.post(f"/api/tasks/{task['id']}/revise", json={"request": "缩放80%"})
    revised = response.json()
    assert response.status_code == 200
    assert revised["status"] == "needs_confirmation"
    assert revised["params"] == original_params
    assert "候选未采用" in json.dumps(revised, ensure_ascii=False)
    unlocked = client.post(f"/api/tasks/{task['id']}/revise", json={"unlock_protection": True}).json()
    assert unlocked["params"]["scale"] == .8
    assert unlocked["params"]["protect"] is False


def test_text_alone_cannot_unlock_protected_center(client):
    task = create(client, "团花，保护中心")
    revised = client.post(f"/api/tasks/{task['id']}/revise", json={"request": "允许修改中心"}).json()
    assert revised["params"]["protect"] is True
    assert revised["status"] == "needs_confirmation"


def test_bridge_width_near_center_text_is_not_a_custom_center_dimension(client):
    task = create(client, "我要团花纹样，中心图案必须原样保留，连接处3毫米")
    assert task["status"] == "needs_confirmation"
    assert task["params"]["bridgeWidth"] == 3
    assert "指定尺寸" not in task["message"]
    revised = client.post(f"/api/tasks/{task['id']}/revise", json={"unlock_protection": True}).json()
    assert revised["status"] == "passed"


def test_locked_thin_bridge_is_not_silently_widened(client):
    task = create(client, "团花，桥宽1.2毫米")
    assert task["params"]["bridgeWidth"] == 1.2
    assert task["status"] == "unresolved"
    assert any(w["code"] == "width" for w in task["analysis"]["warnings"])
    assert client.get(f"/api/tasks/{task['id']}/print").status_code == 409


@pytest.mark.parametrize("brief", ["只用一张A4做团花", "做一个鲸鱼模型", "团花高度200毫米", "中心留出20毫米空白", "团花和云纹", "桥宽2毫米，同时桥宽3毫米"])
def test_unsupported_or_ambiguous_requests_never_pass(client, brief):
    task = create(client, brief)
    assert task["status"] == "needs_confirmation"
    assert client.get(f"/api/tasks/{task['id']}/export.svg").status_code == 409


def test_negative_and_corrected_pattern_requests(client):
    assert create(client, "不要花朵，要云纹")["params"]["pattern"] == "cloud"
    assert create(client, "花朵改成云纹")["params"]["pattern"] == "cloud"
    assert create(client, "不要花朵")["params"]["pattern"] != "flower"


def test_explicit_pattern_resolves_ambiguity(client):
    task = create(client, "团花和云纹", pattern="cloud")
    assert task["params"]["pattern"] == "cloud"
    assert task["status"] == "passed"


def test_validation_and_local_origin(client):
    assert client.post("/api/tasks", json={"request": "x", "bridge_width": 6}).status_code == 422
    assert client.post("/api/tasks", json={"request": "  "}).status_code == 422
    assert client.post("/api/tasks", json={"request": "团花", "protect": "false"}).status_code == 422
    assert client.post("/api/tasks", json={"request": "团花"}, headers={"Origin": "https://example.org"}).status_code == 403
    assert client.get("/api/tasks/not-a-task-id").status_code == 404
    assert client.get("/api/config").json()["model_configured"] is False


def test_persistence_and_static_asset_routes(tmp_path):
    data = tmp_path / "tasks"
    with TestClient(create_app(data, ModelSettings())) as first:
        task = create(first, "山月纹样")
    with TestClient(create_app(data, ModelSettings())) as second:
        assert second.get(f"/api/tasks/{task['id']}").json()["id"] == task["id"]
        assert second.get(f"/api/tasks/{task['id']}/export.svg").status_code == 200
        page = second.get("/")
        assert page.status_code == 200
        paths = re.findall(r'(?:src|href)="((?:/)?static/[^\"]+)"', page.text)
        assert len(paths) >= 2
        for path in paths:
            assert second.get(path if path.startswith("/") else f"/{path}").status_code == 200


def test_export_rechecks_geometry_instead_of_trusting_status(client):
    task = create(client)
    store = client.app.state.engine.store
    stored = store.load(task["id"])
    stored["params"]["bridgeWidth"] = 1.2
    store.save(stored)
    assert client.get(f"/api/tasks/{task['id']}/export.svg").status_code == 409


def test_unrelated_revision_cannot_drop_unsupported_paper_constraint(client):
    task = create(client, "只用一张A4做团花")
    changed = client.post(f"/api/tasks/{task['id']}/revise", json={"request": "连接处粗一些"}).json()
    assert changed["status"] == "needs_confirmation"
    assert "两张" in changed["message"]
    confirmed = client.post(f"/api/tasks/{task['id']}/revise", json={"request": "接受两张A4，做团花"}).json()
    assert confirmed["status"] == "passed"


def test_unrelated_revision_cannot_drop_unsupported_shape(client):
    task = create(client, "做一个鲸鱼模型")
    changed = client.post(f"/api/tasks/{task['id']}/revise", json={"bridge_width": 3.2}).json()
    assert changed["status"] == "needs_confirmation"
    confirmed = client.post(f"/api/tasks/{task['id']}/revise", json={"pattern": "cloud"}).json()
    assert confirmed["status"] == "passed"
    assert confirmed["params"]["pattern"] == "cloud"


def test_accepted_revision_clears_old_pending_parameter_change(client):
    task = create(client, "山月纹样，缩放70%，保护中心")
    denied = client.post(f"/api/tasks/{task['id']}/revise", json={"request": "缩放80%"}).json()
    assert denied["params"]["scale"] == .7
    # This explicitly returns to the currently accepted geometry.
    accepted = client.post(f"/api/tasks/{task['id']}/revise", json={"request": "缩放70%"}).json()
    assert accepted["params"]["scale"] == .7
    unlocked = client.post(f"/api/tasks/{task['id']}/revise", json={"unlock_protection": True}).json()
    assert unlocked["params"]["scale"] == .7
