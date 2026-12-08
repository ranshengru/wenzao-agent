"""Native openJiuwen v0.1.21 AgentRail for deterministic DFM constraint enforcement."""
from __future__ import annotations

import time
from typing import Any

from openjiuwen.core.single_agent.rail import AgentCallbackContext, AgentRail


class WenzaoConstraintRail(AgentRail):
    """Native openJiuwen AgentRail guarding tool budgets, audit telemetry, and DFM boundaries.

    Attached to ReActAgent via ``agent.register_rail(rail)`` so every tool call
    is observed and audited through openJiuwen's official lifecycle hooks.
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

    async def before_tool_call(self, ctx: AgentCallbackContext) -> None:
        inputs = ctx.inputs
        tool_name = getattr(inputs, "tool_name", "") or ""
        iteration = getattr(inputs, "react_iteration", 0) or 0
        blocked_reason = None
        if self.session.calls >= self.max_tool_calls:
            blocked_reason = f"tool_budget_exceeded ({self.max_tool_calls})"
        elif getattr(self.session, "confirmation", None) and tool_name not in {"request_confirmation"}:
            blocked_reason = "awaiting_human_confirmation"
        self.events.append({
            "hook": "before_tool_call",
            "tool_name": tool_name,
            "react_iteration": iteration,
            "status": "blocked_flag" if blocked_reason else "allowed",
            **({"reason": blocked_reason} if blocked_reason else {}),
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
            "inspected_hash_set": bool(self.session.inspected_hash),
        })

    async def after_invoke(self, ctx: AgentCallbackContext) -> None:
        elapsed = round(time.monotonic() - self._started_at, 3) if self._started_at else 0.0
        self.events.append({
            "hook": "after_invoke",
            "total_calls": self.session.calls,
            "elapsed_s": elapsed,
        })

    def summary(self) -> dict[str, Any]:
        return {
            "rail": "WenzaoConstraintRail",
            "events_count": len(self.events),
            "tool_calls_observed": sum(1 for e in self.events if e.get("hook") == "after_tool_call"),
            "blocked_flags": sum(1 for e in self.events if e.get("status") == "blocked_flag"),
        }
