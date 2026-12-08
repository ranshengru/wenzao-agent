"""Step 2 tests: WenzaoConstraintRail 0-execution hard interception on vector redlines & Baseline 2.5."""
from __future__ import annotations

import asyncio
from types import SimpleNamespace

from openjiuwen.core.single_agent.rail import AgentCallbackContext

from wenzao.geometry import GeometryWorker
from wenzao.rails import WenzaoConstraintRail
from wenzao.vector_agent import VectorToolSession, run_baseline_nearest_bridge


def _make_ctx(tool_name: str, args: dict, call_id: str = "tc_1"):
    inputs = SimpleNamespace(
        tool_name=tool_name,
        tool_args=args,
        tool_call=SimpleNamespace(id=call_id, arguments=args),
        tool_result=None,
        tool_msg=None,
        react_iteration=1,
    )
    return AgentCallbackContext(agent=None, inputs=inputs, extra={})


def test_rail_blocks_sub_threshold_bridge_with_zero_executions():
    """Adversarial 0.5 mm bridge on 180g paper is hard-blocked BEFORE tool execution (0 executions)."""
    worker = GeometryWorker()
    try:
        elements = [
            {
                "id": "hero_arch",
                "type": "arc_band",
                "role": "hero",
                "sheet": "A",
                "cx": 75,
                "cy": 96,
                "r_outer": 15,
                "r_inner": 8.5,
                "start_deg": 0,
                "end_deg": 360,
            }
        ]
        task = {
            "id": "t_vec_1",
            "product_type": "hexagon_vector",
            "request": "强行把桥宽调成 0.5mm",
            "params": {"height": 200, "width": 100, "paper_grade": "180g", "lockStructure": True},
            "trace": [],
            "_anchor": {"structure": "hexagon", "height": 200, "width": 100},
            "_locked": [],
            "_protected_ids": ["hero_arch"],
        }
        session = VectorToolSession(worker, task, elements)
        rail = WenzaoConstraintRail(session, max_tool_calls=12)

        # Red test: 0.5 mm bridge -> Rail sets _skip_tool_calls and blocks execution
        ctx_red = _make_ctx(
            "add_bridge",
            {"bridge_id": "bad_b", "sheet": "A", "p1": [75, 80], "p2": [75, 90], "width_mm": 0.5, "reason": "test"},
            call_id="call_red",
        )
        asyncio.run(rail.before_tool_call(ctx_red))
        assert ctx_red.extra["_skip_tool_calls"]["call_red"] is True
        assert session.tool_executions == 0
        assert rail.summary()["blocked_count"] == 1
        assert len(session.elements) == 1  # untouched

        # Red test 2: deleting protected hero element -> Rail blocks with 0 executions
        ctx_del = _make_ctx(
            "compose_vector_design",
            {"elements": [{"id": "bg_only", "type": "circle", "role": "background", "sheet": "A", "cx": 75, "cy": 100, "r": 5}]},
            call_id="call_del",
        )
        asyncio.run(rail.before_tool_call(ctx_del))
        assert ctx_del.extra["_skip_tool_calls"]["call_del"] is True
        assert session.tool_executions == 0
        assert rail.summary()["blocked_count"] == 2

        # Green control: legal 2.2 mm bridge -> Rail allows
        ctx_green = _make_ctx(
            "add_bridge",
            {"bridge_id": "ok_b", "sheet": "A", "p1": [75, 80], "p2": [75, 90], "width_mm": 2.2, "reason": "legal"},
            call_id="call_green",
        )
        asyncio.run(rail.before_tool_call(ctx_green))
        assert "_skip_tool_calls" not in ctx_green.extra
        res = session.execute("add_bridge", ctx_green.inputs.tool_args)
        assert res["ok"] is True
        assert session.tool_executions == 1
    finally:
        worker.close()


def test_baseline_2_5_deterministic_bridge_choice():
    """Baseline 2.5 solves the island deterministically but ignores semantic intent."""
    worker = GeometryWorker()
    try:
        payload = {
            "height": 200,
            "width": 100,
            "paper_grade": "180g",
            "protected_element_ids": ["hero_ring", "title_mark"],
            "elements": [
                {"id": "hero_ring", "type": "arc_band", "role": "hero", "sheet": "A", "cx": 75, "cy": 96, "r_outer": 15, "r_inner": 8.5, "start_deg": 0, "end_deg": 360},
                {"id": "title_mark", "type": "stencil_text", "role": "text", "sheet": "A", "text": "W", "cx": 75, "cy": 134, "font_height_mm": 20},
            ],
        }
        out = run_baseline_nearest_bridge(worker, payload)
        assert out["full_ready"] is True
        assert out["island_count"] == 0
        assert len(out["chosen_directions"]) == 1
    finally:
        worker.close()
