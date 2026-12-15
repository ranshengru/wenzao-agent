# 系统架构设计（纹造智作 · Wenzao Agent）

> **在线体验**：https://project.zhangtim.cn/workshop/  
> **源码仓库**：https://github.com/ranshengru/wenzao-agent  
> **核心框架**：`openjiuwen==0.1.21`（`Workflow` + `ReActAgent` + `AgentRail` + `MCP`）

---

## 1. 架构定位与五层设计

「纹造智作」采用**“大模型负责创意与语义权衡，确定性几何内核负责物理算账与放行门控，openJiuwen 负责编排与前置硬拦截”**的混合智能体架构，避免让大模型直接做精密几何计算，也避免让固定脚本替用户做开放式创意决策。

```mermaid
flowchart TD
    subgraph L1["1. 交互与创作层 (Web Studio · /workshop/)"]
        U["自然语言输入 / 24种灯身选择 / 0ms 2D交互微调 / 历史撤销"]
        V3D["3D 实时亮灯舞台 (Three.js) / 同版 2.5D 亮灯降级"]
        PRINT["A4 原尺寸打印 (默认2页外壳 + 可选内衬/定位图 + 100mm校准线)"]
    end

    subgraph L2["2. 服务网关与状态治理层 (FastAPI · wenzao/server.py)"]
        GW["匿名用户隔离 (X-Wenzao-Client) / 单IP限流 / 日配额保护"]
        PROG["实时进度轮询与断线自动恢复 (/api/vector/progress/{id})"]
        GATE["版本快照门控 (snapshot_sha256) / 单次确认令牌 / 导出拦截"]
    end

    subgraph L3["3. openJiuwen v0.1.21 核心编排层 (wenzao/vector_agent.py & jiuwen.py)"]
        S1["Stage 1: ScopeAndLockComponent<br/>冻结结构锚点 + IntentPlanner 空间蓝图扩写"]
        S2["Stage 2: DesignReActComponent<br/>ReActAgent 矢量构图 / 语义补桥 / 局部修改"]
        RAIL["WenzaoConstraintRail (AgentRail)<br/>before_tool_call 前置硬拦截 (_skip_tool_calls)"]
        S3["Stage 3: IndependentAuditComponent<br/>独立确定性复检 + 视觉剪影复核 (mimo-v2.6-flash)"]
        S1 --> S2 --> S3
        RAIL -. "前置拦截 / 预算卡死" .-> S2
    end

    subgraph L4["4. 单一几何真相源内核 (SSOT · geometry/vector_dsl.js & worker.mjs)"]
        DSL["通用矢量 DSL 解析器<br/>svg_motif / svg_path / wave_ridge / arc_band / stencil_text"]
        DFM["5 维 DFM 确定性审计器<br/>孤岛连通 / F1-F2 折线±4mm / 胶舌14mm / A4边界 / 纸材桥宽"]
        DSL --> DFM
    end

    subgraph L5["5. openJiuwen 生态沉淀层 (Agentic Hub)"]
        MCP["paper-craft-dfm-mcp (stdio-mcp 连接器)"]
        SKILL["craft-dfm-guard (DFM 约束门控 Skill)"]
        MCP --> DFM
    end

    U --> GW
    GW --> S1
    GW --> PROG
    S2 --> DSL
    S3 --> DFM
    DFM --> GATE
    GATE --> V3D
    GATE --> PRINT
```

---

## 2. 核心编排与数据流

### 2.1 三阶段 `openJiuwen Workflow` 主链路
1. **`ScopeAndLockComponent`（范围冻结与空间规划）**
   - 锁定当前任务的结构锚点（高、宽、灯身造型、纸材克重）与受保护主体/文字列表（`protected_element_ids`）；
   - 调用轻量快速 `IntentPlanner`（非思考模式，约 3 秒）将用户的简短创意（如“小猫钓鱼”“温馨的夏夜”）扩写为明确的空间构图蓝图（正面主面 `face=2` 主体尺寸与居中范围、左右副面 `face=1/3` 对称呼应、底部 `wave_ridge` 地面带），解决纯文本大模型盲写坐标容易失比例的问题。
2. **`DesignReActComponent`（多轮推理与语义修补）**
   - 由 `openJiuwen ReActAgent` 驱动，主生成模型采用支持原生思考的 `Qwen4-35B-A3B`；
   - 暴露原子级工具集：`compose_vector_design`、`add_element`、`remove_element`、`apply_bridge_choice`、`nudge_or_scale_element`、`audit_current_design`、`request_confirmation`；
   - 当全套元素仅画在前半圈（外壳 A）时自动镜像补齐后半圈（外壳 B），保证六面均有均衡透光图案；
   - 每次修改后读取压缩后的确定性审计反馈，若 `full_ready == True` 立即收口，避免无效多轮消耗。
3. **`IndependentAuditComponent`（独立终审与视觉复核）**
   - 无论模型在 ReAct 阶段输出什么文字结论，均由第三阶段独立调用确定性几何内核计算最终 `analysis`、`dfm_overlay`、`sheets` 与 `snapshot_sha256`；
   - 同步触发多模态视觉复核（`mimo-v2.6-flash`）审阅黑白剪影渲染图，记录构图观感建议。

### 2.2 `WenzaoConstraintRail` 前置硬拦截机制
- 继承自 `openjiuwen.core.single_agent.rail.base.AgentRail`，通过 `await agent.register_rail(rail)` 注册到 `ReActAgent`。
- 在 `before_tool_call(ctx)` 生命周期钩子中执行硬安检：
  1. 拦截企图直接修改已锁定结构尺寸、取消 `lockStructure` 或删除受保护主体（`hero`/`text`）的工具调用；
  2. 拦截超出单轮工具调用预算或挂起等待人工确认后的越权写操作；
  3. 利用 openJiuwen 原生 `ctx.extra["_skip_tool_calls"][tool_call_id] = True` 阻断执行，确保违规工具体执行次数为 `0`，并向模型返回结构化拦截原因。

### 2.3 单一几何真相源（SSOT）与版本一致性
- 后端 `geometry/vector_dsl.js` 一次计算出 `{holes, retained, bridges, preview_svg, snapshot_sha256}`；
- 前端左侧 3D 亮灯舞台（支持全部 24 种灯身造型，非六棱采用单带全高映射 `_singleBandArt: true` 保证与 2D 构图一致）、2.5D 无 WebGL 亮灯降级视图、2D 交互式微调画布（每个元素真实镂空 `<path>` 与热区打包在 `<g class="wz-el-group">` 中实现 0ms 平移/缩放，点击 `✓ 应用` 后回传后端生成新版本）以及 A4 打印纸样，**全部绑定同一 `snapshot_sha256`**；
- 打印接口校验 `expected_sha`，版本过期直接返回 HTTP 409，杜绝“预览是新版、打印是旧版”的错印事故。

---

## 3. 容错与稳定性设计（支持 ≥30 分钟持续多人体验）

- **用户空间隔离**：前端自动生成持久化匿名 `X-Wenzao-Client`，后端按 `client_id` 隔离任务列表、修改、撤销与删除权限，多位评委同时体验互不串稿。
- **长思考断线恢复**：前端提交后每秒轮询 `/api/vector/progress/{progress_id}` 展示真实阶段、思考耗时与扩写蓝图；即使公网代理或浏览器短暂断连，也自动通过进度端点接回已完成任务；后端超时前若已产出构图则自动 `finalize()` 保存并审计，避免白等丢稿。
- **限流与防雪崩**：支持单 IP 分钟限流（`WENZAO_AGENT_RPM_PER_IP`）与全局日配额（`WENZAO_AGENT_DAILY_CAP`），超限时明确返回 HTTP 429，不静默伪造 Agent 响应。

---

## 4. 既有项目复用边界声明

本作品前端 24 种手动灯身造型几何底座与六棱 6 种经典参数纹样衍生自本团队既有开源静态网页项目「纹造工坊」（来源与哈希记录见 `geometry/PROVENANCE.json`）。本次参赛全新构建的核心系统包括：
1. 基于 `openjiuwen==0.1.21` 的三阶段 `Workflow`、`ReActAgent`、`IntentPlanner` 与 `WenzaoConstraintRail` 前置硬拦截；
2. 通用矢量设计 DSL（`svg_motif`、全量 SVG 路径离散、跨面映射、5 维 DFM 审计与候选桥位计算）；
3. 0ms 交互式 2D 微调、24 造型 AI 亮灯融合、版本历史撤销与快照哈希打印门控；
4. 独立提交至 Agentic Hub 的通用生态资产 `paper-craft-dfm-mcp` 与 `craft-dfm-guard`。
