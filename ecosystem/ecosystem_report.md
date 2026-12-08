# openJiuwen 生态使用与贡献报告

## 1. openJiuwen 框架深度使用（`openjiuwen==0.1.21`）

「纹造智作」主链路并非简单封装大模型对话，而是基于 `openjiuwen==0.1.21` 原生编排与护栏能力构建了确定性可制造性（DFM）审核闭环：

1. **三段式 `Workflow` 编排**（`wenzao/jiuwen.py`）：
   - `ScopeAndLockComponent`：冻结任务范围、结构尺寸锚点与用户锁定集合；
   - `DesignReActComponent`：运行 `ReActAgent`，按几何反馈自主决定生成、补桥、微调未锁定参数或调用 `request_confirmation` 挂起；
   - `IndependentAuditComponent`：在模型结束后独立执行确定性几何复检，决定最终状态与导出放行。
2. **前置硬拦截 `WenzaoConstraintRail(AgentRail)`**（`wenzao/rails.py`）：
   - 通过 `await agent.register_rail(rail)` 注册到 `ReActAgent`；
   - 在 `before_tool_call` 中对企图改写锁定参数、取消结构锁或绕过复检的工具调用，利用 openJiuwen 原生 `ctx.extra["_skip_tool_calls"][tool_call_id] = True` 实施前置硬拦截，使违规工具体执行次数为 `0`（已在红绿对照自动化测试中验证）。
3. **双门控导出与单次确认令牌**：
   - 后端独立管理 Gate 0（结构不合法双禁）、Gate 1（2 页无镂空试折版放行）与 Gate 2（5 页完整版放行，校验快照哈希）；
   - 结构锁冲突签发绑定 `(task_id, baseline_version, target_changes)` 的单次确认令牌，消费后重放返回 HTTP 422。

## 2. 生态资产贡献：`paper-craft-dfm-mcp`

为让任意纸艺、激光切割或平面文创类 Agent 复用确定性 DFM 几何审计能力，我们将几何内核抽象为标准 `stdio-mcp` 服务 `paper-craft-dfm-mcp`：

- **源码位置**：`mcp_server/paper_craft_dfm_mcp.py`
- **Agentic Hub 打包目录**：`ecosystem_assets/paper-craft-dfm-mcp/`（包含符合官方规范的 `manifest.json`、`mcp.json`、`icon.png`、`README.md`、`server.py`）
- **发布包产物**：`evidence/ecosystem/paper-craft-dfm-mcp-1.0.0.zip`（由 `tools/package_mcp_asset.py` 一键生成并校验）
- **通用性验证（非灯具场景）**：`tests/test_rate_limit_and_non_lamp_mcp.py` 验证了两个完全独立于六棱纸灯的 2D 纸艺场景：
  1. `50 × 150 mm` 镂空书签环形孤岛检出与合规切口放行；
  2. `140 × 100 mm` 对折贺卡（中折线 `x = 70 mm`）线段级横切折线拦截（顶点距折线 ≥ 15 mm 仍精准检出 `min_crease_clearance_mm = 0`）与安全区放行。

## 3. Agentic Hub 提审状态

- 当前状态：**已完成规范打包与本地端到端验证，待队长通过 GitHub/GitCode OAuth 登录 Agentic Hub 上传提审**。
- 提审完成后，将在此处补充提交时间、审核状态截图与公开链接（不以提审冒充已上架）。
