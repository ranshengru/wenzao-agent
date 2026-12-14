# openJiuwen 社区 Issue / PR 投稿草稿（猫猫队 · 纹造智作）

> 以下 2 份草稿均来自「纹造智作」接入 `openjiuwen v0.1.21` 开发过程中真实遇到、本地已复现的问题。提交到 GitHub `openJiuwen-ai/agent-core` 后，把真实 Issue / PR 链接填入 `ecosystem/ecosystem_report.md` 与答辩 PPT 即可。

---

## 投稿 1（推荐提 PR，5 分钟可合入）：修复 Pydantic v2 弃用警告（`class Config` → `model_config = ConfigDict(...)`）

- **目标仓库**：`https://github.com/openJiuwen-ai/agent-core`
- **类型**：Bug fix / Compatibility PR
- **标题**：`fix(clients): migrate deprecated Pydantic v1 class Config to ConfigDict in ConnectorPoolConfig and SessionConfig`
- **正文**：

```markdown
### Problem
When importing `openjiuwen==0.1.21` under Pydantic v2.x (e.g. `pydantic==2.14`), two core HTTP client config models emit `PydanticDeprecatedSince20` warnings on every startup and test run, and will break in Pydantic v3:

1. `openjiuwen/core/common/clients/connector_pool.py:17` — `class ConnectorPoolConfig(BaseModel)`
2. `openjiuwen/core/common/clients/http_client.py:22` — `class SessionConfig(BaseModel)`

### Reproduction
```bash
pytest -W default -q
```
Output:
```text
openjiuwen/core/common/clients/connector_pool.py:17: PydanticDeprecatedSince20: Support for class-based `config` is deprecated, use ConfigDict instead.
openjiuwen/core/common/clients/http_client.py:22: PydanticDeprecatedSince20: Support for class-based `config` is deprecated, use ConfigDict instead.
```

### Proposed Fix
Replace inner `class Config:` with `model_config = ConfigDict(...)` in both `ConnectorPoolConfig` and `SessionConfig`.

### Impact
- Zero breaking changes for existing callers.
- Eliminates startup/test deprecation noise and ensures Pydantic v3 forward compatibility.
```

---

## 投稿 2（高含金量框架改进 Issue）：`Workflow` 超时配置与长思考模型解耦 + `AgentRail` 拦截原因透传

- **目标仓库**：`https://github.com/openJiuwen-ai/agent-core`
- **类型**：Feature / Reliability Issue
- **标题**：`feat(workflow,rail): align Workflow execution timeout with ModelRequestConfig.timeout and expose structured block reasons in AgentRail`
- **正文**：

```markdown
### Background
While building a manufacturing-aware design agent (**Wenzao Agent / 纹造智作**) on `openjiuwen==0.1.21` using a 3-stage `Workflow` (`ScopeAndLock -> ReActAgent -> IndependentAudit`) + `AgentRail` + long-thinking reasoning models (e.g. `Qwen4-35B-A3B` with native thinking enabled), we hit two practical ergonomics gaps:

### 1. `Workflow` execution timeout vs `ModelRequestConfig.timeout`
- Setting `ModelRequestConfig(timeout=180)` allows a reasoning model to finish multi-step spatial planning, **but** `Workflow` still aborts at the default 60s limit unless the environment variable `WORKFLOW_EXECUTE_TIMEOUT` is separately set.
- **Suggestion**: Allow passing `execute_timeout` directly on `WorkflowConfig` / `Runner.run_workflow(...)`, or emit a clear warning when `ModelRequestConfig.timeout > workflow_timeout`.

### 2. Structured interception metadata in `AgentRail.before_tool_call`
- In constraint-critical agents (such as CAD/DFM agents where locked parameters or unverified exports must be hard-blocked before tool execution), `before_tool_call` can intercept a tool invocation, **but** there is no first-class `RailDecision(allow=False, code=..., reason=..., suggested_action=...)` return contract that propagates cleanly into `Workflow` outputs and UI audit trails.
- **Suggestion**: Add an optional structured `RailBlockResult` / `block_reason` field on `AgentCallbackContext` so applications can distinguish deterministic Rail hard-blocks from transient tool runtime errors without custom state side-channels.

### Environment
- `openjiuwen`: `0.1.21`
- Python: `3.12`
- Orchestration: `Workflow` + `ReActAgent` + `AgentRail` + MCP tools
```
