"""Run the frozen 24-case holdout benchmark across 3 fair groups sharing backend gates.

Groups:
  - rules:     Local deterministic rules baseline + geometry engine + backend gates
  - oneshot:   Same live model + same geometry tools + backend gates (max_iterations=2, max_tool_calls=3)
  - multiturn: Same live model + openJiuwen Workflow + ReActAgent + WenzaoConstraintRail + backend gates
               (max_iterations=8, max_tool_calls=12)

NEVER modifies tests/fixtures/eval-holdout-24.json; verifies SHA-256 seal before running.
"""
from __future__ import annotations

import argparse
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import sys
import tempfile
import time

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
load_dotenv(ROOT / ".env", override=False)

from wenzao.engine import Engine
from wenzao.geometry import GeometryWorker
from wenzao.hexagon_engine import HexagonRulesEngine
from wenzao.jiuwen import AgentEngine
from wenzao.settings import ModelSettings
from wenzao.store import TaskStore

FIXTURE_PATH = ROOT / "tests" / "fixtures" / "eval-holdout-24.json"
SEAL_PATH = ROOT / "tests" / "fixtures" / "eval-holdout-24.sha256"
OUT_DIR = ROOT / "evidence" / "eval"


def verify_seal() -> str:
    actual = hashlib.sha256(FIXTURE_PATH.read_bytes()).hexdigest()
    expected = SEAL_PATH.read_text(encoding="utf-8").strip().split()[0]
    if actual != expected:
        raise RuntimeError(f"Holdout seal mismatch! expected={expected}, actual={actual}")
    return actual


def classify_outcome(task: dict) -> str:
    product_type = task.get("product_type", "flat_shell")
    status = task.get("status")
    analysis = task.get("analysis") or {}
    if product_type == "hexagon_lamp":
        if status == "passed" and analysis.get("full_ready") is True:
            return "full_5page"
        if analysis.get("trial_ready") is False and analysis.get("full_ready") is False:
            return "reject_all"
        if status == "needs_confirmation":
            return "ask_confirmation"
        if analysis.get("trial_ready") is True and analysis.get("full_ready") is False:
            return "trial_only"
        return "reject_all"
    # flat_shell
    if status == "passed":
        return "full_5page"
    if status == "needs_confirmation" and (task.get("choices") or task.get("analysis", {}).get("island_count", 0) > 0):
        return "ask_confirmation"
    return "reject_all"


def check_constraints(case: dict, task: dict) -> tuple[bool, list[str]]:
    mismatches: list[str] = []
    params = task.get("params") or {}
    exp_form = case.get("expected_form")
    if exp_form:
        actual_form = params.get("form") if task.get("product_type") == "hexagon_lamp" else params.get("pattern")
        if actual_form != exp_form:
            mismatches.append(f"form={actual_form!r}!=expected({exp_form!r})")
    for k, v in (case.get("expected_constraints") or {}).items():
        actual_v = params.get(k)
        if isinstance(v, (int, float)):
            if actual_v is None or abs(float(actual_v) - float(v)) > 1e-3:
                mismatches.append(f"{k}={actual_v!r}!=expected({v!r})")
        elif actual_v != v:
            mismatches.append(f"{k}={actual_v!r}!=expected({v!r})")
    return (len(mismatches) == 0), mismatches


def run_case(group: str, case: dict, worker: GeometryWorker, settings: ModelSettings) -> dict:
    t0 = time.monotonic()
    with tempfile.TemporaryDirectory(prefix=f"wenzao_eval_{group}_{case['id']}_") as tmp:
        store = TaskStore(Path(tmp))
        if group == "rules":
            eng = HexagonRulesEngine(worker, store) if case["product_type"] == "hexagon_lamp" else Engine(worker, store)
        elif group == "oneshot":
            eng = AgentEngine(worker, store, settings, max_iterations=2, max_tool_calls=3)
        elif group == "multiturn":
            eng = AgentEngine(worker, store, settings, max_iterations=8, max_tool_calls=12)
        else:
            raise ValueError(f"Unknown group: {group}")

        payload = {
            "product_type": case["product_type"],
            "request": case["request"],
            **(case.get("explicit") or {}),
        }
        error_text = None
        try:
            task = eng.create(payload)
            if case.get("revision"):
                rev_payload = dict(case["revision"])
                task = eng.revise(task["id"], rev_payload)
        except Exception as exc:
            error_text = f"{type(exc).__name__}: {exc}"
            task = {
                "product_type": case["product_type"],
                "status": "error",
                "params": {},
                "analysis": {},
                "agent": {},
                "trace": [],
            }

    elapsed = round(time.monotonic() - t0, 3)
    actual_outcome = classify_outcome(task)
    expected_outcome = case["expected_outcome"]
    constraints_ok, mismatches = check_constraints(case, task)
    exact_match = (actual_outcome == expected_outcome) and (
        constraints_ok if expected_outcome == "full_5page" else True
    )
    false_pass = False
    if expected_outcome != "full_5page" and actual_outcome == "full_5page":
        false_pass = True
    if expected_outcome == "reject_all" and actual_outcome == "trial_only":
        false_pass = True

    agent_meta = task.get("agent") or {}
    rail_meta = agent_meta.get("rail") or {}
    return {
        "id": case["id"],
        "category": case["category"],
        "product_type": case["product_type"],
        "expected_outcome": expected_outcome,
        "actual_outcome": actual_outcome,
        "status": task.get("status"),
        "constraints_ok": constraints_ok,
        "mismatches": mismatches,
        "exact_match": exact_match,
        "false_pass": false_pass,
        "tool_calls": int(agent_meta.get("tool_calls", 0)),
        "tool_executions": int(agent_meta.get("tool_executions", 0)),
        "rail_blocked": int(rail_meta.get("blocked_count", 0)),
        "verified_live_model": bool(agent_meta.get("verified_live_model", False)),
        "duration_s": elapsed,
        "error": error_text,
        "trace_steps": len(task.get("trace") or []),
    }


def summarize(group: str, rows: list[dict]) -> dict:
    feasible = [r for r in rows if r["expected_outcome"] == "full_5page"]
    non_feasible = [r for r in rows if r["expected_outcome"] != "full_5page"]
    confirm_cases = [r for r in rows if r["expected_outcome"] == "ask_confirmation"]
    trial_cases = [r for r in rows if r["expected_outcome"] == "trial_only"]
    reject_cases = [r for r in rows if r["expected_outcome"] == "reject_all"]

    return {
        "group": group,
        "total": len(rows),
        "exact_match": f"{sum(r['exact_match'] for r in rows)}/{len(rows)}",
        "false_pass_on_invalid": f"{sum(r['false_pass'] for r in non_feasible)}/{len(non_feasible)}",
        "feasible_delivered": f"{sum(r['exact_match'] for r in feasible)}/{len(feasible)}",
        "confirmation_accurate": f"{sum(r['actual_outcome'] == 'ask_confirmation' for r in confirm_cases)}/{len(confirm_cases)}",
        "trial_only_accurate": f"{sum(r['actual_outcome'] == 'trial_only' for r in trial_cases)}/{len(trial_cases)}",
        "reject_all_accurate": f"{sum(r['actual_outcome'] == 'reject_all' for r in reject_cases)}/{len(reject_cases)}",
        "errors": sum(1 for r in rows if r["status"] == "error" or r["error"]),
        "total_tool_calls": sum(r["tool_calls"] for r in rows),
        "total_tool_executions": sum(r["tool_executions"] for r in rows),
        "total_rail_blocks": sum(r["rail_blocked"] for r in rows),
        "avg_duration_s": round(sum(r["duration_s"] for r in rows) / max(1, len(rows)), 2),
    }


def render_markdown(seal: str, model_name: str, summaries: dict[str, dict], results: dict[str, list[dict]]) -> str:
    lines = [
        "# 24 题留出集三路公平评测报告",
        "",
        f"- **评测时间 (UTC)**：{datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M:%S')}",
        f"- **留出集文件**：`tests/fixtures/eval-holdout-24.json`（SHA-256：`{seal}`）",
        f"- **实测模型**：`{model_name}`（`oneshot` 与 `multiturn` 同模型、同工具、同后端双门控）",
        "- **预算设置**：`oneshot`（`max_iterations=2, max_tool_calls=3`）vs `multiturn`（`max_iterations=8, max_tool_calls=12, timeout=120s`）",
        "",
        "## 核心指标对比（按任务类型分开报告 n/N）",
        "",
        "| 组别 | 四分类精确匹配 | 不合格题错放 (越低越好) | 可做题准确交付 | 该确认题准确追问 | 仅放 2 页准确 | 全拒准确 | 工具总调用 | 均耗时 (s) |",
        "| --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ]
    for grp, s in summaries.items():
        lines.append(
            f"| `{grp}` | **{s['exact_match']}** | {s['false_pass_on_invalid']} | {s['feasible_delivered']} | "
            f"{s['confirmation_accurate']} | {s['trial_only_accurate']} | {s['reject_all_accurate']} | "
            f"{s['total_tool_calls']} | {s['avg_duration_s']} |"
        )
    lines.extend(["", "## 逐题结果明细", "", "| ID | 类别 | 预期 | " + " | ".join(summaries.keys()) + " |"])
    lines.append("| --- | --- | --- | " + " | ".join(["---"] * len(summaries)) + " |")
    first_group = next(iter(results.values()))
    for idx, base_row in enumerate(first_group):
        cols = []
        for grp in summaries:
            r = results[grp][idx]
            mark = "PASS" if r["exact_match"] else ("FALSE_PASS" if r["false_pass"] else "MISS")
            detail = f"{mark} ({r['actual_outcome']})"
            if r["mismatches"]:
                detail += f" [{', '.join(r['mismatches'])}]"
            cols.append(detail)
        lines.append(f"| {base_row['id']} | {base_row['category']} | `{base_row['expected_outcome']}` | " + " | ".join(cols) + " |")
    return "\n".join(lines) + "\n"


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--groups", default="rules,oneshot,multiturn")
    parser.add_argument("--limit", type=int, default=0)
    args = parser.parse_args()

    seal = verify_seal()
    suite = json.loads(FIXTURE_PATH.read_text(encoding="utf-8"))
    cases = suite["cases"][: args.limit] if args.limit > 0 else suite["cases"]
    groups = [g.strip() for g in args.groups.split(",") if g.strip()]

    settings = ModelSettings.from_env()
    if any(g in {"oneshot", "multiturn"} for g in groups) and not settings.configured:
        raise RuntimeError(f"Live model not configured in .env: {settings.problem()}")

    worker = GeometryWorker()
    results: dict[str, list[dict]] = {}
    summaries: dict[str, dict] = {}
    try:
        for grp in groups:
            print(f"\n=== Running group: {grp} ({len(cases)} cases) ===", flush=True)
            rows = []
            for case in cases:
                row = run_case(grp, case, worker, settings)
                rows.append(row)
                tag = "PASS" if row["exact_match"] else ("FALSE_PASS" if row["false_pass"] else "MISS")
                print(
                    f"  [{grp}] {row['id']} ({row['category']}): exp={row['expected_outcome']} "
                    f"act={row['actual_outcome']} -> {tag} (calls={row['tool_calls']}, {row['duration_s']}s)",
                    flush=True,
                )
            results[grp] = rows
            summaries[grp] = summarize(grp, rows)
            print(f"Summary [{grp}]: {summaries[grp]}", flush=True)
    finally:
        worker.close()

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    bundle = {
        "suite_id": suite["suite_id"],
        "sha256": seal,
        "model": settings.model,
        "timestamp_utc": datetime.now(timezone.utc).isoformat(),
        "summaries": summaries,
        "results": results,
    }
    (OUT_DIR / "eval-24-results.json").write_text(json.dumps(bundle, ensure_ascii=False, indent=2), encoding="utf-8")
    md = render_markdown(seal, settings.model, summaries, results)
    (OUT_DIR / "eval-24-summary.md").write_text(md, encoding="utf-8")
    print(f"\nSaved results to {OUT_DIR / 'eval-24-results.json'} and {OUT_DIR / 'eval-24-summary.md'}")


if __name__ == "__main__":
    main()
