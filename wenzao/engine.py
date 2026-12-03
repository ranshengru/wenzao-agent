"""Deterministic local workflow; no model calls or claimed LLM decisions."""
from copy import deepcopy
from datetime import datetime, timezone
import re
import uuid

DEFAULTS = {"pattern": "flower", "scale": .94, "detail": 8, "rotation": 0, "bridgeWidth": 2.6, "material": "manual", "protect": False}
PATTERNS = [{"id": "flower", "name": "月轮团花"}, {"id": "cloud", "name": "流云回环"}, {"id": "mountain", "name": "山月之间"}]
LIMITATIONS = ["当前为本地规则模式，未调用大模型或 openJiuwen Agent。", "固定每面 90×140 mm，每张 A4 两面，打印相同纸样两份。", "仅检查已实现的几何条件；纸张强度与实物制作尚未验证。", "桥宽参考值尚未经过纸材标定，不代表实际强度保证。"]
PATTERN_WORDS = [("flower", r"团花|花纹|花朵|flower"), ("cloud", r"流云|云纹|云朵|cloud"), ("mountain", r"山月|山水|山纹|山景|山峦|mountain")]


def pattern_mentions(text):
    positive, negative = [], []
    for pattern, words in PATTERN_WORDS:
        for match in re.finditer(words, text, re.I):
            prefix = text[max(0, match.start()-8):match.start()]
            target = negative if re.search(r"(?:不要|不选|不用|避开|别用|不想要)\s*$", prefix) else positive
            target.append((match.start(), pattern))
    return sorted(positive), sorted(negative)


def correction_requested(text):
    return bool(re.search(r"改为|改成|换成|换为|调整为|调整到|改到", text))


def parse_request(text):
    result = {}
    positive, negative = pattern_mentions(text)
    if positive:
        result["pattern"] = positive[-1][1] if correction_requested(text) else positive[0][1]
    elif negative:
        excluded = {pattern for _, pattern in negative}
        remaining = [item["id"] for item in PATTERNS if item["id"] not in excluded]
        if remaining:
            result["pattern"] = remaining[0]
    if re.search(r"(?:保留|保护|保持).{0,10}(?:中心|中间)|(?:中心|中间).{0,10}(?:不变|原样|不修改)", text):
        result["protect"] = True
    if re.search(r"取消.{0,4}保护|不(?:要)?保护|允许.{0,5}(?:改变|修改).{0,3}(?:中心|中间)", text):
        result["protect"] = False
    bridges = list(re.finditer(r"(?:桥宽|连接桥宽度|连接宽度|连接处|连接桥).{0,5}?(\d+(?:\.\d+)?)\s*(?:毫米|mm)", text, re.I))
    if bridges:
        result["bridgeWidth"] = float(bridges[-1 if correction_requested(text) else 0].group(1))
    elif re.search(r"粗一点|粗一些|加粗|连接处粗|结实一点", text):
        result["bridgeWidth"] = 3.2
    scale = re.search(r"(?:缩小到|放大到|尺度|缩放).{0,3}?(\d+(?:\.\d+)?)\s*[%％]", text)
    if scale:
        result["scale"] = float(scale.group(1)) / 100
    rotation = re.search(r"旋转\s*(-?\d+(?:\.\d+)?)\s*度", text)
    if rotation:
        result["rotation"] = float(rotation.group(1))
    detail = re.search(r"(?:细节|纹样数量)\s*(\d+)", text)
    if detail:
        result["detail"] = int(detail.group(1))
    elif re.search(r"简单|稀疏|少一些细节|少一点细节", text):
        result["detail"] = 6
    return result


def explicit_params(payload):
    result = parse_request(payload.get("request", ""))
    for public, internal in [("pattern", "pattern"), ("protect", "protect"), ("bridge_width", "bridgeWidth")]:
        if payload.get(public) is not None:
            result[internal] = payload[public]
    return result


def scope_issue(text, *, explicit_pattern=None, explicit_bridge=None):
    positive, negative = pattern_mentions(text)
    if explicit_pattern is None and len({pattern for _,pattern in positive}) > 1 and not correction_requested(text):
        return "本版一次使用一种纹样。请在纹样选项中选择团花、流云或山月，再继续。"
    if explicit_pattern is None and len({pattern for _,pattern in negative}) == 3 and not positive:
        return "三种内置纹样都被排除了。请确认可接受的纹样后重新描述任务。"
    if explicit_bridge is None:
        widths = re.findall(r"(?:桥宽|连接桥宽度|连接宽度|连接处|连接桥).{0,5}?(\d+(?:\.\d+)?)\s*(?:毫米|mm)", text, re.I)
        if len(set(widths)) > 1 and not correction_requested(text):
            return "描述中有多个不同桥宽，请在修补桥宽选项中确定一个值。"
    if re.search(r"(?:一|1)张\s*(?:A4|a4)|(?:A4|a4).{0,3}(?:一|1)张", text):
        return "当前固定纸样需要两张 A4。请确认接受两张纸后重新描述任务。"
    if explicit_pattern is None and re.search(r"鲸|水母|狐狸|任意模型|上传照片|图片生成|照片生成|一键建模", text):
        return "本版支持团花、流云、山月三种固定规格纹样。请从这三种纹样中选择。"
    if re.search(r"\d+(?:\.\d+)?\s*(?:厘米|cm|毫米|mm).{0,3}(?:高|宽)|(?:高度|高为|宽度|宽为)\s*\d+", text, re.I):
        return "本版每面固定为 90×140 mm。请确认接受固定规格后重新描述任务。"
    if re.search(r"(?:中心|中间)[^，,。；;\n]{0,12}(?:(?:留出|留白|空白|开孔|窗口|直径|边长)[^\d，,。；;\n]{0,6}\d+(?:\.\d+)?\s*(?:毫米|mm|厘米|cm)|\d+(?:\.\d+)?\s*(?:毫米|mm|厘米|cm)[^，,。；;\n]{0,6}(?:留白|空白|开孔|窗口))", text, re.I):
        return "本版中心保护是保持已有区域不变，尚不支持按指定尺寸新建中心留白。"
    return None


def revision_issue(task, payload):
    text = payload.get("request") or ""
    issue = scope_issue(text or task["request"], explicit_pattern=payload.get("pattern"), explicit_bridge=payload.get("bridge_width"))
    previous = task.get("_scope_issue")
    if issue or not previous:
        return issue
    # A bridge edit cannot silently drop a previously unsupported shape or size.
    if previous.startswith("当前固定纸样需要"):
        return None if re.search(r"(?:两|2)张\s*A4|接受固定规格", text, re.I) else previous
    if previous.startswith("本版每面固定"):
        return None if re.search(r"接受固定规格|90\s*[×xX*]\s*140", text) else previous
    if previous.startswith("本版中心保护"):
        return None if re.search(r"保持.{0,8}中心|保护中心|保留.{0,8}中心|接受固定", text) else previous
    if "纹样" in previous:
        positive, _ = pattern_mentions(text)
        return None if payload.get("pattern") or len({p for _,p in positive}) == 1 else previous
    if "桥宽" in previous:
        return None if payload.get("bridge_width") is not None or "bridgeWidth" in parse_request(text) else previous
    return previous


def now():
    return datetime.now(timezone.utc).isoformat()


def public_task(task):
    return {key: deepcopy(value) for key, value in task.items() if not key.startswith("_")}


class Engine:
    def __init__(self, worker, store):
        self.worker, self.store = worker, store

    def _trace(self, task, tool, summary, **extra):
        task["trace"].append({"step": len(task["trace"]) + 1, "tool": tool, "summary": summary, **extra})

    def _accept(self, task, result):
        task["params"] = result["params"]
        task["preview_svg"] = result["preview_svg"]
        task["analysis"] = result["analysis"]
        task["_result"] = result

    def _solve(self, task, params, *, issue=None):
        task["choices"] = []
        base = self.worker.evaluate(params, anchor=task.get("_anchor"))
        if task.get("_anchor") is None:
            task["_anchor"] = base["geometry"]
        self._trace(task, "generate_design", "根据已确认参数生成候选纸样。")
        if params["protect"] and not base["analysis"]["protected_unchanged"]:
            task["_pending_params"] = params
            self._trace(task, "inspect_design", "参数变化会改变锁定中心区域，候选未采用。")
            task["status"] = "needs_confirmation"
            task["message"] = "这次修改会改变原来锁定的中心区域。已保留上一版，请确认是否允许修改中心。"
            task["choices"] = [{"id": "unlock_protection", "label": "允许修改中心，继续本次调整"}]
            return
        task.pop("_pending_params", None)
        self._accept(task, base)
        self._trace(task, "inspect_design", f"原稿有 {base['analysis']['island_count']} 处未连接纸块、{base['analysis']['warning_count']} 项几何提示。")
        if issue:
            task["status"], task["message"] = "needs_confirmation", issue
            return
        current = base
        for attempt in range(3):
            if current["analysis"]["geometry_clear"]:
                break
            repaired = self.worker.evaluate(params, repair=True, anchor=task["_anchor"])
            self._trace(task, "repair_design", f"第 {attempt+1} 次修补：新增 {repaired['analysis']['bridge_count']} 处连接。")
            self._trace(task, "inspect_design", f"复检剩余 {repaired['analysis']['island_count']} 处未连接纸块、{repaired['analysis']['warning_count']} 项提示。")
            if not params["protect"] or repaired["analysis"]["protected_unchanged"]:
                current = repaired
                self._accept(task, current)
            if current["analysis"]["geometry_clear"] or params["protect"]:
                break
            codes = {w["code"] for w in current["analysis"]["warnings"]}
            candidate = dict(params)
            locked = set(task["_locked"])
            if "width" in codes and "bridgeWidth" not in locked:
                candidate["bridgeWidth"] = 2.6
            elif "frame" in codes and "scale" not in locked and params["scale"] > .7:
                candidate["scale"] = round(max(.7, params["scale"] - .08), 3)
            elif "ratio" in codes and "detail" not in locked and params["detail"] > 6:
                candidate["detail"] = params["detail"] - 1
            else:
                break
            if candidate == params or attempt == 2:
                break
            params = candidate
            self._trace(task, "revise_parameters", "依据检查提示调整未锁定参数。", changes={k:v for k,v in params.items() if current["params"].get(k)!=v})
        if current["analysis"]["geometry_clear"]:
            task["status"] = "passed"
            task["message"] = "纸样已通过当前几何检查，可以下载并试作。请按 100% 打印两份，先量取 100 mm 校准线；纸材强度仍需实物确认。"
        elif params["protect"]:
            task["status"] = "needs_confirmation"
            task["message"] = "保留中心原状后，现有修补仍有未解决项。中心未被修改；你可以允许修改中心后继续，或保留当前草案。"
            task["choices"] = [{"id": "unlock_protection", "label": "允许修改中心并重新检查"}]
        else:
            task["status"] = "unresolved"
            task["message"] = "当前候选仍有几何提示，尚未标记为通过。请调整纹样或桥宽后重试；保留的参数条件没有被自动放宽。"

    def create(self, payload):
        requested = explicit_params(payload)
        params = {**DEFAULTS, **requested}
        task = {"id": uuid.uuid4().hex, "request": payload["request"], "status": "unresolved", "mode": "rules", "version": 1,
                "trace": [], "choices": [], "created_at": now(), "limitations": LIMITATIONS,
                "_anchor": None, "_locked": list(requested), "_history": []}
        self._trace(task, "parse_request", "使用本地词句规则解析需求；未调用大模型。", recognized=requested)
        issue = scope_issue(payload["request"], explicit_pattern=payload.get("pattern"), explicit_bridge=payload.get("bridge_width"))
        task["_scope_issue"] = issue
        self._solve(task, params, issue=issue)
        task["updated_at"] = now()
        self.store.save(task)
        return public_task(task)

    def revise(self, task_id, payload):
        with self.store.lock:
            task = self.store.load(task_id)
            if task["version"] >= 20:
                raise ValueError("单个任务最多保留20个版本，请创建新任务。")
            task["_history"].append({"version": task["version"], "params": task["params"], "status": task["status"], "result": task["_result"], "request": task["request"]})
            params = dict(task["params"])
            changes = explicit_params(payload)
            if payload.get("unlock_protection"):
                params = dict(task.pop("_pending_params", params))
                changes["protect"] = False
            elif params["protect"] and changes.get("protect") is False:
                changes["protect"] = True  # The dedicated human confirmation is required.
            params.update(changes)
            task["_locked"] = sorted(set(task["_locked"]) | set(changes))
            task["version"] += 1
            task["trace"] = []
            issue = revision_issue(task, payload)
            task["request"] = payload.get("request") or task["request"]
            self._trace(task, "human_revision", "采用用户明确确认的修改条件。", changes=changes)
            task["_scope_issue"] = issue
            self._solve(task, params, issue=issue)
            task["updated_at"] = now()
            self.store.save(task)
            return public_task(task)

    def verified_export(self, task_id):
        with self.store.lock:
            task = self.store.load(task_id)
            result = self.worker.evaluate(task["params"], repair=task["_result"]["repaired"], anchor=task["_anchor"])
            if task["status"] != "passed" or not result["analysis"]["geometry_clear"]:
                raise ValueError("纸样尚未通过当前检查，请先处理提示；仍可导出参数草案。")
            if result["geometry_sha256"] != task["_result"]["geometry_sha256"]:
                raise ValueError("当前几何与保存版本不一致，请重新检查后导出。")
            return task, result
