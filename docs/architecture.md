# 系统架构说明（纹造智作 v1.0.0-demo）

## 1. 设计目标与定位

「纹造智作」面向不懂 CAD 但希望使用家用 A4 打印机制作实体纸灯的手作新手与校园活动组织者，核心定位是**具备可制造性（DFM）硬约束审核与自动修补能力的纸艺制版 Agent**。

系统将“自然语言意图理解与多轮修补决策”交给 `openJiuwen` 智能体编排，将“连通性、折线避让、边距与 A4 范围判定”交给确定性 2D 几何内核，确保模型无法口头宣称通过、无法越权修改锁定约束、也无法绕过独立复检放行打印。

## 2. 分层架构

```mermaid
flowchart LR
    UI["轻量 Web 界面 (web/)<br/>六棱纸灯主推 + 经典四面外壳"] --> API["FastAPI 网关 (wenzao/server.py)<br/>限流 / 日配额 / 双门控导出 / 单次确认令牌"]
    API --> WF["openJiuwen v0.1.21 Workflow (wenzao/jiuwen.py)"]
    subgraph WF["三阶段工作流"]
        S1["Stage 1: ScopeAndLock<br/>冻结结构锚点与硬锁集合"]
        S2["Stage 2: DesignReAct + WenzaoConstraintRail<br/>多轮生成/补桥/微调 + 前置硬拦截"]
        S3["Stage 3: IndependentAudit<br/>独立确定性几何复检"]
        S1 --> S2 --> S3
    end
    S2 --> GEO["确定性 2D 几何内核<br/>(geometry/hexagon_lamp.js + worker.mjs)"]
    S3 --> GEO
    MCP["可复用生态资产<br/>paper-craft-dfm-mcp (stdio-mcp)"] --> GEO
```

## 3. 核心机制与工程边界

### 3.1 openJiuwen 编排与前置硬拦截
- **三阶段 `Workflow`**（`wenzao/jiuwen.py`）：`ScopeAndLockComponent → DesignReActComponent → IndependentAuditComponent`。状态放行与导出判定只在第三阶段由确定性内核完成。
- **`WenzaoConstraintRail(AgentRail)`**（`wenzao/rails.py`）：通过 `await agent.register_rail(rail)` 注册。当模型企图修改已锁定的尺寸、取消结构锁、或绕过复检直接导出时，护栏在 `before_tool_call` 中通过 openJiuwen 原生 `ctx.extra["_skip_tool_calls"][tool_call_id] = True` 实施前置硬拦截，违规工具体执行次数为 `0`。

### 3.2 确定性 2D DFM 几何内核
- **精确多边形布尔连通性**：检出封闭镂空内部未连接外框的悬空孤岛（Stranded Islands），花窗纹样支持自动添加安全连接桥。
- **线段级安全距审计**（`geometry/hexagon_lamp.js`）：逐边检测所有镂空与连接桥线段到 F1/F2 折线（`±4 mm` 禁切带）及四周边距（`14 mm` 禁切带，右侧外延 `10 mm` 胶舌）的最短距离，即使多边形两端点距折线超过 6 mm、但线段中段横切折线也能精准拦截。
- **连接桥宽合格线**：精确等号判定 `bridgeWidth >= 1.8 - 1e-6`（`1.8 mm` 合格放行 5 页，`1.4 mm` 拦截 5 页）。

### 3.3 双门控导出与单次确认令牌
- **Gate 0（结构不合法 / 超出范围）**：2 页试折版与 5 页完整版同时禁用（HTTP 409）。
- **Gate 1（2 页无镂空试折版）**：仅当 `structure_passed && trial_self_check_ok` 为真时开放，用于先练折线与接缝。
- **Gate 2（5 页完整版）**：仅当 `structure_passed && island_count == 0 && warning_count == 0` 且当前设计快照哈希（`snapshot_sha256`）与导出 HTML 嵌入版本一致时开放。
- **单次确认令牌（Single-Use Confirmation Token）**：当修改触及已锁定结构尺寸（如高度 `200 → 180 mm`），后端签发绑定 `(task_id, baseline_version, target_changes)` 的一次性令牌。确认后仅应用该项改动并更新结构锚点，保持 `lockStructure=True` 与其他锁不变；重放已消费令牌返回 HTTP 422。

## 4. 既有项目复用边界声明

六棱纸灯 6 种参数化纹样基础几何函数衍生自本团队既有静态网页项目「纹造工坊」（`geometry/PROVENANCE.json` 已登记源文件 SHA-256 与复用范围）。本仓库中以下能力均为本次 openJiuwen 参赛全新构建：
- `openjiuwen==0.1.21` 三阶段 `Workflow` + `ReActAgent` + `WenzaoConstraintRail` 前置硬拦截；
- 线段级折线/边距 DFM 审计、双门控导出与单次确认令牌状态机；
- 可复用通用 2D 纸艺审计 MCP 服务 `paper-craft-dfm-mcp`（支持书签、贺卡等非灯具场景）；
- 24 题冻结留出集三路评测体系与离线局部试片取证工具。
