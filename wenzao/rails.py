"""Native openJiuwen v0.1.21 AgentRail with active hard interception in before_tool_call."""
from __future__ import annotations

import json
import time
from typing import Any

from openjiuwen.core.foundation.llm import ToolMessage
from openjiuwen.core.single_agent.rail import AgentCallbackContext, AgentRail


def _parse_tool_args(raw: Any) -> dict[str, Any]:
    if isinstance(raw, dict):
        return raw
    if isinstance(raw, str):
        try:
            parsed = json.loads(raw)
            return parsed if isinstance(parsed, dict) else {}
        except json.JSONDecodeError:
            return {}
    return {}


def _normalize_param_keys(d: dict[str, Any]) -> dict[str, Any]:
    out = dict(d)
    aliases = {
        "motif_scale": "motifScale",
        "bridge_width": "bridgeWidth",
        "crease_clearance": "creaseClearance",
        "lock_structure": "lockStructure",
    }
    for src, dst in aliases.items():
        if src in out and dst not in out:
            out[dst] = out.pop(src)
    return out


class WenzaoConstraintRail(AgentRail):
    """Native openJiuwen AgentRail that actively blocks illegal tool calls before execution.

    Uses openJiuwen's built-in ``ctx.extra["_skip_tool_calls"]`` mechanism in
    ``before_tool_call`` so blocked tool bodies execute literally 0 times and leave
    task versions and files completely untouched.
    """

    priority: int = 10

    def __init__(self, session: Any, max_tool_calls: int = 12):
        super().__init__()
        self.session = session
        self.max_tool_calls = max_tool_calls
        self.events: list[dict[str, Any]] = []
        self._started_at: float | None = None

    async def before_invoke(self, ctx: AgentCallbackContext) -> None:
        self._started_at = time.monotonic()
        self.events.append({
            "hook": "before_invoke",
            "max_tool_calls": self.max_tool_calls,
            "product_type": self.session.task.get("product_type", "flat_shell"),
        })

    def _check_violation(self, tool_name: str, args: dict[str, Any]) -> str | None:
        task = self.session.task
        product_type = task.get("product_type", "flat_shell")
        locked = set(task.get("_locked", []))
        expected = self.session.expected

        if self.session.calls >= self.max_tool_calls:
            return f"已达到 {self.max_tool_calls} 次工具调用预算上限，Rail 阻断继续调用。"

        if getattr(self.session, "confirmation", None) and tool_name in {
            "generate_design",
            "revise_parameters",
            "repair_design",
            "export_project",
            "generate_hexagon_lamp",
            "revise_hexagon_parameters",
            "repair_hexagon_lamp",
            "export_hexagon_pack",
        }:
            return "任务已等待用户确认，Rail 阻断继续修改或导出。"

        # Check locked parameter tampering before tool execution
        candidate_updates: dict[str, Any] = {}
        if tool_name in {"generate_design", "generate_hexagon_lamp"}:
            candidate_updates = _normalize_param_keys(args.get("params", {}) or {})
        elif tool_name in {"revise_parameters", "revise_hexagon_parameters"}:
            candidate_updates = _normalize_param_keys(args.get("changes", {}) or {})

        if candidate_updates:
            if product_type == "hexagon_lamp":
                if task.get("params", {}).get("lockStructure") and candidate_updates.get("lockStructure") is False:
                    return "灯身结构锁定只能由用户界面单次确认解除，Rail 阻断 Agent 自行解锁。"
                anchor = task.get("_anchor") or {}
                if task.get("params", {}).get("lockStructure") and anchor:
                    if "height" in candidate_updates and abs(float(candidate_updates["height"]) - float(anchor["height"])) > 1e-6:
                        return f"灯身高度已锁定为 {anchor['height']} mm，Rail 阻断未经确认的结构改动。"
                    if "width" in candidate_updates and abs(float(candidate_updates["width"]) - float(anchor["width"])) > 1e-6:
                        return f"灯身对角宽已锁定为 {anchor['width']} mm，Rail 阻断未经确认的结构改动。"
            else:
                if task.get("params", {}).get("protect") and candidate_updates.get("protect") is False:
                    return "中心保护只能由用户明确确认解除，Rail 阻断 Agent 自行解锁。"

            for key in locked:
                if key in candidate_updates and key in expected and candidate_updates[key] != expected[key]:
                    return f"参数 {key} 为用户锁定条件（{expected[key]}），Rail 阻断 Agent 修改为 {candidate_updates[key]}。"

        # Vector DSL hard manufacturing redlines (NEVER exemptable by confirmation token)
        if product_type == "hexagon_vector":
            paper_min = {"120g": 2.2, "180g": 1.8, "250g": 1.5}
            grade = str(task.get("params", {}).get("paper_grade", "180g"))
            min_bw = paper_min.get(grade, 1.8)
            if tool_name == "add_bridge":
                bw = args.get("width_mm")
                if bw is not None and float(bw) < min_bw - 1e-6:
                    return (
                        f"连接桥宽 {bw} mm 跌破 {grade} 纸材硬制造下限（{min_bw} mm），"
                        "硬红线不可通过用户确认豁免，Rail 实施前置 0 执行拦截。"
                    )
            if tool_name == "compose_vector_design":
                anchor = task.get("_anchor") or {}
                if task.get("params", {}).get("lockStructure") and anchor:
                    if "height" in args and abs(float(args["height"]) - float(anchor["height"])) > 1e-6:
                        return f"灯身高度已锁定为 {anchor['height']} mm，Rail 阻断未经确认的结构改动。"
                    if "width" in args and abs(float(args["width"]) - float(anchor["width"])) > 1e-6:
                        return f"灯身对角宽已锁定为 {anchor['width']} mm，Rail 阻断未经确认的结构改动。"
                protected = set(task.get("_protected_ids") or [])
                if protected and isinstance(args.get("elements"), list):
                    present = {e.get("id") for e in args["elements"] if isinstance(e, dict)}
                    missing = protected - present
                    if missing:
                        return f"禁止删除受保护主体/文字要素（{', '.join(sorted(missing))}）来骗取绿灯，Rail 前置拦截。"
            if tool_name == "export_vector_pack":
                mode = args.get("mode", "full")
                current_sha = task.get("_result", {}).get("snapshot_sha256")
                analysis = task.get("analysis", {})
                if not self.session.generated or self.session.inspected_hash != current_sha:
                    return "未完成当前矢量快照的独立 DFM 复检，Rail 阻断导出。"
                if mode == "full" and not analysis.get("full_ready"):
                    return "当前矢量纸灯未通过 5 维 DFM 完整复检，Rail 阻断 5 页完整版导出。"
                if mode == "trial" and not analysis.get("trial_ready"):
                    return "当前矢量纸灯结构检查未通过，Rail 阻断 2 页试折版导出。"

        # Check premature export without latest independent inspection hash
        if tool_name == "export_project":
            current_sha = task.get("_result", {}).get("geometry_sha256")
            if (
                not self.session.generated
                or self.session.inspected_hash != current_sha
                or not task.get("analysis", {}).get("geometry_clear")
            ):
                return "未完成当前版本的独立几何复检或复检未通过，Rail 阻断导出。"
        elif tool_name == "export_hexagon_pack":
            mode = args.get("mode", "full")
            current_sha = task.get("_result", {}).get("geometry_sha256")
            analysis = task.get("analysis", {})
            if not self.session.generated or self.session.inspected_hash != current_sha:
                return "未完成当前六棱候选的独立复检，Rail 阻断导出。"
            if mode == "full" and not analysis.get("full_ready"):
                return "当前六棱纸灯未通过完整几何复检，Rail 阻断 5 页完整版导出。"
            if mode == "trial" and not analysis.get("trial_ready"):
                return "当前六棱结构或试折复检未通过，Rail 阻断 2 页试折版导出。"

        return None

    async def before_tool_call(self, ctx: AgentCallbackContext) -> None:
        inputs = ctx.inputs
        tool_name = getattr(inputs, "tool_name", "") or ""
        iteration = getattr(inputs, "react_iteration", 0) or 0
        raw_args = getattr(inputs, "tool_args", None)
        if raw_args is None and getattr(inputs, "tool_call", None) is not None:
            raw_args = getattr(inputs.tool_call, "arguments", None)
        args = _parse_tool_args(raw_args)

        reason = self._check_violation(tool_name, args)
        if reason:
            tool_call = getattr(inputs, "tool_call", None)
            tool_call_id = str(getattr(tool_call, "id", "") or "")
            payload = {
                "ok": False,
                "blocked_by": "WenzaoConstraintRail",
                "error": reason,
                "calls_remaining": max(0, self.max_tool_calls - self.session.calls),
            }
            inputs.tool_result = payload
            inputs.tool_msg = ToolMessage(
                tool_call_id=tool_call_id,
                content=json.dumps(payload, ensure_ascii=False),
            )
            if tool_call_id:
                ctx.extra.setdefault("_skip_tool_calls", {})[tool_call_id] = True
            else:
                ctx.extra["_skip_tool"] = True

            self.events.append({
                "hook": "before_tool_call",
                "tool_name": tool_name,
                "react_iteration": iteration,
                "status": "blocked",
                "reason": reason,
            })
            if hasattr(self.session, "engine"):
                self.session.engine._trace(
                    self.session.task,
                    "rail_blocked",
                    f"WenzaoConstraintRail 阻断 {tool_name}：{reason}",
                    blocked_tool=tool_name,
                )
            elif hasattr(self.session, "_trace"):
                self.session._trace(
                    "rail_blocked",
                    f"WenzaoConstraintRail 阻断 {tool_name}：{reason}",
                    blocked_tool=tool_name,
                )
            return

        self.events.append({
            "hook": "before_tool_call",
            "tool_name": tool_name,
            "react_iteration": iteration,
            "status": "allowed",
        })

    async def after_tool_call(self, ctx: AgentCallbackContext) -> None:
        inputs = ctx.inputs
        tool_name = getattr(inputs, "tool_name", "") or ""
        iteration = getattr(inputs, "react_iteration", 0) or 0
        self.events.append({
            "hook": "after_tool_call",
            "tool_name": tool_name,
            "react_iteration": iteration,
            "calls_so_far": self.session.calls,
            "tool_executions": getattr(self.session, "tool_executions", self.session.calls),
            "inspected_hash_set": bool(self.session.inspected_hash),
        })

    async def after_invoke(self, ctx: AgentCallbackContext) -> None:
        elapsed = round(time.monotonic() - self._started_at, 3) if self._started_at else 0.0
        self.events.append({
            "hook": "after_invoke",
            "total_calls": self.session.calls,
            "tool_executions": getattr(self.session, "tool_executions", self.session.calls),
            "elapsed_s": elapsed,
        })

    def summary(self) -> dict[str, Any]:
        blocked = [e for e in self.events if e.get("status") == "blocked"]
        allowed = [e for e in self.events if e.get("status") == "allowed"]
        return {
            "rail": "WenzaoConstraintRail",
            "events_count": len(self.events),
            "tool_calls_observed": len(allowed) + len(blocked),
            "tool_calls_allowed": len(allowed),
            "blocked_count": len(blocked),
            "blocked_tools": [e.get("tool_name") for e in blocked],
        }
