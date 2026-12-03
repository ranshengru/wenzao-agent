"""Session-scoped tools: model decisions never own hard constraints or success."""
from copy import deepcopy
import json

from .engine import DEFAULTS


class ToolSession:
    def __init__(self, engine, task, expected_params):
        self.engine, self.task = engine, task
        self.expected = deepcopy(expected_params)
        self.calls = 0
        self.generated = False
        self.inspected_hash = None
        self.confirmation = None
        self.max_calls = 12

    def _call(self, name):
        self.calls += 1
        if self.calls > self.max_calls:
            raise ValueError("已达到12次工具调用上限；请结束当前任务。")
        if self.confirmation and name in {"generate_design", "revise_parameters", "repair_design", "export_project"}:
            raise ValueError("任务已等待用户确认，本轮不能继续修改或导出。")
        self.engine._trace(self.task, "model_decision", f"Agent 选择调用：{name}。")

    def _state(self):
        return {"params": self.task["params"], "analysis": self.task["analysis"],
                "protection_active": self.task["params"]["protect"],
                "protection_note": "中心保护生效，必须保持初始中心不变。" if self.task["params"]["protect"] else "当前没有中心保护；用户已确认解除时，中心变化符合本轮条件，无需重复确认。",
                "can_deliver": self.generated and self.inspected_hash==self.task["_result"]["geometry_sha256"] and self.task["analysis"]["geometry_clear"],
                "geometry_sha256": self.task["_result"]["geometry_sha256"], "calls_remaining": max(0, self.max_calls-self.calls)}

    def _check_params(self, params):
        if set(params) - set(DEFAULTS):
            raise ValueError("存在不支持的参数。")
        if params.get("material") != "manual":
            raise ValueError("首版仅支持手工白卡纸制作参考。")
        if self.task["params"].get("protect") and not params.get("protect"):
            raise ValueError("当前中心保护只能由用户明确确认解除。")
        for name in self.task["_locked"]:
            if params[name] != self.expected[name]:
                raise ValueError(f"参数 {name} 是用户锁定条件，Agent不能修改。")

    def _candidate(self, params, repair):
        self._check_params(params)
        result = self.engine.worker.evaluate(params, repair=repair, anchor=self.task.get("_anchor"))
        if params["protect"] and not result["analysis"]["protected_unchanged"]:
            raise ValueError("候选改变了初始中心区域；未采用，不能重新设定保护基准。")
        if self.task.get("_anchor") is None:
            original = self.engine.worker.evaluate(params, repair=False)
            self.task["_anchor"] = original["geometry"]
        self.engine._accept(self.task, result)
        self.inspected_hash = None
        self.generated = True
        return result

    def dispatch(self, name, **args):
        try:
            self._call(name)
            if name == "generate_design":
                params = {**self.expected, **args.get("params", {})}
                result = self._candidate(params, False)
                self.engine._trace(self.task, name, "按 Agent 提交的合法参数生成候选纸样。")
            elif name == "inspect_design":
                if not self.generated:
                    raise ValueError("请先生成候选纸样。")
                result = self.engine.worker.evaluate(self.task["params"], repair=self.task["_result"]["repaired"], anchor=self.task["_anchor"])
                self.engine._accept(self.task, result)
                self.inspected_hash = result["geometry_sha256"]
                self.engine._trace(self.task, name, f"独立复检：{result['analysis']['island_count']}处悬空纸块、{result['analysis']['warning_count']}项提示。")
            elif name == "repair_design":
                if not self.generated:
                    raise ValueError("请先生成候选纸样。")
                result = self._candidate(self.task["params"], True)
                self.engine._trace(self.task, name, f"实际添加{result['analysis']['bridge_count']}处连接，等待独立复检。")
            elif name == "revise_parameters":
                if not self.generated:
                    raise ValueError("请先生成候选纸样。")
                changes = args.get("changes", {})
                result = self._candidate({**self.task["params"], **changes}, False)
                self.engine._trace(self.task, name, "已核对用户锁定条件，采用允许范围内的参数修改。", changes=changes)
            elif name == "request_confirmation":
                if self.generated and self.inspected_hash==self.task["_result"]["geometry_sha256"] and self.task["analysis"]["geometry_clear"]:
                    raise ValueError("当前候选已满足本轮硬约束并完成独立复检，没有待确认项；请直接导出，不要重复询问已确认的条件。")
                self.confirmation = str(args.get("reason", "当前要求需要进一步确认。"))[:500]
                self.engine._trace(self.task, name, self.confirmation)
                return {"ok": True, "awaiting_user": True, "instruction": "请停止继续修改，结束本轮回答。"}
            elif name == "export_project":
                if not self.generated or self.inspected_hash != self.task["_result"]["geometry_sha256"] or not self.task["analysis"]["geometry_clear"]:
                    raise ValueError("必须先完成当前候选的独立几何复检，未通过不能交付通过纸样。")
                self.engine._trace(self.task, name, "当前候选可通过受校验的下载接口交付。")
                return {"ok": True, "svg": f"/api/tasks/{self.task['id']}/export.svg", "project": f"/api/tasks/{self.task['id']}/export.json", "physical_validation": "not_verified"}
            else:
                raise ValueError("未知工具。")
            return {"ok": True, **self._state()}
        except (ValueError, KeyError, TypeError) as exc:
            message = str(exc)[:300]
            self.engine._trace(self.task, "tool_rejected", f"操作未采用：{message}")
            return {"ok": False, "error": message, "calls_remaining": max(0,self.max_calls-self.calls)}

    def finalize(self):
        task = self.task
        fresh = self.engine.worker.evaluate(task["params"], repair=task["_result"]["repaired"], anchor=task.get("_anchor"))
        self.engine._accept(task, fresh)
        task["choices"] = []
        if self.generated and self.inspected_hash == fresh["geometry_sha256"] and fresh["analysis"]["geometry_clear"] and not self.confirmation:
            task["status"] = "passed"
            task["message"] = "Agent 已完成工具调用，当前纸样通过程序独立复检。按100%打印两份，实物制作仍需试验。"
        elif task["params"]["protect"] and not fresh["analysis"]["geometry_clear"]:
            task["status"] = "needs_confirmation"
            task["message"] = "中心保护条件被保留，当前几何问题尚未解决。请明确确认是否允许修改中心。"
            task["choices"] = [{"id": "unlock_protection", "label": "允许修改中心并重新检查"}]
        elif self.confirmation:
            task["status"] = "needs_confirmation"
            task["message"] = self.confirmation
        else:
            task["status"] = "unresolved"
            task["message"] = "Agent 尚未完成有效候选和对应的独立复检，本次没有标记为通过。请调整要求或重试。"


TOOL_DEFINITIONS = {
    "generate_design": ("生成当前任务的一种参数纹样；不得修改用户锁定条件。", {"params": {"type": "object", "properties": {
        "pattern": {"type": "string", "enum": ["flower", "cloud", "mountain"]},
        "scale": {"type": "number", "minimum": .7, "maximum": 1.08}, "detail": {"type": "integer", "minimum": 6, "maximum": 12},
        "rotation": {"type": "number", "minimum": -20, "maximum": 20}, "bridgeWidth": {"type": "number", "minimum": 1.2, "maximum": 4.2},
        "protect": {"type": "boolean"}}, "additionalProperties": False}}, ["params"]),
    "inspect_design": ("独立复检当前版本，修改或修补后必须重新执行；返回真实几何结果。", {}, []),
    "repair_design": ("对当前纸样添加受保护区约束的连接桥；不能保证成功，之后须复检。", {}, []),
    "revise_parameters": ("修改未锁定参数，不能改变用户锁定值或初始保护区。", {"changes": {"type": "object", "additionalProperties": True}}, ["changes"]),
    "request_confirmation": ("遇到无法满足的约束时停止操作，并向用户说明具体问题。", {"reason": {"type": "string", "maxLength": 500}}, ["reason"]),
    "export_project": ("当前候选独立复检通过后返回实际下载地址；不代表实物验证。", {}, []),
}

