"""Task-level rule regression, not a held-out model benchmark."""
import csv
from datetime import datetime, timezone
import json
from pathlib import Path
import sys
import tempfile
import time

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from fastapi.testclient import TestClient
from wenzao.server import create_app
from wenzao.settings import ModelSettings


def main():
    cases=json.loads((ROOT/"tests/fixtures/brief-regression.json").read_text())
    rows=[]
    with tempfile.TemporaryDirectory(prefix="wenzao-regression-") as directory:
        with TestClient(create_app(directory,ModelSettings())) as client:
            for case in cases:
                started=time.perf_counter()
                response=client.post("/api/tasks",json={"request":case["request"],"execution_mode":"rules",**case.get("overrides",{})})
                task=response.json()
                actual=task.get("status") if response.status_code==201 else f"http_{response.status_code}"
                matched=actual==case["expected"]
                if "pattern" in case:
                    matched=matched and task.get("params",{}).get("pattern")==case["pattern"]
                if "bridge_width" in case:
                    matched=matched and task.get("params",{}).get("bridgeWidth")==case["bridge_width"]
                rows.append({"id":case["id"],"request":case["request"],"expected":case["expected"],"actual":actual,
                             "matched":matched,"duration_s":round(time.perf_counter()-started,4),
                             "warning_count":task.get("analysis",{}).get("warning_count"),"trace_steps":len(task.get("trace",[]))})
    report={"kind":"development_regression_not_held_out","execution_mode":"rules","created_at":datetime.now(timezone.utc).isoformat(),
            "cases":len(rows),"matched":sum(row["matched"] for row in rows),"rows":rows,
            "notice":"These authored regression cases verify specific software behavior; they do not measure general language understanding, live-model quality, user benefit or fabrication success."}
    output=ROOT/"evidence/rule-regression.json"
    output.write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n")
    with (ROOT/"evidence/rule-regression.csv").open("w",encoding="utf-8-sig",newline="") as stream:
        writer=csv.DictWriter(stream,fieldnames=list(rows[0]))
        writer.writeheader();writer.writerows(rows)
    print(json.dumps({"cases":report["cases"],"matched":report["matched"],"failed_ids":[row["id"] for row in rows if not row["matched"]]},ensure_ascii=False))
    return 0 if report["cases"]==report["matched"] else 1


if __name__=="__main__":
    raise SystemExit(main())
