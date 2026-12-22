# openJiuwen 生态使用与贡献说明（纹造智作 · 猫猫队）

> **开源仓库**：https://github.com/ranshengru/wenzao-agent  
> **在线体验**：https://project.zhangtim.cn/workshop/  
> **openJiuwen 版本**：`openjiuwen>=0.1.21`（线上实跑 `0.1.22`）

---

## 一、openJiuwen 生态能力深度使用（真实运行在核心主链路）

「纹造智作」并非把 openJiuwen 写在 PPT 里，而是将 `openjiuwen==0.1.21` 的核心编排与护栏机制作为在线服务的**唯一主执行引擎**，覆盖从需求规划、多轮修补到独立终审的完整闭环：

| openJiuwen 能力 | 代码位置 | 在主链路承担的核心职责 |
| --- | --- | --- |
| **`Workflow`（三阶段有向图）** | `wenzao/vector_agent.py`、`wenzao/jiuwen.py` | 强制将任务拆分为 `ScopeAndLockComponent → DesignReActComponent → IndependentAuditComponent`，确保导出放行权完全归属第三阶段独立确定性审计，杜绝大模型跳过检查口头判通过 |
| **`ReActAgent` + `LocalFunction` 工具集** | `wenzao/vector_agent.py` | 驱动多轮矢量构图（`compose_vector_design`）、局部增删改（`add_element` / `remove_element` / `nudge_or_scale_element`）、语义桥位选择（`apply_bridge_choice`）与人工确认挂起（`request_confirmation`） |
| **`AgentRail`（`WenzaoConstraintRail`）** | `wenzao/rails.py` | 通过 `await agent.register_rail(rail)` 注册到 `ReActAgent`；在 `before_tool_call` 中使用 openJiuwen 原生 `ctx.extra["_skip_tool_calls"][tool_call_id] = True` 实施前置硬拦截，违规修改锁定参数或绕过复检时工具体执行次数严格为 `0` |
| **MCP 标准化工具接口** | `mcp_server/paper_craft_dfm_mcp.py` | 将确定性 2D 几何 DFM 内核封装为标准 `stdio-mcp` 服务，供本系统与社区其他 Agent 跨项目复用 |

### 使用 openJiuwen 编排前后的定量对比效果
基于开发前封存的 **24 题留出测试集**（`evidence/eval/eval-24-summary.md`，共享同一几何内核与后端门控）：
- **同模型单轮调用（`oneshot`，无多轮编排）**：可做题准确交付率 **`0/12`**（无法完成“构图 → 审计 → 补桥 → 复检”闭环）；
- **启用 `openJiuwen Workflow + ReAct + WenzaoConstraintRail`（`multiturn`）**：可做题准确交付率提升至 **`11/12`**，不合格题错放率较本地规则基线从 **`3/12` 降至 `1/12`**，并在评测中实测触发 `2` 次 Rail 硬拦截。

---

## 二、openJiuwen Agentic Hub 生态资产贡献（2 项均已通过审核并公开上架）

我们将「纹造智作」中最具跨场景复用价值的确定性几何审计引擎与约束门控方法论抽离出来，打包为 **2 项零外部依赖、独立可运行资产**，均已通过人工审核并在 **openJiuwen Agentic Hub** 正式公开上架：

### 资产 1：MCP 连接器 — `paper-craft-dfm-mcp`（v1.1.1，已公开上架）
- **资产类型**：连接器（`stdio-mcp`）
- **显示名**：`2D 剪纸与镂空图纸检查工具（防剪断、防撕边）`
- **Agentic Hub `plugin_id`**：`27c8b9c166ba4085a54ec65a013a0de5`（状态：**`APPROVED` · 已公开上架**）
- **公开详情地址**：https://agentichub.openjiuwen.com/assets/27c8b9c166ba4085a54ec65a013a0de5?version=1.1.1
- **仓库源码与发布包**：`ecosystem_assets/paper-craft-dfm-mcp/`、`evidence/ecosystem/paper-craft-dfm-mcp-1.1.1.zip`（SHA-256：`9a605189b5d7a2f9d0c1ee99a7676bb354ba790c5c43d09358a8c515f879da33`）
- **功能与通用复用价值**：
  - **纯 Python 3.10+ 标准库实现、零外部依赖**（无需 `pip install` 或 Node.js，解压后 `python3 server.py` 开箱即用）；
  - 提供 `audit_2d_cutout_dfm`、`recommend_bridge_placement`、`verify_export_gate` 3 个标准 MCP 工具；
  - **不仅限于纸灯**：任意 2D 纸艺镂空、书签、对折贺卡、剪纸、平面激光切割或包装刀版 Agent 均可直接接入，检测悬空孤岛、线段级折线安全距、边距与 A4 边界，支持纸材克重桥宽推荐与锁定参数导出门控。
- **独立非灯具场景实测验证**（`tests/test_rate_limit_and_non_lamp_mcp.py` 及 `server.py` 6 项 stdio 端到端自检）：
  1. `50 × 150 mm` 镂空书签环形孤岛精准检出（`STRANDED_ISLAND`, `island_count = 1`）；
  2. `140 × 100 mm` 对折贺卡（中折线 `x = 70 mm`）线段级横切折线精准拦截（`CREASE_INTRUSION`, `min_crease_clearance_mm = 0.0`）；
  3. 保护上方拱环时的连接桥推荐（自动排除压折线与穿越保护区方向，推荐合法桥位 `south` / `west`）与锁参数漂移拦截（`LOCKED_PARAM_VIOLATION`）。
- **调用示例（`mcp.json`）**：
  ```json
  {
    "mcpServers": {
      "paper-craft-dfm-mcp": {
        "command": "python3",
        "args": ["server.py"],
        "env": { "PYTHONUNBUFFERED": "1" }
      }
    }
  }
  ```

### 资产 2：通用技能 — `craft-dfm-guard`（v1.1.0，已公开上架）
- **资产类型**：Skill（通用智能体技能）
- **显示名**：`2D 纸艺与切割防翻车检查技能`
- **Agentic Hub `plugin_id`**：`536d5d7e25dd4b4b84d861c7f99a278c`（状态：**`APPROVED` · 已公开上架**）
- **公开详情地址**：https://agentichub.openjiuwen.com/assets/536d5d7e25dd4b4b84d861c7f99a278c?version=1.1.0
- **仓库源码与发布包**：`ecosystem_assets/craft-dfm-guard/`、`evidence/ecosystem/craft-dfm-guard-1.1.0.zip`
- **功能与通用复用价值**：
  - 沉淀了“锁定约束 → 矢量构图 → 确定性审计 → 主体语义保护修补 → 快照哈希导出门控”的标准 5 步规范（`SKILL.md`）；
  - 附带**零外部依赖的可执行导出门控脚本** `scripts/verify_dfm_gate.py`（输入审计 JSON 与 `expected_sha`，仅在全部硬约束通过且哈希一致时返回退出码 `0`，否则返回退出码 `2` 并列出拒绝原因）以及三档纸材经验阈值参考表 `references/dfm_checklist.md`。
- **调用示例**：
  ```bash
  echo '{"snapshot_sha256":"abc123456","analysis":{"a4_fit":true,"island_count":0,"min_crease_clearance_mm":5.2,"hero_intact":true,"danger_count":0,"full_ready":true}}' \
    | python3 ecosystem_assets/craft-dfm-guard/scripts/verify_dfm_gate.py --expected-sha abc123
  ```

---

## 三、openJiuwen 开源社区 Issue 贡献（已获官方 `status/ACCEPTED` 受理）

在深度接入 `openjiuwen` 开发过程中，我们围绕长思考模型与确定性护栏场景向官方仓库 [`openJiuwen-ai/agent-core`](https://github.com/openJiuwen-ai/agent-core) 提交了真实复现的框架改进提案，并获官方正式受理：

1. **Feature / Reliability Issue（`status/ACCEPTED` 官方已受理）**：[`openJiuwen-ai/agent-core#4130`](https://github.com/openJiuwen-ai/agent-core/issues/4130) — `[Feature]: Add structured tool-call block decision in AgentRail.before_tool_call and align Workflow timeout with ModelRequestConfig.timeout`（已自动同步至 GitCode `openJiuwen/agent-core#2853` 并指派负责人评估）
   - 核对上游最新 `main`（`openjiuwen/core/single_agent/rail/base.py`）确认 `AgentCallbackContext` 尚缺单次工具调用的结构化前置拦截契约，提出 `ToolBlockDecision` / `ctx.block_tool_call(...)` 设计，便于业务层区分确定性护栏拦截与工具运行错误并透传至 `Workflow` 审计日志；
   - 结合真实长思考模型（`Qwen4-35B-A3B`、`ModelRequestConfig(timeout=180)`）与默认 60s `WORKFLOW_EXECUTE_TIMEOUT` 冲突（关联 `#2845`），建议在 `WorkflowConfig` / `Runner.run_workflow(...)` 支持显式超时并在配置失配时给出清晰告警。
2. **兼容性问题核验（避免重复提过期 PR）**：针对 `openjiuwen==0.1.21` 在 Pydantic v2.14 下的 `ConnectorPoolConfig` / `SessionConfig` `class Config:` 弃用警告（对应上游 `#3728`），经核对上游最新 `main` 已完成 `ConfigDict` 迁移，故未提交重复 PR，完整复现记录留存于 [`ecosystem/openjiuwen_issue_pr_drafts.md`](https://github.com/ranshengru/wenzao-agent/blob/main/ecosystem/openjiuwen_issue_pr_drafts.md)。
