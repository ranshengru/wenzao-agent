"""Run a real SDK protocol smoke or a separately labelled live-model check."""
import argparse
import json
from pathlib import Path
import sys

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
sys.path.insert(0,str(ROOT/"tests"))
from fastapi.testclient import TestClient
from wenzao.server import create_app
from wenzao.settings import ModelSettings
from protocol_fixture import scripted_endpoint,SUCCESS


def check(settings):
    with TestClient(create_app(ROOT/".data"/"protocol-tasks",settings)) as client:
        response=client.post("/api/tasks",json={"request":"团花纸艺外壳","execution_mode":"openjiuwen"})
        if response.status_code!=201:
            return {"result":"not_run","reason":response.json().get("detail"),"verified_live_model":False}
        task=response.json()
        return {"result":task["status"],"framework":task.get("agent"),"analysis":task["analysis"],"trace":task["trace"],
                "verified_live_model":task.get("agent",{}).get("verified_live_model",False)}


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--live",action="store_true",help="Use explicitly configured real model; may consume model quota.")
    options=parser.parse_args()
    if options.live:
        report=check(ModelSettings.from_env())
        kind="live-model"
    else:
        with scripted_endpoint(SUCCESS) as (url,received):
            report=check(ModelSettings(api_base=url,api_key="fixture-key",model="controlled-fixture",fixture=True,task_timeout=35))
            report["fixture_http_requests"]=len(received)
        kind="scripted-protocol-fixture"
    report["check_kind"]=kind
    report["notice"]="Scripted protocol fixtures verify integration, not model quality or physical fabrication."
    output=ROOT/"evidence"/("live-model-check.json" if options.live else "agent-protocol-check.json")
    output.parent.mkdir(exist_ok=True)
    output.write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(json.dumps({"check_kind":kind,"result":report["result"],"verified_live_model":report["verified_live_model"],"report":str(output)},ensure_ascii=False))
    raise SystemExit(0 if report["result"]=="passed" else 2)
