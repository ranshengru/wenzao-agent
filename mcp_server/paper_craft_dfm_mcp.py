"""Reusable stdio MCP Server: paper-craft-dfm-mcp.

Provides deterministic 2D paper-craft / laser-cut DFM auditing and
hexagonal paper lamp parametric generation, inspection, and A4 export
for openJiuwen Agent Core, JiuwenSwarm, and Agentic Hub.
"""
from __future__ import annotations

import atexit
from typing import Any

from fastmcp import FastMCP

from wenzao.geometry import GeometryError, GeometryWorker

mcp = FastMCP(
    name="paper-craft-dfm-mcp",
    instructions=(
        "Deterministic Design-for-Manufacturing (DFM) geometry auditor for 2D paper craft, "
        "laser cutting, and hexagonal paper lamps. Never claim a design passed DFM unless "
        "the tool response explicitly reports geometry_clear=true or dfm_passed=true."
    ),
)

_worker = GeometryWorker()
atexit.register(_worker.close)


@mcp.tool()
def audit_2d_cutout_dfm(
    sheet_width_mm: float,
    sheet_height_mm: float,
    cutouts: list[Any],
    fold_lines_x_mm: list[float] | None = None,
    fold_lines_y_mm: list[float] | None = None,
    min_crease_clearance_mm: float = 4.0,
    min_margin_mm: float = 10.0,
    require_a4: bool = False,
) -> dict[str, Any]:
    """Audit arbitrary 2D sheet cutout polygons for paper-craft / laser-cut manufacturability.

    Checks boolean connectivity (stranded islands), fold/crease clearance, outer border margins,
    cutout area ratio, and optional A4 printable bounds.
    """
    try:
        return _worker.audit_polygons({
            "sheet_width_mm": sheet_width_mm,
            "sheet_height_mm": sheet_height_mm,
            "cutouts": cutouts,
            "fold_lines_x_mm": fold_lines_x_mm or [],
            "fold_lines_y_mm": fold_lines_y_mm or [],
            "min_crease_clearance_mm": min_crease_clearance_mm,
            "min_margin_mm": min_margin_mm,
            "require_a4": require_a4,
        })
    except GeometryError as exc:
        return {"dfm_passed": False, "error": str(exc)}


@mcp.tool()
def evaluate_hexagon_lamp(
    form: str = "bamboo",
    density: str = "balanced",
    height: float = 200.0,
    width: float = 100.0,
    motif_scale: float = 1.0,
    variation: int = 0,
    bridge_width: float = 2.6,
    crease_clearance: float = 4.0,
    lock_structure: bool = True,
    repair: bool = True,
    anchor_height: float | None = None,
    anchor_width: float | None = None,
) -> dict[str, Any]:
    """Generate and audit a hexagonal paper lamp design against structural and A4 constraints.

    Supported forms: bamboo, meadow, fern, window, cloud, mountain.
    Supported densities: sparse, balanced, lush.
    Returns structured DFM metrics (islands, crease clearance, seam margin, A4 fit, SHA-256).
    """
    anchor = None
    if anchor_height is not None and anchor_width is not None:
        anchor = {"structure": "hexagon", "height": anchor_height, "width": anchor_width}
    try:
        res = _worker.evaluate_hexagon(
            {
                "form": form,
                "density": density,
                "height": height,
                "width": width,
                "motifScale": motif_scale,
                "variation": variation,
                "bridgeWidth": bridge_width,
                "creaseClearance": crease_clearance,
                "lockStructure": lock_structure,
            },
            repair=repair,
            anchor=anchor,
        )
        return {
            "ok": True,
            "product_type": res["product_type"],
            "params": res["params"],
            "structure_anchor": res["structure_anchor"],
            "geometry_sha256": res["geometry_sha256"],
            "analysis": res["analysis"],
        }
    except GeometryError as exc:
        return {"ok": False, "error": str(exc)}


@mcp.tool()
def export_hexagon_print_pack(
    form: str = "bamboo",
    density: str = "balanced",
    height: float = 200.0,
    width: float = 100.0,
    motif_scale: float = 1.0,
    variation: int = 0,
    bridge_width: float = 2.6,
    mode: str = "trial",
) -> dict[str, Any]:
    """Export verified A4 print HTML metadata and SVG summary for a hexagonal paper lamp.

    mode='trial': 2-page blank shell (no cutouts) to verify folds F1/F2 and glue tabs J1/J2 first.
    mode='full': 5-page complete kit (2 shells + 2 L-A/L-B translucent liners + 1 tabletop guide),
                 strictly gated on geometry_clear=true.
    """
    if mode not in {"trial", "full"}:
        return {"ok": False, "error": "mode 仅支持 'trial'（2页试折版）或 'full'（5页完整版）。"}
    try:
        res = _worker.evaluate_hexagon(
            {
                "form": form,
                "density": density,
                "height": height,
                "width": width,
                "motifScale": motif_scale,
                "variation": variation,
                "bridgeWidth": bridge_width,
                "lockStructure": False,
            },
            repair=True,
        )
        analysis = res["analysis"]
        if mode == "trial" and not analysis["trial_ready"]:
            return {"ok": False, "error": "当前结构未通过 A4 边界校验，暂不可导出试折版。", "analysis": analysis}
        if mode == "full" and not analysis["full_ready"]:
            return {"ok": False, "error": "当前纸样未通过完整几何复检，不可导出完整版；请先修复告警或先导出试折版。", "analysis": analysis}
        html_doc = res["trial_print_html"] if mode == "trial" else res["full_print_html"]
        return {
            "ok": True,
            "mode": mode,
            "page_count": analysis["pages_trial"] if mode == "trial" else analysis["pages_full"],
            "geometry_sha256": res["geometry_sha256"],
            "html_bytes": len(html_doc.encode("utf-8")),
            "analysis": analysis,
            "print_html": html_doc,
        }
    except GeometryError as exc:
        return {"ok": False, "error": str(exc)}


def main() -> None:
    mcp.run(transport="stdio")


if __name__ == "__main__":
    main()
