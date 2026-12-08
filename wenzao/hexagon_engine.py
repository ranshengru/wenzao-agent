"""Deterministic local rules engine for hexagonal paper lamps (v1.0 DEMO)."""
from __future__ import annotations

from copy import deepcopy
import re
import uuid

from .engine import now, public_task

HEX_DEFAULTS = {
    "form": "bamboo",
    "density": "balanced",
    "height": 200.0,
    "width": 100.0,
    "motifScale": 1.0,
    "variation": 0,
    "bridgeWidth": 2.6,
    "creaseClearance": 4.0,
    "lockStructure": True,
}

HEX_FORMS = [
    {"id": "bamboo", "name": "月下竹影", "en": "MOONLIT BAMBOO"},
    {"id": "meadow", "name": "风吹麦浪", "en": "MEADOW LIGHT"},
    {"id": "fern", "name": "林间蕨影", "en": "FERN SHADOW"},
    {"id": "window", "name": "月轮花窗", "en": "MOON WINDOW"},
    {"id": "cloud", "name": "流云小窗", "en": "CLOUD WINDOWS"},
    {"id": "mountain", "name": "山月之间", "en": "MOUNTAIN MOON"},
]

HEX_DENSITIES = [
    {"id": "sparse", "name": "疏朗"},
    {"id": "balanced", "name": "自然"},
    {"id": "lush", "name": "繁茂"},
]

HEX_LIMITATIONS = [
    "当前为本地规则基线，未调用大模型或 openJiuwen Agent。",
    "六棱纸灯支持高 140–220 mm、对角宽 80–110 mm，默认 F1/F2 折线避让 ≥4 mm、J1/J2 胶舌 10 mm。",
    "完整版导出 5 页 A4（2 页外壳 + 2 页内衬 + 1 页桌面定位图），试折版导出 2 页无镂空外壳。",
    "数字几何复检通过不替代不同纸张克重与粘接工艺的实物测试；已附月下竹影六棱灯实拍参考。",
]

HEX_FORM_WORDS = [
    ("bamboo", r"竹影|竹叶|竹子|青竹|bamboo"),
    ("meadow", r"麦浪|麦穗|稻穗|meadow"),
    ("fern", r"蕨影|蕨叶|蕨类|林间|fern"),
    ("window", r"花窗|月轮|团花|花朵|window"),
    ("cloud", r"流云|云纹|云朵|cloud"),
    ("mountain", r"山月|山水|山峦|山纹|mountain"),
]


def _form_mentions(text: str):
    positive, negative = [], []
    for form_id, words in HEX_FORM_WORDS:
        for match in re.finditer(words, text, re.I):
            prefix = text[max(0, match.start() - 8):match.start()]
            target = negative if re.search(r"(?:不要|不选|不用|避开|别用|不想要)\s*$", prefix) else positive
            target.append((match.start(), form_id))
    return sorted(positive), sorted(negative)


def _correction_requested(text: str) -> bool:
    return bool(re.search(r"改为|改成|换成|换为|调整为|调整到|改到", text))


def parse_hexagon_request(text: str) -> dict:
    result: dict = {}
    positive, negative = _form_mentions(text)
    if positive:
        result["form"] = positive[-1][1] if _correction_requested(text) else positive[0][1]
    elif negative:
        excluded = {f for _, f in negative}
        remaining = [item["id"] for item in HEX_FORMS if item["id"] not in excluded]
        if remaining:
            result["form"] = remaining[0]

    if re.search(r"疏朗|稀疏|简单|少一些|简约|清爽", text):
        result["density"] = "sparse"
    elif re.search(r"繁茂|密集|丰富|复杂|满一点", text):
        result["density"] = "lush"
    elif re.search(r"自然|适中|均衡", text):
        result["density"] = "balanced"

    h_match = re.search(
        r"(?:高度|灯高|高为|高)\s*(?:改成|改为|改到|调整为|调整到|调为|调到|调成|降到|升到|设为|为|到)?\s*(\d+(?:\.\d+)?)\s*(厘米|cm|毫米|mm)",
        text,
        re.I,
    )
    if h_match:
        val = float(h_match.group(1))
        if h_match.group(2).lower() in {"厘米", "cm"}:
            val *= 10.0
        result["height"] = round(val, 2)

    w_match = re.search(
        r"(?:对角宽|宽度|灯宽|宽为|(?<![桥连])宽)\s*(?:改成|改为|改到|调整为|调整到|调为|调到|调成|降到|升到|设为|为|到)?\s*(\d+(?:\.\d+)?)\s*(厘米|cm|毫米|mm)",
        text,
        re.I,
    )
    if w_match:
        val = float(w_match.group(1))
        if w_match.group(2).lower() in {"厘米", "cm"}:
            val *= 10.0
        result["width"] = round(val, 2)

    bridges = list(re.finditer(r"(?:桥宽|连接桥宽度|连接宽度|连接处|连接桥).{0,5}?(\d+(?:\.\d+)?)\s*(?:毫米|mm)", text, re.I))
    if bridges:
        result["bridgeWidth"] = float(bridges[-1 if _correction_requested(text) else 0].group(1))
    elif re.search(r"粗一点|粗一些|加粗|连接处粗|结实一点", text):
        result["bridgeWidth"] = 3.2

    scale_match = re.search(r"(?:缩小到|放大到|尺度|缩放|图案大小).{0,3}?(\d+(?:\.\d+)?)\s*[%％]", text)
    if scale_match:
        result["motifScale"] = round(float(scale_match.group(1)) / 100.0, 3)

    if re.search(r"(?:锁定|保持|固定).{0,8}(?:结构|尺寸|折线|灯身)", text):
        result["lockStructure"] = True
    elif re.search(r"取消.{0,4}(?:结构|尺寸)锁定|允许.{0,5}(?:调整|修改).{0,4}(?:结构|尺寸|高度|宽度)", text):
        result["lockStructure"] = False

    return result


def explicit_hexagon_params(payload: dict) -> dict:
    result = parse_hexagon_request(payload.get("request", "") or "")
    mapping = [
        ("form", "form"),
        ("density", "density"),
        ("height", "height"),
        ("width", "width"),
        ("motif_scale", "motifScale"),
        ("variation", "variation"),
        ("bridge_width", "bridgeWidth"),
        ("crease_clearance", "creaseClearance"),
        ("lock_structure", "lockStructure"),
    ]
    for public_key, internal_key in mapping:
        if payload.get(public_key) is not None:
            result[internal_key] = payload[public_key]
    return result


def hexagon_scope_issue(
    text: str,
    *,
    explicit_form: str | None = None,
    height: float | None = None,
    width: float | None = None,
) -> str | None:
    positive, negative = _form_mentions(text)
    if explicit_form is None and len({f for _, f in positive}) > 1 and not _correction_requested(text):
        return "单次六棱纸灯任务仅使用一种纹样。请在六种纹样（竹影/麦浪/蕨影/花窗/流云/山月）中确认一种。"
    if explicit_form is None and len({f for _, f in negative}) >= len(HEX_FORMS) and not positive:
        return "六种内置纹样均被排除，请确认目标纹样后重新描述任务。"
    if explicit_form is None and re.search(r"鲸|水母|狐狸|任意模型|上传照片|图片生成|照片生成|一键建模", text):
        return "当前 Agent 首轮聚焦六棱纸灯（6 种参数纹样）与经典四面外壳，暂不支持任意三维模型或照片转纸样。"
    if height is not None and (height < 140 or height > 220):
        return f"要求高度 {height:g} mm 超出六棱纸灯 A4 安全范围（140–220 mm），请调整高度或接受标准规格。"
    if width is not None and (width < 80 or width > 110):
        return f"要求对角宽 {width:g} mm 超出六棱纸灯 A4 安全范围（80–110 mm），请调整宽度或接受标准规格。"
    return None


class HexagonRulesEngine:
    def __init__(self, worker, store):
        self.worker = worker
        self.store = store

    def _trace(self, task, tool, summary, **extra):
        task["trace"].append({"step": len(task["trace"]) + 1, "tool": tool, "summary": summary, **extra})

    def _accept(self, task, result):
        task["params"] = result["params"]
        task["preview_svg"] = result["preview_svg"]
        task["analysis"] = result["analysis"]
        task["_result"] = result

    def _solve(self, task, params, *, issue=None):
        task["choices"] = []
        if issue:
            safe_params = {**HEX_DEFAULTS, **{k: v for k, v in params.items() if k not in {"height", "width"}}}
            if 140 <= params.get("height", 200) <= 220:
                safe_params["height"] = params["height"]
            if 80 <= params.get("width", 100) <= 110:
                safe_params["width"] = params["width"]
            base = self.worker.evaluate_hexagon(safe_params, repair=True, anchor=task.get("_anchor"))
            if task.get("_anchor") is None:
                task["_anchor"] = base["structure_anchor"]
            self._accept(task, base)
            self._trace(task, "validate_constraints", f"需求超出支持范围：{issue}")
            task["status"] = "needs_confirmation"
            task["message"] = issue
            return

        # Step 1: initial candidate (for window, inspect unrepaired first to demonstrate real island repair)
        start_repaired = params["form"] != "window"
        base = self.worker.evaluate_hexagon(
            params,
            repair=start_repaired,
            anchor=task.get("_anchor"),
            task_version=task["version"],
        )
        if task.get("_anchor") is None:
            task["_anchor"] = base["structure_anchor"]
        self._trace(task, "generate_hexagon_lamp", f"生成六棱纸灯候选（纹样：{params['form']}，高 {params['height']:g}×宽 {params['width']:g} mm）。")

        if params["lockStructure"] and not base["analysis"]["structure_unchanged"]:
            anchor = task["_anchor"]
            target_changes = {}
            if abs(float(params["height"]) - float(anchor["height"])) > 1e-6:
                target_changes["height"] = params["height"]
            if abs(float(params["width"]) - float(anchor["width"])) > 1e-6:
                target_changes["width"] = params["width"]
            token = uuid.uuid4().hex[:16]
            task["_pending_confirmation"] = {
                "token": token,
                "task_id": task["id"],
                "baseline_version": task["version"],
                "target_changes": target_changes,
                "consumed": False,
            }
            if task["_history"]:
                self._accept(task, task["_history"][-1]["result"])
            else:
                self._accept(task, base)
            self._trace(task, "inspect_hexagon_lamp", "候选改变了已锁定的六棱灯身尺寸（F1/F2 折线与 J1/J2 胶舌锚点），未采用。")
            change_desc = "、".join(
                f"{'高度' if k == 'height' else '对角宽'} {anchor[k]:g}→{v:g} mm"
                for k, v in target_changes.items()
            )
            task["status"] = "needs_confirmation"
            task["message"] = f"本次调整涉及已锁定的灯身结构（{change_desc}）。已保留上一版；确认仅批准本次指定改动，其余锁继续生效。"
            task["choices"] = [{
                "id": "unlock_structure",
                "label": f"确认仅应用本次结构改动（{change_desc}）并重新检查",
                "confirmation_token": token,
                "baseline_version": task["version"],
                "target_changes": target_changes,
            }]
            return

        task.pop("_pending_confirmation", None)
        self._accept(task, base)
        self._trace(
            task,
            "inspect_hexagon_lamp",
            f"独立复检：{base['analysis']['island_count']} 处孤岛、最小折线安全距离 {base['analysis']['min_crease_clearance_mm']} mm、{base['analysis']['warning_count']} 项提示。",
        )

        current = base
        if not current["analysis"]["geometry_clear"] and params["form"] == "window":
            repaired = self.worker.evaluate_hexagon(params, repair=True, anchor=task["_anchor"])
            self._trace(task, "repair_hexagon_lamp", f"为花窗添加 {repaired['analysis']['bridge_count']} 处安全连接桥（宽 {params['bridgeWidth']:g} mm）。")
            self._trace(
                task,
                "inspect_hexagon_lamp",
                f"修补后复检：{repaired['analysis']['island_count']} 处孤岛、{repaired['analysis']['warning_count']} 项提示。",
            )
            current = repaired
            self._accept(task, current)

            codes = {w["code"] for w in current["analysis"]["warnings"]}
            if "bridge_too_narrow" in codes and "bridgeWidth" not in set(task["_locked"]):
                params = {**params, "bridgeWidth": 2.6}
                widened = self.worker.evaluate_hexagon(params, repair=True, anchor=task["_anchor"])
                self._trace(task, "revise_hexagon_parameters", "检测到连接桥偏窄且未锁定桥宽，自动调整为 2.6 mm 并复检。", changes={"bridgeWidth": 2.6})
                current = widened
                self._accept(task, current)

        if current["analysis"]["geometry_clear"]:
            task["status"] = "passed"
            task["message"] = (
                "六棱纸灯已通过结构、折线避让（≥4 mm）、接缝与 A4 边界独立复检。"
                "建议先打印 2 页无镂空试折版核对 F1/F2 与 J1/J2，再打印 5 页完整版。"
            )
        else:
            task["status"] = "unresolved"
            task["message"] = (
                "当前六棱纸灯候选仍有未解决的几何告警（已保留用户锁定条件，未暗中放宽）。"
                "完整 5 页导出已拦截；可先导出 2 页空白试折版或调整参数后重试。"
            )

    def create(self, payload: dict) -> dict:
        requested = explicit_hexagon_params(payload)
        params = {**HEX_DEFAULTS, **requested}
        task = {
            "id": uuid.uuid4().hex,
            "product_type": "hexagon_lamp",
            "request": payload["request"],
            "status": "unresolved",
            "mode": "rules",
            "version": 1,
            "trace": [],
            "choices": [],
            "created_at": now(),
            "limitations": HEX_LIMITATIONS,
            "_anchor": None,
            "_locked": list(requested),
            "_history": [],
            "_consumed_tokens": [],
        }
        self._trace(task, "parse_request", "使用本地六棱规则基线解析需求；未调用大模型。", recognized=requested)
        issue = hexagon_scope_issue(
            payload["request"],
            explicit_form=payload.get("form"),
            height=params.get("height"),
            width=params.get("width"),
        )
        task["_scope_issue"] = issue
        self._solve(task, params, issue=issue)
        task["updated_at"] = now()
        self.store.save(task)
        return public_task(task)

    def revise(self, task_id: str, payload: dict) -> dict:
        with self.store.lock:
            task = self.store.load(task_id)
            if task["version"] >= 20:
                raise ValueError("单个任务最多保留 20 个版本，请创建新任务。")
            task["_history"].append({
                "version": task["version"],
                "params": deepcopy(task["params"]),
                "status": task["status"],
                "result": deepcopy(task["_result"]),
                "request": task["request"],
            })
            params = dict(task["params"])
            changes = explicit_hexagon_params(payload)
            provided_token = payload.get("confirmation_token")
            pending = task.get("_pending_confirmation")
            consumed_tokens = task.setdefault("_consumed_tokens", [])

            if provided_token:
                if provided_token in consumed_tokens:
                    raise ValueError("该确认令牌已被消费，不能重复使用。")
                if (
                    not pending
                    or pending.get("token") != provided_token
                    or pending.get("task_id") != task_id
                    or pending.get("baseline_version") != task["version"]
                    or pending.get("consumed")
                ):
                    raise ValueError("确认令牌与当前任务或版本不匹配，旧版本确认不能批准新版。")
                approved = dict(pending["target_changes"])
                pending["consumed"] = True
                consumed_tokens.append(provided_token)
                task.pop("_pending_confirmation", None)
                # Apply ONLY approved structure changes, update anchor, keep lockStructure=True!
                params.update(approved)
                changes.update(approved)
                if task.get("_anchor"):
                    for k, v in approved.items():
                        task["_anchor"][k] = v
                params["lockStructure"] = True
            elif payload.get("unlock_structure"):
                if not pending or pending.get("consumed") or pending.get("baseline_version") != task["version"]:
                    raise ValueError("当前版本没有待确认的结构改动，或旧确认已失效。")
                approved = dict(pending["target_changes"])
                pending["consumed"] = True
                consumed_tokens.append(pending["token"])
                task.pop("_pending_confirmation", None)
                params.update(approved)
                changes.update(approved)
                if task.get("_anchor"):
                    for k, v in approved.items():
                        task["_anchor"][k] = v
                params["lockStructure"] = True
            elif params.get("lockStructure") and changes.get("lockStructure") is False:
                changes["lockStructure"] = True  # Requires explicit button confirmation.
            else:
                # Any unrelated revision invalidates prior pending confirmation
                task.pop("_pending_confirmation", None)

            params.update(changes)
            task["_locked"] = sorted(set(task["_locked"]) | set(changes))
            task["version"] += 1
            task["trace"] = []
            task["request"] = payload.get("request") or task["request"]
            self._trace(task, "human_revision", "采用用户明确确认的六棱修改条件。", changes=changes)
            issue = hexagon_scope_issue(
                payload.get("request") or "",
                explicit_form=payload.get("form") or params.get("form"),
                height=params.get("height"),
                width=params.get("width"),
            )
            task["_scope_issue"] = issue
            self._solve(task, params, issue=issue)
            task["updated_at"] = now()
            self.store.save(task)
            return public_task(task)

    def verified_export(self, task_id: str, *, mode: str = "full"):
        with self.store.lock:
            task = self.store.load(task_id)
            if task.get("_scope_issue"):
                raise ValueError("当前任务存在未解决的范围或结构冲突，2 页试折版与 5 页完整版均不可导出。")
            result = self.worker.evaluate_hexagon(
                task["params"],
                repair=task["_result"]["repaired"],
                anchor=task.get("_anchor"),
                task_version=task["version"],
            )
            if result["geometry_sha256"] != task["_result"]["geometry_sha256"]:
                raise ValueError("当前几何与保存版本不一致，请重新检查后导出。")
            if not result["analysis"]["structure_passed"]:
                raise ValueError("结构校验未通过（A4 边界/折线接缝/结构锁），两版纸样均不可导出。")
            if mode == "trial":
                if not result["analysis"]["trial_ready"]:
                    raise ValueError("2 页试折版自身复检未通过，暂不可导出试折版。")
                return task, result
            if task["status"] != "passed" or not result["analysis"]["full_ready"]:
                raise ValueError("当前六棱纸灯尚未通过完整几何检查，不可导出 5 页完整版；可先导出 2 页空白试折版。")
            return task, result
