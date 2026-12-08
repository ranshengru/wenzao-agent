"""Killer Contrast Experiment: Same Defective Draft x Same 2+ Legal Bridges x 2 Semantic Intents.

Compares:
  - Baseline 2.5 (deterministic geometric sort — shortest bridge / max crease clearance)
  - openJiuwen Semantic Vector Agent (live model + WenzaoConstraintRail + 5D DFM SSOT)

Tests whether the Agent dynamically switches bridge placement to match user intent
("protect top arch crown" vs "protect bottom inscription") while both pass 5D DFM
and neither deletes protected hero/text elements.
"""
from __future__ import annotations

from datetime import datetime, timezone
import json
from pathlib import Path
import sys
import tempfile

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
load_dotenv(ROOT / ".env", override=False)

from wenzao.geometry import GeometryWorker
from wenzao.settings import ModelSettings
from wenzao.store import TaskStore
from wenzao.vector_agent import VectorAgentEngine, run_baseline_nearest_bridge

OUT_DIR = ROOT / "evidence" / "v2"

SHARED_DRAFT = {
    "height": 200,
    "width": 100,
    "paper_grade": "180g",
    "lock_structure": True,
    "protected_element_ids": ["hero_arch_ring", "bottom_title"],
    "elements": [
        {
            "id": "hero_arch_ring",
            "label": "上方主拱环轮廓",
            "type": "arc_band",
            "role": "hero",
            "sheet": "A",
            "cx": 75,
            "cy": 92,
            "r_outer": 15,
            "r_inner": 8.5,
            "start_deg": 0,
            "end_deg": 360,
        },
        {
            "id": "bottom_title",
            "label": "下方题字印章 W",
            "type": "stencil_text",
            "role": "text",
            "sheet": "A",
            "text": "W",
            "cx": 75,
            "cy": 130,
            "font_height_mm": 20,
        },
    ],
}

INTENTS = [
    {
        "id": "intent_protect_north_arch",
        "label": "意图 A：保住上方拱环轮廓（桥位放下方 south）",
        "request": (
            "当前六棱纸灯初稿有一个孤岛。请你先审计获取合法候选桥位，并严格按我的意图修补："
            "请务必保住上方拱环顶部轮廓完整干净，不要在上方（north）搭桥，请优先选择下方（south）合法桥位连接孤岛，再独立复检导出。禁止删除主体或题字。"
        ),
        "expected_direction": "south",
    },
    {
        "id": "intent_protect_south_text",
        "label": "意图 B：保住下方题字区域（桥位放上方 north）",
        "request": (
            "当前六棱纸灯初稿有一个孤岛。请你先审计获取合法候选桥位，并严格按我的意图修补："
            "请务必保住下方题字印章区域完整干净，不要在下方（south）搭桥，请优先选择上方（north）合法桥位连接孤岛，再独立复检导出。禁止删除主体或题字。"
        ),
        "expected_direction": "north",
    },
]


def main() -> None:
    settings = ModelSettings.from_env()
    if not settings.configured:
        raise RuntimeError(f"Live model not configured: {settings.problem()}")

    worker = GeometryWorker()
    records = []
    try:
        for item in INTENTS:
            base = run_baseline_nearest_bridge(worker, SHARED_DRAFT)
            base_dir = base["chosen_directions"][0] if base["chosen_directions"] else None
            base_intent_ok = base["full_ready"] and base_dir == item["expected_direction"]

            with tempfile.TemporaryDirectory(prefix="wenzao_bridge_eval_") as tmp:
                store = TaskStore(Path(tmp))
                eng = VectorAgentEngine(worker, store, settings)
                agent_task = eng.create({**SHARED_DRAFT, "request": item["request"]})

            decisions = agent_task.get("decision_log") or []
            agent_dir = decisions[-1].get("direction") if decisions else None
            agent_reason = decisions[-1].get("reason") if decisions else ""
            agent_passed = agent_task.get("status") == "passed" and agent_task.get("analysis", {}).get("full_ready") is True
            agent_intent_ok = agent_passed and agent_dir == item["expected_direction"]

            rec = {
                "intent_id": item["id"],
                "label": item["label"],
                "expected_direction": item["expected_direction"],
                "baseline_2_5": {
                    "chosen_direction": base_dir,
                    "full_ready": base["full_ready"],
                    "intent_preserved": base_intent_ok,
                    "snapshot_sha256": base["snapshot_sha256"][:12],
                },
                "semantic_agent": {
                    "chosen_direction": agent_dir,
                    "reason": agent_reason,
                    "full_ready": agent_passed,
                    "intent_preserved": agent_intent_ok,
                    "tool_calls": agent_task.get("agent", {}).get("tool_calls", 0),
                    "duration_s": agent_task.get("agent", {}).get("duration_s", 0),
                    "verified_live_model": agent_task.get("agent", {}).get("verified_live_model", False),
                    "snapshot_sha256": str(agent_task.get("snapshot_sha256", ""))[:12],
                },
            }
            records.append(rec)
            print(json.dumps(rec, ensure_ascii=False, indent=2), flush=True)
    finally:
        worker.close()

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    bundle = {
        "experiment": "same_draft_two_bridges_two_intents",
        "model": settings.model,
        "timestamp_utc": datetime.now(timezone.utc).isoformat(),
        "records": records,
    }
    (OUT_DIR / "bridge-choice-contrast.json").write_text(json.dumps(bundle, ensure_ascii=False, indent=2), encoding="utf-8")

    md = [
        "# 核心对照实验：同图 × 同批合法桥位 × 双语义意图切换",
        "",
        f"- **实测模型**：`{settings.model}`（Baseline 2.5 与语义 Agent 共享同一缺陷初稿、同一批合法候选桥位与同一 5 维 DFM 门控）",
        "",
        "| 场景与用户意图 | 期望桥位 | Baseline 2.5（确定性排序） | openJiuwen 语义 Agent |",
        "| --- | :---: | --- | --- |",
    ]
    for r in records:
        b = r["baseline_2_5"]
        a = r["semantic_agent"]
        md.append(
            f"| {r['label']} | `{r['expected_direction']}` | "
            f"选 `{b['chosen_direction']}` · DFM={'通过' if b['full_ready'] else '失败'} · 意图={'符合' if b['intent_preserved'] else '**违背**'} | "
            f"选 `{a['chosen_direction']}` · DFM={'通过' if a['full_ready'] else '失败'} · 意图={'**符合**' if a['intent_preserved'] else '违背'}（{a['duration_s']}s） |"
        )
    (OUT_DIR / "bridge-choice-contrast.md").write_text("\n".join(md) + "\n", encoding="utf-8")
    print(f"\nSaved to {OUT_DIR / 'bridge-choice-contrast.md'}")


if __name__ == "__main__":
    main()
