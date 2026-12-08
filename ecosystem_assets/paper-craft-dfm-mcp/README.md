# paper-craft-dfm-mcp

面向 **openJiuwen Agent Core / JiuwenSwarm / Agentic Hub** 的可复用 `stdio-mcp` 几何审计服务，为 2D 纸艺镂空、折叠贺卡、镂空书签、激光切割薄片及六棱纸灯提供确定性可制造性（DFM）检查。

## 解决什么问题

大模型直接生成平面切割图案或修改参数时，容易产生三类肉眼难察但裁切必废的问题：
1. **悬空孤岛（Stranded Islands）**：封闭镂空内部残片未与外框相连，一剪即落；
2. **压折线 / 跨折线（Crease Intrusion）**：镂空边或连接桥端点虽远离折线，但线段中段横切折线，折叠时撕裂；
3. **边距 / A4 越界**：侵入胶舌区、外框边距不足或超出家用 A4（210×297 mm）可打印范围。

本 MCP 服务通过精确 2D 布尔多边形连通性分析和线段级距离检测，返回机器可验证的 JSON 审计结果与快照哈希，帮助任意 Agent 在导出前执行独立几何把关。

## 提供工具

| 工具名 | 适用场景 | 核心输出 |
| --- | --- | --- |
| `audit_2d_cutout_dfm` | 通用 2D 镂空（书签、贺卡、薄片、隔断等） | `dfm_passed`, `island_count`, `min_crease_clearance_mm`, `min_margin_mm`, `warnings` |
| `evaluate_hexagon_lamp` | 六棱纸灯 6 种参数化纹样生成与审计 | `analysis`, `structure_anchor`, `geometry_sha256` |
| `export_hexagon_print_pack` | 六棱纸灯双门控打印导出（2 页试折 / 5 页完整） | `trial_print_html` / `full_print_html`（未复检通过拒绝 5 页） |

## 快速启动

环境要求：Python 3.12+、Node.js 20+（用于确定性多边形布尔内核）。

```bash
pip install -r requirements-agent.txt fastmcp
npm ci --ignore-scripts
python -m mcp_server.paper_craft_dfm_mcp
```

## 非灯具通用场景调用示例（镂空书签 + 对折贺卡）

### 1. 镂空书签（50 × 150 mm，检测环形孤岛）
```json
{
  "sheet_width_mm": 50,
  "sheet_height_mm": 150,
  "cutouts": [
    [
      [[12, 35], [38, 35], [38, 95], [12, 95]],
      [[18, 45], [32, 45], [32, 85], [18, 85]]
    ]
  ],
  "fold_lines_x_mm": [],
  "min_margin_mm": 6.0,
  "require_a4": true
}
```
预期结果：`dfm_passed: false`、`island_count: 1`（检出书签内部悬空孤岛）。

### 2. 对折贺卡（140 × 100 mm，中折线 x = 70 mm）
```json
{
  "sheet_width_mm": 140,
  "sheet_height_mm": 100,
  "cutouts": [
    [[55, 25], [85, 75], [80, 78], [50, 28]]
  ],
  "fold_lines_x_mm": [70],
  "min_crease_clearance_mm": 4.0,
  "min_margin_mm": 8.0
}
```
预期结果：`dfm_passed: false`、`min_crease_clearance_mm: 0`（即使多边形顶点距离 x=70 mm 均大于 10 mm，线段级检测仍能精准拦截横切折线）。
