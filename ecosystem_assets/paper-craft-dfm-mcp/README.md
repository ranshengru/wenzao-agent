# 2D 剪纸与镂空图纸检查工具（`paper-craft-dfm-mcp`）

让 AI 画镂空书签、对折贺卡、剪纸窗花、折纸灯罩或激光切割图时，经常出现**画着好看、真剪必废**的情况：
- **一剪就掉**：中间的图案没和外框连着，剪完直接掉出来；
- **一折就撕**：切口压到折线或太靠纸边，一折就裂开；
- **暗改尺寸**：用户明明锁定了长宽，模型为了省事偷偷改掉。

把这个工具接给你的智能体，就能在出图前自动把关，告诉 AI 哪里会剪坏、怎么连桥才不毁图案。

---

## 为什么很好用（零配置、开箱即用）

- **零外部依赖**：全部用 Python 3 自带标准库写成；
- **不用 `pip install`，不用装 Node.js，不用连外网**；
- 解压后直接运行 `python3 server.py` 就能用。

---

## 提供哪 3 个工具？

| 工具名 | 一句话说明 | 常见用法 |
| --- | --- | --- |
| `audit_2d_cutout_dfm` | **图纸体检** | 查有没有一剪就掉的悬空纸片、切口有没有压到折线/纸边、能不能打在一张 A4 纸上 |
| `recommend_bridge_placement` | **自动找搭桥位** | 发现悬空纸片时，按纸厚（120g/180g/250g）从上/下/左/右挑一个不压折线、不挡主体图案的连接桥 |
| `verify_export_gate` | **导出前把关** | 核对图纸确实体检通过、且用户锁定的尺寸没被偷偷改动，没问题才放行导出 |

---

## 30 秒快速试跑（直接复制）

在解压目录里运行下面一行命令，就能看到工具列表正常返回：

```bash
printf '%s\n' \
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}' \
  '{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}' \
  | python3 server.py
```

在支持 MCP 的客户端（如 openJiuwen / Cursor / Claude Desktop）里，直接按 `mcp.json` 配置即可：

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

---

## 两个一看就懂的使用例子

### 例子 1：50 × 150 mm 镂空书签（自动抓出“一剪就掉”的纸片）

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

返回结果：`dfm_passed: false`、`island_count: 1`（提示中间有一块悬空纸片，需要补连接桥）。

### 例子 2：140 × 100 mm 对折贺卡（自动抓出“横穿折线”的切口）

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

返回结果：`dfm_passed: false`、`min_crease_clearance_mm: 0.0`（即使四个角离中间折线 `x=70 mm` 都超过 10 mm，斜边本身穿过了折线，也会被精准拦下来）。
