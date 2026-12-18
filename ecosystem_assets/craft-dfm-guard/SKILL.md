---
name: craft-dfm-guard
description: 帮 2D 剪纸、镂空书签、对折贺卡、纸灯和激光切割类 Agent 在出图前做 3 步防翻车检查：查悬空孤岛、查压折线/越界、导出前一行命令核验，零外部依赖、开箱即用。
---

# 2D 纸艺与切割防翻车检查技能（`craft-dfm-guard`）

让 AI 画镂空剪纸、书签、贺卡、纸灯或激光切割图时，经常出现**一剪就掉（悬空孤岛）**、**一折就撕（切口压到折线）**，或者**模型没检查就嘴硬说“已通过”**。

本技能给 Agent 定下简单明确的 3 步检查规矩，并附带一个**零外部依赖的 Python 校验脚本**（仅需 Python 3，不用 `pip install`），任何人 30 秒就能看懂并用起来。

---

## 适用场景

只要你的 Agent 负责生成或修改以下任意 2D 切割图纸，就可以直接挂载本技能：
- 镂空书签、对折贺卡、剪纸窗花
- 折纸灯罩、立体纸模、包装刀版
- 激光切割木片、亚克力板

---

## Agent 只需遵守 3 步

1. **先记牢底线**：开工前记住用户锁定的尺寸（如长宽、A4 纸范围）和不能破坏的主体图案/文字。
2. **修图不靠猜，必须调检查工具**：每次画图或改图后，调用 2D 几何检查工具（例如 `paper-craft-dfm-mcp`）拿到真实数据：
   - `island_count == 0`（没有一剪就掉的孤岛）
   - `min_crease_clearance_mm >= 4.0`（切口离折线至少留 4 毫米）
   - `a4_fit == true`（不超出纸张范围）
   - 若有孤岛，优先在空白边角补连接桥，**绝不直接删掉主体图案或暗改锁定尺寸**。
3. **导出前跑一遍核验脚本**：导出打印或切割文件前，运行本技能自带的 `scripts/verify_dfm_gate.py`，只有返回 `"allowed": true`（退出码 `0`）才允许放行。

---

## 30 秒快速上手（零依赖，直接复制运行）

环境要求：仅需 **Python 3**（纯标准库，无需安装任何第三方包）。

### 示例 1：合格图纸 → 放行（退出码 `0`）

```bash
echo '{"snapshot_sha256":"a1b2c3d4","analysis":{"a4_fit":true,"island_count":0,"min_crease_clearance_mm":5.2,"hero_intact":true,"danger_count":0,"full_ready":true}}' \
  | python3 scripts/verify_dfm_gate.py --expected-sha a1b2c3d4
```

输出：
```json
{
  "allowed": true,
  "reasons": []
}
```

### 示例 2：存在悬空孤岛且压折线 → 自动拦截（退出码 `2`）

```bash
echo '{"snapshot_sha256":"a1b2c3d4","analysis":{"a4_fit":true,"island_count":1,"min_crease_clearance_mm":1.5,"hero_intact":true,"danger_count":1,"full_ready":false}}' \
  | python3 scripts/verify_dfm_gate.py --expected-sha a1b2c3d4
```

输出：
```json
{
  "allowed": false,
  "reasons": [
    "stranded islands detected (1 > 0)",
    "cutout intrudes fold/crease safety zone (1.5 mm < 4.0 mm)",
    "unresolved hard danger warnings (1)",
    "auditor marked full_ready=false"
  ]
}
```

---

## 常用纸材最小连接桥宽速查

| 纸张类型 | 建议最小桥宽 | 折线安全距 |
| --- | --- | --- |
| 普通打印纸（120g 以下） | `>= 2.6 mm` | `>= 4.0 mm` |
| 常规卡纸（180g） | `>= 2.2 mm` | `>= 4.0 mm` |
| 厚特种纸 / 贺卡纸（250g） | `>= 1.8 mm` | `>= 4.0 mm` |

更多材料参数（含 3mm 木板 / 亚克力）见附带文档 `references/dfm_checklist.md`。
