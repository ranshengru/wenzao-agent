# 纹造智作 v2.1 施工总清单（定稿执行版）

> **核心定位**：纹造智作 · 面向可制造性约束的生成式设计智能体（Wenzao — Manufacturing-Aware Generative Design Agent）
> **一句话主张**：**在明确的纸材和制版约束下，Agent 能按语义意图提出修法；确定性规则与护栏能阻止错稿导出。**
> **状态**：方案已冻结，直接按本清单分 4 步落地（不再扩写规划）。

---

## 一、铁律边界（开发全程不可突破）

1. **权限边界**：单次确认令牌**仅可解除用户自设软锁**（如灯身高度/宽度锁），改完生成新版本并重新审计；**硬制造红线（跌破纸材桥宽下限、压折线、跳过复检）绝不可确认豁免**，`WenzaoConstraintRail` 必须实现 `tool_executions == 0` 前置硬拦截且版本与产物零变化。
2. **物理与产品边界**：
   - 画面可**跨面视觉呼应**，但**折脊（F1/F2 ±4 mm）与胶舌（10 mm 胶舌 + 14 mm 禁切带）保留不断**；
   - AI 制版首版**只承诺 1 个六棱模板**；24 种造型、3D 实时点亮与六步动画为原版手动工坊完整保留能力；
   - 三档纸材桥宽阈值（120 g/m² `≥2.2 mm`、180 g/m² `≥1.8 mm`、250 g/m² `≥1.5 mm`）明确标注为指定纸材与手工裁切下的经验建议值；
   - **单一几何真相源（SSOT）**：自由矢量离散化、布尔运算、DFM 审计与打印包 HTML/SVG **全部仅由后端计算一次**，向前端统一下发 `{ holes, retained, bridges, dfm_overlay, snapshot_sha256 }`。
3. **上线安全边界**：先在本地及独立预览入口验通、确认原版手动工坊零回归，再无感合入 `https://project.zhangtim.cn/workshop/`（仅反代 `/workshop/api/*`，其余页面与 SSL 零改动）。
4. **范围克制**：本轮 DEMO **不做**物理光影逆向求解、草图/照片矢量化、实体拍照 CV 识别、以及额外多模态图审调用。

---

## 二、4 步施工清单与验收标准

### Step 1 · 后端 SSOT 通用矢量内核 + 5 维纸材 DFM 审计员（目标：12/08–12/13）
- **新增文件**：`geometry/vector_dsl.js`（接入 `geometry/worker.mjs` 与 `wenzao/geometry.py`）、`tests/vector_dsl.test.mjs`
- **功能清单**：
  1. **通用矢量路径 DSL（零硬编码积木）**：
     - 自由路径：`svg_path`（`M/L/Q/C/Z` 自适应采样）、`polygon`、`circle`、`ellipse`、`rect`；
     - 领域无关数学尺规：`polyline_smooth`（样条平滑）、`arc_band`（拱形带）、`wave_ridge`（连续起伏带）、`symmetric_mirror`（镜像对称）；
     - 文字镂空：`stencil_text`（内置粗体几何字形 + **最小可裁切字高检查**，放不下对应纸材桥宽时明确报错）；
     - 跨面呼应映射：支持整圈 6 面展开坐标系，内核自动按 A/B 两片 6 个面安全区裁剪并保留折脊与胶舌留白；
     - 每个图元带 `id` 与 `role: "hero" | "text" | "background"`。
  2. **5 维 DFM 审计员（只算账，不代修）**：
     - 拓扑完整性：悬空孤岛（返回质心、包围盒、所属元素与 `role`）；
     - 结构最小宽度：连接桥宽 & 局部剩余纸筋宽（网格/边界距离采样快速近似），按纸材动态设限（120 / 180 / 250 g/m²）；
     - 折叠安全性：线段级 F1/F2 折线避让（`≥4.0 mm`）；
     - 装配与 A4 边界：14 mm 禁切带、10 mm 胶舌、A4 范围；
     - 版面结构平衡：镂空面积比（建议 `15%–42%`）与视觉重心偏移。
  3. **合法候选桥位计算**：为每个检出孤岛计算 **2–3 个合法候选桥位**（坐标、方向、桥宽余量、是否穿过 `hero`/`text` 核心区），供 Agent 按用户语义自主选择。
  4. **SSOT 输出**：统一输出 `{ holes, retained, bridges, dfm_overlay, snapshot_sha256 }` 以及同快照的 2 页试折 / 5 页完整 A4 打印 HTML。
- **验收标准**：`npm test` 新增矢量 DSL、跨面呼应、文字最小字号拦截、3 档纸材阈值与双候选桥位计算测试全绿。

### Step 2 · openJiuwen 语义决策 Agent + 0 执行硬拦截 + 极简必杀对照（目标：12/13–12/16）
- **改造文件**：`wenzao/agent_tools.py`、`wenzao/jiuwen.py`、`wenzao/rails.py`、`wenzao/server.py`、`tests/test_vector_agent.py`
- **功能清单**：
  1. **原子编辑工具箱**：`compose_vector_design`、`audit_vector_design`、`move_element`、`scale_element`、`add_bridge`、`replace_element`、`request_confirmation`。
  2. **主体保护硬约束**：严禁通过删除 `hero`/`text` 主体要素来骗取 DFM 绿灯；若无任何合法桥位，则停止修改并请求用户调整设计。
  3. **权限严格分离**：`WenzaoConstraintRail` 在 `before_tool_call` 对跌破纸材桥宽下限（如 `0.5 mm`）、压折线或跳过复检的调用实施 **0 执行硬拦截**（不可确认豁免）；用户软锁（高度/宽度）走绑定原版本的单次确认令牌。
  4. **可选并行双候选**：在 `openJiuwen Workflow` 支持并发分支生成与对比择优（耗时控制在 20 秒内）。
  5. **核心对照实现（同图 × 双合法桥位 × 双意图）**：同一缺陷初稿与同一组 2 个合法桥位，分别对比 **Baseline 2.5（纯规则按桥宽余量/最近邻排序）** 与 **openJiuwen 语义 Agent** 在“保住主体轮廓”与“保住文字笔画”两种意图下的 **DFM 通过率 + Hero/意图完好率**。
- **验收标准**：自动化测试 + 真实 `mimo-v2.6-flash` 留痕验证通过（含 1 次 0 执行硬拦截红绿对照、1 组双意图换桥位实测）。

### Step 3 · 原版 `/workshop/` 无缝嵌入「✦ AI 制版师」与红/绿标舞台（目标：12/16–12/18）
- **改造文件**：`wenzao-workshop/src/botanical-lamp-studio.js`、`wenzao-workshop/src/botanical-lamp.js`、`wenzao-workshop/src/botanical-lamp-preview.js`、`wenzao-workshop/src/paper-lamp.css`
- **功能清单**：
  1. **100% 保留原版手动工坊**：24 种造型、3D 实时点亮、六步动画、滑块调参与打印全部不动；
  2. **右侧新增 `✦ AI 制版师` 模式**：输入自然语言 + 选择纸材（120/180/250 g/m²），实时展示 openJiuwen 决策链、5 维 DFM 体检卡、Rail 0 执行拦截计数与单次确认按钮；
  3. **舞台红标 ↔ 绿标切换**：直接渲染后端 SSOT 下发的 `{ holes, retained, dfm_overlay }` 到左侧 3D 灯罩，支持一键切换查看初稿红标（孤岛/压线告警，完整打印锁死）与终稿绿标（语义桥生效，双门控解锁同快照 A4 打印）。
- **验收标准**：先在本地及独立预览入口全链路验通、确认原版手动工坊零回归，再无感合入 `https://project.zhangtim.cn/workshop/`（仅反代 `/workshop/api/*`，其余页面零改动）。

### Step 4 · 评测锁分、生态提审、实物取证与终稿交付（目标：12/19–12/25）
- **评测与取证**：
  - 既有 24 题留出集列作回归集；**新增 12 道开放矢量/跨面/文字/双意图换桥题**在调参前封存 SHA-256，分开报告可行题成功、不可行题正确停手、违规稿错放与 **Hero 完好率**（4 组对照：裸大模型 / 单轮工具 / Baseline 2.5 规则补桥 / 完整语义 Agent + Rail）；
  - 保留 1 套同版本审计 JSON + 后端 A4 PDF + 100% 实打裁折实物对照证据。
- **生态与交付**：
  - `paper-craft-dfm-mcp-1.0.0.zip` 上传 Agentic Hub 提审（如实区分“已提审”与“已上架”）；
  - 制作答辩 PPT（`.pptx` + `.pdf`）与 **2:50 演示视频**（主镜头聚焦：六棱 × 非预设命题 × 双桥位随意图切换 × 15 秒 0 执行硬拦截对抗 × 3D 点亮与同版实物）；
  - 封版前核实最新官方提交规则并截屏留档，全 Git 历史密钥清查后公开仓库，12/25 完成首次官方上传（12/26–27 仅修 Bug）。
