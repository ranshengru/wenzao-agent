# 2D Cutout DFM Reference Checklist

## 1. Empirical Minimum Bridge & Paper-Web Thresholds (Hand-Cut / Craft Plotter)

| Material | Min Bridge Width | Min Remaining Web | Typical Use |
| --- | --- | --- | --- |
| Thin cardstock (`120 g/m²`) | `2.2 mm` | `2.0 mm` | Lightweight cards, bookmarks |
| Standard cardstock (`180 g/m²`) | `1.8 mm` | `1.6 mm` | Paper lamps, pop-up panels |
| Heavy cardstock (`250 g/m²`) | `1.5 mm` | `1.4 mm` | Rigid lanterns, packaging |

> Note: Values above are empirical craft thresholds for A4 cardstock hand-cutting; laser-cut plywood/acrylic should set material-specific minimums via the MCP tool parameters.

## 2. Five-Dimension DFM Checks

1. **Topology (Zero Stranded Islands)**: Every retained inner region must connect to the outer sheet frame.
2. **Crease / Fold Clearance**: Cutouts and bridges must stay at least `4.0 mm` away from fold lines (`F1`/`F2`) so the crease does not tear during folding.
3. **Seam / Glue Tab Margin**: Cutouts must not intrude into glue tabs (`10 mm`) or receiving margins (`14 mm`).
4. **Sheet Boundary Fit**: Complete flat pattern + glue tabs must fit inside the target printable/cuttable sheet (e.g., A4 `210 × 297 mm` with printer margins).
5. **Semantic Protection**: Bridges must not bisect protected `hero` or `text` focal regions when a legal peripheral bridge exists, and protected elements may never be deleted to pass DFM.
