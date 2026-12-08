"""Post-audit visual review using MiMo vision model on backend SSOT geometry PNG.

Renders the exact SSOT polygons (holes, bridges, fold lines, red DFM markers) with Pillow
into a PNG and asks the configured vision model (e.g. MiMo) whether the silhouette visually
matches the user's request and looks balanced. Never overrides hard DFM gates; degrades
gracefully if vision credentials are absent or time out.
"""
from __future__ import annotations

import base64
from io import BytesIO
import json
import os
import re
from typing import Any

import httpx
from PIL import Image, ImageDraw


def render_sheet_png_b64(task: dict) -> str | None:
    sheets = task.get("sheets") or {}
    sheet_a = sheets.get("A")
    if not sheet_a:
        return None
    params = task.get("params") or {}
    height = float(params.get("height", 200))
    width = float(params.get("width", 100))
    sheet_w = width * 1.5
    pad = 12.0
    scale = 2.6
    img_w = int((sheet_w + 10 + pad * 2) * scale)
    img_h = int((height + pad * 2) * scale)

    img = Image.new("RGB", (img_w, img_h), (247, 243, 232))
    draw = ImageDraw.Draw(img)

    def pt(x: float, y: float) -> tuple[float, float]:
        return ((x + pad) * scale, (y + pad) * scale)

    # Outer paper sheet + glue tab
    draw.rectangle([pt(0, 0), pt(sheet_w, height)], fill=(252, 249, 242), outline=(45, 58, 50), width=2)
    draw.polygon([pt(sheet_w, 0), pt(sheet_w + 10, 4), pt(sheet_w + 10, height - 4), pt(sheet_w, height)], fill=(230, 224, 210), outline=(45, 58, 50))

    # F1 / F2 fold lines
    face_w = sheet_w / 3.0
    for fx in (face_w, face_w * 2):
        draw.line([pt(fx, 0), pt(fx, height)], fill=(212, 118, 52), width=2)

    # Cutout holes (dark backlit silhouette)
    for poly in sheet_a.get("holes") or []:
        if not poly:
            continue
        outer = [pt(p[0], p[1]) for p in poly[0]]
        if len(outer) >= 3:
            draw.polygon(outer, fill=(35, 44, 39))
        for inner_ring in poly[1:]:
            inner = [pt(p[0], p[1]) for p in inner_ring]
            if len(inner) >= 3:
                draw.polygon(inner, fill=(252, 249, 242))

    # Bridges (green)
    for poly in sheet_a.get("bridges") or []:
        if poly and len(poly[0]) >= 3:
            draw.polygon([pt(p[0], p[1]) for p in poly[0]], fill=(76, 140, 105))

    # Red DFM overlays (islands & crease hits)
    overlay = task.get("dfm_overlay") or {}
    for isl in overlay.get("islands") or []:
        if isl.get("sheet") == "A" and isl.get("bbox"):
            x0, y0, x1, y1 = isl["bbox"]
            draw.rectangle([pt(x0 - 1.5, y0 - 1.5), pt(x1 + 1.5, y1 + 1.5)], outline=(217, 74, 56), width=3)
    for hit in overlay.get("crease_hits") or []:
        if hit.get("sheet") == "A":
            draw.line([pt(hit["p1"][0], hit["p1"][1]), pt(hit["p2"][0], hit["p2"][1])], fill=(217, 74, 56), width=4)

    buf = BytesIO()
    img.save(buf, format="PNG", optimize=True)
    return base64.b64encode(buf.getvalue()).decode("ascii")


def run_vision_review(task: dict) -> dict[str, Any]:
    api_base = os.getenv("WENZAO_VISION_BASE_URL", "").strip().rstrip("/")
    api_key = os.getenv("WENZAO_VISION_API_KEY", "").strip()
    model = os.getenv("WENZAO_VISION_MODEL", "").strip()
    if not (api_base and api_key and model):
        return {"available": False, "skipped": True}

    png_b64 = render_sheet_png_b64(task)
    if not png_b64:
        return {"available": False, "skipped": True}

    prompt = (
        f"这是六棱纸灯外壳 A 的平面展开剪影图（深色=镂空透光区，橙竖线=F1/F2折线，绿色=连接桥，红框/红线=可制造性告警）。\n"
        f"用户的原始需求是：「{task.get('request', '')[:260]}」\n"
        "请从视觉角度简短复核，严格只返回 JSON（不要 Markdown 代码块）："
        '{"matches_request": true/false, "score_10": 1-10整数, "summary": "35字以内通俗中文点评画面是否符合用户需求与构图美感", "suggestion": "25字以内改进建议，若已很好则为空字符串"}'
    )
    extra: dict[str, Any] = {}
    if "xiaomimimo.com" in api_base:
        extra["thinking"] = {"type": "disabled"}

    try:
        with httpx.Client(timeout=25.0) as client:
            resp = client.post(
                f"{api_base}/chat/completions",
                headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
                json={
                    "model": model,
                    "temperature": 0.1,
                    "max_tokens": 220,
                    "messages": [
                        {
                            "role": "user",
                            "content": [
                                {"type": "text", "text": prompt},
                                {"type": "image_url", "image_url": {"url": f"data:image/png;base64,{png_b64}"}},
                            ],
                        }
                    ],
                    **extra,
                },
            )
            if resp.status_code != 200:
                return {"available": False, "skipped": True, "reason": f"HTTP {resp.status_code}"}
            text = str(((resp.json().get("choices") or [{}])[0].get("message") or {}).get("content") or "").strip()
            match = re.search(r"\{.*\}", text, re.S)
            parsed = json.loads(match.group(0)) if match else {}
            return {
                "available": True,
                "model": model,
                "matches_request": bool(parsed.get("matches_request", True)),
                "score_10": int(parsed.get("score_10", 8)),
                "summary": str(parsed.get("summary") or text[:80]),
                "suggestion": str(parsed.get("suggestion") or ""),
            }
    except Exception:
        return {"available": False, "skipped": True, "reason": "vision_timeout"}
