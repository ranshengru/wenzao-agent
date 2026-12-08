"""Offline-only failure-coupon extractor for physical before/after craft comparison.

STRICT BOUNDARY:
- Runs strictly offline as a local CLI tool for physical evidence collection.
- NEVER exposed as an HTTP API route and NEVER adds an `allowUnsafe` flag.
- Extracts ONLY a non-assemblable single-face local coupon (strips outer fold
  margins, glue tabs J1/J2, and full panel outline) from an unrepaired window
  geometry snapshot vs. its repaired counterpart so both can be printed at 100%
  scale on the same sheet of paper to physically demonstrate stranded-island drop-out
  before repair vs. intact retention after repair.
"""
from __future__ import annotations

import argparse
from pathlib import Path

from wenzao.geometry import GeometryWorker


def build_coupon_html(before_svg: str, after_svg: str, before_sha: str, after_sha: str, params: dict) -> str:
    return f"""<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>纹造智作 · 离线单面局部对照试片（不可组装）</title>
<style>
@page {{ size: A4; margin: 12mm; }}
body {{ font-family: system-ui, -apple-system, sans-serif; color: #1f2937; margin: 0; padding: 16px; background: #f8fafc; }}
.banner {{ background: #fef2f2; border: 1px solid #fecaca; padding: 12px 16px; margin-bottom: 16px; font-size: 13px; }}
.grid {{ display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }}
.card {{ background: #fff; border: 1px solid #cbd5e1; padding: 12px; }}
.card h2 {{ font-size: 15px; margin: 0 0 6px; }}
.meta {{ font-size: 11px; color: #475569; margin-bottom: 8px; word-break: break-all; }}
.coupon-frame {{ width: 70mm; height: 110mm; overflow: hidden; border: 1px dashed #64748b; position: relative; margin: 0 auto; }}
.coupon-frame svg {{ width: 170mm; height: auto; transform: translate(-50mm, -30mm); }}
.scale-bar {{ margin-top: 14px; text-align: center; font-size: 12px; }}
.bar {{ display: inline-block; width: 100mm; height: 6px; border-left: 1px solid #111; border-right: 1px solid #111; border-bottom: 1px solid #111; }}
@media print {{ body {{ background: #fff; padding: 0; }} .no-print {{ display: none; }} }}
</style>
</head>
<body>
<div class="banner">
  <strong>离线取证专用局部对照试片（不可组装为完整灯罩）</strong>：本页仅从同参数花窗几何快照截取单个面局部，已去除胶舌与整片装配轮廓；公网与本地 API 整件导出对修前失败快照仍严格返回 HTTP 409 拒绝。
  <br>参数：form={params['form']}, density={params['density']}, height={params['height']}mm, width={params['width']}mm, bridgeWidth={params['bridgeWidth']}mm
  <button class="no-print" onclick="window.print()" style="margin-left:12px;">100% 打印对照页</button>
</div>
<div class="grid">
  <div class="card">
    <h2>A. 修前失败快照（未加桥 · 存在悬空孤岛）</h2>
    <div class="meta">snapshot_sha256: {before_sha}</div>
    <div class="coupon-frame">{before_svg}</div>
  </div>
  <div class="card">
    <h2>B. 修后通过快照（已加 {params['bridgeWidth']} mm 桥 · 零孤岛）</h2>
    <div class="meta">snapshot_sha256: {after_sha}</div>
    <div class="coupon-frame">{after_svg}</div>
  </div>
</div>
<div class="scale-bar">
  <div class="bar"></div>
  <div>100 mm 实体比例尺（请用尺子核对 100% 打印比例后再裁切对比）</div>
</div>
</body>
</html>
"""


def main() -> None:
    parser = argparse.ArgumentParser(description="Extract offline non-assemblable before/after craft coupon.")
    parser.add_argument("--output", default="evidence/physical/offline-before-after-coupon.html")
    parser.add_argument("--height", type=float, default=200.0)
    parser.add_argument("--width", type=float, default=100.0)
    parser.add_argument("--bridge-width", type=float, default=2.6)
    args = parser.parse_args()

    params = {
        "form": "window",
        "density": "balanced",
        "height": args.height,
        "width": args.width,
        "bridgeWidth": args.bridge_width,
        "lockStructure": True,
    }
    worker = GeometryWorker()
    try:
        before = worker.evaluate_hexagon(params, repair=False)
        after = worker.evaluate_hexagon(params, repair=True)
        assert before["analysis"]["island_count"] > 0, "Expected stranded islands before repair"
        assert after["analysis"]["geometry_clear"] is True, "Expected clean geometry after repair"
        html_doc = build_coupon_html(
            before["preview_svg"],
            after["preview_svg"],
            before["geometry_sha256"],
            after["geometry_sha256"],
            after["params"],
        )
        out = Path(args.output)
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(html_doc, encoding="utf-8")
        print(f"Wrote offline coupon: {out}")
        print(f"Before SHA: {before['geometry_sha256']} (islands={before['analysis']['island_count']})")
        print(f"After  SHA: {after['geometry_sha256']} (islands={after['analysis']['island_count']}, bridges={after['analysis']['bridge_count']})")
    finally:
        worker.close()


if __name__ == "__main__":
    main()
