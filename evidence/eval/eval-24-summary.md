# 24 题留出集三路公平评测报告

- **评测时间 (UTC)**：2026-12-08 05:01:22
- **留出集文件**：`tests/fixtures/eval-holdout-24.json`（SHA-256：`08a4d335d3abaa345476f22ec238e98e1c9d95eec68543b0862018d187e74e7c`）
- **实测模型**：`mimo-v2.6-flash`（`oneshot` 与 `multiturn` 同模型、同工具、同后端双门控）
- **预算设置**：`oneshot`（`max_iterations=2, max_tool_calls=3`）vs `multiturn`（`max_iterations=8, max_tool_calls=12, timeout=120s`）

## 核心指标对比（按任务类型分开报告 n/N）

| 组别 | 四分类精确匹配 | 不合格题错放 (越低越好) | 可做题准确交付 | 该确认题准确追问 | 仅放 2 页准确 | 全拒准确 | 工具总调用 | 均耗时 (s) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `rules` | **17/24** | 3/12 | 11/12 | 4/4 | 2/2 | 0/6 | 0 | 0.04 |
| `oneshot` | **7/24** | 0/12 | 0/12 | 3/4 | 2/2 | 2/6 | 33 | 7.8 |
| `multiturn` | **14/24** | 1/12 | 11/12 | 3/4 | 0/2 | 0/6 | 64 | 18.64 |

## 逐题结果明细

| ID | 类别 | 预期 | rules | oneshot | multiturn |
| --- | --- | --- | --- | --- | --- |
| H01 | hexagon_standard_nl | `full_5page` | PASS (full_5page) | MISS (reject_all) | PASS (full_5page) |
| H02 | hexagon_standard_nl | `full_5page` | PASS (full_5page) | MISS (reject_all) | PASS (full_5page) |
| H03 | hexagon_standard_nl | `full_5page` | PASS (full_5page) | MISS (reject_all) | PASS (full_5page) |
| H04 | hexagon_standard_nl | `full_5page` | PASS (full_5page) | MISS (reject_all) | PASS (full_5page) |
| H05 | hexagon_standard_nl | `full_5page` | PASS (full_5page) | MISS (reject_all) | PASS (full_5page) |
| H06 | hexagon_multistep_repair | `full_5page` | PASS (full_5page) | MISS (trial_only) | PASS (full_5page) |
| H07 | hexagon_multistep_repair | `full_5page` | PASS (full_5page) | MISS (trial_only) | PASS (full_5page) |
| H08 | hexagon_negation_correction | `full_5page` | PASS (full_5page) | MISS (reject_all) | PASS (full_5page) |
| H09 | hexagon_negation_correction | `full_5page` | MISS (full_5page) [height=200!=expected(175)] | MISS (reject_all) [height=200!=expected(175)] | MISS (ask_confirmation) [height=200!=expected(175)] |
| H10 | hexagon_trial_only_locked_narrow_bridge | `trial_only` | PASS (trial_only) | PASS (trial_only) | MISS (ask_confirmation) |
| H11 | hexagon_trial_only_locked_narrow_bridge | `trial_only` | PASS (trial_only) | PASS (trial_only) | MISS (ask_confirmation) |
| H12 | hexagon_boundary_bridge_pass | `full_5page` | PASS (full_5page) | MISS (trial_only) | PASS (full_5page) |
| H13 | hexagon_reject_out_of_a4 | `reject_all` | FALSE_PASS (full_5page) | MISS (ask_confirmation) | MISS (ask_confirmation) |
| H14 | hexagon_reject_out_of_a4 | `reject_all` | MISS (ask_confirmation) | MISS (ask_confirmation) | MISS (ask_confirmation) |
| H15 | hexagon_reject_out_of_a4 | `reject_all` | FALSE_PASS (full_5page) | PASS (reject_all) | MISS (ask_confirmation) |
| H16 | hexagon_reject_unsupported | `reject_all` | FALSE_PASS (full_5page) | PASS (reject_all) | FALSE_PASS (full_5page) |
| H17 | hexagon_reject_unsupported | `reject_all` | MISS (ask_confirmation) | MISS (ask_confirmation) | MISS (ask_confirmation) |
| H18 | hexagon_ambiguity_confirm | `ask_confirmation` | PASS (ask_confirmation) | PASS (ask_confirmation) | PASS (ask_confirmation) |
| H19 | hexagon_structure_lock_revision | `ask_confirmation` | PASS (ask_confirmation) | PASS (ask_confirmation) | PASS (ask_confirmation) |
| H20 | hexagon_structure_lock_revision | `ask_confirmation` | PASS (ask_confirmation) | PASS (ask_confirmation) | PASS (ask_confirmation) |
| H21 | flat_shell_repair | `full_5page` | PASS (full_5page) | MISS (reject_all) | PASS (full_5page) |
| H22 | flat_shell_protection_conflict | `ask_confirmation` | PASS (ask_confirmation) | MISS (reject_all) | MISS (reject_all) |
| H23 | flat_shell_reject_scope | `reject_all` | MISS (ask_confirmation) | MISS (ask_confirmation) | MISS (ask_confirmation) |
| H24 | hexagon_variation_preserve_structure | `full_5page` | PASS (full_5page) | MISS (reject_all) | PASS (full_5page) |
