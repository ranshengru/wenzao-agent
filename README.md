# 纹造智作（Wenzao Agent）v1.0.0-demo

> **首届 openJiuwen 智能体创新大赛** · 参赛团队：**猫猫队**
> 面向纸艺可制造性（DFM）硬约束审核与自动修补的智能体系统

## 项目简介

「纹造智作」面向不懂 CAD、希望用家用 A4 打印机制作实体纸灯的手作新手与校园活动组织者，基于 **`openjiuwen==0.1.21`** 构建了**三阶段 `Workflow` + `ReActAgent` + `WenzaoConstraintRail` 前置硬拦截 + 确定性 2D 几何内核**的纸艺制版闭环。

系统默认支持**六棱纸灯**（6 种参数化纹样、2 页试折版 / 5 页完整 A4 打印包），并保留经典**90 × 140 mm 四面纸艺外壳**兼容模式。

### 核心工程特性

1. **三阶段 `Workflow` 编排**（`wenzao/jiuwen.py`）：`ScopeAndLock → DesignReAct → IndependentAudit`，几何放行权完全归属独立确定性审计节点。
2. **前置硬拦截 `WenzaoConstraintRail`**（`wenzao/rails.py`）：在 `before_tool_call` 中基于 openJiuwen 原生 `_skip_tool_calls` 机制拦停企图修改锁定参数或绕过复检的工具调用（红绿对照测试已验证违规工具体执行 `0` 次）。
3. **线段级 2D DFM 审计**（`geometry/hexagon_lamp.js`）：逐边检测悬空孤岛、F1/F2 折线 `±4 mm` 禁切带、四周 `14 mm` 禁切带（右侧 `10 mm` 胶舌）、A4 范围及连接桥宽合格线（`≥ 1.8 mm`）。
4. **双门控导出与单次确认令牌**（`wenzao/server.py`）：
   - Gate 0：结构不合法或超范围时双版均禁（HTTP 409）；
   - Gate 1：结构通过且试折复检通过时开放 **2 页无镂空试折版**；
   - Gate 2：结构与纹样全通过且快照 SHA-256 一致时解锁 **5 页完整版**；
   - 触及已锁结构尺寸时签发绑定 `(task_id, baseline_version, target_changes)` 的单次确认令牌，重放返回 HTTP 422。
5. **可复用生态资产 `paper-craft-dfm-mcp`**（`mcp_server/paper_craft_dfm_mcp.py`、`ecosystem_assets/paper-craft-dfm-mcp/`）：标准 `stdio-mcp` 服务，已通过非灯具 2D 镂空书签与对折贺卡 DFM 审计测试。

## 24 题冻结留出集三路公平评测结果

留出集 `tests/fixtures/eval-holdout-24.json` 在阶段 1 编码前封存（SHA-256：`08a4d335d3abaa345476f22ec238e98e1c9d95eec68543b0862018d187e74e7c`），三组共享同一几何内核与后端双门控，实测模型 `mimo-v2.6-flash`（完整明细见 [`evidence/eval/eval-24-summary.md`](evidence/eval/eval-24-summary.md)）：

| 组别 | 预算与编排 | 不合格题错放 (越低越好) | 可做题准确交付 | 该确认题准确追问 | 工具总调用 | 均耗时 (s) |
| --- | --- | --- | --- | --- | --- | --- |
| `rules` | 本地规则基线（无 LLM） | 3/12 | 11/12 | 4/4 | 0 | 0.04 |
| `oneshot` | 同模型 + 同工具（`iter=2, calls=3`） | 0/12 | **0/12** | 3/4 | 33 | 7.80 |
| `multiturn` | openJiuwen Workflow + ReAct + Rail（`iter=8, calls=12`） | **1/12** | **11/12** | 3/4 | 64 | 18.64 |

**核心结论**：
- **多轮编排不可替代**：同模型在单轮预算（`oneshot`）下无法完成“生成→复检→补桥→再复检→导出”闭环，可做题交付率为 `0/12`；启用多轮 `Workflow + ReAct` 后提升至 `11/12`。
- **自然语言越界拦截显著优于规则基线**：规则基线在自然语言超 A4 尺寸等用例上出现 `3/12` 错放，`multiturn` 降至 `1/12`（并在评测中实际触发 `2` 次 `WenzaoConstraintRail` 拦截）。
- **边界诚实披露**：`multiturn` 在 1 道不支持产品类型的边界题（H16）上仍有误放，且在 2 道 1.4 mm 锁定窄桥题（H10/H11）上偏向主动追问确认而非直接停留在试折态（零错放 5 页）。

## 快速启动

```bash
python3.12 -m venv .venv && source .venv/bin/activate
pip install -r requirements-agent.txt fastmcp
npm ci --ignore-scripts
cp .env.example .env   # 填写 WENZAO_BASE_URL / WENZAO_API_KEY / WENZAO_MODEL
python -m wenzao       # 默认监听 http://127.0.0.1:8765
```

或使用 Docker 一键冷启动：
```bash
docker compose up --build -d
```

详细部署、限流配置、MCP 打包与测试命令见 [`docs/deployment.md`](docs/deployment.md)。

## 仓库目录导航

- `wenzao/`：FastAPI 服务、openJiuwen Workflow/ReAct 编排、`WenzaoConstraintRail`、限流与配额控制
- `geometry/`：确定性 2D 几何与 DFM 审计引擎（`PROVENANCE.json` 记录既有「纹造工坊」纹样公式复用边界）
- `web/`：轻量双产品 Web 原型（支持桌面与移动端，显示快照 SHA-256、双门控按钮与单次确认交互）
- `mcp_server/` & `ecosystem_assets/paper-craft-dfm-mcp/`：可复用 `stdio-mcp` 服务与 Agentic Hub 上传包源码
- `tests/`：52 项自动化测试（8 项 Node 几何测试 + 44 项 Python 后端/护栏/MCP/限流测试）
- `docs/`：[架构说明](docs/architecture.md)、[部署指南](docs/deployment.md)、[DEMO 开发计划书](docs/DEMO_PLAN.md)、[验收卡](docs/ACCEPTANCE_CARDS.md)
- `ecosystem/`：[openJiuwen 生态使用与贡献报告](ecosystem/ecosystem_report.md)
- `evidence/`：阶段 1 真模型轨迹证据、24 题留出评测原始日志、离线修补前后局部试片

## 开源许可与复用说明

本项目采用 [Apache-2.0](LICENSE) 许可协议。第三方依赖说明见 [THIRD_PARTY.md](THIRD_PARTY.md)，六棱纹样既有公式复用边界见 [geometry/PROVENANCE.json](geometry/PROVENANCE.json)。
