# 纹造智作（猫猫队）DEMO 阶段完整作战规划

- **赛事**：首届 openJiuwen 智能体创新大赛（复赛 DEMO 开发阶段，80 进 30 决赛）
- **目标版本**：`wenzao-agent v1.0.0`（初赛提交版为 `v0.2.0`）
- **规划定稿日**：2026-12-08
- **硬性截止日**：**2026-12-27 24:00**（内部封版与首次上传锁定 **2026-12-26**，12/27 留作缓冲）
- **官方评测依据**：[DEMO 开发说明](https://developer.huaweicloud.com/competition/information/1300000328/html5)（100 分制：创新与应用价值 **30** + 技术与系统设计 **30** + openJiuwen 生态使用 **20** + openJiuwen 生态贡献 **20**）

---

## 一、核心产品定位：这个 Agent 到底是干啥用的？

### 1.1 一句话定位
- **既有「纹造工坊」（普通网页）** = 参数化画图工具（用户自己调滑块、自己判断能不能做、剪坏自己担责）。
- **本次「纹造智作」（Agent）** = **懂纸艺可制造性（DFM）红线的 AI 制版审核员与自动修补师**。

### 1.2 目标用户与真实痛点
- **面向谁**：不懂 CAD、没有激光切割机、只想用**家用 A4 打印机 + 剪刀/美工刀**做出实体纸灯的**手作新手与校园手工活动组织者**。
- **为什么普通大模型和传统表单脚本都搞不定？**
  - **普通大模型直接画图/改参数会翻车**：画出一剪就散架的悬空纸片（孤岛）、把切口压到折线上导致一折就撕、或者为了迎合用户偷偷放宽用户锁定的尺寸/桥宽，还口头宣称“已完美通过”。
  - **传统写死表单/脚本搞不定**：听不懂自然语言的模糊需求、否定句与多轮修改，也无法在几何报错后动态权衡“该加连接桥、该调未锁定参数、还是停下来向人确认”。

### 1.3 Agent 的 4 步核心闭环（正面回应“是不是大模型填表单”）
1. **意图解析 + 硬约束锁定**：把模糊自然语言转为合法纸灯参数，把用户明确不让动的条件（灯身结构尺寸、F1/F2 折线、J1/J2 胶舌、中心保护区、指定桥宽）锁成不可违背的硬边界。
2. **多步试错与自动修补**：调用真实几何引擎算连通性（孤岛）、实测切口到折线的最小距离（≥4 mm）、检查 14 mm 胶舌区与 A4 打印边界；发现孤岛或告警时，自主尝试加连接桥或在**未锁定参数**内微调，**每次改动必须重新独立复检**。
3. **冲突博弈与人工门控（HITL）**：一旦用户锁定条件与可制造性冲突（如“锁定结构尺寸却改高度”、“锁定 1.4 mm 过窄桥宽”或“锁定中心保护却无法连通”），**绝不暗中放宽、绝不口头判通过**，而是挂起任务说明冲突原因，等用户点击显式确认按钮后再进入下一版本。
4. **分级门控交付 + 通用 2D 审计外延**：
   - 未通过完整复检时**锁死 5 页完整版**（避免新手花 1 小时剪完镂空才发现结构不对），但允许先导出 **2 页无镂空试折版** 核对折线与接缝；复检哈希一致通过后才解锁 **5 页完整版（外壳 + 透光内衬 + 桌面定位图）**。
   - 同时通过标准 MCP 工具 `audit_2d_cutout_dfm` 支持**任意 2D 纸艺/激光切割多边形切口的可制造性审计**，跳出“只能做 6 种固定模板”的局限。

---

## 二、已锁定的 5 项顶层决策（2026-12-08 确认）

| # | 决策项 | 锁定方案 | 理由 |
| --- | --- | --- | --- |
| D1 | **产品范围** | **双模式**：默认主推「六棱纸灯」（6 纹样），保留「经典四面外壳」（3 纹样）切换 | 兑现初赛 26 页 PPT 承诺 + 对齐已做好的六棱纸灯实物照片 + 完整保留原有 36 项基线测试 |
| D2 | **公网在线体验 URL** | **腾讯云部署真实 `wenzao-agent`**（如 `https://project.zhangtim.cn/agent/`，带限流与规则模式兜底）+ **本地 Docker / 一键启动** | 现有 `/workshop/` 是纯静态工坊不含 Agent；提供免部署直点 URL 能大幅提升评委体验分 |
| D3 | **openJiuwen 生态深度** | 基于 **`openjiuwen v0.1.21`**，让 **`Workflow` + `ReActAgent` + `WenzaoConstraintRail` + `MCPTool`** 全部跑在真实主链路，并把编排与护栏轨迹透出到 Web 界面 | 避免“只画在 PPT 里的套壳”，把 20 分生态使用打扎实 |
| D4 | **openJiuwen 生态贡献（聚焦精品）** | **2 个高复用 Agentic Hub 精品资产**（`paper-craft-dfm-mcp` 连接器 + `paper-lamp-design-swarm` 5 文件标准 Swarm Skill）+ **1–2 个 `openJiuwen-ai` 真实 Issue/PR** | 官方明确“看质量与复用价值，不以数量论高低”；聚焦 2 个硬资产更稳、更容易在 12/15 前过审 |
| D5 | **GitHub 个人源码仓** | **先私有仓开发**，严控 `.env` 不入库；**12/25 提交前转为公开**供评委直接访问 | 满足官网 4.1 节“源码放个人 GitHub/AtomGit 仓、不打进 ZIP”与连续 Git 历史要求 |

---

## 三、每个模块的明确用途（拒绝无意义堆砌）

| 模块 / 产出 | 文件位置 | 白话用途（给谁用、解决什么） | 对应评分维度 |
| --- | --- | --- | --- |
| **1. 六棱纸灯 DFM 几何内核** | [geometry/hexagon_lamp.js](file:///Users/apple/Developer/python-apps/wenzao-agent/geometry/hexagon_lamp.js) | 计算六棱 A/B 外壳、F1/F2 折线 4 mm 安全带、J1/J2 10 mm 胶舌、孤岛、A4 边界，生成 2 页试折 / 5 页完整纸样 | 创新 (30) + 技术 (30) |
| **2. 双产品后端与分级门控 API** | [wenzao/hexagon_engine.py](file:///Users/apple/Developer/python-apps/wenzao-agent/wenzao/hexagon_engine.py)<br>[wenzao/server.py](file:///Users/apple/Developer/python-apps/wenzao-agent/wenzao/server.py) | 统一提供规则基线与 Agent 模式接口、结构/中心锚点锁定、导出前哈希二次复算、`/api/health` | 技术 (30) |
| **3. openJiuwen 3 阶段 Workflow** | [wenzao/jiuwen.py](file:///Users/apple/Developer/python-apps/wenzao-agent/wenzao/jiuwen.py) | 把任务硬拆为 `ScopeAndLock → DesignReAct → IndependentAudit`，防止模型跳过检查口头判通过 | 生态使用 (20) + 技术 (30) |
| **4. 原生 `WenzaoConstraintRail`** | [wenzao/rails.py](file:///Users/apple/Developer/python-apps/wenzao-agent/wenzao/rails.py) | 基于 `openjiuwen v0.1.21` `AgentRail` 的安检门：观测/记录工具调用、卡死预算与待确认状态并透出前端 | 生态使用 (20) |
| **5. 通用 2D DFM MCP 连接器** | [mcp_server/paper_craft_dfm_mcp.py](file:///Users/apple/Developer/python-apps/wenzao-agent/mcp_server/paper_craft_dfm_mcp.py) | 标准 `stdio-mcp` 服务，支持任意 2D 切口/激光切割/纸艺的孤岛、折线避让与 A4 校验，可直接发布至 Agentic Hub | 生态贡献 (20) + 生态使用 (20) |
| **6. 纸灯协同设计 Swarm Skill** | `ecosystem_assets/paper-lamp-design-swarm/` | 5 文件标准蜂群技能（规划→设计→审计→`human_agent` 人工确认），可在 `JiuwenSwarm` 中一键拉起运行 | 生态贡献 (20) |
| **7. Web UI v1.0 + Docker + 压测** | `web/`、`Dockerfile`、`tools/soak_test.py` | 一键场景体验、约束安全带高亮、openJiuwen 阶段/护栏可视化、实物亮灯对照、稳定运行 ≥30 分钟 | 创新 (30) + 技术 (30) |
| **8. 留出集评测 + 实物闭环** | `tests/fixtures/eval-holdout-v1.json`<br>[evidence/physical/](file:///Users/apple/Developer/python-apps/wenzao-agent/evidence/physical) | 18 条独立测试集对比规则 vs Agent 真实指标；整合已做好的月下竹影六棱纸灯点亮实拍，补齐实物闭环 | 创新 (30) + 技术 (30) |

---

## 四、范围边界与合规红线

### 4.1 明确不做的事（Out of Scope）
- **不把纹造工坊的 24 款造型全搬进 Agent**：首轮严格聚焦「六棱纸灯 + 经典四面外壳」，把约束修补、冲突博弈与试折/完整门控做深做稳。
- **不在 Agent 网页里重造重型 3D WebGL 编辑器**：主界面聚焦“需求 → 编排与护栏轨迹 → 安全带平面预览 → 人工确认 → A4 导出”，轻量稳定、零 WebGL 崩溃。
- **不做照片转纸样 / 任意三维模型导入**：超出范围的需求由前置检查明确拦截并引导。

### 4.2 既有项目复用与安全红线
1. **与 OPC「纹造工坊」划清边界**：在 `README.md`、`docs/technical_solution.md`、`docs/CONTRIBUTIONS.md` 和答辩 PPT 中如实披露：
   - **既有复用底座**：平面几何与六棱纸灯展开公式来自本地 `wenzao-workshop`（在 `geometry/PROVENANCE.json` 登记来源与哈希）；
   - **本次 openJiuwen 新增原创**：结构锚点锁与折线/接缝定量 DFM 审计、通用 2D DFM MCP 连接器、openJiuwen `Workflow + ReActAgent + AgentRail` 编排与 HITL 门控、18 条留出集评测框架、Agentic Hub 生态资产与社区 PR。
2. **零泄露**：`.env`、API Key、服务器凭据、手机号/身份证号绝不进入 Git、截图、录屏或提交 ZIP。
3. **零造假**：所有评测数字、调用轨迹和实物状态全部真实可复算；未验证纸张克重或批量用户实验的部分如实写明边界。

---

## 五、全阶段里程碑规格与验收标准（M0 → M7）

### M0 & M1 & M2（已完成 ✅，截至 2026-12-08）
- `f5f1d2d`：Git 仓库初始化 + 两张六棱纸灯实物照归档至 [`evidence/physical/`](file:///Users/apple/Developer/python-apps/wenzao-agent/evidence/physical)。
- `419352c`：重建 `.venv` 升级至 `openjiuwen==0.1.21`（含 `fastmcp==3.4.12`），36/36 基线测试全绿。
- `10cda28`：完成 [geometry/hexagon_lamp.js](file:///Users/apple/Developer/python-apps/wenzao-agent/geometry/hexagon_lamp.js)、[mcp_server/paper_craft_dfm_mcp.py](file:///Users/apple/Developer/python-apps/wenzao-agent/mcp_server/paper_craft_dfm_mcp.py) 及 Node/MCP 测试。
- `de2b234`：完成双产品后端与 `openjiuwen v0.1.21` `Workflow + ReActAgent + WenzaoConstraintRail` 真实编排，**49/49 项测试全绿**（7 Node + 42 Python）。

---

### M3：Web UI v1.0 + Docker 容器化 + 30 分钟稳态压测（12/09 – 12/11）
- **改动文件**：`web/index.html`、`web/app.js`、`web/styles.css`、`Dockerfile`、`docker-compose.yml`、`tools/soak_test.py`、更新 `geometry/PROVENANCE.json`。
- **关键功能**：
  1. 顶部双模式切换：**六棱纸灯（默认）** / **经典四面外壳**；
  2. **4 个一键示例任务**（直击“为什么非用 Agent 不可”）：
     - `月下竹影 · 六棱新手入门`（标准生成 + 4 mm 折线安全带 + 试折/完整双导出）
     - `月轮花窗 · 自动孤岛修补`（展示“检测孤岛 → 加桥 → 二次复检 → 解锁导出”多步闭环）
     - `细桥冲突 · 1.4 mm 锁定拦截`（展示不暗中放宽锁定参数：拦截 5 页完整版，仅开放 2 页试折版）
     - `结构锁定 · 改尺寸人工确认`（或经典团花中心锁定：展示冲突挂起 → 点按钮确认 → 版本 2 通过）
  3. 结果区新增：**openJiuwen 编排徽标（`Workflow 3 阶段` + `WenzaoConstraintRail` 观测数 + `MCP` 标识）**、六棱专属指标卡（孤岛 / 最小折线距 / 接缝边距 / A4 边界）、**「打印 2 页试折版」与「打印 5 页完整版」双按钮**、以及**实物对照参考折叠区**（展示 `evidence/physical/` 两张实拍图）。
  4. 容器化与压测：`Dockerfile`（Python 3.12 + Node 22 多环境一键启动）+ `tools/soak_test.py`（模拟多评委轮流请求 ≥30 分钟，输出 `evidence/soak-test-report.json`）。
- **验收标准（DoD）**：
  - `node --check web/app.js` + 全套 `pytest` + `npm test` 通过；
  - 浏览器实测桌面（1440×900）与移动端（390×844）4 个示例场景零报错、无溢出；
  - `docker build` & `docker run` 成功访问 `/api/health` 与首页；
  - 30 分钟压测错误率为 0%、无内存/子进程泄漏。

---

### M4：Agentic Hub 2 大精品资产发布 + 社区 Issue/PR（12/12 – 12/15，抢审核窗口！）
- **改动目录**：仓库内新建 `ecosystem_assets/`：
  1. **`ecosystem_assets/paper-craft-dfm-mcp/`（Agentic Hub 类型：连接器 `agent-mcp`）**
     - 文件：`manifest.json`（`package_type: "mcp"`, `integration.type: "stdio-mcp"`, 中英示例）、`mcp.json`、`icon.png`、`README.md`、可独立打包/运行的 server 入口；
     - 通用性卖点：任意 2D 纸艺、剪纸、激光切割、木工/亚克力镂空、包装刀版 Agent 皆可接入调用 `audit_2d_cutout_dfm`。
  2. **`ecosystem_assets/paper-lamp-design-swarm/`（Agentic Hub 类型：`Swarm Skills`）**
     - 严格 5 文件标准：`SKILL.md`（`kind: swarm-skill`, 4 roles）、`roles/requirement-planner.md`、`roles/pattern-designer.md`、`roles/dfm-auditor.md`、`roles/human-gatekeeper.md`（`kind: human_agent`）、`workflow.md`（含 Mermaid 流程图）、`bind.md`、`dependencies.yaml`；
     - 本地用 `validate_swarmskill.py` 或 `/teamskills validate` 校验 0 错误。
  3. **开源社区 Issue / PR（提给 `openJiuwen-ai/agent-core`）**
     - 优先提交已复现且带最小测试的真实修复（如 Python 3.12 下 `ConnectorPoolConfig`/`SessionConfig` Pydantic v2 `ConfigDict` 迁移、`ssl_utils.py` `TLSVersion.TLSv1_2` 弃用修复，或 M2/M3 集成 `Workflow`/`AgentRail`/`MCPTool` 中遇到的真实边界问题）。
- **验收标准（DoD）**：
  - **12/15 前**完成 2 个资产上传提审（留出 10+ 天审核缓冲），拿到 Agentic Hub 公开链接；
  - 在本地 `JiuwenSwarm` 中真实安装并运行我们发布的资产，留存运行截图与录屏片段；
  - 拿到至少 1 个公开可访问的 `openJiuwen-ai` Issue / PR 链接。

---

### M5：18 条留出集评测 + 实物文档 + 腾讯云公网部署（12/16 – 12/19）
- **改动文件**：`tests/fixtures/eval-holdout-v1.json`、`tools/run_eval.py`、`evidence/eval_v1/`、`docs/PHYSICAL_VALIDATION.md`。
- **核心任务**：
  1. **18 条独立留出测试集**：覆盖六棱自然描述、月轮花窗孤岛修补、窄桥锁定拦截、结构锁定冲突+人工确认、超 A4 拦截、多纹样歧义、否定句、经典四面外壳等，分别跑 **本地规则基线** 与 **openJiuwen v0.1.21 Agent**（如有多个模型 Key 可做多模型对比），输出结构化 JSON/Markdown 报告（约束遵守率、独立审计拦截率、任务通过率、平均耗时与工具调用次数）。
  2. **实物闭环文档**：整合两张月下竹影六棱灯点亮实拍图，如实记录纸材、A4 100% 打印校准、F1/F2 折线与 J1/J2 粘接体验及已知边界。
  3. **腾讯云公网部署**：将 `wenzao-agent`（Docker 或 systemd + Nginx 反代）部署到腾讯云 `https://project.zhangtim.cn/agent/`（配置 `WENZAO_ALLOWED_HOSTS=project.zhangtim.cn`、请求频率限制、默认规则模式兜底或受限额保护的 Agent 模式），验证公网可稳定访问。
- **验收标准（DoD）**：
  - `evidence/eval_v1/report.json` 与 `report.md` 落盘且可一键复算；
  - 公网 URL 浏览器实测正常，不影响原有 `/workshop/` 及其他站点。

---

### M6：DEMO 五件套精修（12/20 – 12/24）
严格按官网 4.2 节目录结构准备 5 份交付物：
1. **`demo/demo_video.mp4`**（1080P、MP4、**3 分 30 秒左右**、≤500 MB、清晰语音旁白 + 硬字幕）：
   - `0:00–0:25` 痛点引入 + 月下竹影六棱纸灯实物亮灯开场；
   - `0:25–1:15` 场景 1（Web 端到端）：自然语言生成月轮花窗六棱灯 → 展示 openJiuwen `Workflow + ReActAgent + ConstraintRail` 轨迹、孤岛修补与折线安全带 → 2 页试折 / 5 页完整双导出；
   - `1:15–2:10` 场景 2（冲突博弈）：锁定结构后改高度 / 1.4 mm 窄桥冲突 → 护栏拦截挂起 → 用户点击显式确认后版本 2 通过；
   - `2:10–2:55` 场景 3（openJiuwen 生态联动）：在 `JiuwenSwarm` 中真实调用已发布的 `paper-craft-dfm-mcp` 与 `paper-lamp-design-swarm`；
   - `2:55–3:30` 18 条评测对比数据 + Agentic Hub 公开链接 + 社区 PR + 能力边界诚实声明。
2. **`docs/architecture.md`、`docs/technical_solution.md`、`docs/deployment.md`**（含架构图、约束机制、留出集评测、实物记录、Docker/公网部署与 30 分钟压测结果）。
3. **`ecosystem/ecosystem_report.md`**（openJiuwen 4 项生态能力调用链路 + Agentic Hub 资产链接与安装示例 + 社区 Issue/PR 链接）。
4. **`presentation/defense.pptx`**（18–22 页决赛答辩 PPT，逐页渲染 QA 检查）。
5. **`README.md`**（置顶个人 GitHub 源码仓 URL、公网在线体验 URL、一键启动步骤与清晰贡献披露）。

---

### M7：清洁复现自查 + 打包上传（12/25 – 12/26，12/27 缓冲）
- 编写/更新 `tools/package_demo.py`，严格按官网 4.2 节结构生成 `DEMO-猫猫队-纹造智作.zip`（**不含源码本体，仅含 5 大目录/文件**，体积远低于 500 MB）：
  ```text
  DEMO-猫猫队-纹造智作/
  ├── docs/
  │   ├── architecture.md
  │   ├── technical_solution.md
  │   └── deployment.md
  ├── demo/
  │   └── demo_video.mp4
  ├── ecosystem/
  │   └── ecosystem_report.md
  ├── presentation/
  │   └── defense.pptx
  └── README.md
  ```
- **提交前 5 项硬核自查**：
  1. 个人 GitHub 仓库已设为公开，干净克隆 + 按 `README.md` 启动 100% 成功；
  2. 全仓 + ZIP 包自动化密钥/隐私扫描（0 泄露）；
  3. `demo_video.mp4` 完整解码与分辨率/时长/音轨校验通过；
  4. Agentic Hub 资产链接、社区 PR 链接、公网体验 URL 全部可公网匿名访问；
  5. 队长本人登录华为云赛事页确认条款、上传 `DEMO-猫猫队-纹造智作.zip` 并保存上传回执与截图。

---

## 六、明确分工：AI 执行 vs 队长本人操作

| 负责方 | 具体事项 |
| --- | --- |
| **AI（全程主力执行）** | M3 前端/Docker/压测开发与浏览器验收；M4 2 套 Agentic Hub 资产打包校验与社区 PR 补丁起草；M5 留出集评测脚本运行与腾讯云部署脚本准备；M6 技术文档/生态报告/答辩 PPT/视频合成或剪辑辅助；M7 自动打包与密钥合规扫描。 |
| **队长本人（账号/授权/实物/终审）** | ① 提供或创建个人 GitHub 私有仓地址（12/25 转公开）；<br>② 12/14–15 登录 Agentic Hub（GitHub/GitCode OAuth）点击发布校验好的 2 个资产包；<br>③ 签署 openJiuwen CLA 并在 GitHub 提交整理好的 Issue / PR；<br>④ 补充六棱纸灯实物制作简短事实记录（纸张克重、大概耗时、试折感受，如实记录即可）；<br>⑤ 授权/配合腾讯云部署公网 `/agent/`；<br>⑥ 终审视频与 PPT，登录华为云官网勾选声明并上传 `DEMO-猫猫队-纹造智作.zip`。 |

---

## 七、19 天逐日冲刺总表（2026-12-08 → 2026-12-27）

| 日期 | 里程碑 | 核心产出 | 验收卡点 |
| --- | --- | --- | --- |
| **12/08（今日）** | M0–M2 收口 + 规划定稿 | 完整规划定稿 + 49/49 后端与 openJiuwen 测试全绿 | 本规划文档提交 Git |
| **12/09 – 12/11** | **M3** | Web UI v1.0 + `Dockerfile` + 30 分钟压测 | 浏览器 4 场景通过 + Docker 跑通 + 压测 0 错 |
| **12/12 – 12/15** | **M4（关键卡点）** | 2 套 Agentic Hub 资产提审 + `JiuwenSwarm` 实测 + 社区 PR | **12/15 前必须完成提审**，留足平台审核期 |
| **12/16 – 12/19** | **M5** | 18 条留出集评测 + 实物文档 + 腾讯云公网 `/agent/` 上线 | 评测报告落盘 + 公网体验 URL 可访问 |
| **12/20 – 12/24** | **M6** | 3 分半实录视频 + `docs/` + `ecosystem_report.md` + `defense.pptx` | 视频解码 & PPT 逐页渲染 QA 全通过 |
| **12/25 – 12/26** | **M7** | GitHub 仓公开 + 清洁复现 + 密钥扫描 + 打包上传官网 | 官网出现有效提交记录并保存回执 |
| **12/27** | 缓冲日 | 仅做应急微调（利用剩余上传次数） | 安心进入 12/28–31 DEMO 评审 |
