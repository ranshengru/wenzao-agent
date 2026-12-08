"""Real ReActAgent + real HTTP/model client + scripted protocol fixture."""
import json
from fastapi.testclient import TestClient
import pytest

from wenzao.server import create_app
from wenzao.settings import ModelSettings, framework_status
from protocol_fixture import scripted_endpoint, SUCCESS


def settings_for(url):
    return ModelSettings(api_base=url,api_key="fixture-key",model="controlled-fixture",fixture=True,task_timeout=35,timeout=10)


def invoke(tmp_path, sequence, request="团花纸艺外壳", *, fail=False):
    with scripted_endpoint(sequence,fail=fail) as (url, received):
        with TestClient(create_app(tmp_path / "tasks", settings_for(url))) as client:
            response=client.post("/api/tasks",json={"request":request,"execution_mode":"openjiuwen"})
            assert response.status_code==201, response.text
            task=response.json()
            return task, list(received)


def test_real_framework_calls_registered_geometry_tools(tmp_path):
    task, received=invoke(tmp_path,SUCCESS)
    assert task["status"]=="passed", task
    assert task["analysis"]["geometry_clear"] is True
    assert task["agent"]["framework"]=="openjiuwen"
    assert task["agent"]["version"]==framework_status()["version"]
    assert task["agent"]["version"].startswith("0.1.21")
    assert task["agent"]["verified_live_model"] is False
    assert task["agent"]["protocol_fixture"] is True
    assert task["agent"]["tool_calls"]==5
    assert len(received)>=5
    assert all(item.get("model")=="controlled-fixture" for item in received)


def test_model_text_cannot_replace_independent_inspection(tmp_path):
    task,_=invoke(tmp_path,[("generate_design",{"params":{"pattern":"flower"}}),("repair_design",{})])
    assert task["analysis"]["geometry_clear"] is True
    assert task["status"]=="unresolved"


def test_model_cannot_change_explicit_locked_width(tmp_path):
    task,_=invoke(tmp_path,[("generate_design",{"params":{"pattern":"flower","bridgeWidth":1.2}})],"团花，桥宽3.2毫米")
    assert task["status"]!="passed"
    assert task["params"]["bridgeWidth"]==3.2
    assert task["agent"]["rail"]["blocked_count"]>=1
    assert task["agent"]["tool_executions"]==0
    assert any(item["tool"]=="rail_blocked" for item in task["trace"])


def test_agent_keeps_protection_and_asks_for_human_confirmation(tmp_path):
    sequence=[("generate_design",{"params":{"pattern":"flower","protect":True}}),("inspect_design",{}),("repair_design",{}),("inspect_design",{}),
              ("request_confirmation",{"reason":"保留中心后未能修补，请确认是否接受修改中心。"})]
    task,_=invoke(tmp_path,sequence,"团花，保护中心")
    assert task["status"]=="needs_confirmation"
    assert task["params"]["protect"] is True
    assert task["analysis"]["protected_unchanged"] is True
    assert task["choices"][0]["id"]=="unlock_protection"


def test_first_model_generation_cannot_reset_initial_protected_geometry(tmp_path):
    sequence=[("generate_design",{"params":{"pattern":"mountain","scale":.7,"protect":True}})]
    task,_=invoke(tmp_path,sequence,"山月，保护中心")
    assert task["params"]["scale"]==.94
    assert task["analysis"]["protected_unchanged"] is True
    assert task["status"]=="needs_confirmation"
    assert any(item["tool"]=="tool_rejected" and "初始中心" in item["summary"] for item in task["trace"])


def test_confirmation_prevents_further_model_changes(tmp_path):
    sequence=[("generate_design",{"params":{"pattern":"flower"}}),("request_confirmation",{"reason":"请用户确认是否继续"}),("repair_design",{})]
    task,_=invoke(tmp_path,sequence)
    assert task["status"]=="needs_confirmation"
    assert task["analysis"]["bridge_count"]==0
    assert task["agent"]["rail"]["blocked_count"]>=1
    assert any(item["tool"]=="rail_blocked" and "等待用户确认" in item["summary"] for item in task["trace"])


def test_model_cannot_reopen_confirmation_after_independent_valid_delivery(tmp_path):
    sequence=SUCCESS[:-1]+[("request_confirmation",{"reason":"请再次确认已经确认过的条件"})]
    task,_=invoke(tmp_path,sequence)
    assert task["status"]=="passed"
    assert any(item["tool"]=="tool_rejected" and "没有待确认项" in item["summary"] for item in task["trace"])


def test_sdk_errors_do_not_leak_provider_error_or_secret(tmp_path):
    task,_=invoke(tmp_path,[],fail=True)
    assert task["status"]=="error"
    public=json.dumps(task,ensure_ascii=False)
    assert "fixture-secret" not in public
    assert "fixture-key" not in public
    assert task["mode"]=="openjiuwen"


def test_unconfigured_agent_is_not_silently_rules(tmp_path):
    with TestClient(create_app(tmp_path,ModelSettings())) as client:
        response=client.post("/api/tasks",json={"request":"团花","execution_mode":"openjiuwen"})
        assert response.status_code==503
        cfg=client.get("/api/config").json()
        assert cfg["model_configured"] is False
        assert cfg["agent_framework"]["installed"] is True


def test_secret_settings_never_enter_public_config(tmp_path):
    configured=ModelSettings(api_base="https://example.invalid/v1",api_key="secret-never-public",model="my-model")
    with TestClient(create_app(tmp_path,configured)) as client:
        assert "secret-never-public" not in client.get("/api/config").text
    assert "secret-never-public" not in repr(configured)


@pytest.mark.parametrize("base",["http://remote.example/v1","https://name:pass@example.com/v1","https://example.com/v1?key=secret"])
def test_insecure_or_credential_embedded_endpoints_are_rejected(base):
    assert ModelSettings(api_base=base,api_key="key",model="m").problem()
