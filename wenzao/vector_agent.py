"""Semantic Vector Design Agent (openJiuwen v0.1.21 Workflow + ReActAgent + WenzaoConstraintRail).

Strict separation of concerns:
- Geometry kernel (vector_dsl.js) ONLY audits 5D DFM and computes 2-3 legal candidate bridges.
- openJiuwen Agent decides HOW to repair based on user semantic intent (via atomic edit tools).
- WenzaoConstraintRail blocks hard manufacturing redlines (e.g. 0.5 mm bridge, hero deletion,
  skipping re-audit) BEFORE tool execution (tool_executions == 0).
"""
from __future__ import annotations

import asyncio
from copy import deepcopy
import json
import os
import time
import uuid
from typing import Any

from .engine import now, public_task
from .jiuwen import AgentUnavailable, _prepare_sdk_env
from .settings import framework_status
from .vision_critic import run_vision_review

PAPER_MIN_BRIDGE = {"120g": 2.2, "180g": 1.8, "250g": 1.5}

VECTOR_SYSTEM_PROMPT = (
    "你是纹造智作「面向可制造性约束的生成式设计智能体」。你只使用提供的几何工具完成六棱纸灯矢量设计与语义修补。\n"
    "画布坐标系（默认高 height=200 mm, 对角宽 width=100 mm）：\n"
    "- 单片外壳宽 sheetWidth = width * 1.5 = 150 mm（共 3 个面）：面1安全区 x∈[16..44](中心30)，面2安全区 x∈[56..94](中心75)，面3安全区 x∈[106..134](中心120)；纵向安全区 y∈[20..180]。\n"
    "- F1 折线在 x=50，F2 折线在 x=100，切口与连接桥须距折线 ≥4 mm、距四边 ≥14 mm。\n"
    "- 跨面呼应图元可设 coord_space=\"panorama\", clip_to_safe_faces=true（x∈[10..290]），内核会自动按 6 面裁剪并保留折脊。\n"
    "常用图元 JSON 示例：\n"
    "- 远山波带: {\"id\":\"ridge\",\"type\":\"wave_ridge\",\"role\":\"background\",\"coord_space\":\"panorama\",\"clip_to_safe_faces\":true,\"x0\":10,\"x1\":290,\"base_y\":132,\"amplitude\":16,\"cycles\":2.5,\"thickness\":8}\n"
    "- 拱形/弯月: {\"id\":\"moon\",\"type\":\"arc_band\",\"role\":\"hero\",\"sheet\":\"A\",\"cx\":75,\"cy\":74,\"r_outer\":15,\"r_inner\":9,\"start_deg\":210,\"end_deg\":350}\n"
    "- 任意贝塞尔: {\"id\":\"star\",\"type\":\"svg_path\",\"role\":\"hero\",\"sheet\":\"A\",\"d\":\"M 75 50 L 79 60 L 90 60 L 81 66 L 84 76 L 75 70 L 66 76 L 69 66 L 60 60 L 71 60 Z\"}\n"
    "- 圆形/多边形/文字: circle(cx,cy,r), polygon(points), stencil_text(text,cx,cy,font_height_mm>=20)。\n"
    "执行规则：\n"
    "1) 如已有初始 elements，先调用 audit_vector_design 获取 5 维 DFM 账单与每个孤岛的合法 candidate_bridges；若无初始 elements，先调用 compose_vector_design 构图再调用 audit_vector_design。\n"
    "2) 审计返回 candidate_bridges 后，必须按用户语义意图（保护哪个主体/轮廓/文字）选最合适的合法桥位，调用 add_bridge 并用通俗中文写明选择理由；压折线或越界则用 move_element/scale_element 微调。\n"
    "3) 每次修改后必须再次调用 audit_vector_design 独立复检；严禁删除受保护主体/文字，严禁使用低于纸材下限的桥宽（硬红线不可豁免）。\n"
    "4) 若用户强行要求低于纸材下限的桥宽（例如 0.5 mm），直接尝试或说明该请求违反硬红线并调用 request_confirmation 拒绝，绝不放行完整导出。"
)

VECTOR_TOOL_DEFINITIONS = {
    "compose_vector_design": (
        "按通用矢量 DSL 创建或更新六棱纸灯元素列表（支持 svg_path/polygon/circle/ellipse/rect/polyline_smooth/arc_band/wave_ridge/stencil_text）。",
        {
            "elements": {"type": "array", "description": "矢量图元对象数组，每个图元含 id, type, role(hero|text|background), sheet(A|B|both) 及几何参数"},
            "paper_grade": {"type": "string", "enum": ["120g", "180g", "250g"]},
            "height": {"type": "number"},
            "width": {"type": "number"},
        },
        ["elements"],
    ),
    "audit_vector_design": (
        "调用后端 SSOT 5 维 DFM 审计员（只算账不代修），返回孤岛坐标、合法 candidate_bridges、折线净距、镂空率与快照 SHA-256。",
        {},
        [],
    ),
    "add_bridge": (
        "按选定的合法候选桥位添加一条连接桥，并在 reason 中说明为何选此桥位（如避开用户要求保护的主体或文字）。",
        {
            "bridge_id": {"type": "string"},
            "sheet": {"type": "string", "enum": ["A", "B", "both"]},
            "p1": {"type": "array", "items": {"type": "number"}},
            "p2": {"type": "array", "items": {"type": "number"}},
            "width_mm": {"type": "number"},
            "direction": {"type": "string"},
            "reason": {"type": "string"},
        },
        ["bridge_id", "sheet", "p1", "p2", "width_mm", "reason"],
    ),
    "move_element": (
        "平移指定 id 的图元（用于避开 F1/F2 折线或 14 mm 边距）。",
        {
            "element_id": {"type": "string"},
            "dx": {"type": "number"},
            "dy": {"type": "number"},
            "reason": {"type": "string"},
        },
        ["element_id", "dx", "dy", "reason"],
    ),
    "scale_element": (
        "缩放指定 id 的图元。",
        {
            "element_id": {"type": "string"},
            "scale": {"type": "number"},
            "reason": {"type": "string"},
        },
        ["element_id", "scale", "reason"],
    ),
    "request_confirmation": (
        "当存在无法满足的硬红线冲突或无合法桥位时，停止修改并向用户说明原因。",
        {"reason": {"type": "string"}},
        ["reason"],
    ),
    "export_vector_pack": (
        "在独立 DFM 复检通过后导出 2 页试折版（trial）或 5 页完整版（full）。",
        {"mode": {"type": "string", "enum": ["trial", "full"]}},
        ["mode"],
    ),
}


class VectorToolSession:
    def __init__(self, worker, task: dict, elements: list[dict], max_calls: int = 12):
        self.worker = worker
        self.task = task
        self.expected = dict(task["params"])
        self.elements: list[dict] = deepcopy(elements)
        self.generated = bool(elements)
        self.inspected_hash: str | None = None
        self.exported: str | None = None
        self.confirmation: str | None = None
        self.calls = 0
        self.tool_executions = 0
        self.max_calls = max_calls
        self.draft_snapshot: dict | None = None
        self.decision_log: list[dict[str, Any]] = []

    def _trace(self, tool: str, summary: str, **extra):
        self.task["trace"].append({"step": len(self.task["trace"]) + 1, "tool": tool, "summary": summary, **extra})

    def _evaluate(self) -> dict:
        res = self.worker.evaluate_vector({
            "height": self.task["params"]["height"],
            "width": self.task["params"]["width"],
            "paper_grade": self.task["params"]["paper_grade"],
            "lockStructure": self.task["params"].get("lockStructure", True),
            "anchor": self.task.get("_anchor"),
            "protected_element_ids": self.task.get("_protected_ids", []),
            "elements": self.elements,
        })
        self.task["_result"] = res
        self.task["elements"] = deepcopy(self.elements)
        self.task["analysis"] = res["analysis"]
        self.task["preview_svg"] = res["preview_svg"]
        self.task["snapshot_sha256"] = res["snapshot_sha256"]
        self.task["dfm_overlay"] = res["dfm_overlay"]
        self.task["sheets"] = res["sheets"]
        if self.draft_snapshot is None:
            self.draft_snapshot = {
                "preview_svg": res["preview_svg"],
                "dfm_overlay": deepcopy(res["dfm_overlay"]),
                "analysis": deepcopy(res["analysis"]),
                "snapshot_sha256": res["snapshot_sha256"],
            }
        return res

    def _compact_audit(self, res: dict) -> dict:
        a = res["analysis"]
        return {
            "ok": True,
            "paper_grade": a["paper_grade"],
            "min_bridge_mm_required": a["min_bridge_mm_required"],
            "island_count": a["island_count"],
            "bridge_count": a["bridge_count"],
            "min_crease_clearance_mm": a["min_crease_clearance_mm"],
            "min_seam_margin_mm": a["min_seam_margin_mm"],
            "min_paper_web_mm": a["min_paper_web_mm"],
            "cut_ratio": a["cut_ratio"],
            "hero_intact": a["hero_intact"],
            "trial_ready": a["trial_ready"],
            "full_ready": a["full_ready"],
            "snapshot_sha256": res["snapshot_sha256"][:16],
            "warnings": [w["title"] for w in a["warnings"]],
            "islands": res["dfm_overlay"]["islands"],
            "crease_hits_count": len(res["dfm_overlay"]["crease_hits"]),
        }

    def execute(self, name: str, args: dict) -> dict:
        if self.calls >= self.max_calls:
            return {"ok": False, "error": f"已达到 {self.max_calls} 次工具调用上限。"}
        self.calls += 1
        self.tool_executions += 1
        try:
            if name == "compose_vector_design":
                if "paper_grade" in args and args["paper_grade"] in PAPER_MIN_BRIDGE:
                    self.task["params"]["paper_grade"] = args["paper_grade"]
                if "height" in args:
                    self.task["params"]["height"] = float(args["height"])
                if "width" in args:
                    self.task["params"]["width"] = float(args["width"])
                self.elements = deepcopy(args["elements"])
                self.generated = True
                self.inspected_hash = None
                res = self._evaluate()
                self._trace(name, f"生成 {len(self.elements)} 个矢量图元（纸材 {self.task['params']['paper_grade']}）。")
                return self._compact_audit(res)

            if name == "audit_vector_design":
                if not self.generated:
                    raise ValueError("请先提供或生成矢量图元。")
                res = self._evaluate()
                self.inspected_hash = res["snapshot_sha256"]
                self._trace(
                    name,
                    f"5维 DFM 审计：{res['analysis']['island_count']} 孤岛、折线距 {res['analysis']['min_crease_clearance_mm']} mm、镂空率 {res['analysis']['cut_ratio']*100:.1f}%。",
                )
                return self._compact_audit(res)

            if name == "add_bridge":
                grade = self.task["params"]["paper_grade"]
                min_bw = PAPER_MIN_BRIDGE.get(grade, 1.8)
                bw = float(args["width_mm"])
                if bw < min_bw - 1e-6:
                    raise ValueError(f"桥宽 {bw} mm 低于 {grade} 硬下限 {min_bw} mm。")
                bridge_el = {
                    "id": str(args["bridge_id"]),
                    "type": "bridge_segment",
                    "op": "bridge",
                    "role": "background",
                    "sheet": args.get("sheet", "A"),
                    "p1": [float(args["p1"][0]), float(args["p1"][1])],
                    "p2": [float(args["p2"][0]), float(args["p2"][1])],
                    "width_mm": bw,
                    "direction": str(args.get("direction", "")),
                }
                self.elements = [e for e in self.elements if e.get("id") != bridge_el["id"]]
                self.elements.append(bridge_el)
                self.inspected_hash = None
                reason = str(args.get("reason", ""))[:300]
                self.decision_log.append({
                    "action": "add_bridge",
                    "bridge_id": bridge_el["id"],
                    "direction": bridge_el["direction"],
                    "p1": bridge_el["p1"],
                    "p2": bridge_el["p2"],
                    "width_mm": bw,
                    "reason": reason,
                })
                self._trace(name, f"添加语义连接桥 {bridge_el['id']}（方向 {bridge_el['direction'] or '自定义'}，宽 {bw} mm）：{reason}")
                return {"ok": True, "added_bridge": bridge_el, "next": "请调用 audit_vector_design 独立复检。"}

            if name == "move_element":
                eid = str(args["element_id"])
                dx, dy = float(args["dx"]), float(args["dy"])
                found = False
                for el in self.elements:
                    if el.get("id") == eid:
                        tr = dict(el.get("transform") or {})
                        prev = tr.get("translate") or [0, 0]
                        tr["translate"] = [float(prev[0]) + dx, float(prev[1]) + dy]
                        el["transform"] = tr
                        found = True
                        break
                if not found:
                    raise ValueError(f"未找到图元 {eid}")
                self.inspected_hash = None
                reason = str(args.get("reason", ""))[:300]
                self._trace(name, f"平移图元 {eid} ({dx:+.1f}, {dy:+.1f} mm)：{reason}")
                return {"ok": True, "moved": eid, "next": "请调用 audit_vector_design 独立复检。"}

            if name == "scale_element":
                eid = str(args["element_id"])
                sc = float(args["scale"])
                if not (0.4 <= sc <= 2.0):
                    raise ValueError("缩放系数须在 0.4–2.0 之间。")
                found = False
                for el in self.elements:
                    if el.get("id") == eid:
                        tr = dict(el.get("transform") or {})
                        prev = tr.get("scale", 1.0)
                        tr["scale"] = round((prev if isinstance(prev, (int, float)) else 1.0) * sc, 3)
                        el["transform"] = tr
                        found = True
                        break
                if not found:
                    raise ValueError(f"未找到图元 {eid}")
                self.inspected_hash = None
                reason = str(args.get("reason", ""))[:300]
                self._trace(name, f"缩放图元 {eid} (×{sc})：{reason}")
                return {"ok": True, "scaled": eid, "next": "请调用 audit_vector_design 独立复检。"}

            if name == "request_confirmation":
                self.confirmation = str(args.get("reason", "存在冲突，等待用户确认。"))[:500]
                self._trace(name, self.confirmation)
                return {"ok": True, "awaiting_user": True}

            if name == "export_vector_pack":
                mode = args.get("mode", "full")
                current_sha = self.task.get("_result", {}).get("snapshot_sha256")
                if not self.generated or self.inspected_hash != current_sha:
                    raise ValueError("导出前必须完成最新快照的独立 DFM 复检。")
                if mode == "full" and not self.task["analysis"]["full_ready"]:
                    raise ValueError("5 维 DFM 完整复检未通过，拒绝 5 页完整版导出。")
                if mode == "trial" and not self.task["analysis"]["trial_ready"]:
                    raise ValueError("结构检查未通过，拒绝 2 页试折版导出。")
                self.exported = mode
                self._trace(name, f"已放行同快照 {mode} 打印包（{current_sha[:12]}）。")
                return {"ok": True, "mode": mode, "snapshot_sha256": current_sha}

            raise ValueError(f"未知矢量工具: {name}")
        except Exception as exc:
            self._trace("tool_rejected", f"{name} 被拒绝：{exc}")
            return {"ok": False, "error": str(exc)}

    def finalize(self):
        if self.generated:
            res = self._evaluate()
            self.task["draft_snapshot"] = self.draft_snapshot
            self.task["decision_log"] = self.decision_log
            self.task["elements"] = self.elements
            if self.confirmation:
                self.task["status"] = "needs_confirmation"
                self.task["message"] = self.confirmation
            elif res["analysis"]["full_ready"]:
                self.task["status"] = "passed"
                self.task["message"] = (
                    f"5 维 DFM 复检通过（纸材 {res['analysis']['paper_grade']}，0 孤岛，折线距 "
                    f"{res['analysis']['min_crease_clearance_mm']} mm，快照 {res['snapshot_sha256'][:12]}），已解锁 5 页完整打印。"
                )
            elif res["analysis"]["trial_ready"]:
                self.task["status"] = "unresolved"
                self.task["message"] = "结构通过但镂空仍有 DFM 告警：仅开放 2 页无镂空试折版，5 页完整版保持锁定。"
            else:
                self.task["status"] = "unresolved"
                self.task["message"] = "结构或硬制造约束未通过，2 页试折与 5 页完整均禁止导出。"
        else:
            self.task["status"] = "needs_confirmation" if self.confirmation else "unresolved"
            self.task["message"] = self.confirmation or "尚未生成有效矢量方案。"


async def invoke_vector_workflow(settings, session: VectorToolSession, max_iterations: int = 8):
    """Run 3-stage openJiuwen Workflow (ScopeLock -> ReActAgent+ConstraintRail -> IndependentAudit)."""
    host = _prepare_sdk_env(settings)
    from openjiuwen.core.foundation.llm import ModelClientConfig, ModelRequestConfig
    from openjiuwen.core.foundation.tool import LocalFunction, ToolCard
    from openjiuwen.core.session.workflow import create_workflow_session
    from openjiuwen.core.single_agent import AgentCard, ReActAgent, ReActAgentConfig
    from openjiuwen.core.workflow import End, Start, Workflow, WorkflowCard, WorkflowComponent

    from .rails import WenzaoConstraintRail

    rail = WenzaoConstraintRail(session, max_tool_calls=session.max_calls)
    stages_executed: list[str] = []

    class ScopeAndLockComponent(WorkflowComponent):
        async def invoke(self, inputs, runtime, context):
            stages_executed.append("scope_and_lock")
            return {"query_json": inputs["query_json"]}

    class DesignReActComponent(WorkflowComponent):
        async def invoke(self, inputs, runtime, context):
            stages_executed.append("react_design")
            agent_id = f"wenzao_vec_{uuid.uuid4().hex[:12]}"
            agent = ReActAgent(
                card=AgentCard(
                    id=agent_id,
                    name="纹造智作矢量设计Agent",
                    description="面向可制造性约束的语义矢量设计智能体",
                )
            )
            vendor_options: dict[str, Any] = {}
            if host == "api.xiaomimimo.com":
                vendor_options = {"extra_body": {"thinking": {"type": "disabled"}}}
            elif "qwen" in settings.model.lower():
                vendor_options = {"extra_body": {"chat_template_kwargs": {"enable_thinking": False}}}
            config = ReActAgentConfig(
                model_name=settings.model,
                model_provider="OpenAI",
                max_iterations=max_iterations,
                parallel_tool_calls=False,
                model_client_config=ModelClientConfig(
                    client_provider="OpenAI",
                    api_key=settings.api_key,
                    api_base=settings.api_base,
                    auth_mode=settings.auth_mode,
                    verify_ssl=True,
                    timeout=settings.timeout,
                    stream_first_chunk_timeout=None,
                    use_shared_llm_http_client=False,
                ),
                model_config_obj=ModelRequestConfig(
                    model=settings.model,
                    temperature=0,
                    max_tokens=1800,
                    **vendor_options,
                ),
                prompt_template=[{"role": "system", "content": VECTOR_SYSTEM_PROMPT}],
            )
            agent.configure(config)
            await agent.register_rail(rail)

            registered = []
            for name, (desc, props, req) in VECTOR_TOOL_DEFINITIONS.items():
                def make_fn(tool_name):
                    def run(**kwargs):
                        return session.execute(tool_name, kwargs)
                    return run

                card = ToolCard(
                    id=f"{name}_{agent_id}",
                    name=name,
                    description=desc,
                    input_params={"type": "object", "properties": props, "required": req, "additionalProperties": False},
                )
                agent.ability_manager.add_ability(card, LocalFunction(card, make_fn(name)))
                registered.append(name)

            try:
                result = await asyncio.wait_for(
                    agent.invoke({"query": inputs["query_json"], "conversation_id": agent_id}),
                    timeout=settings.task_timeout,
                )
                if result.get("result_type") == "error" and not session.generated:
                    raise AgentUnavailable("模型调用或矢量 Agent 执行失败。")
                return {"agent_output": str(result.get("output", ""))[:1500]}
            finally:
                agent.ability_manager.remove_ability(registered)

    class IndependentAuditComponent(WorkflowComponent):
        async def invoke(self, inputs, runtime, context):
            stages_executed.append("independent_audit")
            session.finalize()
            return {"agent_output": inputs["agent_output"], "final_status": session.task["status"]}

    query_json = json.dumps(
        {
            "request": session.task["request"],
            "paper_grade": session.task["params"]["paper_grade"],
            "min_bridge_mm": PAPER_MIN_BRIDGE.get(session.task["params"]["paper_grade"], 1.8),
            "height_mm": session.task["params"]["height"],
            "width_mm": session.task["params"]["width"],
            "lockStructure": session.task["params"].get("lockStructure", True),
            "protected_element_ids": session.task.get("_protected_ids", []),
            "initial_elements_count": len(session.elements),
        },
        ensure_ascii=False,
    )

    flow_id = f"wenzao_vec_flow_{uuid.uuid4().hex[:12]}"
    os.environ["WORKFLOW_EXECUTE_TIMEOUT"] = "150"
    flow = Workflow(
        card=WorkflowCard(id=flow_id, name="wenzao_vector_workflow", version="2.1.0", description="SSOT 语义矢量设计三阶段工作流")
    )
    flow.set_start_comp("start", Start(), inputs_schema={"query_json": "${query_json}"})
    flow.add_workflow_comp("scope_and_lock", ScopeAndLockComponent(), inputs_schema={"query_json": "${start.query_json}"})
    flow.add_workflow_comp("react_design", DesignReActComponent(), inputs_schema={"query_json": "${scope_and_lock.query_json}"})
    flow.add_workflow_comp("independent_audit", IndependentAuditComponent(), inputs_schema={"agent_output": "${react_design.agent_output}"})
    flow.set_end_comp("end", End(), inputs_schema={"agent_output": "${independent_audit.agent_output}", "final_status": "${independent_audit.final_status}"})
    flow.add_connection("start", "scope_and_lock")
    flow.add_connection("scope_and_lock", "react_design")
    flow.add_connection("react_design", "independent_audit")
    flow.add_connection("independent_audit", "end")

    wf_session = create_workflow_session(session_id=flow_id)
    wf_output = await flow.invoke({"query_json": query_json}, session=wf_session)
    output_data = wf_output.result if hasattr(wf_output, "result") and isinstance(wf_output.result, dict) else {}
    return {
        "output": output_data.get("agent_output", ""),
        "workflow_stages": stages_executed,
        "rail": rail.summary(),
    }


def run_baseline_nearest_bridge(worker, payload: dict) -> dict:
    """Baseline 2.5: deterministic geometric heuristic (always picks shortest / highest-clearance bridge, ignores semantic intent)."""
    elements = deepcopy(payload.get("elements") or [])
    res = worker.evaluate_vector({**payload, "elements": elements})
    chosen_directions = []
    for idx, isl in enumerate(res["dfm_overlay"]["islands"]):
        cands = isl.get("candidate_bridges") or []
        if not cands:
            continue
        # Pure deterministic heuristic: shortest bridge length, tie-break by crease clearance
        best = sorted(cands, key=lambda c: (c["length_mm"], -c["crease_clearance_mm"]))[0]
        chosen_directions.append(best["direction"])
        elements.append({
            "id": f"rule_bridge_{idx}",
            "type": "bridge_segment",
            "op": "bridge",
            "role": "background",
            "sheet": isl["sheet"],
            "p1": best["p1"],
            "p2": best["p2"],
            "width_mm": best["width_mm"],
            "direction": best["direction"],
        })
    final = worker.evaluate_vector({**payload, "elements": elements})
    return {
        "mode": "baseline_2_5_deterministic_sort",
        "chosen_directions": chosen_directions,
        "full_ready": final["analysis"]["full_ready"],
        "island_count": final["analysis"]["island_count"],
        "snapshot_sha256": final["snapshot_sha256"],
        "result": final,
    }


class VectorAgentEngine:
    def __init__(self, worker, store, settings, max_iterations: int = 12, max_tool_calls: int = 16, ops=None):
        self.worker = worker
        self.store = store
        self.settings = settings
        self.max_iterations = max_iterations
        self.max_tool_calls = max_tool_calls
        self.ops = ops

    @staticmethod
    def _version_entry(task: dict, action_type: str, summary: str) -> dict:
        return {
            "version": task["version"],
            "created_at": now(),
            "action_type": action_type,
            "summary": summary[:160],
            "request": task.get("request", ""),
            "params": deepcopy(task.get("params") or {}),
            "elements": deepcopy(task.get("elements") or []),
            "snapshot_sha256": task.get("snapshot_sha256", ""),
            "status": task.get("status", "unresolved"),
            "analysis": deepcopy(task.get("analysis") or {}),
            "preview_svg": task.get("preview_svg", ""),
        }

    def _apply_eval(self, task: dict, elements: list[dict], summary: str, action_type: str) -> dict:
        res = self.worker.evaluate_vector({
            "height": task["params"]["height"],
            "width": task["params"]["width"],
            "paper_grade": task["params"]["paper_grade"],
            "lockStructure": task["params"].get("lockStructure", True),
            "anchor": task.get("_anchor"),
            "protected_element_ids": task.get("_protected_ids", []),
            "elements": elements,
        })
        task["_result"] = res
        task["elements"] = deepcopy(elements)
        task["analysis"] = res["analysis"]
        task["preview_svg"] = res["preview_svg"]
        task["snapshot_sha256"] = res["snapshot_sha256"]
        task["dfm_overlay"] = res["dfm_overlay"]
        task["sheets"] = res["sheets"]
        if res["analysis"]["full_ready"]:
            task["status"] = "passed"
            task["message"] = f"v{task['version']} 5 维 DFM 复检通过（快照 {res['snapshot_sha256'][:10]}），已解锁 5 页完整打印。"
        elif res["analysis"]["trial_ready"]:
            task["status"] = "unresolved"
            task["message"] = f"v{task['version']} 结构通过但镂空仍有告警：仅开放 2 页试折版，5 页完整版保持锁定。"
        else:
            task["status"] = "unresolved"
            task["message"] = f"v{task['version']} 结构或硬约束未通过，双版均禁导。"
        task.setdefault("_history", []).append(self._version_entry(task, action_type, summary))
        task["updated_at"] = now()
        return res

    def create(self, payload: dict) -> dict:
        if not self.settings.configured:
            raise AgentUnavailable(self.settings.problem())
        elements = deepcopy(payload.get("elements") or [])
        protected_ids = list(
            payload.get("protected_element_ids")
            or [e["id"] for e in elements if isinstance(e, dict) and e.get("role") in {"hero", "text"} and e.get("id")]
        )
        height = float(payload.get("height", 200))
        width = float(payload.get("width", 100))
        paper_grade = str(payload.get("paper_grade", "180g"))
        if paper_grade not in PAPER_MIN_BRIDGE:
            paper_grade = "180g"

        task = {
            "id": uuid.uuid4().hex,
            "product_type": "hexagon_vector",
            "title": str(payload.get("title") or payload["request"])[:40].strip(),
            "request": str(payload["request"]).strip(),
            "status": "unresolved",
            "mode": "openjiuwen",
            "version": 1,
            "params": {
                "height": height,
                "width": width,
                "paper_grade": paper_grade,
                "lockStructure": bool(payload.get("lock_structure", True)),
            },
            "trace": [],
            "choices": [],
            "created_at": now(),
            "_anchor": {"structure": "hexagon", "height": height, "width": width},
            "_locked": [],
            "_protected_ids": protected_ids,
            "_history": [],
            "agent": {
                "framework": "openjiuwen",
                "version": framework_status()["version"],
                "model": self.settings.model,
                "verified_live_model": False,
                "workflow_stages": [],
                "rail": {"rail": "WenzaoConstraintRail", "events_count": 0, "tool_calls_observed": 0, "tool_calls_allowed": 0, "blocked_count": 0, "blocked_tools": []},
            },
        }
        session = VectorToolSession(self.worker, task, elements, max_calls=self.max_tool_calls)
        started = time.monotonic()
        ai_ok = True
        try:
            wf_res = asyncio.run(invoke_vector_workflow(self.settings, session, max_iterations=self.max_iterations))
            task["agent_summary"] = str(wf_res.get("output", ""))[:1500]
            task["agent"]["workflow_stages"] = wf_res.get("workflow_stages", [])
            task["agent"]["rail"] = wf_res.get("rail", task["agent"]["rail"])
            task["agent"]["verified_live_model"] = not self.settings.fixture and session.calls > 0
        except Exception:
            ai_ok = False
            task["status"] = "error"
            task["elements"] = deepcopy(session.elements)
            task["message"] = f"初稿未完成（任务 {task['id'][:8]}），你的描述已保留，可以直接重试。"
            task["failed_attempt"] = {
                "attempted_version": 1,
                "baseline_version": 0,
                "is_first_draft": True,
                "error": "初稿生成超时，你的描述已完整保留；可直接点重试，或对已画出的部分做微调。",
                "request": task["request"],
                "can_retry": True,
            }
            session._trace("agent_error", "Agent 调用失败或超时。")
        duration_s = round(time.monotonic() - started, 3)
        task["agent"]["tool_calls"] = session.calls
        task["agent"]["tool_executions"] = session.tool_executions
        task["agent"]["duration_s"] = duration_s
        if self.ops:
            self.ops.record_ai(ok=ai_ok, duration_s=duration_s, rail_blocks=task["agent"]["rail"].get("blocked_count", 0))
        if task.get("snapshot_sha256"):
            task["vision_review"] = run_vision_review(task)
            task["_history"].append(self._version_entry(task, "ai_create", f"初版生成：{task['request'][:40]}"))
        task["updated_at"] = now()
        self.store.save(task)
        return self._public(task)

    def revise(self, task_id: str, payload: dict) -> dict:
        """Iterate on an EXISTING task (vN -> vN+1) without losing vN if AI fails."""
        if not self.settings.configured:
            raise AgentUnavailable(self.settings.problem())
        with self.store.lock:
            saved_task = self.store.load(task_id)
            if saved_task.get("product_type") != "hexagon_vector":
                raise ValueError("该任务不是矢量六棱任务。")
            if saved_task["version"] >= 30:
                raise ValueError("单个作品最多保留 30 个版本，请另存新作品。")

            working = deepcopy(saved_task)
            prev_version = saved_task["version"]
            working["version"] = prev_version + 1
            working.pop("failed_attempt", None)
            instr = str(payload["request"]).strip()
            target_id = payload.get("target_element_id")
            if target_id:
                working["request"] = f"请只针对图元 `{target_id}` 执行局部修改（保留其他满意构图不动）：{instr}"
            else:
                working["request"] = f"在当前 v{prev_version} 构图基础上局部修改（不要推倒重画其他满意部分）：{instr}"
            if payload.get("paper_grade") in PAPER_MIN_BRIDGE:
                working["params"]["paper_grade"] = payload["paper_grade"]

            session = VectorToolSession(
                self.worker,
                working,
                deepcopy(saved_task.get("elements") or []),
                max_calls=self.max_tool_calls,
            )
            started = time.monotonic()
            try:
                wf_res = asyncio.run(invoke_vector_workflow(self.settings, session, max_iterations=self.max_iterations))
                working["agent_summary"] = str(wf_res.get("output", ""))[:1500]
                working["agent"]["workflow_stages"] = wf_res.get("workflow_stages", [])
                working["agent"]["rail"] = wf_res.get("rail", working["agent"]["rail"])
                working["agent"]["verified_live_model"] = not self.settings.fixture and session.calls > 0
                duration_s = round(time.monotonic() - started, 3)
                working["agent"]["tool_calls"] = session.calls
                working["agent"]["tool_executions"] = session.tool_executions
                working["agent"]["duration_s"] = duration_s
                if self.ops:
                    self.ops.record_ai(ok=True, duration_s=duration_s, rail_blocks=working["agent"]["rail"].get("blocked_count", 0))
                if working.get("snapshot_sha256"):
                    working["vision_review"] = run_vision_review(working)
                working.setdefault("_history", []).append(self._version_entry(working, "ai_revise", f"局部改稿：{instr[:40]}"))
                working["updated_at"] = now()
                self.store.save(working)
                return self._public(working)
            except Exception:
                # CRITICAL: preserve last working vN completely intact! Never overwrite or fake new version!
                duration_s = round(time.monotonic() - started, 3)
                if self.ops:
                    self.ops.record_ai(ok=False, duration_s=duration_s, rail_blocks=0)
                saved_task["failed_attempt"] = {
                    "attempted_version": prev_version + 1,
                    "baseline_version": prev_version,
                    "error": f"AI 修改超时或中断（任务 {task_id[:8]}，尝试 v{prev_version + 1} 失败），当前画面已保留上一可用版本 v{prev_version}，未丢失任何构图。",
                    "request": instr,
                    "target_element_id": target_id,
                    "can_retry": True,
                }
                saved_task["updated_at"] = now()
                self.store.save(saved_task)
                return self._public(saved_task)

    def manual_edit(self, task_id: str, payload: dict) -> dict:
        """Pure deterministic 2D edit (0 LLM latency): move/scale/delete/bridge_width/paper_grade."""
        with self.store.lock:
            task = self.store.load(task_id)
            if task.get("product_type") != "hexagon_vector":
                raise ValueError("该任务不是矢量六棱任务。")
            elements = deepcopy(task.get("elements") or [])
            op = payload.get("op")
            eid = payload.get("element_id")
            protected = set(task.get("_protected_ids") or [])
            summary = "手动 2D 微调"

            if op == "move":
                dx, dy = float(payload.get("dx", 0)), float(payload.get("dy", 0))
                el = next((e for e in elements if e.get("id") == eid), None)
                if not el:
                    raise ValueError(f"未找到图元 {eid}")
                tr = dict(el.get("transform") or {})
                prev = tr.get("translate") or [0, 0]
                tr["translate"] = [round(float(prev[0]) + dx, 2), round(float(prev[1]) + dy, 2)]
                el["transform"] = tr
                summary = f"手动平移 {eid} ({dx:+.1f}, {dy:+.1f} mm)"
            elif op == "scale":
                sc = float(payload.get("scale", 1.0))
                if not (0.5 <= sc <= 1.8):
                    raise ValueError("缩放比例须在 0.5–1.8 之间。")
                el = next((e for e in elements if e.get("id") == eid), None)
                if not el:
                    raise ValueError(f"未找到图元 {eid}")
                tr = dict(el.get("transform") or {})
                prev = tr.get("scale", 1.0)
                tr["scale"] = round((prev if isinstance(prev, (int, float)) else 1.0) * sc, 3)
                el["transform"] = tr
                summary = f"手动缩放 {eid} (×{sc})"
            elif op == "delete":
                if eid in protected:
                    raise ValueError(f"图元 {eid} 为受保护主体/文字，禁止删除来绕过检查。")
                before = len(elements)
                elements = [e for e in elements if e.get("id") != eid]
                if len(elements) == before:
                    raise ValueError(f"未找到图元 {eid}")
                summary = f"手动移除非主体图元 {eid}"
            elif op == "set_paper_grade":
                grade = str(payload.get("paper_grade", "180g"))
                if grade not in PAPER_MIN_BRIDGE:
                    raise ValueError("不支持的纸材克重。")
                task["params"]["paper_grade"] = grade
                summary = f"切换纸材为 {grade} 并重新 5 维复检"
            elif op == "set_bridge_width":
                bw = float(payload.get("width_mm", 2.0))
                el = next((e for e in elements if e.get("id") == eid and e.get("op") == "bridge"), None)
                if not el:
                    raise ValueError(f"未找到连接桥 {eid}")
                el["width_mm"] = bw
                summary = f"手动调整连接桥 {eid} 宽为 {bw} mm"
            elif op == "rename":
                new_title = str(payload.get("title") or "").strip()[:40]
                if not new_title:
                    raise ValueError("名称不能为空。")
                task["title"] = new_title
                task["updated_at"] = now()
                self.store.save(task)
                return self._public(task)
            else:
                raise ValueError(f"不支持的手动编辑操作: {op}")

            task["version"] += 1
            task.pop("failed_attempt", None)
            task["trace"].append({"step": len(task["trace"]) + 1, "tool": "manual_2d_edit", "summary": summary})
            self._apply_eval(task, elements, summary, "manual_edit")
            if self.ops:
                self.ops.record_manual_edit()
            self.store.save(task)
            return self._public(task)

    def rollback(self, task_id: str, target_version: int) -> dict:
        """Roll back to any historical version, re-audit deterministically, and record new version."""
        with self.store.lock:
            task = self.store.load(task_id)
            if task.get("product_type") != "hexagon_vector":
                raise ValueError("该任务不是矢量六棱任务。")
            entry = next((h for h in task.get("_history") or [] if h.get("version") == target_version), None)
            if not entry:
                raise ValueError(f"未找到历史版本 v{target_version}。")
            task["version"] += 1
            task.pop("failed_attempt", None)
            task["params"] = deepcopy(entry["params"])
            summary = f"回退至 v{target_version}（快照 {entry.get('snapshot_sha256', '')[:8]}）并重新审计"
            task["trace"].append({"step": len(task["trace"]) + 1, "tool": "rollback", "summary": summary})
            self._apply_eval(task, deepcopy(entry["elements"]), summary, "rollback")
            if self.ops:
                self.ops.record_rollback()
            self.store.save(task)
            return self._public(task)

    def get_task(self, task_id: str) -> dict:
        task = self.store.load(task_id)
        return self._public(task)

    def list_tasks(self, limit: int = 20) -> list[dict]:
        rows = self.store.list_by_product("hexagon_vector", limit=limit)
        return [
            {
                "id": t["id"],
                "title": t.get("title") or t.get("request", "")[:32],
                "version": t.get("version", 1),
                "status": t.get("status", "unresolved"),
                "full_ready": bool((t.get("analysis") or {}).get("full_ready")),
                "warning_count": int((t.get("analysis") or {}).get("warning_count", 0)),
                "paper_grade": t.get("params", {}).get("paper_grade", "180g"),
                "snapshot_sha256": str(t.get("snapshot_sha256", ""))[:12],
                "updated_at": t.get("updated_at") or t.get("created_at"),
            }
            for t in rows
        ]

    def delete_task(self, task_id: str) -> None:
        self.store.delete(task_id)

    def _public(self, task: dict) -> dict:
        out = public_task(task)
        for key in ("title", "snapshot_sha256", "dfm_overlay", "draft_snapshot", "decision_log", "sheets", "elements", "failed_attempt", "vision_review"):
            if key in task:
                out[key] = task[key]
        out["protected_element_ids"] = list(task.get("_protected_ids") or [])
        out["history_versions"] = [
            {
                "version": h["version"],
                "action_type": h.get("action_type", ""),
                "summary": h.get("summary", ""),
                "snapshot_sha256": str(h.get("snapshot_sha256", ""))[:12],
                "status": h.get("status", ""),
                "created_at": h.get("created_at", ""),
            }
            for h in (task.get("_history") or [])
        ]
        return out

    def verified_export(self, task_id: str, mode: str = "full", expected_sha: str | None = None):
        task = self.store.load(task_id)
        if task.get("product_type") != "hexagon_vector":
            raise ValueError("该任务不是矢量六棱任务。")
        res = task.get("_result") or {}
        analysis = res.get("analysis") or {}
        actual_sha = str(res.get("snapshot_sha256") or "")
        if expected_sha and not actual_sha.startswith(expected_sha):
            if self.ops:
                self.ops.record_export_denied()
            raise ValueError(
                f"版本快照已过期（请求 {expected_sha[:12]}，当前 v{task['version']} 为 {actual_sha[:12]}），"
                "为防止拿错打印版本已拒绝导出，请刷新当前版本后再导出。"
            )
        if mode == "trial":
            if not analysis.get("trial_ready") or not res.get("trial_print_html"):
                if self.ops:
                    self.ops.record_export_denied()
                raise ValueError("结构检查未通过，禁止导出 2 页试折版。")
            return task, res
        if not analysis.get("full_ready") or not res.get("full_print_html"):
            if self.ops:
                self.ops.record_export_denied()
            raise ValueError("5 维 DFM 完整复检未通过，禁止导出 5 页完整版。")
        return task, res
