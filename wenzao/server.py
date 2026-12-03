from contextlib import asynccontextmanager
import html
import json
import os
from pathlib import Path
from typing import Literal

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field, StrictBool, model_validator
from starlette.middleware.trustedhost import TrustedHostMiddleware

from .engine import Engine, LIMITATIONS, PATTERNS, public_task
from .geometry import GeometryError, GeometryWorker, ROOT
from .store import TaskStore
from .settings import ModelSettings, framework_status
from .jiuwen import AgentEngine, AgentUnavailable

load_dotenv(ROOT / ".env", override=False)


class CreateTask(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    request: str = Field(min_length=1, max_length=2000)
    pattern: Literal["flower", "cloud", "mountain"] | None = None
    protect: StrictBool | None = None
    bridge_width: float | None = Field(default=None, ge=1.2, le=4.2)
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
    pattern: Literal["flower", "cloud", "mountain"] | None = None
    protect: StrictBool | None = None
    bridge_width: float | None = Field(default=None, ge=1.2, le=4.2)

    @model_validator(mode="after")
    def changes_required(self):
        if self.request is not None:
            self.request = self.request.strip()
            if not self.request:
                raise ValueError("修改说明不能为空")
        if not any([self.request, self.unlock_protection, self.pattern, self.protect is not None, self.bridge_width is not None]):
            raise ValueError("请填写修改说明或选择一项调整")
        return self


def create_app(data_dir=None, model_settings=None):
    worker = GeometryWorker()
    store = TaskStore(data_dir or os.environ.get("WENZAO_DATA_DIR", ROOT / ".data" / "tasks"))
    engine = Engine(worker, store)
    settings = model_settings or ModelSettings.from_env()
    agent_engine = AgentEngine(worker, store, settings)

    @asynccontextmanager
    async def lifespan(app):
        yield
        worker.close()

    app = FastAPI(title="纹造智作", version="0.2.0", lifespan=lifespan)
    app.state.engine = engine
    app.state.agent_engine = agent_engine
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost", "testserver"])

    @app.middleware("http")
    async def local_origin(request: Request, call_next):
        if request.method in {"POST", "PUT", "DELETE", "PATCH"}:
            origin = request.headers.get("origin")
            if origin and origin != str(request.base_url).rstrip("/"):
                return JSONResponse({"detail": "请在本机项目页面内操作。"}, status_code=403)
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

    @app.get("/api/config")
    def config():
        limitations = LIMITATIONS if settings.selected_mode()=="rules" else ["Agent模式将调用已配置模型，任务是否通过由几何工具独立确认。", *LIMITATIONS[1:]]
        return {"mode": settings.selected_mode(), "model_configured": settings.configured, "patterns": PATTERNS,
                "limitations": limitations, "version": "0.2.0", "agent_framework": framework_status(),
                "model_setup_message": settings.problem() or "模型接口已配置；选择 Agent 模式可发起真实工具调用。真实效果需运行验证。",
                "available_modes":[{"id":"rules","name":"本地规则基线","available":True},
                                   {"id":"openjiuwen","name":"openJiuwen Agent","available":settings.configured}]}

    @app.post("/api/tasks", status_code=201)
    def create_task(payload: CreateTask):
        selected = payload.execution_mode or settings.selected_mode()
        executor = agent_engine if selected == "openjiuwen" else engine
        return executor.create(payload.model_dump(exclude_none=True))

    @app.get("/api/tasks/{task_id}")
    def get_task(task_id: str):
        return public_task(store.load(task_id))

    @app.post("/api/tasks/{task_id}/revise")
    def revise(task_id: str, payload: ReviseTask):
        try:
            task = store.load(task_id)
            executor = agent_engine if task["mode"] == "openjiuwen" else engine
            return executor.revise(task_id, payload.model_dump(exclude_none=True))
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc

    def export_result(task_id):
        try:
            return engine.verified_export(task_id)
        except ValueError as exc:
            raise HTTPException(409, str(exc)) from exc

    @app.get("/api/tasks/{task_id}/export.svg")
    def export_svg(task_id: str):
        task, result = export_result(task_id)
        return Response(result["cutting_svg"], media_type="image/svg+xml", headers={"Content-Disposition": f'attachment; filename="wenzao-{task_id[:8]}-A4.svg"'})

    @app.get("/api/tasks/{task_id}/export.json")
    def export_json(task_id: str):
        task = store.load(task_id)
        content = {"format": "wenzao-agent-project", "format_version": 1, "physical_validation": "not_verified",
                   "print": {"sheets": 2, "panel_mm": [90, 140], "scale_percent": 100},
                   "task": public_task(task), "geometry_sha256": task["_result"]["geometry_sha256"],
                   "history": [{k:v for k,v in item.items() if k!='result'} for item in task["_history"]]}
        return Response(json.dumps(content, ensure_ascii=False, indent=2), media_type="application/json", headers={"Content-Disposition": f'attachment; filename="wenzao-{task_id[:8]}-project.json"'})

    @app.get("/api/tasks/{task_id}/print", response_class=HTMLResponse)
    def print_task(task_id: str):
        task, result = export_result(task_id)
        title = html.escape(task["request"][:80])
        protection = "保持初始中心不变" if task["params"]["protect"] else "未锁定，允许修改"
        current = f"版本 {task['version']}；中心保护：{protection}；连接桥宽：{task['params']['bridgeWidth']:.1f} mm"
        return HTMLResponse(f'''<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>纹造智作 · A4 打印</title>
<style>@page{{size:A4;margin:0}}body{{margin:0;background:#eee;font-family:system-ui}}.notice{{max-width:780px;margin:24px auto;padding:16px;background:white}}.sheet{{width:210mm;height:297mm;background:white;margin:12px auto;break-after:page}}.sheet:last-child{{break-after:auto}}.sheet svg{{display:block;width:210mm;height:297mm}}@media print{{.notice{{display:none}}body{{background:white}}.sheet{{margin:0}}}}</style>
<div class="notice"><h1>打印两份，组成四面纸艺外壳</h1><p><strong>本版条件：{current}</strong></p><p>记录的文字需求：{title}（已确认的调整以本版条件为准）</p><p>选择 A4、100% 比例、关闭适应页面和页眉页脚；打印后先量100 mm校准线。当前只通过几何检查，实物仍需试制。</p><button onclick="window.print()">打印这两页</button></div>
<section class="sheet">{result['cutting_svg']}</section><section class="sheet">{result['cutting_svg']}</section></html>''')

    @app.get("/", include_in_schema=False)
    def index():
        return FileResponse(ROOT / "web" / "index.html")

    app.mount("/static", StaticFiles(directory=ROOT / "web", check_dir=False), name="static")
    return app


app = create_app()
