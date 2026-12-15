# 纹造智作（Wenzao Agent）

> **首届 openJiuwen 智能体创新大赛 · DEMO 决赛作品**  
> **参赛团队**：猫猫队  
> **定位**：面向可制造性约束（DFM）的生成式纸艺纸灯设计智能体（Manufacturing-Aware Generative Design Agent）  
> **在线体验地址**：https://project.zhangtim.cn/workshop/  
> **开源仓库地址**：https://github.com/ranshengru/wenzao-agent

---

## 一、项目简介

「纹造智作」面向**不懂 CAD、但希望用家用 A4 打印机和普通剪刀制作实体纸灯的手作新手与校园活动组织者**。

它解决了一个**纯大模型与传统参数化脚本都无法单独解决的真实痛点**：
- **纯大模型直接画图必翻车**：生成的镂空图案往往包含一剪就脱落的悬空孤岛（Stranded Islands）、横切折线的刀口、过窄易撕裂的纸筋，或为了迎合指令擅自改写用户锁定的尺寸与安全红线；
- **固定模板/表单脚本局限大**：只能调预设滑块，听不懂开放式创意描述（如“小猫在月下钓鱼”“江南夜雨拱桥与远山”），也无法在“保住主体轮廓”与“满足结构可制造性”之间做语义权衡。

因此，「纹造智作」基于 **`openjiuwen==0.1.21`** 构建了**三阶段 `Workflow` + `ReActAgent` + `WenzaoConstraintRail` 前置硬拦截 + 确定性 2D 矢量 DFM 几何内核**的完整闭环，并与「纹造工坊」3D 实时亮灯舞台、24 种可折叠灯身造型、0ms 交互式 2D 微调及 A4 原尺寸打印系统深度打通，实现**“一句话创意 → 3D 亮灯预览 → 可制造性审计与语义修补 → A4 纸样打印与实体折装”**。

---

## 二、核心能力与创新点

1. **通用矢量设计 DSL + 空间规划（突破固定模板上限）**
   - 底层确定性几何内核（`geometry/vector_dsl.js`）完整支持标准 SVG 路径（`M/L/H/V/Q/T/C/S/A/Z`）、`svg_motif`（0–100 标准局部画布自动映射六面安全区）、数学尺规原语（`wave_ridge`、`arc_band`、`polyline_smooth`）与模板字形（`stencil_text`）。
   - 前置 `IntentPlanner` 将用户的简短自然语言自动扩写为结构化空间构图蓝图，再由具备思考能力的 `ReActAgent` 生成跨面呼应、六面均衡透光的矢量方案，并结合视觉复核模型（`mimo-v2.6-flash`）审阅剪影观感。
2. **“审计员只算账、Agent 做语义决策”的清晰边界**
   - 确定性几何内核负责 5 维 DFM 硬审计（孤岛连通性、线段级 F1/F2 折线 ±4 mm 禁切带、14 mm 胶舌边缘安全距、A4 边界、三档纸材 `120g/180g/250g` 动态桥宽/纸筋下限）并输出合法候选桥位；
   - openJiuwen Agent 根据用户保护主体/文字的语义意图自主决策补桥位置、平移缩放或局部修改，**严禁通过删除受保护主体骗取绿灯**。
3. **openJiuwen `v0.1.21` 原生三阶段 `Workflow` + `WenzaoConstraintRail` 前置硬拦截**
   - 主链路执行 `ScopeAndLockComponent → DesignReActComponent → IndependentAuditComponent`；
   - `WenzaoConstraintRail(AgentRail)` 在 `before_tool_call` 中通过 openJiuwen 原生 `_skip_tool_calls` 机制拦停企图越权修改锁定约束或绕过复检的调用（自动化红绿对照已验证违规工具体执行次数为 `0`）。
4. **单一几何真相源（SSOT）与可信打印交付**
   - 后端一次计算生成 `{holes, retained, dfm_overlay, preview_svg, snapshot_sha256}`，驱动左侧 **3D 实时亮灯**（无 WebGL 时自动降级同版 **2.5D 亮灯示意**）、**2D 实时微调**（`wz-el-group` 0ms 拖拽/缩放预览，点击 `✓ 应用` 后统一回传复检）与 **A4 原尺寸打印**（默认 2 页外壳，按需勾选内衬与定位图，强制校验 `snapshot_sha256` 一致并附带 100 mm 打印校准线）。
   - 支持**匿名用户工作区隔离**、**版本历史与一键撤销**、**长思考实时进度与断线自动恢复**。

---

## 三、定量评测与对比证据

### 1. 24 题冻结留出集三路公平评测（`evidence/eval/eval-24-summary.md`）
留出集 `tests/fixtures/eval-holdout-24.json` 在开发前封存（SHA-256：`08a4d335d3abaa345476f22ec238e98e1c9d95eec68543b0862018d187e74e7c`），三组共享同一几何内核与后端门控（实测模型 `mimo-v2.6-flash`）：

| 组别 | 编排与预算 | 不合格题错放（越低越好） | 可做题准确交付 | 该确认题准确追问 | 工具总调用 | 均耗时 (s) |
| --- | --- | :---: | :---: | :---: | :---: | :---: |
| `rules` | 本地规则基线（无 LLM） | 3/12 | 11/12 | 4/4 | 0 | 0.04 |
| `oneshot` | 同模型 + 同工具（`iter=2, calls=3`） | 0/12 | **0/12** | 3/4 | 33 | 7.80 |
| `multiturn` | openJiuwen Workflow + ReAct + Rail（`iter=8, calls=12`） | **1/12** | **11/12** | 3/4 | 64 | 18.64 |

### 2. 同图 × 同批合法桥位 × 双语义意图切换对照（`evidence/v2/bridge-choice-contrast.md`）
同一张缺陷初稿、同一批合法候选桥位、同一 5 维 DFM 门控下，对比确定性规则排序（Baseline 2.5）与 openJiuwen 语义 Agent：

| 用户意图 | 期望桥位 | Baseline 2.5（确定性规则） | openJiuwen 语义 Agent |
| --- | :---: | --- | --- |
| 意图 A：保住上方拱环轮廓（桥位放下方 `south`） | `south` | 选 `east` · DFM 通过 · **违背意图** | 选 `south` · DFM 通过 · **符合意图**（37.1s） |
| 意图 B：保住下方题字区域（桥位放上方 `north`） | `north` | 选 `east` · DFM 通过 · **违背意图** | 选 `north` · DFM 通过 · **符合意图**（31.0s） |

---

## 四、openJiuwen 生态贡献

已将核心通用能力抽离为 **2 项独立可复用资产** 并提交至 **openJiuwen Agentic Hub** 公开审核队列（详见 [`ecosystem/ecosystem_report.md`](ecosystem/ecosystem_report.md)）：
1. **MCP 连接器 `paper-craft-dfm-mcp`（v1.0.0）** — `plugin_id: ceb36ccb19e74392a69f32939318bf1a`（`ecosystem_assets/paper-craft-dfm-mcp/`），支持任意 2D 镂空书签、对折贺卡、纸灯与平面激光切割的确定性 DFM 审计。
2. **通用技能 `craft-dfm-guard`（v1.0.0）** — `plugin_id: 1d028e1a708e489aac419b3a1664e5a8`（`ecosystem_assets/craft-dfm-guard/`），内置标准 DFM 审核规程与零依赖快照哈希导出门控脚本 `verify_dfm_gate.py`。
3. **社区 Issue/PR 贡献草稿**：基于接入 `openjiuwen v0.1.21` 真实踩坑沉淀的 2 份提案见 [`ecosystem/openjiuwen_issue_pr_drafts.md`](ecosystem/openjiuwen_issue_pr_drafts.md)。

---

## 五、快速启动（本地 / 一键脚本 / Docker）

### 方式 1：一键启动脚本（macOS / Linux）
```bash
git clone https://github.com/ranshengru/wenzao-agent.git
cd wenzao-agent
cp .env.example .env   # 可选：填写 WENZAO_BASE_URL / WENZAO_API_KEY / WENZAO_MODEL；不填默认规则模式启动
./start.sh             # 自动创建 .venv、安装依赖并监听 http://127.0.0.1:8767
```

### 方式 2：Docker 一键冷启动
```bash
cp .env.example .env
docker compose up --build -d
curl http://127.0.0.1:8765/api/health
```

详细配置、公网 Nginx 反代、限流配额与测试命令请见 [`docs/deployment.md`](docs/deployment.md)。

---

## 六、仓库目录导航

- `wenzao/`：FastAPI 服务、openJiuwen Workflow/ReAct 编排、`WenzaoConstraintRail`、用户隔离存储、实时进度与限流控制
- `geometry/`：确定性 2D 矢量 DSL 与 5 维 DFM 审计引擎（`vector_dsl.js`、`hexagon_lamp.js`、`worker.mjs`）
- `mcp_server/` & `ecosystem_assets/`：`paper-craft-dfm-mcp` 与 `craft-dfm-guard` 生态资产源码
- `tests/`：自动化测试集（13 项 Node 几何与矢量 DSL 测试 + Python 后端/护栏/MCP/产品主链测试）
- `docs/`：[系统架构设计](docs/architecture.md)、[核心技术方案](docs/technical_solution.md)、[部署与运行说明](docs/deployment.md)、[演示视频分镜脚本](docs/DEMO_VIDEO_STORYBOARD.md)
- `ecosystem/`：[openJiuwen 生态使用与贡献报告](ecosystem/ecosystem_report.md)、[社区 Issue/PR 提案](ecosystem/openjiuwen_issue_pr_drafts.md)
- `evidence/`：24 题留出评测日志、双语义意图桥位对照记录、Agentic Hub 资产包与试制证据

## 七、开源许可与合规声明

本项目采用 [Apache-2.0](LICENSE) 开源许可。第三方开源依赖与许可清单见 [THIRD_PARTY.md](THIRD_PARTY.md)，六棱纸灯既有静态纹样复用边界说明见 [geometry/PROVENANCE.json](geometry/PROVENANCE.json)。
