# 纹造智作（猫猫队）DEMO 阶段详细实施计划

- **赛事**：首届 openJiuwen 智能体创新大赛（复赛 DEMO 开发阶段，80 进 30）
- **版本目标**：`wenzao-agent v1.0.0`（从初赛 `v0.2.0` 升级）
- **计划制定日**：2026-12-03
- **硬性截止日**：**2026-12-27 24:00**（内部锁定 **2026-12-26** 完成打包与上传核验）
- **官方依据**：[DEMO 开发说明](https://developer.huaweicloud.com/competition/information/1300000328/html5)（100 分制：创新与应用价值 30 + 技术与系统设计 30 + openJiuwen 生态使用 20 + openJiuwen 生态贡献 20）

---

## 0. 已锁定的 5 项核心决策（2026-12-08 确认）

| # | 决策项 | 锁定方案 | 状态 |
| --- | --- | --- | --- |
| D1 | **产品范围** | **双模式**：默认主推「六棱纸灯」，保留「经典四面外壳」切换，36 项历史测试全部保留 | 已锁定 |
| D2 | **公网在线体验 URL** | **腾讯云部署真实 `wenzao-agent`**（如 `https://project.zhangtim.cn/agent/`，带限流与规则兜底）+ **本地 Docker / 一键启动** | 已锁定 |
| D3 | **openJiuwen 生态深度** | **`Workflow`（阶段编排）+ `ReActAgent`（推理修补）+ `AgentRail`（原生硬约束拦截轨）+ `MCPTool`（标准几何连接器）**全部跑在真实主链路 | 已锁定 |
| D4 | **Agentic Hub 资产数量** | **3 个互补资产**（1 MCP 连接器 + 1 Skill + 1 Swarm Skill）+ **1–2 个 `openJiuwen-ai` 社区 Issue/PR** | 已锁定 |
| D5 | **GitHub 个人源码仓** | **先私有仓开发**，严控 `.env` 不入库，**12/25 提交前转为公开**供评委直接访问 | 已锁定 |

---

## 1. 范围边界与合规红线（防止蔓延、规避扣分）

### 1.1 明确要做的事（In Scope）
1. **六棱纸灯全流程约束型 Agent**：支持 6 种纹样（竹影/麦浪/蕨影/花窗/流云/山月）、3 档疏密、高度 140–220 mm、对角宽 80–110 mm、缩放/换版/桥宽；锁定灯身结构与 F1/F2 折线 4 mm 安全带、J1/J2 10 mm 胶舌与 A4 边界；冲突时挂起等待人工确认；通过后分级解锁 **2 页 A4 空白试折版**与 **5 页 A4 完整版**。
2. **openJiuwen v0.1.21 深度主链路**：真实使用 `Workflow`、`ReActAgent`、`AgentRail`、`MCPTool`（连接本地 `paper-craft-dfm-mcp`），并保留 `rules` 确定性基线用于无 Key 体验与 AB 对比评测。
3. **Web 交互与 30 分钟稳定运行**：预设一键示例、双模式切换、可视化约束安全带预览、人工确认按钮、版本历史与导出复算、Docker 镜像与一键启动脚本。
4. **openJiuwen 生态反哺**：在 [Agentic Hub](https://agentichub.openjiuwen.com/) 真实发布可运行资产，并在 `JiuwenSwarm` 中实测安装运行；向 `openJiuwen-ai` 提 1–2 个真实 Issue / PR。
5. **真实验证与五件套交付**：15–20 条独立留出评测集对比报告、已完成的六棱纸灯实物实拍证据整合、3–4 分钟 1080P 真实录屏、18–22 页答辩 PPT、按官网 4.2 节目录结构的 `DEMO-猫猫队-纹造智作.zip`。

### 1.2 明确不做的事（Out of Scope）
- **不把 24 款全造型全部接进 Agent**：首轮严格聚焦**六棱纸灯 + 经典四面外壳**，把约束修补、人工确认、试折/完整双导出与评测做深做稳（与初赛 26 页 PPT 承诺一致）。
- **不做重型 3D WebGL 编辑器搬运**：Web 端主打“自然语言需求 → Agent 编排轨迹 → 约束安全带平面预览 → 人工确认 → A4 纸样导出”，保持轻量稳定、零 WebGL 崩溃风险（3D 造型展示由既有工坊承担，边界清晰）。
- **不做任意图片/照片转纸样或自由手绘 CAD**：超出范围的需求由前置守卫明确拦截并引导。

### 1.3 既有项目复用与合规红线（必须严格遵守）
- **与 OPC「纹造工坊」划清边界**：在 `README.md`、`docs/technical_solution.md`、`docs/CONTRIBUTIONS.md` 和答辩 PPT 中明确区分：
  - **既有复用底座**：来自 `wenzao-workshop` 的参数化平面几何与六棱纸灯展开公式（全部在 `geometry/PROVENANCE.json` 登记来源与哈希）；
  - **本次 openJiuwen 新增原创**：约束锚点与折线/接缝定量 DFM 审计、通用 2D 切割 DFM MCP Server、openJiuwen `Workflow + ReActAgent + AgentRail` 编排与 HITL 门控、留出集评测框架、Agentic Hub 生态资产。
- **密钥与隐私零泄露**：`.env`、API Key、服务器密码、身份证/手机号等绝不进入 Git、截图、视频或提交包。
- **所有指标真实可复现**：不造假成功率、不伪造调用轨迹；所有数字均可由 `tools/` 下脚本现场复算。

---

## 2. 当前进度总览（截至 2026-12-03）

| 里程碑 | 内容 | 当前状态 | 对应提交 / 产出 |
| --- | --- | --- | --- |
| **M0** | 规则调研、本地 Git 初始化、实物照归档、`openjiuwen==0.1.21` 升级与 36 项基线测试验证 | **已完成** | `f5f1d2d`、`419352c`、[evidence/physical/](file:///Users/apple/Developer/python-apps/wenzao-agent/evidence/physical) |
| **M1** | 六棱纸灯 DFM 几何内核 + 通用 2D DFM 审计 + `paper-craft-dfm-mcp`（FastMCP）+ Node/Python 测试 | **已完成** | `10cda28`（7/7 Node + 22/22 Python 通过） |
| **M2** | 后端双产品模式 API + openJiuwen v0.1.21 `Workflow` + `ReActAgent` + `AgentRail` + `MCPTool` 编排 | **下一步** | `wenzao/engine.py`, `wenzao/jiuwen.py`, `wenzao/rails.py`, `wenzao/server.py` |
| **M3** | Web UI v1.0（六棱主模式、约束安全带预览、一键示例、试折/完整双导出）+ Docker 与 30 分钟稳态压测 | 待开始 | `web/`, `Dockerfile`, `docker-compose.yml` |
| **M4** | Agentic Hub 生态资产打包、本地校验、线上发布 + `JiuwenSwarm` 实测 + `openJiuwen-ai` Issue/PR | 待开始 | `ecosystem_assets/`, Agentic Hub 公开链接, GitHub PR 链接 |
| **M5** | 15–20 条独立留出集评测（规则 vs openJiuwen Agent）+ 实物验证整理 + 线上体验部署（若选 D2-B） | 待开始 | `evidence/eval_v1/`, `docs/PHYSICAL_VALIDATION.md` |
| **M6** | 录屏制作 `demo_video.mp4` + 编写新版五件套文档与 `defense.pptx` | 待开始 | `docs/`, `ecosystem/ecosystem_report.md`, `presentation/defense.pptx` |
| **M7** | 清洁环境克隆复现自查 + 密钥扫描 + 打包 `DEMO-猫猫队-纹造智作.zip` + 官网上传回执 | 待开始 | `DEMO-猫猫队-纹造智作.zip` + 上传回执 |

---

## 3. 五大核心模块详细技术规格与验收标准（DoD）

### 模块 A：双产品模式与后端约束引擎（M2）
- **数据模型**：任务新增 `product_type: "hexagon_lamp" | "flat_shell"`（默认 `hexagon_lamp`）。
- **六棱纸灯支持参数与锁定机制**：
  - 结构参数（`lockStructure=True` 时作为初始锚点锁定，任何改动需用户点击「允许调整灯身结构」显式确认）：`height`（140–220 mm）、`width`（80–110 mm）、`creaseClearance`（默认 4.0 mm）。
  - 纹样参数（未锁定时 Agent 可在合法区间内自动优化）：`form`（6 种）、`density`（`sparse`/`balanced`/`lush`）、`motifScale`（0.80–1.15）、`variation`（0–99）、`bridgeWidth`（1.2–4.2 mm，花窗使用）。
- **新增 / 扩展 API**：
  - `POST /api/tasks` & `POST /api/tasks/{id}/revise`：支持 `product_type`、六棱参数、`unlock_structure`（结构解锁确认）与 `unlock_protection`（经典模式中心解锁确认）。
  - `GET /api/tasks/{id}/print?mode=trial|full`：六棱模式下 `trial` 返回 2 页无镂空试折版（需 `trial_ready=true`），`full` 返回 5 页完整版（需 `full_ready=true` 且实时重算 SHA-256 一致）。
  - `GET /api/tasks/{id}/export.svg?sheet=a|b|trial_a`：按页下载 A4 可裁切 SVG。
  - `GET /api/health`：供 Docker / 在线部署与 30 分钟稳定性探测使用。
- **验收标准（DoD）**：
  - 全部旧版 36 项测试保持 100% 通过；
  - 新增 ≥15 项六棱 API 与约束反例测试（结构锁定拦截、显式解锁放行、花窗窄桥拦截、超 A4 尺寸拦截、试折版与完整版分级门控）。

### 模块 B：openJiuwen `v0.1.21` 深度核心链路（M2）
- **架构落地（四个真实框架能力全部跑在主链路）**：
  1. **`Workflow`（`openjiuwen.core.workflow`）**：构建 4 阶段确定性工作流图 `Start → ScopeAndLockComponent → DesignReActComponent → IndependentAuditComponent → End`，用框架图执行器管理阶段流转与状态交接，避免单 Agent 跳过前置检查或越权宣布通过。
  2. **`WenzaoConstraintRail(AgentRail)`（`openjiuwen.core.single_agent.rail`）**：基于 openJiuwen 原生 Rail 生命周期钩子实现确定性护栏——在 `before_tool_call` 拦截越权参数（篡改锁定结构/保护区、超调用预算、待确认后继续修改），在 `after_tool_call` 记录结构化轨迹与审计哈希。
  3. **`ReActAgent`（`openjiuwen.core.single_agent`）**：在 `DesignReActComponent` 中负责自然语言意图解析、六棱/经典工具选择、花窗修补及非锁定参数优化。
  4. **`MCPTool` / `StdioClient`（`openjiuwen.core.foundation.tool`）**：支持通过 `McpServerConfig` 直接挂载本地 `mcp_server/paper_craft_dfm_mcp.py` 提供的标准 MCP 工具，实现“Web DEMO 与 JiuwenSwarm 共享同一套几何审计工具层”。
- **验收标准（DoD）**：
  - 协议夹具测试验证 `Workflow + ReActAgent + WenzaoConstraintRail` 全链路通过；
  - 真实模型（如 MiMo `mimo-v2.6-flash`）跑通至少 3 条六棱场景（正常生成、结构锁定冲突挂起→人工确认继续、花窗窄桥提醒）；
  - 任务返回体 `agent` 字段清晰展示 `workflow_stages`、`rail_events`、`mcp_enabled` 与 `openjiuwen` 版本号 `0.1.21`。

### 模块 C：Web 体验升级、容器化与稳定性（M3）
- **Web 界面改动（`web/index.html`, `web/app.js`, `web/styles.css`）**：
  - 顶部增加产品形态切换：**六棱纸灯（推荐 · 5 页全套 / 2 页试折）** vs **经典四面外壳（2 页 A4）**；
  - 提供 **4 个一键示例任务卡片**（点一下即填好需求与约束，降低评委操作成本）：
    1. `月下竹影 · 新手入门六棱灯`（展示标准生成 + 折线 4mm 安全带 + 试折/完整双导出）
    2. `月轮花窗 · 锁定结构防误改`（展示花窗连接桥 + 改尺寸时触发结构锁定人工确认）
    3. `细桥冲突 · 1.4mm 桥宽告警拦截`（展示不暗中放宽锁定参数、禁止导出完整版但允许先试折）
    4. `经典团花 · 中心保护人工确认`（保留初赛代表案例）
  - 结果区展示：**openJiuwen 编排阶段徽标（Workflow + Rail + MCP）**、**折线最小安全距离 / 胶舌边距 / A4 边界指标卡**、**2 页试折打印 / 5 页完整打印双按钮**、以及**实物对照参考折叠卡**（展示归档的六棱纸灯点亮实拍图与 100mm 校准说明）。
- **部署与稳定性**：
  - 新增 `Dockerfile`、`docker-compose.yml` 与更新后的 `启动纹造智作.command`；
  - 新增 `tools/soak_test.py`：持续 30 分钟模拟多评委并发轮流创建任务、修改、导出，验证内存无泄漏、Node 子进程不僵死、错误率 0%。
- **验收标准（DoD）**：
  - 桌面端（1440×900）与移动端（390×844）无布局溢出、无控制台报错；
  - `docker build` & `docker run` 一键启动通过；
  - 30 分钟稳定性压测报告保存至 `evidence/soak-test-report.json`。

### 模块 D：openJiuwen 生态资产发布与社区 PR（M4）
在仓库内新建 `ecosystem_assets/` 目录，严格按 [Agentic Hub 发布规范](https://agentichub.openjiuwen.com/publish-guide) 维护 3 个可独立安装运行的资产包：

1. **`ecosystem_assets/paper-craft-dfm-mcp/`（Agentic Hub 类型：连接器 `agent-mcp`）**
   - 包含：`manifest.json`（`package_type: "mcp"`, `integration.type: "stdio-mcp"`, 中英示例）、`mcp.json`、`icon.png`、`README.md` 及独立启动入口；
   - 复用价值：任何纸艺、激光切割、木工/亚克力镂空、包装刀版 Agent 都可直接调用 `audit_2d_cutout_dfm` 检查孤岛、折线安全带与 A4 越界。
2. **`ecosystem_assets/craft-dfm-guard/`（Agentic Hub 类型：`Skill`）**
   - 包含：`SKILL.md`（合法 YAML frontmatter）、`scripts/check_dfm_contract.py`、`references/dfm-checklist.md`；
   - 复用价值：通用“硬约束锁定 + 独立工具复检 + 人工确认门控 + 导出哈希复算”设计守卫技能，可直接导入 `JiuwenSwarm`。
3. **`ecosystem_assets/paper-lamp-design-swarm/`（Agentic Hub 类型：`Swarm Skills`）**
   - 严格 5 文件标准：`SKILL.md`（`kind: swarm-skill`, 4 roles）、`roles/requirement-planner.md`、`roles/pattern-designer.md`、`roles/dfm-auditor.md`、`roles/human-gatekeeper.md`（`kind: human_agent`）、`workflow.md`（含 Mermaid 图）、`bind.md`、`dependencies.yaml`；
   - 本地用 `validate_swarmskill.py` 或 `/teamskills validate` 校验 0 错误后发布。
4. **开源社区 Issue / PR（提给 `openJiuwen-ai/agent-core` 或 `jiuwenswarm`）**
   - 候选 1（已复现）：修复 `agent-core` 在 Python 3.12 / Pydantic v2 下的 `ConnectorPoolConfig` / `SessionConfig` `ConfigDict` 迁移与 `ssl_utils.py` `TLSVersion.TLSv1_2` 弃用警告；
   - 候选 2（M2 开发中收集）：实际集成 `Workflow + AgentRail + MCPTool` 时遇到的真实文档/边界 bug 修复。
- **验收标准（DoD）**：
  - 3 个资产在 **12/18 前** 提交至 Agentic Hub，留足平台审核周期，拿到公开可访问链接；
  - 在 `JiuwenSwarm` 中实际安装并运行至少 1 个自研资产，保留运行截图与录屏；
  - 至少 1 个 Issue + 1 个 PR 链接可公开访问。

### 模块 E：真实验证与最终 DEMO 五件套（M5–M7）
1. **独立留出评测集（`tests/fixtures/eval-holdout-v1.json` + `tools/run_eval.py`）**：
   - 18 条从未用于调参的测试任务（覆盖六棱正常、结构锁定冲突、窄桥警告、超 A4 拦截、多纹样歧义、否定句、经典外壳等），分别跑 **本地规则基线** 与 **openJiuwen v0.1.21 Agent**，输出客观指标（约束遵守率、独立审计拦截率、任务通过率、平均耗时与工具调用次数）。
2. **实物闭环证据（`docs/PHYSICAL_VALIDATION.md`）**：
   - 整合两张六棱纸灯实拍图（[closeup](file:///Users/apple/Developer/python-apps/wenzao-agent/evidence/physical/hexagon-bamboo-lit-closeup.jpg)、[desk](file:///Users/apple/Developer/python-apps/wenzao-agent/evidence/physical/hexagon-bamboo-lit-desk.jpg)），如实记录所用纸材、A4 100% 打印、F1/F2 折线与 J1/J2 胶接体验及仍存在的改进点（不夸大、不伪造未测数据）。
3. **DEMO 演示视频（`demo/demo_video.mp4`）**：
   - 1080P、MP4、**3 分 30 秒左右**（同时兼容旧版 3–5 分钟口径）、≤500 MB、清晰语音旁白 + 硬字幕；
   - 分镜结构：
     - `0:00–0:25` 痛点与实物亮灯开场（直接放六棱纸灯实拍图+问题引入）
     - `0:25–1:15` 场景 1：自然语言生成「月下竹影」六棱灯，展示 openJiuwen `Workflow + ReActAgent + Rail + MCP` 轨迹、4mm 折线安全带与 2 页试折 / 5 页完整双导出
     - `1:15–2:15` 场景 2：锁定灯身结构后要求改尺寸 / 花窗窄桥冲突 → Rail 拦截挂起 → 用户显式确认后版本 2 复检通过
     - `2:15–2:55` 场景 3：openJiuwen 生态联动——在 `JiuwenSwarm` 中直接调用发布的 `paper-craft-dfm-mcp` / `Swarm Skill` 完成多角色协作审计
     - `2:55–3:30` 18 条评测对比数据 + Agentic Hub 链接 + 社区 PR + 能力边界诚实声明
4. **最终提交包目录（`DEMO-猫猫队-纹造智作.zip`，严格按官网 4.2 节）**：
   ```text
   DEMO-猫猫队-纹造智作/
   ├── docs/
   │   ├── architecture.md         # 系统架构设计（含 Mermaid/矢量架构图）
   │   ├── technical_solution.md   # 核心技术方案、留出集评测与实物试折记录
   │   └── deployment.md           # Docker / 本地 / 在线部署与 30 分钟压测报告
   ├── demo/
   │   └── demo_video.mp4          # 1080P 实录演示视频（3–4 分钟）
   ├── ecosystem/
   │   └── ecosystem_report.md     # openJiuwen 使用链路 + Agentic Hub 链接 + PR/Issue 链接
   ├── presentation/
   │   └── defense.pptx            # 18–22 页决赛答辩 PPT
   └── README.md                   # 个人 GitHub 源码仓地址、在线体验 URL、快速启动与贡献披露
   ```

---

## 4. 明确分工：AI 执行 vs 队长本人操作

| 负责方 | 具体事项 |
| --- | --- |
| **AI（可直接推进）** | 编写全部后端/几何/MCP/openJiuwen 编排/前端/Docker 代码与自动化测试；打包 3 套 Agentic Hub 资产并通过本地校验脚本；起草社区 Issue/PR 补丁与说明；跑 18 条留出集评测与 30 分钟压测；编写 `docs/`、`ecosystem_report.md`、`README.md` 与 `defense.pptx`；编写 `tools/package_demo.py` 自动打包与密钥扫描。 |
| **队长本人（需账号/权限/实物操作）** | ① 确认第 0 节 5 个决策项；<br>② 提供/创建个人 GitHub 仓库地址（并决定何时公开）；<br>③ 登录 Agentic Hub 上传提交 3 个已打包校验好的资产（OAuth 登录 + 点击发布）；<br>④ 签署 openJiuwen CLA 并点击提交整理好的 GitHub Issue / PR；<br>⑤ 提供六棱纸灯实物制作参数记录（纸张克重/实测耗时/是否有返工，如实记录即可）；<br>⑥ 审核终版视频与 PPT，并登录华为云平台勾选条款上传 `DEMO-猫猫队-纹造智作.zip`。 |

---

## 5. 逐日冲刺节奏表（2026-12-08 → 2026-12-27）

| 日期 | 里程碑 | 核心目标 | 里程碑验收标志 |
| --- | --- | --- | --- |
| **12/03（已完成）** | M0 + M1 | Git 基线、`openjiuwen 0.1.21`、六棱 DFM 内核与 `paper-craft-dfm-mcp` | 7 Node + 35 Python 测试绿灯，3 条 Git commit |
| **12/08 – 12/11** | **M2** | 双产品后端 + `Workflow + ReActAgent + AgentRail + MCPTool` 编排 | 全套测试 ≥50 项通过 + 真实模型跑通 3 条六棱场景 |
| **12/12 – 12/14** | **M3** | Web UI v1.0 + Docker + 30 分钟稳态压测 | 浏览器端到端验收 + Docker 一键跑通 + 30min 压测 0 错误 |
| **12/15 – 12/17** | **M4** | 3 套 Agentic Hub 资产打包校验发布 + `JiuwenSwarm` 实测 + 社区 PR | 3 个资产提审（预留 10 天审核缓冲）+ ≥1 PR/Issue 链接生效 |
| **12/18 – 12/20** | **M5** | 18 条留出集评测 + 实物验证文档 + 腾讯云公网在线部署 | `evidence/eval_v1/` 报告落盘 + 公网 `/agent/` 可访问 |
| **12/21 – 12/24** | **M6** | 实录 `demo_video.mp4` + `docs/` + `ecosystem_report.md` + `defense.pptx` | 五件套初稿齐备、逐页渲染检查与视频解码通过 |
| **12/25 – 12/26** | **M7** | 个人 GitHub 仓公开 + 干净环境复现 + 密钥扫描 + 打包上传 `DEMO-猫猫队-纹造智作.zip` | 官网出现提交记录与上传回执，比 12/27 提前 1 天封版 |
| **12/27** | 缓冲日 | 仅做应急微调与查漏补缺（利用剩余上传次数） | 安心等待 12/28–31 DEMO 评审 |
