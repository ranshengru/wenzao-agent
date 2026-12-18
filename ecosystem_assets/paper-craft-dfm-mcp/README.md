# paper-craft-dfm-mcp

零外部依赖的 `stdio-mcp` 确定性 2D 几何审计服务，面向 **openJiuwen Agent Core / Agentic Hub** 及任意支持 MCP 协议的智能体框架，为 2D 纸艺镂空、镂空书签、对折贺卡、纸灯展开图及激光切割薄片提供可制造性（DFM）检查。

## 环境要求（零外部依赖）

- 仅需 **Python 3.10+**（全部基于 Python 标准库实现）
- **无需 `pip install`，无需 Node.js，无需任何第三方包或网络访问**
- 解压即可直接运行：`python3 server.py`

## 提供工具（与 `server.py` 严格一一对应）

| 工具名 | 适用场景 | 核心输出 |
| --- | --- | --- |
| `audit_2d_cutout_dfm` | 任意 2D 镂空多边形（书签、贺卡、薄片、纸灯展开图） | `dfm_passed`, `island_count`, `min_crease_clearance_mm`, `min_margin_mm`, `fits_a4`, `warnings`, `geometry_sha256` |
| `recommend_bridge_placement` | 为悬空孤岛筛选不压折线、不伤主体保护区的连接桥方向 | `recommended_direction`, `valid_directions`, `recommended_bridge_width_mm`, `candidates` |
| `verify_export_gate` | 导出前核验 DFM 通过状态、快照 SHA-256 一致性与锁定参数零漂移 | `export_allowed`, `gate_code`, `violations` |

## 快速启动与自检（开箱即用）

### 1. 直接通过标准输入输出（stdio）自检

```bash
printf '%s\n' \
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}' \
  '{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}' \
  | python3 server.py
```

### 2. 在 MCP 客户端中配置（`mcp.json`）

```json
{
  "mcpServers": {
    "paper-craft-dfm-mcp": {
      "command": "python3",
      "args": ["server.py"],
      "env": {
        "PYTHONUNBUFFERED": "1"
      }
    }
  }
}
```

## 调用示例

### 示例 1：50 × 150 mm 镂空书签（检出环形悬空孤岛）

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

预期返回：`dfm_passed: false`、`island_count: 1`、`warnings[0].code: "STRANDED_ISLAND"`。

### 示例 2：140 × 100 mm 对折贺卡（线段级检出斜向压折线）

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

预期返回：`dfm_passed: false`、`min_crease_clearance_mm: 0.0`、`warnings[0].code: "CREASE_INTRUSION"`（即使全部顶点距 `x=70 mm` 均大于 10 mm，线段级检测仍精准拦截横切折线）。

### 示例 3：保护上方拱环时的连接桥推荐

```json
{
  "island_polygon": [[42, 42], [58, 42], [58, 58], [42, 58]],
  "outer_cutout": [[30, 30], [70, 30], [70, 70], [30, 70]],
  "fold_lines_x_mm": [72],
  "paper_grade": "180g",
  "protected_zones": [
    {"name": "top_arch", "bbox": [35, 60, 65, 72]}
  ]
}
```

预期返回：`north` 因穿越 `top_arch` 被排除、`east` 因距折线 `x=72 mm` 仅 2 mm 被排除，自动推荐合法桥位（`south` / `west`）。
