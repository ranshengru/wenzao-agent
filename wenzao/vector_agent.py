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
import threading
import time
import urllib.request
import uuid
from typing import Any

from .engine import now, public_task
from .jiuwen import AgentUnavailable, _prepare_sdk_env
from .settings import framework_status
from .vision_critic import run_vision_review

PAPER_MIN_BRIDGE = {"120g": 2.2, "180g": 1.8, "250g": 1.5}

_PROGRESS_LOCK = threading.RLock()
_PROGRESS_STORE: dict[str, dict[str, Any]] = {}


def update_progress(
    progress_id: str | None,
    stage: str,
    label: str,
    step: int,
    total_steps: int = 4,
    detail: str = "",
    preview_svg: str | None = None,
    task_id: str | None = None,
) -> None:
    if not progress_id:
        return
    with _PROGRESS_LOCK:
        if len(_PROGRESS_STORE) > 200:
            oldest = sorted(_PROGRESS_STORE.items(), key=lambda kv: kv[1].get("ts", 0))[:50]
            for k, _ in oldest:
                _PROGRESS_STORE.pop(k, None)
        entry = _PROGRESS_STORE.get(progress_id, {"steps": []})
        steps = list(entry.get("steps") or [])
        if not steps or steps[-1].get("label") != label:
            steps.append({"stage": stage, "label": label, "detail": detail})
        elif detail and not steps[-1].get("detail"):
            steps[-1]["detail"] = detail
        data = {
            "progress_id": progress_id,
            "stage": stage,
            "label": label,
            "step": step,
            "total_steps": total_steps,
            "detail": detail,
            "steps": steps[-8:],
            "ts": time.time(),
        }
        if task_id or entry.get("task_id"):
            data["task_id"] = task_id or entry.get("task_id")
        if preview_svg:
            data["preview_svg"] = preview_svg
        elif entry.get("preview_svg"):
            data["preview_svg"] = entry["preview_svg"]
        _PROGRESS_STORE[progress_id] = data


def get_progress(progress_id: str) -> dict[str, Any]:
    with _PROGRESS_LOCK:
        return deepcopy(
            _PROGRESS_STORE.get(
                progress_id,
                {"progress_id": progress_id, "stage": "idle", "label": "准备中…", "step": 0, "total_steps": 4, "detail": "", "steps": []},
            )
        )

VECTOR_SYSTEM_PROMPT = (
    "你是纹造智作「面向可制造性约束的生成式设计智能体」。你使用提供的几何工具完成六棱纸灯矢量设计与语义修补。\n"
    "画布与推荐画法（强烈优先使用 svg_motif，像画正常精致 SVG 剪影一样创作！）：\n"
    "- 【严禁上下颠倒】纵坐标 y=0 在灯罩最顶部（天空），y=200 在灯罩最底部（地面）！\n"
    "  * 天空元素（月亮、星星、云朵、飞鸟）必须放上方 y_center∈[36..68]；\n"
    "  * 主角主体放中段 y_center∈[95..122]；\n"
    "  * 地面元素（草丛、山坡、水波、树根）必须放下方 y_center∈[150..172]！\n"
    "- 【剪纸美学铁律 · 严禁切碎人脸/动物脸】：动物或人物剪影务必用**干净、饱满、一眼可认的实心剪影外轮廓**（推荐侧影或四分之三姿态，靠耳朵、鼻吻、肚腩、尾巴、四肢轮廓来辨认），**严禁在动物/人物头部内部用 op:\"subtract\" 挖眼睛、鼻子、内耳等孤立小洞**（否则补桥会把整张脸切成栅栏！）。只有大环状物（如车轮、花环）才用 op:\"subtract\"。\n"
    "- 【克制三层构图】：当用户只给单一主体（如“画个熊大”）时，不乱加无关建筑或文字；正面 face=2 放放大主角（size_mm 38–40），左右两面 face=1/3 与背面 sheet=\"both\" 只配 1–2 种同语境极简陪衬（如松树、底部缓坡草线、顶部细月星点），让六面疏朗呼应。\n"
    "- 任何具象主体务必使用 type=\"svg_motif\"（viewbox=[0,0,100,100]），用多段平滑贝塞尔路径（支持 M/L/H/V/Q/T/C/S/A/Z）、circle、ellipse、line(stroke_width) 画出精致剪影；只需指定 face(1=左面, 2=正面, 3=右面)、y_center、size_mm(正面最大40, 侧面最大30)，且 sheet 务必设为 \"both\"（确保灯罩六面全周都有均衡优美的透光图案，绝不留空白背面）。\n"
    "  示例：\n"
    "  {\"id\":\"pelican_bike\",\"label\":\"骑车鹈鹕\",\"type\":\"svg_motif\",\"role\":\"hero\",\"sheet\":\"A\",\"face\":2,\"y_center\":105,\"size_mm\":38,\"parts\":[{\"type\":\"path\",\"d\":\"M 28 45 C 32 22 52 18 62 32 C 74 34 86 38 92 44 C 82 52 68 50 58 46 C 56 60 40 66 28 58 Z\"},{\"type\":\"circle\",\"cx\":26,\"cy\":78,\"r\":14},{\"type\":\"circle\",\"cx\":26,\"cy\":78,\"r\":7,\"op\":\"subtract\"},{\"type\":\"circle\",\"cx\":74,\"cy\":78,\"r\":14},{\"type\":\"circle\",\"cx\":74,\"cy\":78,\"r\":7,\"op\":\"subtract\"},{\"type\":\"line\",\"x1\":26,\"y1\":78,\"x2\":50,\"y2\":62,\"stroke_width\":5},{\"type\":\"line\",\"x1\":50,\"y1\":62,\"x2\":74,\"y2\":78,\"stroke_width\":5}]}\n"
    "- 背景连绵远山/水波/草地可用 wave_ridge（coord_space=\"panorama\", clip_to_safe_faces=true, base_y∈[155..170]）；弯月/拱形也可用 arc_band；文字可用 stencil_text(font_height_mm>=20)。\n"
    "执行规则（思考请简明扼要、控制在 2–3 步工具调用内完成，避免超时）：\n"
    "1) 初次构图（current_elements 为空）时：一次 compose_vector_design 构图完成（务必填 2–6 字雅致中文 title，如「骑车鹈鹕」「猫卧银杏」「暖阳农舍」），每个主体用 svg_motif 画精致剪影（至少 3–6 个 parts 刻画轮廓细节，严禁敷衍成简单三角形或 V 字）；然后调用 audit_vector_design 审计。\n"
    "2) 只要 audit_vector_design 返回 full_ready=true（0 孤岛、折线距 ≥4 mm、边距 ≥14 mm），立即停止调用工具并简短汇报完成！严禁为了非阻断的 warning（如纸筋提示）反复缩放或死循环！\n"
    "3) 若有孤岛（island_count>0），按用户语义从 candidate_bridges 选最不遮挡主体的合法桥位调用 add_bridge，再复检一次；若压折线/越界，用 move_element 或 scale_element 调整后复检。\n"
    "4) 修改已有灯罩（current_elements 非空）时：你已收到 current_elements 完整 JSON，优先用 add_element / remove_element / move_element / scale_element 精准修改用户提到的部分，保留其他满意图元不动。\n"
    "5) 严禁删除受保护主体/文字，严禁使用低于纸材下限的桥宽（硬红线不可豁免）。"
)

VECTOR_TOOL_DEFINITIONS = {
    "compose_vector_design": (
        "按通用矢量 DSL 创建或更新六棱纸灯元素列表（支持 svg_path/polygon/circle/ellipse/rect/polyline_smooth/arc_band/wave_ridge/stencil_text）。初次构图务必填 title（2-6字中文短名）。",
        {
            "elements": {"type": "array", "description": "矢量图元对象数组，每个图元含 id, label(中文短名), type, role(hero|text|background), sheet(A|B|both) 及几何参数"},
            "title": {"type": "string", "description": "2-6字雅致中文作品名，例如「暖阳农舍」「月星夜灯」"},
            "paper_grade": {"type": "string", "enum": ["120g", "180g", "250g"]},
            "height": {"type": "number"},
            "width": {"type": "number"},
        },
        ["elements"],
    ),
    "add_element": (
        "在现有构图上新增一个矢量图元（保留其余所有图元不动）。",
        {
            "element": {"type": "object", "description": "单个矢量图元对象，含 id, label, type, role, sheet 及几何参数"},
            "reason": {"type": "string"},
        },
        ["element", "reason"],
    ),
    "remove_element": (
        "从现有构图移除一个指定 id 的非受保护图元（保留其余图元不动）。",
        {
            "element_id": {"type": "string"},
            "reason": {"type": "string"},
        },
        ["element_id", "reason"],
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
    def __init__(self, worker, task: dict, elements: list[dict], max_calls: int = 12, progress_id: str | None = None):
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
        self.progress_id = progress_id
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
            "warnings": [w["title"] for w in a["warnings"] if w.get("type") == "danger"],
            "islands": res["dfm_overlay"]["islands"],
            "crease_hits_count": len(res["dfm_overlay"]["crease_hits"]),
            "next": "full_ready 已为 true，所有硬约束均已通过，请直接结束并简短回复用户，无需再调用工具。" if a["full_ready"] else "请针对孤岛或阻断告警进行语义修补后复检。",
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
                raw_title = str(args.get("title") or "").strip()
                if raw_title and len(raw_title) <= 24:
                    self.task["title"] = raw_title
                self.elements = deepcopy(args["elements"])
                # Ensure the back shell (Sheet B) is never left dark/blank in user-facing AI lamps
                has_b = any(isinstance(e, dict) and (e.get("sheet") in {"B", "both"} or e.get("coord_space") == "panorama") for e in self.elements)
                if not has_b:
                    for e in self.elements:
                        if isinstance(e, dict) and e.get("op") != "bridge" and e.get("sheet") == "A":
                            e["sheet"] = "both"
                self.generated = True
                self.inspected_hash = None
                res = self._evaluate()
                self._trace(name, f"生成 {len(self.elements)} 个矢量图元（纸材 {self.task['params']['paper_grade']}）。")
                update_progress(
                    self.progress_id,
                    "composed",
                    f"初稿已画出（{len(self.elements)} 块图案），正在检查会不会剪断…",
                    step=2,
                    detail="检查孤岛、折线安全距与胶舌边界",
                    preview_svg=res.get("preview_svg"),
                )
                return self._compact_audit(res)

            if name == "add_element":
                el = deepcopy(args["element"])
                if not isinstance(el, dict) or not el.get("id") or not el.get("type"):
                    raise ValueError("新增图元必须包含 id 与 type。")
                self.elements = [e for e in self.elements if e.get("id") != el["id"]]
                self.elements.append(el)
                self.generated = True
                self.inspected_hash = None
                reason = str(args.get("reason", ""))[:300]
                self._trace(name, f"新增图元「{el.get('label') or el['id']}」：{reason}")
                update_progress(self.progress_id, "repairing", f"已新增「{el.get('label') or el['id']}」，正在复检…", step=3, detail=reason[:80])
                return {"ok": True, "added": el["id"], "next": "请调用 audit_vector_design 独立复检。"}

            if name == "remove_element":
                eid = str(args["element_id"])
                before = len(self.elements)
                self.elements = [e for e in self.elements if e.get("id") != eid]
                if len(self.elements) == before:
                    raise ValueError(f"未找到图元 {eid}")
                self.inspected_hash = None
                reason = str(args.get("reason", ""))[:300]
                self._trace(name, f"移除图元 {eid}：{reason}")
                update_progress(self.progress_id, "repairing", f"已移除「{eid}」，正在复检…", step=3, detail=reason[:80])
                return {"ok": True, "removed": eid, "next": "请调用 audit_vector_design 独立复检。"}

            if name == "audit_vector_design":
                if not self.generated:
                    raise ValueError("请先提供或生成矢量图元。")
                res = self._evaluate()
                self.inspected_hash = res["snapshot_sha256"]
                self._trace(
                    name,
                    f"5维 DFM 审计：{res['analysis']['island_count']} 孤岛、折线距 {res['analysis']['min_crease_clearance_mm']} mm、镂空率 {res['analysis']['cut_ratio']*100:.1f}%。",
                )
                if res["analysis"]["full_ready"]:
                    update_progress(
                        self.progress_id,
                        "vision",
                        "裁切检查通过，正在复核画面效果并准备 3D 模型…",
                        step=4,
                        detail="0 孤岛，折线与边界安全",
                        preview_svg=res.get("preview_svg"),
                    )
                else:
                    isl = res["analysis"]["island_count"]
                    warns = len(res["analysis"]["warnings"])
                    update_progress(
                        self.progress_id,
                        "repairing",
                        f"发现 {warns} 处需要修补（{isl} 处孤岛），AI 正在自动调整…",
                        step=3,
                        detail="自动微调位置或添加连接桥后重新复检",
                        preview_svg=res.get("preview_svg"),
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
                update_progress(self.progress_id, "repairing", f"正在添加连接桥（{bw} mm）并准备复检…", step=3, detail=reason[:80])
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
                update_progress(self.progress_id, "repairing", f"正在调整「{eid}」的位置避开折线…", step=3, detail=reason[:80])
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


def _expand_design_brief(settings, host: str, user_request: str) -> str:
    """Thinking-enabled IntentPlanner: expands any short user prompt into a concrete spatial paper-cut blueprint."""
    if not settings.configured or settings.fixture or not user_request.strip():
        return ""
    planner_prompt = (
        "你是资深东方纸艺灯罩构图导演。请将用户的简短想法扩写成一份【可直接照画的六棱纸灯空间构图单】（150–240 字），让后续矢量绘图师一次画出比例规整、对称优美、一眼可认的成品：\n"
        "必须逐项写清具体参数与形态：\n"
        "1) 作品短名（2–6 字雅致中文名）；\n"
        "2) 正面主角（固定写明 face=2, y=105..112, size_mm=38..40）：明确生动且规整的姿态（如站立挥手、回眸蹲坐、展翅飞翔），详细描述头耳/四肢/身体/尾巴或植物叶瓣的对称比例与平滑衔接，强调干净实心剪影（不要在动物脸部内部挖小孔）；\n"
        "3) 左面高空陪衬（face=1, y=48..62, size_mm=22..26）：饱满光滑、大小协调的同语境天空元素（如大弯月配两颗四角星芒、疏云或飞鸟）；\n"
        "4) 右面中下部陪衬（face=3, y=126..140, size_mm=26..30）：左右对称、形态完整不截断的同语境自然陪衬（如两棵三层尖顶的规整松树且树干完整落地、修竹或荷叶），不乱加无关建筑或文字；\n"
        "5) 底部托底（base_y=164..168）：指定用一条连绵柔和的 panorama wave_ridge（山坡草线 / 水波纹，clip_to_safe_faces=true）贯通托底，保持折线脊完整。\n"
        "直接输出构图单正文，不要寒暄。"
    )
    body: dict[str, Any] = {
        "model": settings.model,
        "messages": [
            {"role": "system", "content": planner_prompt},
            {"role": "user", "content": user_request.strip()},
        ],
        "temperature": 0.4,
        "max_tokens": 1800,
    }
    if host == "api.xiaomimimo.com":
        body["thinking"] = {"type": "disabled"}
    elif "qwen" in settings.model.lower():
        body["chat_template_kwargs"] = {"enable_thinking": False}
    headers = {"Content-Type": "application/json"}
    if settings.api_key:
        headers["Authorization"] = f"Bearer {settings.api_key}"
    url = settings.api_base.rstrip("/") + "/chat/completions"
    try:
        req = urllib.request.Request(url, data=json.dumps(body).encode("utf-8"), headers=headers, method="POST")
        with urllib.request.urlopen(req, timeout=25) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        text = (((data.get("choices") or [{}])[0].get("message") or {}).get("content") or "").strip()
        return text[:900]
    except Exception:
        return ""


async def invoke_vector_workflow(settings, session: VectorToolSession, max_iterations: int = 8):
    """Run 3-stage openJiuwen Workflow (ScopeLock+IntentPlanner -> ReActAgent+ConstraintRail -> IndependentAudit)."""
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
            q_str = inputs["query_json"]
            if not session.elements and not settings.fixture:
                update_progress(session.progress_id, "thinking", "正在扩写构图企划，明确主体姿态与六面布局…", step=1)
                brief = await asyncio.to_thread(_expand_design_brief, settings, host, session.task["request"])
                if brief:
                    session.task["design_brief"] = brief
                    session._trace("intent_planner", f"构图企划：{brief[:90]}…")
                    try:
                        q_obj = json.loads(q_str)
                        q_obj["design_brief"] = brief
                        q_str = json.dumps(q_obj, ensure_ascii=False)
                    except Exception:
                        pass
                    brief_clean = " ".join(brief.replace("**", "").split())[:90]
                    update_progress(session.progress_id, "thinking", "构图方案已定，正在深度绘制精细矢量剪影…", step=2, detail=brief_clean)
            return {"query_json": q_str}

    class DesignReActComponent(WorkflowComponent):
        async def invoke(self, inputs, runtime, context):
            stages_executed.append("react_design")
            update_progress(session.progress_id, "drawing", "正在深度思考并绘制精细矢量剪影…", step=2)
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
            # Let Qwen / DeepSeek use native chain-of-thought thinking for spatial SVG planning!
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
                    temperature=0.3,
                    max_tokens=6144,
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
            "current_elements": session.elements[:30],
        },
        ensure_ascii=False,
    )

    flow_id = f"wenzao_vec_flow_{uuid.uuid4().hex[:12]}"
    os.environ["WORKFLOW_EXECUTE_TIMEOUT"] = "230"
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

    @staticmethod
    def _check_owner(task: dict, client_id: str | None) -> None:
        owner = task.get("client_id")
        if client_id and owner and owner != client_id:
            raise KeyError(task["id"])

    def create_preset(self, payload: dict, client_id: str | None = None) -> dict:
        """Create a ready-to-edit vector task deterministically (0 LLM wait) from preset elements."""
        elements = deepcopy(payload.get("elements") or [])
        if not elements:
            raise ValueError("示例图元不能为空。")
        protected_ids = list(
            payload.get("protected_element_ids")
            or [e["id"] for e in elements if isinstance(e, dict) and e.get("role") in {"hero", "text"} and e.get("id")]
        )
        shape = str(payload.get("shape") or "hexagon").strip()[:32] or "hexagon"
        height = float(payload.get("height", 200))
        width = float(payload.get("width", 100))
        if shape != "hexagon":
            height = min(220.0, max(140.0, height))
            width = min(110.0, max(80.0, width))
        paper_grade = str(payload.get("paper_grade", "180g"))
        if paper_grade not in PAPER_MIN_BRIDGE:
            paper_grade = "180g"
        task = {
            "id": uuid.uuid4().hex,
            "product_type": "hexagon_vector",
            "client_id": client_id or "",
            "title": str(payload.get("title") or payload.get("request") or "精选示例")[:40].strip(),
            "request": str(payload.get("request") or "精选示例").strip(),
            "status": "unresolved",
            "mode": "openjiuwen",
            "version": 1,
            "params": {
                "shape": shape,
                "height": height,
                "width": width,
                "paper_grade": paper_grade,
                "lockStructure": bool(payload.get("lock_structure", True)),
            },
            "trace": [{"step": 1, "tool": "preset_load", "summary": "加载精选示例并完成几何复检。"}],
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
                "workflow_stages": ["preset_deterministic_audit"],
                "rail": {"rail": "WenzaoConstraintRail", "events_count": 0, "tool_calls_observed": 0, "tool_calls_allowed": 0, "blocked_count": 0, "blocked_tools": []},
            },
        }
        self._apply_eval(task, elements, f"打开示例：{task['title']}", "preset_create")
        self.store.save(task)
        return self._public(task)

    def create(self, payload: dict, client_id: str | None = None) -> dict:
        if not self.settings.configured:
            raise AgentUnavailable(self.settings.problem())
        elements = deepcopy(payload.get("elements") or [])
        protected_ids = list(
            payload.get("protected_element_ids")
            or [e["id"] for e in elements if isinstance(e, dict) and e.get("role") in {"hero", "text"} and e.get("id")]
        )
        shape = str(payload.get("shape") or "hexagon").strip()[:32] or "hexagon"
        height = float(payload.get("height", 200))
        width = float(payload.get("width", 100))
        if shape != "hexagon":
            height = min(220.0, max(140.0, height))
            width = min(110.0, max(80.0, width))
        paper_grade = str(payload.get("paper_grade", "180g"))
        if paper_grade not in PAPER_MIN_BRIDGE:
            paper_grade = "180g"
        progress_id = payload.get("progress_id")
        update_progress(progress_id, "thinking", "正在理解你的想法，构思纸灯图案…", step=1, detail=str(payload["request"])[:50])
        task = {
            "id": uuid.uuid4().hex,
            "product_type": "hexagon_vector",
            "client_id": client_id or "",
            "title": str(payload.get("title") or "我的纸灯")[:40].strip(),
            "request": str(payload["request"]).strip(),
            "status": "unresolved",
            "mode": "openjiuwen",
            "version": 1,
            "params": {
                "shape": shape,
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
        session = VectorToolSession(self.worker, task, elements, max_calls=self.max_tool_calls, progress_id=progress_id)
        started = time.monotonic()
        ai_ok = True
        try:
            wf_res = asyncio.run(invoke_vector_workflow(self.settings, session, max_iterations=self.max_iterations))
            task["agent_summary"] = str(wf_res.get("output", ""))[:1500]
            task["agent"]["workflow_stages"] = wf_res.get("workflow_stages", [])
            task["agent"]["rail"] = wf_res.get("rail", task["agent"]["rail"])
            task["agent"]["verified_live_model"] = not self.settings.fixture and session.calls > 0
        except Exception:
            if session.generated and session.elements:
                # Already drew a design before hitting timeout — finalize and audit it instead of discarding!
                session.finalize()
                ai_ok = True
                session._trace("timeout_recovered", "思考耗时较长，已自动保存并审计当前已完成构图。")
            else:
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
            update_progress(progress_id, "vision", "正在做视觉复核与 3D 亮灯准备…", step=4, preview_svg=task.get("preview_svg"))
            task["vision_review"] = run_vision_review(task)
            task["_history"].append(self._version_entry(task, "ai_create", f"初版生成：{task['request'][:40]}"))
        task["updated_at"] = now()
        # Do NOT pollute "我的作品" with an empty card when first draft failed with no visual output
        if ai_ok or task.get("snapshot_sha256"):
            self.store.save(task)
        update_progress(progress_id, "done" if ai_ok else "error", "已完成！正在亮灯…" if ai_ok else "初稿未完成，描述已保留", step=4, preview_svg=task.get("preview_svg"), task_id=task["id"] if ai_ok else None)
        return self._public(task)

    def revise(self, task_id: str, payload: dict, client_id: str | None = None) -> dict:
        """Iterate on an EXISTING task (vN -> vN+1) without losing vN if AI fails."""
        if not self.settings.configured:
            raise AgentUnavailable(self.settings.problem())
        with self.store.lock:
            saved_task = self.store.load(task_id)
            self._check_owner(saved_task, client_id)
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
            progress_id = payload.get("progress_id")
            update_progress(progress_id, "thinking", f"正在按你的要求修改（v{prev_version} → v{prev_version + 1}）…", step=1, detail=instr[:50])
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
                progress_id=progress_id,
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
                    update_progress(progress_id, "vision", "正在做视觉复核与 3D 亮灯准备…", step=4, preview_svg=working.get("preview_svg"))
                    working["vision_review"] = run_vision_review(working)
                working.setdefault("_history", []).append(self._version_entry(working, "ai_revise", f"局部改稿：{instr[:40]}"))
                working["updated_at"] = now()
                self.store.save(working)
                update_progress(progress_id, "done", f"已更新到 v{working['version']}！", step=4, preview_svg=working.get("preview_svg"), task_id=working["id"])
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
                update_progress(progress_id, "error", f"修改超时，已安全保留 v{prev_version}", step=4)
                return self._public(saved_task)

    def manual_edit(self, task_id: str, payload: dict, client_id: str | None = None) -> dict:
        """Pure deterministic 2D edit (0 LLM latency): move/scale/delete/bridge_width/paper_grade."""
        with self.store.lock:
            task = self.store.load(task_id)
            self._check_owner(task, client_id)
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

    def rollback(self, task_id: str, target_version: int, client_id: str | None = None) -> dict:
        """Roll back to any historical version, re-audit deterministically, and record new version."""
        with self.store.lock:
            task = self.store.load(task_id)
            self._check_owner(task, client_id)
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

    def get_task(self, task_id: str, client_id: str | None = None) -> dict:
        task = self.store.load(task_id)
        self._check_owner(task, client_id)
        params = task.get("params") or {}
        shape = str(params.get("shape") or "hexagon")
        elements = task.get("elements") or []
        need_fix_non_hex_a4 = (
            shape != "hexagon"
            and elements
            and (
                float(params.get("width", 100)) > 110
                or float(params.get("width", 100)) < 80
                or float(params.get("height", 200)) > 220
                or float(params.get("height", 200)) < 140
            )
        )
        need_refresh_svg = bool(elements) and "wz-el-group" not in str(task.get("preview_svg") or "")
        if need_fix_non_hex_a4 or need_refresh_svg:
            with self.store.lock:
                task = self.store.load(task_id)
                if need_fix_non_hex_a4:
                    params = task["params"]
                    params["height"] = min(220.0, max(140.0, float(params.get("height", 200))))
                    params["width"] = min(110.0, max(80.0, float(params.get("width", 100))))
                    task["_anchor"] = {"structure": "hexagon", "height": params["height"], "width": params["width"]}
                fresh = self.worker.evaluate_vector({
                    "height": task["params"]["height"],
                    "width": task["params"]["width"],
                    "paper_grade": task["params"].get("paper_grade", "180g"),
                    "lockStructure": task["params"].get("lockStructure", True),
                    "anchor": task.get("_anchor"),
                    "protected_element_ids": task.get("_protected_ids", []),
                    "elements": task["elements"],
                })
                task["preview_svg"] = fresh.get("preview_svg", task.get("preview_svg", ""))
                if need_fix_non_hex_a4:
                    task["_result"] = fresh
                    task["analysis"] = fresh["analysis"]
                    task["dfm_overlay"] = fresh["dfm_overlay"]
                    task["sheets"] = fresh["sheets"]
                    task["snapshot_sha256"] = fresh["snapshot_sha256"]
                    task["status"] = "ready" if fresh["analysis"]["full_ready"] else "unresolved"
                self.store.save(task)
        return self._public(task)

    def list_tasks(self, limit: int = 20, client_id: str | None = None) -> list[dict]:
        rows = self.store.list_by_product("hexagon_vector", limit=limit, client_id=client_id)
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
                "preview_svg": t.get("preview_svg", ""),
            }
            for t in rows
        ]

    def delete_task(self, task_id: str, client_id: str | None = None) -> None:
        task = self.store.load(task_id)
        self._check_owner(task, client_id)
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
        if "data-sheet-kind=\"extra\"" not in str(res.get("full_print_html") or "") and task.get("elements"):
            fresh = self.worker.evaluate_vector({
                "height": task["params"]["height"],
                "width": task["params"]["width"],
                "paper_grade": task["params"]["paper_grade"],
                "lockStructure": task["params"].get("lockStructure", True),
                "anchor": task.get("_anchor"),
                "protected_element_ids": task.get("_protected_ids", []),
                "elements": task["elements"],
            })
            if fresh.get("snapshot_sha256") == actual_sha and fresh.get("full_print_html"):
                res = fresh
        return task, res
