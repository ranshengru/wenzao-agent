"""Generate icon.png and package paper-craft-dfm-mcp for Agentic Hub upload."""
from __future__ import annotations

import json
import math
from pathlib import Path
import struct
import zipfile
import zlib

ROOT = Path(__file__).resolve().parent.parent
ASSET_DIR = ROOT / "ecosystem_assets" / "paper-craft-dfm-mcp"
OUT_DIR = ROOT / "evidence" / "ecosystem"


def _write_png_rgba(path: Path, width: int, height: int, pixels: bytearray) -> None:
    def chunk(tag: bytes, data: bytes) -> bytes:
        return struct.pack("!I", len(data)) + tag + data + struct.pack("!I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    raw = bytearray()
    stride = width * 4
    for y in range(height):
        raw.append(0)
        raw.extend(pixels[y * stride : (y + 1) * stride])
    ihdr = struct.pack("!IIBBBBB", width, height, 8, 6, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(bytes(raw), 9)) + chunk(b"IEND", b"")
    path.write_bytes(png)


def generate_icon(path: Path, size: int = 512) -> None:
    """Draw a minimal warm rice-paper hexagon lamp & crease emblem."""
    bg = (247, 244, 236, 255)
    ink = (36, 46, 40, 255)
    accent = (196, 108, 56, 255)
    soft = (224, 217, 202, 255)
    px = bytearray(size * size * 4)
    cx = cy = size / 2.0
    r_outer = size * 0.36
    r_inner = size * 0.24

    def set_px(x: int, y: int, rgba: tuple[int, int, int, int]) -> None:
        if 0 <= x < size and 0 <= y < size:
            idx = (y * size + x) * 4
            px[idx : idx + 4] = bytes(rgba)

    def hex_sdf(dx: float, dy: float, r: float) -> float:
        ax = abs(dx)
        ay = abs(dy)
        return max(ax * 0.8660254 + ay * 0.5, ay) - r

    for y in range(size):
        for x in range(size):
            dx = x - cx
            dy = y - cy
            d_out = hex_sdf(dx, dy, r_outer)
            d_in = hex_sdf(dx, dy, r_inner)
            # Rounded square card border
            if abs(dx) > size * 0.44 or abs(dy) > size * 0.44:
                c = soft if abs(dx) <= size * 0.46 and abs(dy) <= size * 0.46 else bg
            elif abs(d_out) <= 5.5:
                c = ink
            elif abs(d_in) <= 3.5:
                # Bridge notches on left and right of inner hexagon
                if abs(dy) < 16:
                    c = accent
                else:
                    c = ink
            elif d_out < 0 and (abs(dx) <= 2.2) and abs(dy) < r_outer * 0.88:
                # Center fold dashed line
                c = accent if (int(y) // 14) % 2 == 0 else bg
            else:
                c = bg
            set_px(x, y, c)

    _write_png_rgba(path, size, size, px)


def package() -> Path:
    icon_path = ASSET_DIR / "icon.png"
    generate_icon(icon_path)

    manifest = json.loads((ASSET_DIR / "manifest.json").read_text(encoding="utf-8"))
    assert manifest["package_type"] == "mcp"
    assert manifest["integration"]["type"] == "stdio-mcp"
    assert len(manifest.get("examples", [])) >= 2
    assert icon_path.stat().st_size <= 5 * 1024 * 1024

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    zip_path = OUT_DIR / f"{manifest['name']}-{manifest['version']}.zip"
    files = ["manifest.json", "mcp.json", "icon.png", "README.md", "server.py"]
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for name in files:
            src = ASSET_DIR / name
            assert src.exists(), f"Missing {src}"
            zf.write(src, arcname=name)
    return zip_path


if __name__ == "__main__":
    out = package()
    print(f"Packaged: {out} ({out.stat().st_size} bytes)")
