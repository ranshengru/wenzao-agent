#!/usr/bin/env python3
"""Zero-dependency standalone stdio MCP server for 2D Paper-Craft & Laser-Cut DFM auditing.

Requires ONLY Python 3.10+ standard library (no pip install, no Node.js).
Implements MCP JSON-RPC 2.0 over stdio (initialize, tools/list, tools/call, ping).
"""
from __future__ import annotations

import hashlib
import json
import math
import sys
from typing import Any, Dict, List, Optional, Sequence, Tuple

SERVER_NAME = "paper-craft-dfm-mcp"
SERVER_VERSION = "1.1.0"
PROTOCOL_VERSION = "2024-11-05"

Point = Tuple[float, float]
Polygon = List[Point]

PAPER_BRIDGE_WIDTH_MM: Dict[str, float] = {
    "120g": 2.6,
    "180g": 2.2,
    "250g": 1.8,
}


# ---------------------------------------------------------------------------
# Pure-Python 2D Computational Geometry Helpers
# ---------------------------------------------------------------------------

def _as_point(pt: Sequence[Any]) -> Point:
    return (float(pt[0]), float(pt[1]))


def _normalize_ring(raw: Sequence[Sequence[Any]]) -> Polygon:
    pts = [_as_point(p) for p in raw]
    if len(pts) >= 2 and pts[0] == pts[-1]:
        pts = pts[:-1]
    return pts


def _polygon_area(poly: Polygon) -> float:
    n = len(poly)
    if n < 3:
        return 0.0
    acc = 0.0
    for i in range(n):
        x1, y1 = poly[i]
        x2, y2 = poly[(i + 1) % n]
        acc += x1 * y2 - x2 * y1
    return abs(acc) * 0.5


def _polygon_bbox(poly: Polygon) -> Tuple[float, float, float, float]:
    xs = [p[0] for p in poly]
    ys = [p[1] for p in poly]
    return min(xs), min(ys), max(xs), max(ys)


def _polygon_centroid(poly: Polygon) -> Point:
    if not poly:
        return (0.0, 0.0)
    return (
        sum(p[0] for p in poly) / len(poly),
        sum(p[1] for p in poly) / len(poly),
    )


def _point_in_polygon(pt: Point, poly: Polygon) -> bool:
    """Ray-casting point-in-polygon test."""
    x, y = pt
    inside = False
    n = len(poly)
    if n < 3:
        return False
    j = n - 1
    for i in range(n):
        xi, yi = poly[i]
        xj, yj = poly[j]
        intersects = ((yi > y) != (yj > y)) and (
            x < (xj - xi) * (y - yi) / ((yj - yi) or 1e-12) + xi
        )
        if intersects:
            inside = not inside
        j = i
    return inside


def _segment_distance_to_vertical_line(p1: Point, p2: Point, line_x: float) -> float:
    """Exact minimum Euclidean distance from segment p1-p2 to vertical line x = line_x."""
    x1, x2 = p1[0], p2[0]
    if (x1 - line_x) * (x2 - line_x) <= 0.0:
        return 0.0
    return min(abs(x1 - line_x), abs(x2 - line_x))


def _segment_distance_to_horizontal_line(p1: Point, p2: Point, line_y: float) -> float:
    """Exact minimum Euclidean distance from segment p1-p2 to horizontal line y = line_y."""
    y1, y2 = p1[1], p2[1]
    if (y1 - line_y) * (y2 - line_y) <= 0.0:
        return 0.0
    return min(abs(y1 - line_y), abs(y2 - line_y))


def _segments_intersect(a1: Point, a2: Point, b1: Point, b2: Point) -> bool:
    def orient(p: Point, q: Point, r: Point) -> float:
        return (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])

    def on_seg(p: Point, q: Point, r: Point) -> bool:
        return (
            min(p[0], r[0]) - 1e-9 <= q[0] <= max(p[0], r[0]) + 1e-9
            and min(p[1], r[1]) - 1e-9 <= q[1] <= max(p[1], r[1]) + 1e-9
        )

    o1 = orient(a1, a2, b1)
    o2 = orient(a1, a2, b2)
    o3 = orient(b1, b2, a1)
    o4 = orient(b1, b2, a2)

    if (o1 > 0 and o2 < 0 or o1 < 0 and o2 > 0) and (
        o3 > 0 and o4 < 0 or o3 < 0 and o4 > 0
    ):
        return True
    if abs(o1) <= 1e-9 and on_seg(a1, b1, a2):
        return True
    if abs(o2) <= 1e-9 and on_seg(a1, b2, a2):
        return True
    if abs(o3) <= 1e-9 and on_seg(b1, a1, b2):
        return True
    if abs(o4) <= 1e-9 and on_seg(b1, a2, b2):
        return True
    return False


def _rect_intersects_rect(
    r1: Tuple[float, float, float, float],
    r2: Tuple[float, float, float, float],
) -> bool:
    return not (r1[2] <= r2[0] or r2[2] <= r1[0] or r1[3] <= r2[1] or r2[3] <= r1[1])


def _canonical_sha256(payload: Any) -> str:
    raw = json.dumps(payload, sort_keys=True, ensure_ascii=False, separators=(",", ":"))
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def _parse_cutouts(raw_cutouts: Sequence[Any]) -> List[Tuple[Polygon, List[Polygon]]]:
    """Parse cutouts in either format:
    - Simple polygon: [[x, y], [x, y], ...]
    - Polygon with inner island rings: [[[x, y], ...], [[x, y], ...]]
    """
    parsed: List[Tuple[Polygon, List[Polygon]]] = []
    for item in raw_cutouts:
        if not isinstance(item, list) or not item:
            continue
        first = item[0]
        if isinstance(first, list) and first and isinstance(first[0], (int, float)):
            outer = _normalize_ring(item)
            if len(outer) >= 3:
                parsed.append((outer, []))
        elif isinstance(first, list) and first and isinstance(first[0], list):
            rings = [_normalize_ring(r) for r in item if isinstance(r, list)]
            rings = [r for r in rings if len(r) >= 3]
            if rings:
                parsed.append((rings[0], rings[1:]))
    return parsed


# ---------------------------------------------------------------------------
# Tool 1: audit_2d_cutout_dfm
# ---------------------------------------------------------------------------

def audit_2d_cutout_dfm(args: Dict[str, Any]) -> Dict[str, Any]:
    sheet_w = float(args["sheet_width_mm"])
    sheet_h = float(args["sheet_height_mm"])
    raw_cutouts = args.get("cutouts", [])
    fold_lines_x = [float(x) for x in args.get("fold_lines_x_mm", [])]
    fold_lines_y = [float(y) for y in args.get("fold_lines_y_mm", [])]
    min_crease_req = float(args.get("min_crease_clearance_mm", 4.0))
    min_margin_req = float(args.get("min_margin_mm", 6.0))
    require_a4 = bool(args.get("require_a4", True))
    glue_tab_x_range = args.get("glue_tab_x_range_mm")  # optional [x_min, x_max]

    parsed = _parse_cutouts(raw_cutouts)
    warnings: List[Dict[str, Any]] = []

    # 1. A4 boundary check (portrait 210x297 or landscape 297x210)
    fits_a4 = (sheet_w <= 210.0 + 1e-6 and sheet_h <= 297.0 + 1e-6) or (
        sheet_w <= 297.0 + 1e-6 and sheet_h <= 210.0 + 1e-6
    )
    if require_a4 and not fits_a4:
        warnings.append(
            {
                "code": "A4_OVERFLOW",
                "message": f"Sheet {sheet_w:.1f}x{sheet_h:.1f} mm exceeds A4 (210x297 mm).",
            }
        )

    # 2. Stranded island detection:
    #    (a) explicit inner rings inside a ring cutout
    #    (b) any outer cutout polygon completely enclosed by another larger cutout polygon
    island_count = 0
    all_rings: List[Polygon] = []
    outers: List[Polygon] = []

    for idx, (outer, inner_rings) in enumerate(parsed):
        outers.append(outer)
        all_rings.append(outer)
        for hole_idx, inner in enumerate(inner_rings):
            all_rings.append(inner)
            if _point_in_polygon(_polygon_centroid(inner), outer):
                island_count += 1
                warnings.append(
                    {
                        "code": "STRANDED_ISLAND",
                        "cutout_index": idx,
                        "ring_index": hole_idx + 1,
                        "message": (
                            f"Cutout #{idx} inner contour #{hole_idx + 1} forms an unbridged "
                            "stranded island that will detach after cutting."
                        ),
                    }
                )

    for i, poly_i in enumerate(outers):
        area_i = _polygon_area(poly_i)
        center_i = _polygon_centroid(poly_i)
        for j, poly_j in enumerate(outers):
            if i == j:
                continue
            if _polygon_area(poly_j) > area_i and _point_in_polygon(center_i, poly_j):
                island_count += 1
                warnings.append(
                    {
                        "code": "NESTED_ISLAND",
                        "cutout_index": i,
                        "enclosing_index": j,
                        "message": (
                            f"Cutout #{i} is completely enclosed inside cutout #{j} "
                            "without a connecting bridge."
                        ),
                    }
                )
                break

    # 3. Segment-level crease clearance & border margin & glue tab check
    min_crease_clearance: Optional[float] = None
    min_margin: Optional[float] = None
    glue_intrusion = False

    for ring_idx, ring in enumerate(all_rings):
        n = len(ring)
        for i in range(n):
            p1 = ring[i]
            p2 = ring[(i + 1) % n]

            # Border margins (to 4 edges of the sheet)
            d_left = min(p1[0], p2[0])
            d_right = sheet_w - max(p1[0], p2[0])
            d_bottom = min(p1[1], p2[1])
            d_top = sheet_h - max(p1[1], p2[1])
            seg_margin = min(d_left, d_right, d_bottom, d_top)
            if min_margin is None or seg_margin < min_margin:
                min_margin = seg_margin

            # Vertical fold lines
            for fx in fold_lines_x:
                d_fold = _segment_distance_to_vertical_line(p1, p2, fx)
                if min_crease_clearance is None or d_fold < min_crease_clearance:
                    min_crease_clearance = d_fold

            # Horizontal fold lines
            for fy in fold_lines_y:
                d_fold = _segment_distance_to_horizontal_line(p1, p2, fy)
                if min_crease_clearance is None or d_fold < min_crease_clearance:
                    min_crease_clearance = d_fold

            # Optional glue tab exclusion band
            if glue_tab_x_range and len(glue_tab_x_range) == 2:
                gx0, gx1 = float(glue_tab_x_range[0]), float(glue_tab_x_range[1])
                seg_min_x, seg_max_x = min(p1[0], p2[0]), max(p1[0], p2[0])
                if not (seg_max_x < gx0 or seg_min_x > gx1):
                    glue_intrusion = True

    if min_margin is not None and min_margin < min_margin_req - 1e-6:
        warnings.append(
            {
                "code": "MARGIN_TOO_SMALL",
                "measured_mm": round(min_margin, 3),
                "required_mm": min_margin_req,
                "message": (
                    f"Minimum border margin {min_margin:.2f} mm is below required "
                    f"{min_margin_req:.2f} mm."
                ),
            }
        )

    if min_crease_clearance is not None and min_crease_clearance < min_crease_req - 1e-6:
        warnings.append(
            {
                "code": "CREASE_INTRUSION",
                "measured_mm": round(min_crease_clearance, 3),
                "required_mm": min_crease_req,
                "message": (
                    f"Cutout segment clearance to fold line is {min_crease_clearance:.2f} mm "
                    f"(< required {min_crease_req:.2f} mm)."
                ),
            }
        )

    if glue_intrusion:
        warnings.append(
            {
                "code": "GLUE_TAB_INTRUSION",
                "message": "Cutout intrudes into the reserved glue-tab exclusion zone.",
            }
        )

    dfm_passed = len(warnings) == 0
    snapshot_payload = {
        "sheet_width_mm": sheet_w,
        "sheet_height_mm": sheet_h,
        "cutouts": raw_cutouts,
        "fold_lines_x_mm": fold_lines_x,
        "fold_lines_y_mm": fold_lines_y,
    }
    return {
        "dfm_passed": dfm_passed,
        "cutout_count": len(parsed),
        "island_count": island_count,
        "min_crease_clearance_mm": (
            round(min_crease_clearance, 3) if min_crease_clearance is not None else None
        ),
        "min_margin_mm": round(min_margin, 3) if min_margin is not None else None,
        "fits_a4": fits_a4,
        "glue_tab_intrusion": glue_intrusion,
        "warnings": warnings,
        "geometry_sha256": _canonical_sha256(snapshot_payload),
    }


# ---------------------------------------------------------------------------
# Tool 2: recommend_bridge_placement
# ---------------------------------------------------------------------------

def recommend_bridge_placement(args: Dict[str, Any]) -> Dict[str, Any]:
    island = _normalize_ring(args["island_polygon"])
    outer = _normalize_ring(args["outer_cutout"])
    fold_lines_x = [float(x) for x in args.get("fold_lines_x_mm", [])]
    min_crease_req = float(args.get("min_crease_clearance_mm", 4.0))
    paper_grade = str(args.get("paper_grade", "180g"))
    bridge_width = float(
        args.get("bridge_width_mm", PAPER_BRIDGE_WIDTH_MM.get(paper_grade, 2.2))
    )
    protected_zones = args.get("protected_zones", [])

    ix0, iy0, ix1, iy1 = _polygon_bbox(island)
    ox0, oy0, ox1, oy1 = _polygon_bbox(outer)
    icx = (ix0 + ix1) * 0.5
    icy = (iy0 + iy1) * 0.5
    half_w = bridge_width * 0.5

    # Candidate axis-aligned bridge rectangles connecting island to outer boundary
    raw_candidates = {
        "north": (icx - half_w, iy1, icx + half_w, oy1),
        "south": (icx - half_w, oy0, icx + half_w, iy0),
        "east": (ix1, icy - half_w, ox1, icy + half_w),
        "west": (ox0, icy - half_w, ix0, icy + half_w),
    }

    candidates: List[Dict[str, Any]] = []
    for direction, rect in raw_candidates.items():
        rx0, ry0, rx1, ry1 = rect
        span = max(0.0, (ry1 - ry0) if direction in ("north", "south") else (rx1 - rx0))
        reasons: List[str] = []

        if span <= 1e-6:
            reasons.append("NO_GAP_SPAN")

        # Fold-line clearance check
        min_fold_d: Optional[float] = None
        for fx in fold_lines_x:
            if rx0 <= fx <= rx1:
                d = 0.0
            else:
                d = min(abs(rx0 - fx), abs(rx1 - fx))
            if min_fold_d is None or d < min_fold_d:
                min_fold_d = d
        if min_fold_d is not None and min_fold_d < min_crease_req - 1e-6:
            reasons.append(f"VIOLATES_CREASE_CLEARANCE({min_fold_d:.2f}mm<{min_crease_req:.2f}mm)")

        # Protected visual zones check
        hit_zones: List[str] = []
        for zone in protected_zones:
            zname = str(zone.get("name", "protected_zone"))
            zbbox = zone.get("bbox")
            if isinstance(zbbox, list) and len(zbbox) == 4:
                zr = (float(zbbox[0]), float(zbbox[1]), float(zbbox[2]), float(zbbox[3]))
                if _rect_intersects_rect(rect, zr):
                    hit_zones.append(zname)
        if hit_zones:
            reasons.append("CROSSES_PROTECTED_ZONE:" + ",".join(hit_zones))

        candidates.append(
            {
                "direction": direction,
                "valid": len(reasons) == 0,
                "bridge_width_mm": bridge_width,
                "span_mm": round(span, 3),
                "min_crease_clearance_mm": (
                    round(min_fold_d, 3) if min_fold_d is not None else None
                ),
                "rect_mm": [round(rx0, 3), round(ry0, 3), round(rx1, 3), round(ry1, 3)],
                "blocked_reasons": reasons,
            }
        )

    valid_dirs = [c for c in candidates if c["valid"]]
    valid_dirs.sort(key=lambda c: c["span_mm"])
    return {
        "paper_grade": paper_grade,
        "recommended_bridge_width_mm": bridge_width,
        "recommended_direction": valid_dirs[0]["direction"] if valid_dirs else None,
        "valid_directions": [c["direction"] for c in valid_dirs],
        "candidates": candidates,
    }


# ---------------------------------------------------------------------------
# Tool 3: verify_export_gate
# ---------------------------------------------------------------------------

def verify_export_gate(args: Dict[str, Any]) -> Dict[str, Any]:
    expected_sha = str(args.get("expected_geometry_sha256", "")).strip()
    audit_result = args.get("audit_result") or {}
    locked_params = args.get("locked_params") or {}
    actual_params = args.get("actual_params") or {}

    violations: List[Dict[str, Any]] = []

    if not audit_result.get("dfm_passed", False):
        violations.append(
            {
                "code": "DFM_AUDIT_NOT_PASSED",
                "message": "Export blocked: geometry did not pass audit_2d_cutout_dfm.",
            }
        )

    audit_sha = str(audit_result.get("geometry_sha256", "")).strip()
    if expected_sha and audit_sha and expected_sha != audit_sha:
        violations.append(
            {
                "code": "SNAPSHOT_HASH_MISMATCH",
                "expected": expected_sha,
                "actual": audit_sha,
                "message": "Export blocked: audited geometry snapshot hash does not match export target.",
            }
        )

    for key, locked_val in locked_params.items():
        if key not in actual_params or actual_params[key] != locked_val:
            violations.append(
                {
                    "code": "LOCKED_PARAM_VIOLATION",
                    "parameter": key,
                    "locked_value": locked_val,
                    "actual_value": actual_params.get(key),
                    "message": (
                        f"Export blocked: locked parameter '{key}' drifted from "
                        f"{locked_val!r} to {actual_params.get(key)!r}."
                    ),
                }
            )

    return {
        "export_allowed": len(violations) == 0,
        "gate_code": "PASS" if not violations else violations[0]["code"],
        "geometry_sha256": audit_sha or expected_sha,
        "violations": violations,
    }


# ---------------------------------------------------------------------------
# MCP Tool Registry & JSON-RPC 2.0 Stdio Loop
# ---------------------------------------------------------------------------

TOOLS: List[Dict[str, Any]] = [
    {
        "name": "audit_2d_cutout_dfm",
        "description": (
            "对任意 2D 平面镂空多边形（如镂空书签、对折贺卡、纸灯展开图、激光切割薄片）"
            "执行纯 Python 零依赖确定性 DFM 审计：悬空孤岛检测、线段级折线安全距、外框边距、胶舌禁切带与 A4 尺寸校核。"
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "sheet_width_mm": {"type": "number", "description": "纸张/板材宽度（毫米）"},
                "sheet_height_mm": {"type": "number", "description": "纸张/板材高度（毫米）"},
                "cutouts": {
                    "type": "array",
                    "description": "镂空多边形列表；支持单多边形 [[x,y],...] 或含内环的复合多边形 [[[x,y],...], [[x,y],...]]",
                },
                "fold_lines_x_mm": {
                    "type": "array",
                    "items": {"type": "number"},
                    "description": "垂直折线 X 坐标列表（毫米）",
                },
                "fold_lines_y_mm": {
                    "type": "array",
                    "items": {"type": "number"},
                    "description": "水平折线 Y 坐标列表（毫米）",
                },
                "min_crease_clearance_mm": {"type": "number", "default": 4.0},
                "min_margin_mm": {"type": "number", "default": 6.0},
                "require_a4": {"type": "boolean", "default": True},
                "glue_tab_x_range_mm": {
                    "type": "array",
                    "items": {"type": "number"},
                    "description": "可选胶舌禁切带 [x_min, x_max]（毫米）",
                },
            },
            "required": ["sheet_width_mm", "sheet_height_mm", "cutouts"],
        },
    },
    {
        "name": "recommend_bridge_placement",
        "description": (
            "为悬空孤岛评估北/南/东/西四个方向的连接桥候选位，结合纸材克重桥宽（120g/180g/250g）、"
            "折线避让与主体保护区（如拱环/题字区），返回合法连接桥坐标与推荐方向。"
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "island_polygon": {"type": "array", "description": "悬空孤岛多边形顶点 [[x,y],...]"},
                "outer_cutout": {"type": "array", "description": "外圈镂空多边形顶点 [[x,y],...]"},
                "fold_lines_x_mm": {"type": "array", "items": {"type": "number"}},
                "min_crease_clearance_mm": {"type": "number", "default": 4.0},
                "paper_grade": {
                    "type": "string",
                    "enum": ["120g", "180g", "250g"],
                    "default": "180g",
                },
                "bridge_width_mm": {"type": "number"},
                "protected_zones": {
                    "type": "array",
                    "description": "主体语义保护区列表，每项为 {name: str, bbox: [x0, y0, x1, y1]}",
                },
            },
            "required": ["island_polygon", "outer_cutout"],
        },
    },
    {
        "name": "verify_export_gate",
        "description": (
            "导出前门控校验：核验 DFM 审计已通过、几何快照 SHA-256 一致且所有用户锁定参数零漂移，"
            "任一项不满足即返回结构化拦截码并拒绝放行。"
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "audit_result": {"type": "object", "description": "audit_2d_cutout_dfm 的返回结果"},
                "expected_geometry_sha256": {"type": "string"},
                "locked_params": {"type": "object"},
                "actual_params": {"type": "object"},
            },
            "required": ["audit_result"],
        },
    },
]

TOOL_HANDLERS = {
    "audit_2d_cutout_dfm": audit_2d_cutout_dfm,
    "recommend_bridge_placement": recommend_bridge_placement,
    "verify_export_gate": verify_export_gate,
}


def _send_response(payload: Dict[str, Any]) -> None:
    sys.stdout.write(json.dumps(payload, ensure_ascii=False) + "\n")
    sys.stdout.flush()


def _handle_request(req: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    req_id = req.get("id")
    method = req.get("method")
    params = req.get("params") or {}

    if method == "notifications/initialized":
        return None
    if method == "ping":
        return {"jsonrpc": "2.0", "id": req_id, "result": {}}
    if method == "initialize":
        return {
            "jsonrpc": "2.0",
            "id": req_id,
            "result": {
                "protocolVersion": PROTOCOL_VERSION,
                "capabilities": {"tools": {}},
                "serverInfo": {"name": SERVER_NAME, "version": SERVER_VERSION},
            },
        }
    if method == "tools/list":
        return {"jsonrpc": "2.0", "id": req_id, "result": {"tools": TOOLS}}
    if method == "tools/call":
        tool_name = params.get("name")
        arguments = params.get("arguments") or {}
        handler = TOOL_HANDLERS.get(tool_name)
        if handler is None:
            return {
                "jsonrpc": "2.0",
                "id": req_id,
                "error": {"code": -32601, "message": f"Unknown tool: {tool_name}"},
            }
        try:
            result = handler(arguments)
            return {
                "jsonrpc": "2.0",
                "id": req_id,
                "result": {
                    "content": [
                        {
                            "type": "text",
                            "text": json.dumps(result, ensure_ascii=False, indent=2),
                        }
                    ],
                    "isError": False,
                },
            }
        except Exception as exc:
            return {
                "jsonrpc": "2.0",
                "id": req_id,
                "result": {
                    "content": [{"type": "text", "text": f"Error: {exc}"}],
                    "isError": True,
                },
            }

    if req_id is None:
        return None
    return {
        "jsonrpc": "2.0",
        "id": req_id,
        "error": {"code": -32601, "message": f"Method not found: {method}"},
    }


def main() -> None:
    for raw_line in sys.stdin:
        line = raw_line.strip()
        if not line:
            continue
        try:
            req = json.loads(line)
        except json.JSONDecodeError as exc:
            _send_response(
                {
                    "jsonrpc": "2.0",
                    "id": None,
                    "error": {"code": -32700, "message": f"Parse error: {exc}"},
                }
            )
            continue
        resp = _handle_request(req)
        if resp is not None:
            _send_response(resp)


if __name__ == "__main__":
    main()
