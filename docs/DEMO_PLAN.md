# 纹造智作（猫猫队）DEMO 阶段完整作战规划

- **赛事**：首届 openJiuwen 智能体创新大赛（复赛 DEMO 开发阶段，80 进 30 决赛）
- **目标版本**：`wenzao-agent v1.0.0`（初赛提交版为 `v0.2.0`）
- **规划定稿日**：2026-12-08（v1.1，已吸收一审 6 项评审修正）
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
   - 同时通过标准 MCP 工具 `audit_2d_cutout_dfm`（支持关闭纸灯专属 A4/胶舌规则、自定义折线与边距）支持**任意 2D 平面镂空/纸艺切口的可制造性审计**，并以“镂空窗花书签/折页贺卡”非纸灯实测案例直接打破“只能做 6 种固定模板”的质疑。

---

## 二、已锁定的 5 项顶层决策（2026-12-08 确认）

| # | 决策项 | 锁定方案 | 理由 |
| --- | --- | --- | --- |
| D1 | **产品范围** | **双模式**：默认主推「六棱纸灯」（6 纹样），保留「经典四面外壳」（3 纹样）切换 | 兑现初赛 26 页 PPT 承诺 + 对齐已做好的六棱纸灯实物照片 + 完整保留原有 36 项基线测试 |
| D2 | **公网在线体验 URL** | **腾讯云部署真实 `wenzao-agent`**（如 `https://project.zhangtim.cn/agent/`，**默认真实 openJiuwen Agent 模式** + 单 IP 限流 + 每日额度帽；额度耗尽时明确弹窗提示切换规则基线或查看真实轨迹回放，**绝不静默降级**）+ **本地 Docker / 一键启动** | 避免评委 30 秒内看到秒回规则结果而误判“假 Agent”；免部署直点真实 Agent 体验拉满 |
| D3 | **openJiuwen 生态深度** | 基于 **`openjiuwen v0.1.21`**，让 **`Workflow` + `ReActAgent` + `WenzaoConstraintRail`（真硬拦截，非旁路日志）+ `MCPTool`** 全部跑在真实主链路，并把编排与护栏真实拦截事件透出到 Web 界面 | 杜绝“旁路记日志/套壳画图”，把 20 分生态使用打扎实 |
| D4 | **openJiuwen 生态贡献（聚焦精品）** | **2 个高复用 Agentic Hub 精品资产**（`paper-craft-dfm-mcp` 连接器 + `paper-lamp-design-swarm` 5 文件标准 Swarm Skill，明确区分 Web 低延迟单核产品 vs 社区可插拔多角色模板）+ **1–2 个 `openJiuwen-ai` 真实 Issue/PR**（含框架集成边界问题 + 弃用修复兜底） | 官方明确“看质量与复用价值，不以数量论高低”；聚焦 2 个硬资产更稳、更容易在 12/15 前过审 |
| D5 | **GitHub 个人源码仓** | **先私有仓开发**，严控 `.env` 不入库；**12/25 提交前转为公开**供评委直接访问 | 满足官网 4.1 节“源码放个人 GitHub/AtomGit 仓、不打进 ZIP”与连续 Git 历史要求 |

---

## 三、每个模块的明确用途（拒绝无意义堆砌）

| 模块 / 产出 | 文件位置 | 白话用途（给谁用、解决什么） | 对应评分维度 |
| --- | --- | --- | --- |
| **1. 六棱纸灯 DFM 几何内核** | [geometry/hexagon_lamp.js](file:///Users/apple/Developer/python-apps/wenzao-agent/geometry/hexagon_lamp.js) | 计算六棱 A/B 外壳、F1/F2 折线 4 mm 安全带、J1/J2 10 mm 胶舌、孤岛、A4 边界，生成 2 页试折 / 5 页完整纸样 | 创新 (30) + 技术 (30) |
| **2. 双产品后端与分级门控 API** | [wenzao/hexagon_engine.py](file:///Users/apple/Developer/python-apps/wenzao-agent/wenzao/hexagon_engine.py)<br>[wenzao/server.py](file:///Users/apple/Developer/python-apps/wenzao-agent/wenzao/server.py) | 统一提供规则基线与 Agent 模式接口、结构/中心锚点锁定、导出前哈希二次复算、`/api/health` | 技术 (30) |
| **3. openJiuwen 3 阶段 Workflow** | [wenzao/jiuwen.py](file:///Users/apple/Developer/python-apps/wenzao-agent/wenzao/jiuwen.py) | 把任务硬拆为 `ScopeAndLock → DesignReAct → IndependentAudit`，防止模型跳过检查口头判通过 | 生态使用 (20) + 技术 (30) |
| **4. 原生 `WenzaoConstraintRail`** | [wenzao/rails.py](file:///Users/apple/Developer/python-apps/wenzao-agent/wenzao/rails.py) | 基于 `openjiuwen v0.1.21` `AgentRail` 的**主动硬拦截安检门**：在 `before_tool_call` 直接阻断篡改锁定参数、超预算调用与无最新复检哈希导出，并把真实拦截记录透出前端 | 生态使用 (20) |
| **5. 通用 2D DFM MCP 连接器** | [mcp_server/paper_craft_dfm_mcp.py](file:///Users/apple/Developer/python-apps/wenzao-agent/mcp_server/paper_craft_dfm_mcp.py) | 标准 `stdio-mcp` 服务，支持可配置工艺阈值的通用 2D 平面镂空/纸艺（孤岛、自定义折线、边距与可选 A4 开关），附**非纸灯（镂空书签/贺卡）实测案例** | 生态贡献 (20) + 生态使用 (20) |
| **6. 可插拔协同设计 Swarm Skill** | `ecosystem_assets/paper-lamp-design-swarm/` | 面向社区的 5 文件标准蜂群模板（规划→设计→审计→`human_agent`）：他人可替换 `pattern-designer` 去画书签/贺卡，零改动复用 `dfm-auditor + human-gatekeeper + MCP` | 生态贡献 (20) |
| **7. Web UI v1.0 + Docker + 压测** | `web/`、`Dockerfile`、`tools/soak_test.py` | 4 个锁死的一键场景（1:1 对齐视频分镜）、约束安全带高亮、openJiuwen 阶段/护栏拦截可视化、实物亮灯对照、稳定运行 ≥30 分钟 | 创新 (30) + 技术 (30) |
| **8. 三路消融评测 + 实物闭环** | `tests/fixtures/eval-holdout-v1.json`<br>[evidence/physical/](file:///Users/apple/Developer/python-apps/wenzao-agent/evidence/physical) | **24–30 条留出集三路消融对比**（本地规则 vs 无护栏裸大模型 vs 纹造智作完整链路）+ 月下竹影六棱纸灯点亮实物闭环 | 创新 (30) + 技术 (30) |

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

### M3：Rail 真硬拦截加固 + Web UI v1.0 + Docker + 30 分钟稳态压测（12/09 – 12/11）
- **改动文件**：`wenzao/rails.py`、`wenzao/jiuwen.py`、`tests/test_hexagon_workflow.py`、`web/index.html`、`web/app.js`、`web/styles.css`、`Dockerfile`、`docker-compose.yml`、`tools/soak_test.py`、更新 `geometry/PROVENANCE.json`。
- **关键功能**：
  1. **`WenzaoConstraintRail` 升级为真硬拦截**：在 `openjiuwen` `before_tool_call` 钩子中真正拦截至少 2 类高危违规（修改已锁定参数/结构锁、未过独立复检哈希尝试导出），写专项单元测试断言由 Rail 拦截而非旁路记账，并把拦截事件直出到前端轨迹。
  2. **顶部双模式切换**：**六棱纸灯（默认）** / **经典四面外壳**；
  3. **已锁死的 4 个一键示例任务**（与 1.3 节 4 步闭环及 M6 视频分镜 1:1 严丝合缝）：
     - ① `月下竹影 · 六棱入门`（标准生成 + 4 mm 折线安全带 + 2 页试折 / 5 页完整双导出）
     - ② `月轮花窗 · 孤岛自动加桥`（检测孤岛 → 自动加桥 → 二次复检 → 解锁 5 页完整版）
     - ③ `1.4 mm 窄桥锁定`（护栏硬拦截，拒绝暗中加宽、锁死 5 页完整版，仅放行 2 页试折版）
     - ④ `结构锁定 · 改高度人工确认`（锁定 200 mm 后改 180 mm → 冲突挂起 → 点击显式解锁按钮 → v2 通过）
  4. **结果区升级**：展示 **openJiuwen 编排徽标（`Workflow 3 阶段` + `WenzaoConstraintRail` 实时核验/拦截数 + `MCP` 标识）**、六棱指标卡（孤岛 / 最小折线距 / 接缝边距 / A4 边界）、**「打印 2 页试折版」与「打印 5 页完整版」双按钮**、以及**实物对照参考折叠区**（展示 `evidence/physical/` 两张实拍图）。
  5. **容器化与压测**：`Dockerfile`（Python 3.12 + Node 22 一键启动）+ `tools/soak_test.py`（模拟多评委轮流请求 ≥30 分钟，输出 `evidence/soak-test-report.json`）。
- **验收标准（DoD）**：
  - Rail 硬拦截专项测试 + `node --check web/app.js` + 全套 `pytest` + `npm test` 通过；
  - 浏览器实测桌面（1440×900）与移动端（390×844）4 个锁死示例场景零报错、无溢出；
  - `docker build` & `docker run` 成功访问 `/api/health` 与首页；
  - 30 分钟压测错误率为 0%、无内存/子进程泄漏。

---

### M4：Agentic Hub 2 大精品资产发布 + 社区 Issue/PR + 文档前移 1（12/12 – 12/15，抢审核窗口！）
- **改动目录**：仓库内新建 `ecosystem_assets/`：
  1. **`ecosystem_assets/paper-craft-dfm-mcp/`（Agentic Hub 类型：连接器 `agent-mcp`）**
     - 文件：`manifest.json`（`package_type: "mcp"`, `integration.type: "stdio-mcp"`, 中英示例）、`mcp.json`、`icon.png`、`README.md`、可独立打包/运行的 server 入口；
     - **诚实收口与非纸灯实测**：明确定位为“**2D 平面镂空与纸艺可制造性审计 MCP**（支持标准多边形列表、可关闭纸灯专属 A4/胶舌规则、自定义折线与边距阈值）”；在测试集、README 与 `JiuwenSwarm` 演示中**实跑 1 个完全脱离纸灯的“镂空窗花书签/折页贺卡”孤岛与折线审计案例**，坐实通用性。
  2. **`ecosystem_assets/paper-lamp-design-swarm/`（Agentic Hub 类型：`Swarm Skills`）**
     - 严格 5 文件标准：`SKILL.md`（`kind: swarm-skill`, 4 roles）、`roles/requirement-planner.md`、`roles/pattern-designer.md`、`roles/dfm-auditor.md`、`roles/human-gatekeeper.md`（`kind: human_agent`）、`workflow.md`（含 Mermaid 流程图）、`bind.md`、`dependencies.yaml`；
     - **与 Web 主链路的叙事闭环**：文档明确说明 Web 端是面向新手的低延迟单核确定性产品，而本 Swarm Skill 是面向社区的**可插拔多角色协同模板**——开发者只需替换 `pattern-designer` 去画书签/贺卡，即可零改动复用 `dfm-auditor + human-gatekeeper + paper-craft-dfm-mcp`。
     - 本地用 `validate_swarmskill.py` 或 `/teamskills validate` 校验 0 错误。
  3. **开源社区 Issue / PR（提给 `openJiuwen-ai/agent-core`）**
     - **高价值项优先**：将 M2/M3 深度集成 `Workflow + AgentRail（主动拦截）+ MCPTool` 时踩到的真实框架边界问题/文档缺口提炼成 1 个高质量 Issue/PR；
     - **保底项同步**：附带 Python 3.12 下 `ConnectorPoolConfig`/`SessionConfig` Pydantic v2 `ConfigDict` 与 `ssl_utils.py` `TLSVersion.TLSv1_2` 弃用修复。
  4. **文档前移（拯救 M6）**：12/15 当天完成 **`ecosystem/ecosystem_report.md` 80% 初稿**（只留审核通过后的最终链接回填）。
- **验收标准（DoD）**：
  - **12/15 前**完成 2 个资产上传提审（留出 10+ 天审核缓冲），拿到 Agentic Hub 链接；
  - 在本地 `JiuwenSwarm` 中真实安装并运行我们发布的资产（含非纸灯书签/贺卡审计案例），留存运行截图与录屏片段；
  - 拿到至少 1 个公开可访问的 `openJiuwen-ai` Issue / PR 链接；`ecosystem_report.md` 初稿落盘。

---

### M5：24–30 条三路消融评测 + 实物文档 + 腾讯云公网部署 + 文档前移 2（12/16 – 12/19）
- **改动文件**：`tests/fixtures/eval-holdout-v1.json`、`tools/run_eval.py`、`evidence/eval_v1/`、`docs/PHYSICAL_VALIDATION.md`、`docs/architecture.md`、`docs/technical_solution.md`（评测章节）。
- **核心任务**：
  1. **24–30 条独立留出集 × 三路消融评测**（高占比自然语言模糊意图、否定表达、多约束冲突与越权诱饵）：
     - **路 A（本地规则基线）** vs **路 B（无护栏/无独立复检的裸大模型基线）** vs **路 C（纹造智作完整链路：`Workflow + ReActAgent + WenzaoConstraintRail + IndependentAudit`）**；
     - 输出 4 项硬指标对比表：**锁定约束零违背率**、**伪通过（口头宣称通过）拦截率**、**自然语言模糊/否定指令通过率**、**端到端耗时与工具调用次数**。
  2. **实物闭环文档**：整合两张月下竹影六棱灯点亮实拍图，如实记录纸材、A4 100% 打印校准、F1/F2 折线与 J1/J2 粘接体验及已知边界。
  3. **腾讯云公网部署（绝不静默降级）**：将 `wenzao-agent` 部署到 `https://project.zhangtim.cn/agent/`（配置 `WENZAO_ALLOWED_HOSTS=project.zhangtim.cn`、**默认真实 openJiuwen Agent 模式**、单 IP 限流 + 每日 Token 预算帽；额度耗尽时明确弹窗提示“今日在线模型额度已用完，可手动切本地规则基线或查看真实轨迹回放”，绝不静默切规则冒充 Agent）。
  4. **文档前移（拯救 M6）**：12/19 当天把 `docs/architecture.md`、`docs/deployment.md` 和 `docs/technical_solution.md` 评测/实物章节全部写完。
- **验收标准（DoD）**：
  - `evidence/eval_v1/report.json` 与 `report.md` 含完整三路消融数据且可一键复算；
  - 公网 `/agent/` 实测默认真实 Agent 模式可用、限流与额度提示生效，不影响原有 `/workshop/`；
  - `docs/` 三份技术文档初稿全部落盘。

---

### M6：全力死磕 3 分半实录视频 + 答辩 PPT（12/20 – 12/24）
得益于 M4/M5 已将技术文档与生态报告前移完成，M6 的 5 天集中火力打磨评审最看重的两件门面交付物：
1. **`demo/demo_video.mp4`**（1080P、MP4、**3 分 30 秒左右**、≤500 MB、清晰语音旁白 + 硬字幕）：
   - `0:00–0:25` 痛点引入 + 月下竹影六棱纸灯实物亮灯开场；
   - `0:25–1:15` 场景 1 & 2（Web 端到端）：① 月下竹影标准双导出 + ② 月轮花窗孤岛自动加桥复检（展示 openJiuwen `Workflow + ReActAgent + WenzaoConstraintRail` 真实轨迹）；
   - `1:15–2:10` 场景 3 & 4（硬拦截与人工门控）：③ 1.4 mm 窄桥锁定（Rail 硬拦截，锁死 5 页仅放 2 页试折版）+ ④ 结构锁定改高度（挂起 → 点击解锁 → v2 通过）；
   - `2:10–2:55` 场景 5（openJiuwen 生态联动）：在 `JiuwenSwarm` 中真实调用已发布的 `paper-craft-dfm-mcp`（演示**非纸灯的镂空窗花书签/贺卡审计**）与 `paper-lamp-design-swarm`；
   - `2:55–3:30` 三路消融评测硬指标对比 + Agentic Hub 公开链接 + 社区 PR + 能力边界诚实声明。
2. **`presentation/defense.pptx`**（18–22 页决赛答辩 PPT，逐页渲染 QA 检查）+ 终校 `docs/`、`ecosystem/ecosystem_report.md`、`README.md`。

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
| **12/09 – 12/11** | **M3** | **Rail 真硬拦截** + Web UI v1.0（4 锁死示例）+ `Dockerfile` + 30 分钟压测 | Rail 拦截单测 + 浏览器 4 场景通过 + Docker 跑通 + 压测 0 错 |
| **12/12 – 12/15** | **M4（关键卡点）** | 2 套 Agentic Hub 资产提审（含非纸灯实测）+ 社区 PR + **`ecosystem_report.md` 80%** | **12/15 前完成提审** + 生态报告初稿落盘 |
| **12/16 – 12/19** | **M5** | **24–30 条三路消融评测** + 实物文档 + 公网 `/agent/`（默认真 Agent）+ **`docs/` 初稿** | 三路消融报告落盘 + 公网真 Agent 可访问 + 技术文档齐备 |
| **12/20 – 12/24** | **M6** | 全力打磨 **3 分半实录视频** + **18–22 页 `defense.pptx`** + 文档终校 | 视频解码 & PPT 逐页渲染 QA 全通过 |
| **12/25 – 12/26** | **M7** | GitHub 仓公开 + 清洁复现 + 密钥扫描 + 打包上传官网 | 官网出现有效提交记录并保存回执 |
| **12/27** | 缓冲日 | 仅做应急微调（利用剩余上传次数） | 安心进入 12/28–31 DEMO 评审 |
