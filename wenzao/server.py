from contextlib import asynccontextmanager
import html
import json
import os
import re
from typing import Literal
from urllib.parse import urlsplit

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field, StrictBool, model_validator
from starlette.middleware.trustedhost import TrustedHostMiddleware

from .engine import Engine, LIMITATIONS, PATTERNS, public_task
from .geometry import GeometryError, GeometryWorker, ROOT
from .hexagon_engine import HEX_DENSITIES, HEX_FORMS, HEX_LIMITATIONS, HexagonRulesEngine
from .jiuwen import AgentEngine, AgentUnavailable
from .ops import OpsMonitor
from .rate_limit import AgentQuotaExceeded, AgentRateLimiter
from .settings import ModelSettings, framework_status
from .store import TaskStore
from .vector_agent import VectorAgentEngine, get_progress

load_dotenv(ROOT / ".env", override=False)

APP_VERSION = "1.0.0-demo"


class CreateTask(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    request: str = Field(min_length=1, max_length=2000)
    product_type: Literal["flat_shell", "hexagon_lamp"] = "flat_shell"
    # Classic flat-shell fields
    pattern: Literal["flower", "cloud", "mountain"] | None = None
    protect: StrictBool | None = None
    bridge_width: float | None = Field(default=None, ge=1.2, le=4.2)
    # Hexagonal paper-lamp fields
    form: Literal["bamboo", "meadow", "fern", "window", "cloud", "mountain"] | None = None
    density: Literal["sparse", "balanced", "lush"] | None = None
    height: float | None = Field(default=None, ge=100, le=300)
    width: float | None = Field(default=None, ge=60, le=180)
    motif_scale: float | None = Field(default=None, ge=0.8, le=1.15)
    variation: int | None = Field(default=None, ge=0, le=999)
    lock_structure: StrictBool | None = None
    execution_mode: Literal["rules", "openjiuwen"] | None = None

    @model_validator(mode="after")
    def text_required(self):
        self.request = self.request.strip()
        if not self.request:
            raise ValueError("请填写制作要求")
        return self


class ReviseTask(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    request: str | None = Field(default=None, min_length=1, max_length=2000)
    unlock_protection: StrictBool = False
    unlock_structure: StrictBool = False
    confirmation_token: str | None = Field(default=None, min_length=4, max_length=64)
    pattern: Literal["flower", "cloud", "mountain"] | None = None
    protect: StrictBool | None = None
    bridge_width: float | None = Field(default=None, ge=1.2, le=4.2)
    form: Literal["bamboo", "meadow", "fern", "window", "cloud", "mountain"] | None = None
    density: Literal["sparse", "balanced", "lush"] | None = None
    height: float | None = Field(default=None, ge=100, le=300)
    width: float | None = Field(default=None, ge=60, le=180)
    motif_scale: float | None = Field(default=None, ge=0.8, le=1.15)
    variation: int | None = Field(default=None, ge=0, le=999)
    lock_structure: StrictBool | None = None

    @model_validator(mode="after")
    def changes_required(self):
        if self.request is not None:
            self.request = self.request.strip()
            if not self.request:
                raise ValueError("修改说明不能为空")
        if not any([
            self.request,
            self.unlock_protection,
            self.unlock_structure,
            self.confirmation_token,
            self.pattern,
            self.protect is not None,
            self.bridge_width is not None,
            self.form,
            self.density,
            self.height is not None,
            self.width is not None,
            self.motif_scale is not None,
            self.variation is not None,
            self.lock_structure is not None,
        ]):
            raise ValueError("请填写修改说明或选择一项调整")
        return self


class CreateVectorTask(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    request: str = Field(min_length=1, max_length=2000)
    title: str | None = Field(default=None, max_length=80)
    shape: str = Field(default="hexagon", min_length=1, max_length=32)
    paper_grade: Literal["120g", "180g", "250g"] = "180g"
    height: float = Field(default=200.0, ge=100, le=300)
    width: float = Field(default=100.0, ge=60, le=180)
    lock_structure: StrictBool = True
    elements: list[dict] = Field(default_factory=list)
    protected_element_ids: list[str] = Field(default_factory=list)
    progress_id: str | None = Field(default=None, max_length=64)


class ReviseVectorTask(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    request: str = Field(min_length=1, max_length=2000)
    target_element_id: str | None = Field(default=None, max_length=80)
    paper_grade: Literal["120g", "180g", "250g"] | None = None
    progress_id: str | None = Field(default=None, max_length=64)


class ManualVectorEdit(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    op: Literal["move", "scale", "delete", "set_paper_grade", "set_bridge_width", "rename"]
    element_id: str | None = Field(default=None, max_length=80)
    title: str | None = Field(default=None, max_length=80)
    dx: float | None = Field(default=None, ge=-100, le=100)
    dy: float | None = Field(default=None, ge=-150, le=150)
    scale: float | None = Field(default=None, ge=0.5, le=1.8)
    width_mm: float | None = Field(default=None, ge=0.5, le=10.0)
    paper_grade: Literal["120g", "180g", "250g"] | None = None


def create_app(data_dir=None, model_settings=None, rate_limiter=None, ops_monitor=None):
    worker = GeometryWorker()
    store = TaskStore(data_dir or os.environ.get("WENZAO_DATA_DIR", ROOT / ".data" / "tasks"))
    engine = Engine(worker, store)
    hexagon_engine = HexagonRulesEngine(worker, store)
    settings = model_settings or ModelSettings.from_env()
    ops = ops_monitor or OpsMonitor(pause_file=ROOT / "AI_PAUSED")
    agent_engine = AgentEngine(worker, store, settings)
    vector_engine = VectorAgentEngine(worker, store, settings, ops=ops)
    limiter = rate_limiter or AgentRateLimiter()

    @asynccontextmanager
    async def lifespan(app):
        yield
        worker.close()

    app = FastAPI(title="纹造智作", version=APP_VERSION, lifespan=lifespan)
    app.state.engine = engine
    app.state.hexagon_engine = hexagon_engine
    app.state.agent_engine = agent_engine
    app.state.rate_limiter = limiter

    extra_hosts = [h.strip() for h in os.environ.get("WENZAO_ALLOWED_HOSTS", "").split(",") if h.strip()]
    allowed_hosts = ["127.0.0.1", "localhost", "testserver", *extra_hosts]
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=allowed_hosts)

    @app.middleware("http")
    async def local_origin(request: Request, call_next):
        if request.method in {"POST", "PUT", "DELETE", "PATCH"}:
            origin = request.headers.get("origin")
            if origin:
                origin_host = urlsplit(origin).hostname
                base_origin = str(request.base_url).rstrip("/")
                if origin != base_origin and origin_host not in allowed_hosts:
                    return JSONResponse({"detail": "请在本机或授权域名页面内操作。"}, status_code=403)
            if request.headers.get("content-length", "").isdigit() and int(request.headers["content-length"]) > 10000:
                return JSONResponse({"detail": "需求内容过长。"}, status_code=413)
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Cache-Control"] = "no-store"
        return response

    @app.exception_handler(GeometryError)
    async def geometry_error(request, exc):
        return JSONResponse({"detail": str(exc)}, status_code=422)

    @app.exception_handler(KeyError)
    async def missing_task(request, exc):
        return JSONResponse({"detail": "没有找到这项任务。"}, status_code=404)

    @app.exception_handler(AgentUnavailable)
    async def unavailable_agent(request, exc):
        return JSONResponse({"detail": str(exc)}, status_code=503)

    @app.exception_handler(AgentQuotaExceeded)
    async def quota_exceeded(request, exc):
        return JSONResponse(
            {"detail": str(exc), "reason": exc.reason, "retry_after_s": exc.retry_after_s},
            status_code=429,
            headers={"Retry-After": str(exc.retry_after_s)},
        )

    def _client_ip(request: Request) -> str:
        forwarded = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
        if forwarded:
            return forwarded
        return request.client.host if request.client else "unknown"

    @app.get("/api/health")
    def health():
        return {
            "status": "ok",
            "version": APP_VERSION,
            "agent_framework": framework_status(),
            "mcp_server": "paper-craft-dfm-mcp",
            "quota": limiter.status(),
        }

    @app.get("/api/config")
    def config():
        limitations = (
            LIMITATIONS
            if settings.selected_mode() == "rules"
            else ["Agent模式将调用 openJiuwen v0.1.21 Workflow + ReActAgent + ConstraintRail，任务是否通过由独立几何工具确认。", *LIMITATIONS[1:]]
        )
        return {
            "mode": settings.selected_mode(),
            "model_configured": settings.configured,
            "default_product_type": "hexagon_lamp",
            "patterns": PATTERNS,
            "hexagon_forms": HEX_FORMS,
            "hexagon_densities": HEX_DENSITIES,
            "hexagon_limitations": HEX_LIMITATIONS,
            "limitations": limitations,
            "version": APP_VERSION,
            "agent_framework": framework_status(),
            "mcp_server": "paper-craft-dfm-mcp",
            "quota": limiter.status(),
            "model_setup_message": settings.problem() or "模型接口已配置；选择 Agent 模式可发起 openJiuwen Workflow + ConstraintRail 真实调用。",
            "available_modes": [
                {"id": "rules", "name": "本地规则基线", "available": True},
                {"id": "openjiuwen", "name": "openJiuwen Agent (Workflow + Rail)", "available": settings.configured},
            ],
        }

    @app.post("/api/tasks", status_code=201)
    def create_task(payload: CreateTask, request: Request):
        data = payload.model_dump(exclude_none=True)
        selected = data.get("execution_mode") or settings.selected_mode()
        if selected == "openjiuwen":
            limiter.check_and_consume(_client_ip(request))
            return agent_engine.create(data)
        if data.get("product_type") == "hexagon_lamp":
            return hexagon_engine.create(data)
        return engine.create(data)

    @app.get("/api/tasks/{task_id}")
    def get_task(task_id: str):
        return public_task(store.load(task_id))

    @app.post("/api/tasks/{task_id}/revise")
    def revise(task_id: str, payload: ReviseTask, request: Request):
        try:
            task = store.load(task_id)
            data = payload.model_dump(exclude_none=True)
            if task["mode"] == "openjiuwen":
                limiter.check_and_consume(_client_ip(request))
                return agent_engine.revise(task_id, data)
            if task.get("product_type") == "hexagon_lamp":
                return hexagon_engine.revise(task_id, data)
            return engine.revise(task_id, data)
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc

    def export_result(task_id: str, mode: str = "full"):
        try:
            task = store.load(task_id)
            if task.get("product_type") == "hexagon_lamp":
                return hexagon_engine.verified_export(task_id, mode=mode)
            return engine.verified_export(task_id)
        except ValueError as exc:
            raise HTTPException(409, str(exc)) from exc

    @app.get("/api/tasks/{task_id}/export.svg")
    def export_svg(task_id: str, sheet: Literal["a", "b", "trial_a"] = Query(default="a")):
        mode = "trial" if sheet == "trial_a" else "full"
        task, result = export_result(task_id, mode=mode)
        if task.get("product_type") == "hexagon_lamp":
            svg_map = {
                "a": result["sheet_a_svg"],
                "b": result["sheet_b_svg"],
                "trial_a": result["trial_sheet_a_svg"],
            }
            return Response(
                svg_map[sheet],
                media_type="image/svg+xml",
                headers={"Content-Disposition": f'attachment; filename="wenzao-hex-{task_id[:8]}-{sheet}.svg"'},
            )
        return Response(
            result["cutting_svg"],
            media_type="image/svg+xml",
            headers={"Content-Disposition": f'attachment; filename="wenzao-{task_id[:8]}-A4.svg"'},
        )

    @app.get("/api/tasks/{task_id}/export.json")
    def export_json(task_id: str):
        task = store.load(task_id)
        is_hex = task.get("product_type") == "hexagon_lamp"
        content = {
            "format": "wenzao-agent-project",
            "format_version": 2 if is_hex else 1,
            "product_type": task.get("product_type", "flat_shell"),
            "physical_validation": "hexagon_bamboo_prototype_built" if is_hex else "not_verified",
            "print": {"trial_sheets": 2, "full_sheets": 5, "scale_percent": 100}
            if is_hex
            else {"sheets": 2, "panel_mm": [90, 140], "scale_percent": 100},
            "task": public_task(task),
            "geometry_sha256": task["_result"]["geometry_sha256"],
            "history": [{k: v for k, v in item.items() if k != "result"} for item in task["_history"]],
        }
        return Response(
            json.dumps(content, ensure_ascii=False, indent=2),
            media_type="application/json",
            headers={"Content-Disposition": f'attachment; filename="wenzao-{task_id[:8]}-project.json"'},
        )

    @app.get("/api/tasks/{task_id}/print", response_class=HTMLResponse)
    def print_task(task_id: str, mode: Literal["full", "trial"] = Query(default="full")):
        task, result = export_result(task_id, mode=mode)
        if task.get("product_type") == "hexagon_lamp":
            return HTMLResponse(result["trial_print_html"] if mode == "trial" else result["full_print_html"])
        title = html.escape(task["request"][:80])
        protection = "保持初始中心不变" if task["params"]["protect"] else "未锁定，允许修改"
        current = f"版本 {task['version']}；中心保护：{protection}；连接桥宽：{task['params']['bridgeWidth']:.1f} mm"
        return HTMLResponse(
            f'''<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>纹造智作 · A4 打印</title>
<style>@page{{size:A4;margin:0}}body{{margin:0;background:#eee;font-family:system-ui}}.notice{{max-width:780px;margin:24px auto;padding:16px;background:white}}.sheet{{width:210mm;height:297mm;background:white;margin:12px auto;break-after:page}}.sheet:last-child{{break-after:auto}}.sheet svg{{display:block;width:210mm;height:297mm}}@media print{{.notice{{display:none}}body{{background:white}}.sheet{{margin:0}}}}</style>
<div class="notice"><h1>打印两份，组成四面纸艺外壳</h1><p><strong>本版条件：{current}</strong></p><p>记录的文字需求：{title}（已确认的调整以本版条件为准）</p><p>选择 A4、100% 比例、关闭适应页面和页眉页脚；打印后先量100 mm校准线。当前只通过几何检查，实物仍需试制。</p><button onclick="window.print()">打印这两页</button></div>
<section class="sheet">{result['cutting_svg']}</section><section class="sheet">{result['cutting_svg']}</section></html>'''
        )

    def _require_ai_enabled():
        if ops.is_ai_paused():
            raise HTTPException(
                503,
                "AI 制版功能当前已由管理员临时暂停维护；你仍可继续使用原版手动工坊（24 种造型）以及已保存草稿的 2D 手动微调与打印。",
            )

    def _client_id(request: Request) -> str | None:
        raw = (request.headers.get("x-wenzao-client") or "").strip()
        if raw and re.fullmatch(r"[a-zA-Z0-9_-]{6,64}", raw):
            return raw
        return None

    @app.get("/api/ops/metrics")
    def ops_metrics():
        return ops.snapshot(quota_status=limiter.status())

    @app.get("/api/vector/progress/{progress_id}")
    def vector_progress(progress_id: str):
        return get_progress(progress_id)

    @app.get("/api/vector/tasks")
    def list_vector_tasks(request: Request, limit: int = Query(default=20, ge=1, le=50)):
        return {"tasks": vector_engine.list_tasks(limit=limit, client_id=_client_id(request))}

    @app.get("/api/vector/tasks/{task_id}")
    def get_vector_task(task_id: str, request: Request):
        return vector_engine.get_task(task_id, client_id=_client_id(request))

    @app.delete("/api/vector/tasks/{task_id}")
    def delete_vector_task(task_id: str, request: Request):
        vector_engine.delete_task(task_id, client_id=_client_id(request))
        return {"ok": True, "deleted_id": task_id}

    @app.post("/api/vector/tasks/preset", status_code=201)
    def create_vector_preset(payload: CreateVectorTask, request: Request):
        try:
            return vector_engine.create_preset(payload.model_dump(), client_id=_client_id(request))
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc

    @app.post("/api/vector/tasks", status_code=201)
    def create_vector_task(payload: CreateVectorTask, request: Request):
        _require_ai_enabled()
        limiter.check_and_consume(_client_ip(request))
        return vector_engine.create(payload.model_dump(), client_id=_client_id(request))

    @app.post("/api/vector/tasks/{task_id}/revise")
    def revise_vector_task(task_id: str, payload: ReviseVectorTask, request: Request):
        _require_ai_enabled()
        limiter.check_and_consume(_client_ip(request))
        try:
            return vector_engine.revise(task_id, payload.model_dump(exclude_none=True), client_id=_client_id(request))
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc

    @app.patch("/api/vector/tasks/{task_id}/elements")
    def manual_edit_vector_task(task_id: str, payload: ManualVectorEdit, request: Request):
        try:
            return vector_engine.manual_edit(task_id, payload.model_dump(exclude_none=True), client_id=_client_id(request))
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc

    @app.post("/api/vector/tasks/{task_id}/rollback/{target_version}")
    def rollback_vector_task(task_id: str, target_version: int, request: Request):
        try:
            return vector_engine.rollback(task_id, target_version, client_id=_client_id(request))
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc

    @app.get("/api/vector/tasks/{task_id}/print", response_class=HTMLResponse)
    def print_vector_task(
        task_id: str,
        mode: Literal["full", "trial"] = Query(default="full"),
        expected_sha: str | None = Query(default=None, min_length=6, max_length=64),
        include_extras: bool = Query(default=True),
    ):
        try:
            _, res = vector_engine.verified_export(task_id, mode=mode, expected_sha=expected_sha)
            doc = res["trial_print_html"] if mode == "trial" else res["full_print_html"]
            if mode == "full" and not include_extras:
                doc = re.sub(r'<section class="sheet" data-sheet-kind="extra">[\s\S]*?</section>', "", doc)
                doc = doc.replace("打印 5 页 / 另存 PDF", "打印 2 页外壳 / 另存 PDF")
                doc = doc.replace("5页完整版 1/5", "外壳纸样 1/2").replace("5页完整版 2/5", "外壳纸样 2/2")
            return HTMLResponse(doc)
        except ValueError as exc:
            raise HTTPException(409, str(exc)) from exc

    @app.get("/", include_in_schema=False)
    def index():
        return FileResponse(ROOT / "web" / "index.html")

    app.mount("/evidence", StaticFiles(directory=ROOT / "evidence", check_dir=False), name="evidence")
    app.mount("/static", StaticFiles(directory=ROOT / "web", check_dir=False), name="static")
    return app


app = create_app()
