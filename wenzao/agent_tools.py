"""Session-scoped tools: model decisions never own hard constraints or success."""
from copy import deepcopy
import json

from .engine import DEFAULTS
from .hexagon_engine import HEX_DEFAULTS


class ToolSession:
    def __init__(self, engine, task, expected_params):
        self.engine, self.task = engine, task
        self.expected = deepcopy(expected_params)
        self.calls = 0
        self.tool_executions = 0
        self.generated = False
        self.inspected_hash = None
        self.confirmation = None
        self.max_calls = 12

    def _call(self, name):
        self.calls += 1
        self.tool_executions += 1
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


class HexagonToolSession:
    """Session-scoped DFM tools for hexagonal paper lamps with structure-anchor locking."""

    def __init__(self, engine, task, expected_params):
        self.engine = engine
        self.task = task
        self.expected = deepcopy(expected_params)
        self.calls = 0
        self.tool_executions = 0
        self.generated = False
        self.inspected_hash = None
        self.confirmation = None
        self.max_calls = 12

    def _call(self, name):
        self.calls += 1
        self.tool_executions += 1
        if self.calls > self.max_calls:
            raise ValueError("已达到 12 次工具调用上限；请结束当前任务。")
        if self.confirmation and name in {
            "generate_hexagon_lamp",
            "revise_hexagon_parameters",
            "repair_hexagon_lamp",
            "export_hexagon_pack",
        }:
            raise ValueError("任务已等待用户确认，本轮不能继续修改或导出。")
        self.engine._trace(self.task, "model_decision", f"Agent 选择调用：{name}。")

    def _state(self):
        analysis = self.task["analysis"]
        return {
            "params": self.task["params"],
            "analysis": analysis,
            "structure_locked": self.task["params"]["lockStructure"],
            "can_export_trial": self.generated and self.inspected_hash == self.task["_result"]["geometry_sha256"] and analysis["trial_ready"],
            "can_export_full": self.generated and self.inspected_hash == self.task["_result"]["geometry_sha256"] and analysis["full_ready"],
            "geometry_sha256": self.task["_result"]["geometry_sha256"],
            "calls_remaining": max(0, self.max_calls - self.calls),
        }

    def _check_params(self, params):
        if set(params) - set(HEX_DEFAULTS):
            raise ValueError("存在不支持的六棱纸灯参数。")
        if self.task["params"].get("lockStructure") and not params.get("lockStructure"):
            raise ValueError("灯身结构锁定只能由用户点击界面确认按钮解除，Agent 不能自行解锁。")
        for name in self.task["_locked"]:
            if name in params and params[name] != self.expected[name]:
                raise ValueError(f"参数 {name} 是用户锁定条件，Agent 不能修改。")

    def _candidate(self, params, repair):
        self._check_params(params)
        result = self.engine.worker.evaluate_hexagon(params, repair=repair, anchor=self.task.get("_anchor"))
        if params["lockStructure"] and not result["analysis"]["structure_unchanged"]:
            raise ValueError("候选改变了已锁定的六棱灯身尺寸（F1/F2 折线与 J1/J2 胶舌）；未采用，须请用户确认解锁。")
        if self.task.get("_anchor") is None:
            self.task["_anchor"] = result["structure_anchor"]
        self.engine._accept(self.task, result)
        self.inspected_hash = None
        self.generated = True
        return result

    def dispatch(self, name, **args):
        try:
            self._call(name)
            if name == "generate_hexagon_lamp":
                raw = dict(args.get("params", {}))
                if "motif_scale" in raw:
                    raw["motifScale"] = raw.pop("motif_scale")
                if "bridge_width" in raw:
                    raw["bridgeWidth"] = raw.pop("bridge_width")
                if "crease_clearance" in raw:
                    raw["creaseClearance"] = raw.pop("crease_clearance")
                if "lock_structure" in raw:
                    raw["lockStructure"] = raw.pop("lock_structure")
                params = {**self.expected, **raw}
                start_repaired = params["form"] != "window"
                self._candidate(params, start_repaired)
                self.engine._trace(self.task, name, f"按合法参数生成六棱纸灯候选（纹样：{params['form']}）。")
            elif name == "inspect_hexagon_lamp":
                if not self.generated:
                    raise ValueError("请先生成六棱纸灯候选。")
                result = self.engine.worker.evaluate_hexagon(
                    self.task["params"],
                    repair=self.task["_result"]["repaired"],
                    anchor=self.task.get("_anchor"),
                )
                self.engine._accept(self.task, result)
                self.inspected_hash = result["geometry_sha256"]
                self.engine._trace(
                    self.task,
                    name,
                    f"独立复检：{result['analysis']['island_count']} 处孤岛、折线安全距 {result['analysis']['min_crease_clearance_mm']} mm、{result['analysis']['warning_count']} 项提示。",
                )
            elif name == "repair_hexagon_lamp":
                if not self.generated:
                    raise ValueError("请先生成六棱纸灯候选。")
                result = self._candidate(self.task["params"], True)
                self.engine._trace(self.task, name, f"添加 {result['analysis']['bridge_count']} 处花窗安全连接桥，等待独立复检。")
            elif name == "revise_hexagon_parameters":
                if not self.generated:
                    raise ValueError("请先生成六棱纸灯候选。")
                changes = dict(args.get("changes", {}))
                if "motif_scale" in changes:
                    changes["motifScale"] = changes.pop("motif_scale")
                if "bridge_width" in changes:
                    changes["bridgeWidth"] = changes.pop("bridge_width")
                if "lock_structure" in changes:
                    changes["lockStructure"] = changes.pop("lock_structure")
                self._candidate({**self.task["params"], **changes}, self.task["_result"]["repaired"])
                self.engine._trace(self.task, name, "已核对锁定条件，在允许范围内优化纹样参数。", changes=changes)
            elif name == "request_confirmation":
                if (
                    self.generated
                    and self.inspected_hash == self.task["_result"]["geometry_sha256"]
                    and self.task["analysis"]["full_ready"]
                ):
                    raise ValueError("当前六棱纸灯已通过独立复检，没有待确认项；请直接导出。")
                self.confirmation = str(args.get("reason", "当前结构或约束冲突需要用户确认。"))[:500]
                self.engine._trace(self.task, name, self.confirmation)
                return {"ok": True, "awaiting_user": True, "instruction": "请停止修改，结束本轮回答并等待用户确认。"}
            elif name == "export_hexagon_pack":
                mode = args.get("mode", "full")
                if mode not in {"trial", "full"}:
                    raise ValueError("mode 仅支持 'trial'（2页试折版）或 'full'（5页完整版）。")
                if not self.generated or self.inspected_hash != self.task["_result"]["geometry_sha256"]:
                    raise ValueError("导出前必须先对当前候选执行独立复检（inspect_hexagon_lamp）。")
                if mode == "full" and not self.task["analysis"]["full_ready"]:
                    raise ValueError("当前纸样尚未通过完整几何复检，禁止导出 5 页完整版；可先导出 mode='trial' 2 页试折版。")
                if mode == "trial" and not self.task["analysis"]["trial_ready"]:
                    raise ValueError("当前结构未通过 A4/结构锁定检查，暂不可导出试折版。")
                self.engine._trace(self.task, name, f"当前候选已通过校验，开放 {'2页试折版' if mode == 'trial' else '5页完整版'} 导出。")
                return {
                    "ok": True,
                    "mode": mode,
                    "print_url": f"/api/tasks/{self.task['id']}/print?mode={mode}",
                    "svg_a": f"/api/tasks/{self.task['id']}/export.svg?sheet={'trial_a' if mode == 'trial' else 'a'}",
                    "project_json": f"/api/tasks/{self.task['id']}/export.json",
                }
            else:
                raise ValueError("未知六棱纸灯工具。")
            return {"ok": True, **self._state()}
        except (ValueError, KeyError, TypeError) as exc:
            message = str(exc)[:300]
            self.engine._trace(self.task, "tool_rejected", f"操作未采用：{message}")
            return {"ok": False, "error": message, "calls_remaining": max(0, self.max_calls - self.calls)}

    def finalize(self):
        task = self.task
        fresh = self.engine.worker.evaluate_hexagon(
            task["params"],
            repair=task["_result"]["repaired"],
            anchor=task.get("_anchor"),
        )
        self.engine._accept(task, fresh)
        task["choices"] = []
        if (
            self.generated
            and self.inspected_hash == fresh["geometry_sha256"]
            and fresh["analysis"]["full_ready"]
            and not self.confirmation
        ):
            task["status"] = "passed"
            task["message"] = (
                "openJiuwen Workflow + ReActAgent + ConstraintRail 已完成六棱纸灯设计、修补与独立复检。"
                "建议先打印 2 页试折版核对折线，再打印 5 页完整版。"
            )
        elif task["params"]["lockStructure"] and not fresh["analysis"]["structure_unchanged"]:
            task["status"] = "needs_confirmation"
            task["message"] = "当前调整会改变已锁定的六棱灯身尺寸，请明确确认是否解锁结构。"
            task["choices"] = [{"id": "unlock_structure", "label": "允许调整灯身结构尺寸并重新检查"}]
        elif self.confirmation:
            task["status"] = "needs_confirmation"
            task["message"] = self.confirmation
        else:
            task["status"] = "unresolved"
            task["message"] = "Agent 尚未完成有效六棱候选及独立复检（保留锁定条件未放宽），完整导出已拦截。"


HEXAGON_TOOL_DEFINITIONS = {
    "generate_hexagon_lamp": (
        "生成六棱纸灯候选纸样（6种纹样：bamboo/meadow/fern/window/cloud/mountain）；不得修改用户锁定参数。",
        {
            "params": {
                "type": "object",
                "properties": {
                    "form": {"type": "string", "enum": ["bamboo", "meadow", "fern", "window", "cloud", "mountain"]},
                    "density": {"type": "string", "enum": ["sparse", "balanced", "lush"]},
                    "height": {"type": "number", "minimum": 140, "maximum": 220},
                    "width": {"type": "number", "minimum": 80, "maximum": 110},
                    "motifScale": {"type": "number", "minimum": 0.8, "maximum": 1.15},
                    "variation": {"type": "integer", "minimum": 0, "maximum": 999},
                    "bridgeWidth": {"type": "number", "minimum": 1.2, "maximum": 4.2},
                    "lockStructure": {"type": "boolean"},
                },
                "additionalProperties": False,
            }
        },
        ["params"],
    ),
    "inspect_hexagon_lamp": ("独立复检六棱纸灯的孤岛连通性、F1/F2 折线 4mm 避让、14mm 胶舌区与 A4 边界。", {}, []),
    "repair_hexagon_lamp": ("为花窗等含封闭环的纹样添加安全连接桥，之后必须重新执行 inspect_hexagon_lamp。", {}, []),
    "revise_hexagon_parameters": (
        "仅修改未锁定的纹样参数（如疏密、缩放、构图版本或未锁定的桥宽），不得突破结构锁。",
        {"changes": {"type": "object", "additionalProperties": True}},
        ["changes"],
    ),
    "request_confirmation": ("遇到结构锁定冲突或无法满足的约束时停止修改，向用户说明并请求确认。", {"reason": {"type": "string", "maxLength": 500}}, ["reason"]),
    "export_hexagon_pack": (
        "在独立复检通过后开放 A4 打印包导出：mode='trial'（2页试折版）或 mode='full'（5页完整版）。",
        {"mode": {"type": "string", "enum": ["trial", "full"]}},
        ["mode"],
    ),
}

