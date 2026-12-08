/**
 * Single Source of Truth (SSOT) Universal Vector DSL & 5D DFM Auditor for Wenzao Agent v2.1.
 *
 * Design principles:
 * 1. Universal vector primitives (svg_path with M/L/Q/C/Z, polygon, circle, ellipse, rect)
 *    + domain-agnostic math rulers (polyline_smooth, arc_band, wave_ridge, symmetric_mirror)
 *    + stencil_text with minimum cuttable glyph height check. Zero hardcoded demo motifs.
 * 2. Strict separation of concerns: this module ONLY audits and proposes 2-3 legal candidate
 *    bridge anchors per island. It NEVER auto-repairs creative designs behind the Agent's back.
 * 3. SSOT: computes exact {holes, retained, bridges, dfm_overlay, snapshot_sha256} and A4 print
 *    packs once on the backend so frontend 3D preview and printed sheets match 1:1.
 */

import { createHash } from 'node:crypto';
import clipping from 'polygon-clipping';

const EPS = 1e-6;
const GLUE_TAB_MM = 10;
const SEAM_MARGIN_MM = 14;
const CREASE_CLEARANCE_MM = 4;

export const PAPER_PROFILES = {
  '120g': {
    id: '120g',
    label: '120 g/m² 打印/铜版纸（手工裁切经验阈值）',
    min_bridge_mm: 2.2,
    min_web_mm: 2.0,
    min_text_height_mm: 22,
  },
  '180g': {
    id: '180g',
    label: '180 g/m² 卡纸（默认 · 手工裁切经验阈值）',
    min_bridge_mm: 1.8,
    min_web_mm: 1.6,
    min_text_height_mm: 18,
  },
  '250g': {
    id: '250g',
    label: '250 g/m² 特种厚卡（手工裁切经验阈值）',
    min_bridge_mm: 1.5,
    min_web_mm: 1.4,
    min_text_height_mm: 15,
  },
};

const rnd = (n) => Number(Number(n).toFixed(3));
const closeRing = (pts) => {
  if (!pts.length) return [];
  const first = pts[0];
  const last = pts[pts.length - 1];
  if (Math.hypot(first[0] - last[0], first[1] - last[1]) < 1e-6) return pts;
  return [...pts, [first[0], first[1]]];
};

function ringAreaSigned(ring) {
  let s = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    s += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  }
  return s / 2;
}

function multiPolyArea(mp) {
  let total = 0;
  for (const poly of mp || []) {
    for (let r = 0; r < poly.length; r++) {
      const a = Math.abs(ringAreaSigned(poly[r]));
      total += r === 0 ? a : -a;
    }
  }
  return Math.max(0, total);
}

function ringBBox(ring) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of ring) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return [rnd(minX), rnd(minY), rnd(maxX), rnd(maxY)];
}

function multiPolyBBox(mp) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const poly of mp || []) {
    for (const ring of poly) {
      for (const [x, y] of ring) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (!Number.isFinite(minX)) return null;
  return [rnd(minX), rnd(minY), rnd(maxX), rnd(maxY)];
}

function ringCentroid(ring) {
  let cx = 0;
  let cy = 0;
  let a2 = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const [x0, y0] = ring[i];
    const [x1, y1] = ring[i + 1];
    const cross = x0 * y1 - x1 * y0;
    a2 += cross;
    cx += (x0 + x1) * cross;
    cy += (y0 + y1) * cross;
  }
  if (Math.abs(a2) < 1e-6) {
    const bb = ringBBox(ring);
    return [rnd((bb[0] + bb[2]) / 2), rnd((bb[1] + bb[3]) / 2)];
  }
  return [rnd(cx / (3 * a2)), rnd(cy / (3 * a2))];
}

function pointInRing(pt, ring) {
  const [px, py] = pt;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const intersect = (yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointInPoly(pt, poly) {
  if (!poly || !poly.length || !pointInRing(pt, poly[0])) return false;
  for (let i = 1; i < poly.length; i++) {
    if (pointInRing(pt, poly[i])) return false;
  }
  return true;
}

function pointInMultiPoly(pt, mp) {
  return (mp || []).some((poly) => pointInPoly(pt, poly));
}

function distPointToSeg(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  if (len2 < 1e-12) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function segDistToVerticalLine(x1, x2, lineX) {
  if ((x1 - lineX) * (x2 - lineX) <= 0) return 0;
  return Math.min(Math.abs(x1 - lineX), Math.abs(x2 - lineX));
}

function bboxOverlap(a, b, pad = 0) {
  if (!a || !b) return false;
  return !(a[2] + pad < b[0] || b[2] + pad < a[0] || a[3] + pad < b[1] || b[3] + pad < a[1]);
}

// --- Primitive builders ---

function makeCircle(cx, cy, r, n = 36) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return [[closeRing(pts)]];
}

function makeEllipse(cx, cy, rx, ry, n = 36) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    pts.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]);
  }
  return [[closeRing(pts)]];
}

function makeRect(x, y, w, h) {
  return [[closeRing([[x, y], [x + w, y], [x + w, y + h], [x, y + h]])]];
}

function makeCapsuleSegment(p1, p2, width) {
  const [x1, y1] = p1;
  const [x2, y2] = p2;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  const half = width / 2;
  if (len < 1e-6) return makeCircle(x1, y1, half, 16);
  const nx = (-dy / len) * half;
  const ny = (dx / len) * half;
  const quad = [[closeRing([[x1 + nx, y1 + ny], [x2 + nx, y2 + ny], [x2 - nx, y2 - ny], [x1 - nx, y1 - ny]])]];
  const c1 = makeCircle(x1, y1, half, 12);
  const c2 = makeCircle(x2, y2, half, 12);
  return clipping.union(quad, c1, c2);
}

function makeRibbon(points, strokeWidth, closed = false) {
  if (!points || points.length < 2) return [];
  const pieces = [];
  const limit = closed ? points.length : points.length - 1;
  for (let i = 0; i < limit; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    pieces.push(makeCapsuleSegment(a, b, strokeWidth));
  }
  return pieces.length === 1 ? pieces[0] : clipping.union(...pieces);
}

function sampleSmoothPolyline(points, closed = false, stepsPerSeg = 8) {
  if (points.length < 3) return points;
  const out = [];
  const n = points.length;
  const segCount = closed ? n : n - 1;
  for (let i = 0; i < segCount; i++) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    const a0 = !closed && i === 0 ? p1 : p0;
    const a3 = !closed && i === n - 2 ? p2 : p3;
    for (let s = 0; s < stepsPerSeg; s++) {
      const t = s / stepsPerSeg;
      const t2 = t * t;
      const t3 = t2 * t;
      const x = 0.5 * ((2 * p1[0]) + (-a0[0] + p2[0]) * t + (2 * a0[0] - 5 * p1[0] + 4 * p2[0] - a3[0]) * t2 + (-a0[0] + 3 * p1[0] - 3 * p2[0] + a3[0]) * t3);
      const y = 0.5 * ((2 * p1[1]) + (-a0[1] + p2[1]) * t + (2 * a0[1] - 5 * p1[1] + 4 * p2[1] - a3[1]) * t2 + (-a0[1] + 3 * p1[1] - 3 * p2[1] + a3[1]) * t3);
      out.push([x, y]);
    }
  }
  if (!closed) out.push(points[n - 1]);
  return out;
}

function makeArcBand(cx, cy, rOuter, rInner, startDeg, endDeg, steps = 32) {
  const s = (startDeg * Math.PI) / 180;
  const e = (endDeg * Math.PI) / 180;
  const outer = [];
  const inner = [];
  for (let i = 0; i <= steps; i++) {
    const a = s + ((e - s) * i) / steps;
    outer.push([cx + rOuter * Math.cos(a), cy + rOuter * Math.sin(a)]);
    inner.push([cx + rInner * Math.cos(a), cy + rInner * Math.sin(a)]);
  }
  return [[closeRing([...outer, ...inner.reverse()])]];
}

function makeWaveRidge(x0, x1, baseY, amplitude, cycles, thickness, phaseDeg = 0, steps = 48) {
  const phase = (phaseDeg * Math.PI) / 180;
  const top = [];
  const bot = [];
  const half = thickness / 2;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = x0 + (x1 - x0) * t;
    const y = baseY + Math.sin(t * cycles * Math.PI * 2 + phase) * amplitude;
    top.push([x, y - half]);
    bot.push([x, y + half]);
  }
  return [[closeRing([...top, ...bot.reverse()])]];
}

/**
 * Deterministic SVG path parser supporting M/m, L/l, H/h, V/v, Q/q, C/c, Z/z.
 */
export function parseSvgPathToPolygons(d, curveSteps = 12) {
  const tokens = String(d || '').match(/[MmLlHhVvQqCcZz]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g) || [];
  let i = 0;
  let cmd = '';
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;
  let current = [];
  const rings = [];

  const nextNum = () => {
    if (i >= tokens.length) throw new Error('svg_path 数值不完整');
    const v = Number(tokens[i++]);
    if (!Number.isFinite(v)) throw new Error(`svg_path 非法数值: ${tokens[i - 1]}`);
    return v;
  };
  const isCmd = (tok) => /^[MmLlHhVvQqCcZz]$/.test(tok);

  while (i < tokens.length) {
    if (isCmd(tokens[i])) {
      cmd = tokens[i++];
    } else if (!cmd) {
      throw new Error('svg_path 必须以命令字母开头');
    }
    const rel = cmd === cmd.toLowerCase();
    const upper = cmd.toUpperCase();
    if (upper === 'M') {
      if (current.length >= 3) rings.push(closeRing(current));
      const x = nextNum() + (rel ? cx : 0);
      const y = nextNum() + (rel ? cy : 0);
      cx = sx = x;
      cy = sy = y;
      current = [[cx, cy]];
      cmd = rel ? 'l' : 'L';
    } else if (upper === 'L') {
      const x = nextNum() + (rel ? cx : 0);
      const y = nextNum() + (rel ? cy : 0);
      cx = x;
      cy = y;
      current.push([cx, cy]);
    } else if (upper === 'H') {
      const x = nextNum() + (rel ? cx : 0);
      cx = x;
      current.push([cx, cy]);
    } else if (upper === 'V') {
      const y = nextNum() + (rel ? cy : 0);
      cy = y;
      current.push([cx, cy]);
    } else if (upper === 'Q') {
      const qx = nextNum() + (rel ? cx : 0);
      const qy = nextNum() + (rel ? cy : 0);
      const x = nextNum() + (rel ? cx : 0);
      const y = nextNum() + (rel ? cy : 0);
      for (let s = 1; s <= curveSteps; s++) {
        const t = s / curveSteps;
        const u = 1 - t;
        current.push([u * u * cx + 2 * u * t * qx + t * t * x, u * u * cy + 2 * u * t * qy + t * t * y]);
      }
      cx = x;
      cy = y;
    } else if (upper === 'C') {
      const x1 = nextNum() + (rel ? cx : 0);
      const y1 = nextNum() + (rel ? cy : 0);
      const x2 = nextNum() + (rel ? cx : 0);
      const y2 = nextNum() + (rel ? cy : 0);
      const x = nextNum() + (rel ? cx : 0);
      const y = nextNum() + (rel ? cy : 0);
      for (let s = 1; s <= curveSteps; s++) {
        const t = s / curveSteps;
        const u = 1 - t;
        current.push([
          u * u * u * cx + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x,
          u * u * u * cy + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y,
        ]);
      }
      cx = x;
      cy = y;
    } else if (upper === 'Z') {
      if (current.length >= 3) rings.push(closeRing(current));
      current = [];
      cx = sx;
      cy = sy;
      cmd = '';
    }
  }
  if (current.length >= 3) rings.push(closeRing(current));
  if (!rings.length) return [];
  // Normalize via union so overlapping or opposite-wound subpaths produce clean MultiPolygon
  return rings.map((r) => [r]).reduce((acc, poly) => (acc.length ? clipping.union(acc, [poly]) : [poly]), []);
}

// --- Built-in geometric vector glyphs for stencil_text (normalized 0..1 box) ---
const GLYPH_STROKES = {
  A: [[[0.1, 1], [0.5, 0], [0.9, 1]], [[0.24, 0.65], [0.76, 0.65]]],
  B: [[[0.15, 0], [0.15, 1]], [[0.15, 0], [0.7, 0], [0.85, 0.22], [0.7, 0.48], [0.15, 0.48]], [[0.15, 0.48], [0.75, 0.48], [0.9, 0.74], [0.75, 1], [0.15, 1]]],
  C: [[[0.85, 0.18], [0.55, 0], [0.22, 0.2], [0.15, 0.5], [0.22, 0.8], [0.55, 1], [0.85, 0.82]]],
  D: [[[0.15, 0], [0.15, 1], [0.62, 1], [0.88, 0.72], [0.88, 0.28], [0.62, 0], [0.15, 0]]],
  E: [[[0.85, 0], [0.15, 0], [0.15, 1], [0.85, 1]], [[0.15, 0.5], [0.72, 0.5]]],
  F: [[[0.85, 0], [0.15, 0], [0.15, 1]], [[0.15, 0.5], [0.72, 0.5]]],
  H: [[[0.15, 0], [0.15, 1]], [[0.85, 0], [0.85, 1]], [[0.15, 0.5], [0.85, 0.5]]],
  I: [[[0.25, 0], [0.75, 0]], [[0.5, 0], [0.5, 1]], [[0.25, 1], [0.75, 1]]],
  L: [[[0.2, 0], [0.2, 1], [0.85, 1]]],
  M: [[[0.1, 1], [0.1, 0], [0.5, 0.55], [0.9, 0], [0.9, 1]]],
  N: [[[0.15, 1], [0.15, 0], [0.85, 1], [0.85, 0]]],
  O: [[[0.5, 0], [0.85, 0.25], [0.85, 0.75], [0.5, 1], [0.15, 0.75], [0.15, 0.25], [0.5, 0]]],
  P: [[[0.15, 1], [0.15, 0], [0.72, 0], [0.88, 0.25], [0.72, 0.52], [0.15, 0.52]]],
  R: [[[0.15, 1], [0.15, 0], [0.72, 0], [0.88, 0.24], [0.72, 0.5], [0.15, 0.5]], [[0.52, 0.5], [0.88, 1]]],
  S: [[[0.82, 0.16], [0.5, 0], [0.18, 0.18], [0.22, 0.44], [0.78, 0.58], [0.82, 0.84], [0.5, 1], [0.16, 0.84]]],
  T: [[[0.1, 0], [0.9, 0]], [[0.5, 0], [0.5, 1]]],
  U: [[[0.15, 0], [0.15, 0.76], [0.5, 1], [0.85, 0.76], [0.85, 0]]],
  V: [[[0.12, 0], [0.5, 1], [0.88, 0]]],
  W: [[[0.06, 0], [0.28, 1], [0.5, 0.42], [0.72, 1], [0.94, 0]]],
  X: [[[0.15, 0], [0.85, 1]], [[0.85, 0], [0.15, 1]]],
  Y: [[[0.15, 0], [0.5, 0.48], [0.85, 0]], [[0.5, 0.48], [0.5, 1]]],
  Z: [[[0.15, 0], [0.85, 0], [0.15, 1], [0.85, 1]]],
  '0': [[[0.5, 0], [0.85, 0.25], [0.85, 0.75], [0.5, 1], [0.15, 0.75], [0.15, 0.25], [0.5, 0]]],
  '1': [[[0.3, 0.2], [0.55, 0], [0.55, 1]], [[0.25, 1], [0.8, 1]]],
  '2': [[[0.18, 0.22], [0.5, 0], [0.82, 0.22], [0.18, 1], [0.85, 1]]],
  '6': [[[0.78, 0.1], [0.35, 0.1], [0.16, 0.55], [0.22, 0.92], [0.55, 1], [0.84, 0.8], [0.78, 0.52], [0.2, 0.52]]],
  '8': [[[0.5, 0], [0.82, 0.22], [0.5, 0.48], [0.18, 0.22], [0.5, 0]], [[0.5, 0.48], [0.85, 0.75], [0.5, 1], [0.15, 0.75], [0.5, 0.48]]],
  // Geometric seal-style CJK examples (closed loops intentionally test island detection!)
  '日': [[[0.18, 0.05], [0.82, 0.05], [0.82, 0.95], [0.18, 0.95], [0.18, 0.05]], [[0.18, 0.5], [0.82, 0.5]]],
  '月': [[[0.25, 0.05], [0.8, 0.05], [0.8, 0.95]], [[0.25, 0.05], [0.25, 0.75], [0.14, 0.95]], [[0.25, 0.36], [0.8, 0.36]], [[0.25, 0.64], [0.8, 0.64]]],
  '山': [[[0.5, 0.08], [0.5, 0.92]], [[0.15, 0.36], [0.15, 0.92], [0.85, 0.92], [0.85, 0.36]]],
  '口': [[[0.15, 0.12], [0.85, 0.12], [0.85, 0.88], [0.15, 0.88], [0.15, 0.12]]],
  '回': [[[0.08, 0.08], [0.92, 0.08], [0.92, 0.92], [0.08, 0.92], [0.08, 0.08]], [[0.32, 0.32], [0.68, 0.32], [0.68, 0.68], [0.32, 0.68], [0.32, 0.32]]],
  '苒': [[[0.1, 0.18], [0.9, 0.18]], [[0.3, 0.05], [0.3, 0.3]], [[0.7, 0.05], [0.7, 0.3]], [[0.22, 0.38], [0.78, 0.38], [0.78, 0.92], [0.22, 0.92], [0.22, 0.38]], [[0.5, 0.38], [0.5, 0.92]], [[0.1, 0.66], [0.9, 0.66]]],
};

function makeStencilText(text, cx, cy, fontHeight, strokeWidth) {
  const chars = [...String(text || '').toUpperCase().trim()].filter((c) => c !== ' ');
  if (!chars.length) return { mp: [], unsupported: [] };
  const charW = fontHeight * 0.72;
  const gap = fontHeight * 0.18;
  const totalW = chars.length * charW + (chars.length - 1) * gap;
  const startX = cx - totalW / 2;
  const topY = cy - fontHeight / 2;
  const sw = strokeWidth || Math.max(1.8, fontHeight * 0.14);
  const pieces = [];
  const unsupported = [];

  chars.forEach((ch, idx) => {
    const strokes = GLYPH_STROKES[ch];
    if (!strokes) {
      unsupported.push(ch);
      return;
    }
    const ox = startX + idx * (charW + gap);
    for (const strokePts of strokes) {
      const pts = strokePts.map(([u, v]) => [ox + u * charW, topY + v * fontHeight]);
      pieces.push(makeRibbon(pts, sw, false));
    }
  });
  const mp = pieces.length ? (pieces.length === 1 ? pieces[0] : clipping.union(...pieces)) : [];
  return { mp, unsupported };
}

function applyTransform(mp, transform) {
  if (!transform || !mp.length) return mp;
  const [tx, ty] = transform.translate || [0, 0];
  const rad = ((transform.rotate_deg || 0) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const sx = Array.isArray(transform.scale) ? transform.scale[0] : (transform.scale ?? 1);
  const sy = Array.isArray(transform.scale) ? transform.scale[1] : (transform.scale ?? 1);
  const bb = multiPolyBBox(mp);
  const ox = transform.origin ? transform.origin[0] : (bb ? (bb[0] + bb[2]) / 2 : 0);
  const oy = transform.origin ? transform.origin[1] : (bb ? (bb[1] + bb[3]) / 2 : 0);

  const mapPt = ([x, y]) => {
    const dx = (x - ox) * sx;
    const dy = (y - oy) * sy;
    const rx = dx * cos - dy * sin + ox + tx;
    const ry = dx * sin + dy * cos + oy + ty;
    return [rx, ry];
  };

  let out = mp.map((poly) => poly.map((ring) => ring.map(mapPt)));
  if (typeof transform.mirror_x === 'number') {
    const mx = transform.mirror_x;
    const mirrored = out.map((poly) => poly.map((ring) => ring.map(([x, y]) => [2 * mx - x, y]).reverse()));
    out = clipping.union(out, mirrored);
  }
  return out;
}

function buildElementMultiPoly(el, paper) {
  const warnings = [];
  let mp = [];
  const t = el.type;

  if (t === 'circle') {
    mp = makeCircle(el.cx, el.cy, el.r, el.segments || 36);
  } else if (t === 'ellipse') {
    mp = makeEllipse(el.cx, el.cy, el.rx, el.ry, el.segments || 36);
  } else if (t === 'rect') {
    mp = makeRect(el.x, el.y, el.w, el.h);
  } else if (t === 'polygon') {
    if (!Array.isArray(el.points) || el.points.length < 3) throw new Error(`polygon ${el.id} 至少需要 3 个顶点`);
    mp = [[closeRing(el.points.map(([x, y]) => [Number(x), Number(y)]))]];
  } else if (t === 'svg_path') {
    mp = parseSvgPathToPolygons(el.d, el.curve_steps || 12);
  } else if (t === 'polyline_smooth') {
    const sampled = sampleSmoothPolyline(el.points || [], Boolean(el.closed), el.steps_per_seg || 8);
    if (el.filled && el.closed) {
      mp = [[closeRing(sampled)]];
    } else {
      mp = makeRibbon(sampled, Number(el.stroke_width || 3.2), Boolean(el.closed));
    }
  } else if (t === 'arc_band') {
    mp = makeArcBand(el.cx, el.cy, el.r_outer, el.r_inner, el.start_deg ?? 0, el.end_deg ?? 180, el.steps || 32);
  } else if (t === 'wave_ridge') {
    mp = makeWaveRidge(el.x0, el.x1, el.base_y, el.amplitude ?? 10, el.cycles ?? 2, el.thickness ?? 6, el.phase_deg ?? 0);
  } else if (t === 'bridge_segment') {
    const w = Number(el.width_mm ?? paper.min_bridge_mm);
    mp = makeCapsuleSegment(el.p1, el.p2, w);
  } else if (t === 'stencil_text') {
    const fh = Number(el.font_height_mm ?? 24);
    if (fh < paper.min_text_height_mm - EPS) {
      warnings.push({
        code: 'text_too_small',
        type: 'danger',
        element_id: el.id,
        title: `文字 "${el.text}" 字高 ${fh} mm 低于 ${paper.id} 纸材可裁切下限（${paper.min_text_height_mm} mm）`,
        detail: `在 ${paper.label} 最小桥宽 ${paper.min_bridge_mm} mm 约束下，过小字号内部镂空腔无法容下安全连接桥；建议放大字高至 ≥ ${paper.min_text_height_mm} mm 或改用粗体字母/印章。`,
      });
    }
    const built = makeStencilText(el.text, el.cx, el.cy, fh, el.stroke_width);
    if (built.unsupported.length) {
      warnings.push({
        code: 'unsupported_glyph',
        type: 'warning',
        element_id: el.id,
        title: `部分字符暂无内置模板字形：${built.unsupported.join('、')}`,
        detail: '请改用内置字形或通过 svg_path 提供精确轮廓。',
      });
    }
    mp = built.mp;
  } else {
    throw new Error(`未知矢量图元类型: ${t}`);
  }

  mp = applyTransform(mp, el.transform);
  return { mp, warnings };
}

function shiftMultiPoly(mp, dx, dy) {
  return (mp || []).map((poly) => poly.map((ring) => ring.map(([x, y]) => [x + dx, y + dy])));
}

function safeFaceRects(sheetWidth, height) {
  const faceW = sheetWidth / 3;
  const rects = [];
  for (let f = 0; f < 3; f++) {
    const x0 = Math.max(SEAM_MARGIN_MM, f * faceW + CREASE_CLEARANCE_MM);
    const x1 = Math.min(sheetWidth - SEAM_MARGIN_MM, (f + 1) * faceW - CREASE_CLEARANCE_MM);
    if (x1 > x0) {
      rects.push([closeRing([[x0, SEAM_MARGIN_MM], [x1, SEAM_MARGIN_MM], [x1, height - SEAM_MARGIN_MM], [x0, height - SEAM_MARGIN_MM]])]);
    }
  }
  return rects;
}

/**
 * Compute 2-3 diverse legal candidate bridges for a single stranded island.
 * NEVER applies them — returns structured options for the openJiuwen Agent to choose from!
 */
function computeCandidateBridges(islandPoly, outerRetainedPoly, elementMeta, sheetWidth, height, paper) {
  const outerRing = islandPoly[0];
  const centroid = ringCentroid(outerRing);
  const faceW = sheetWidth / 3;
  const folds = [faceW, faceW * 2];
  const defaultW = rnd(paper.min_bridge_mm + 0.4);
  const dirs = [
    { name: 'north', dx: 0, dy: -1 },
    { name: 'south', dx: 0, dy: 1 },
    { name: 'west', dx: -1, dy: 0 },
    { name: 'east', dx: 1, dy: 0 },
    { name: 'nw', dx: -0.7071, dy: -0.7071 },
    { name: 'ne', dx: 0.7071, dy: -0.7071 },
    { name: 'sw', dx: -0.7071, dy: 0.7071 },
    { name: 'se', dx: 0.7071, dy: 0.7071 },
  ];

  const rawCandidates = [];
  for (const dir of dirs) {
    // Walk outward from centroid: find last point inside island, then first point in outerRetainedPoly
    let lastIn = null;
    let firstOut = null;
    for (let dist = 0.5; dist <= 60; dist += 0.5) {
      const pt = [centroid[0] + dir.dx * dist, centroid[1] + dir.dy * dist];
      if (pt[0] < SEAM_MARGIN_MM || pt[0] > sheetWidth - SEAM_MARGIN_MM || pt[1] < SEAM_MARGIN_MM || pt[1] > height - SEAM_MARGIN_MM) {
        break;
      }
      if (pointInPoly(pt, islandPoly)) {
        lastIn = pt;
      } else if (lastIn && pointInPoly(pt, outerRetainedPoly)) {
        firstOut = pt;
        break;
      }
    }
    if (!lastIn || !firstOut) continue;
    // Extend 1.2 mm into both sides so boolean union cleanly bridges the cut void
    const p1 = [rnd(lastIn[0] - dir.dx * 1.2), rnd(lastIn[1] - dir.dy * 1.2)];
    const p2 = [rnd(firstOut[0] + dir.dx * 1.2), rnd(firstOut[1] + dir.dy * 1.2)];
    const half = defaultW / 2;
    const minFoldDist = Math.min(
      ...folds.map((fx) => Math.max(0, segDistToVerticalLine(p1[0], p2[0], fx) - half)),
    );
    const minEdgeDist = Math.min(
      p1[0] - half,
      p2[0] - half,
      sheetWidth - (p1[0] + half),
      sheetWidth - (p2[0] + half),
      p1[1] - half,
      p2[1] - half,
      height - (p1[1] + half),
      height - (p2[1] + half),
    );
    if (minFoldDist < CREASE_CLEARANCE_MM - EPS || minEdgeDist < SEAM_MARGIN_MM - EPS) continue;

    const bridgeBB = [
      Math.min(p1[0], p2[0]) - half,
      Math.min(p1[1], p2[1]) - half,
      Math.max(p1[0], p2[0]) + half,
      Math.max(p1[1], p2[1]) + half,
    ];
    const touchedElements = [];
    const touchedRoles = new Set();
    for (const meta of elementMeta) {
      if (meta.op === 'cut' && bboxOverlap(bridgeBB, meta.bbox, 0.5)) {
        touchedElements.push({ id: meta.id, role: meta.role, label: meta.label || meta.id });
        touchedRoles.add(meta.role);
      }
    }
    const len = rnd(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]));
    rawCandidates.push({
      direction: dir.name,
      p1,
      p2,
      width_mm: defaultW,
      length_mm: len,
      crease_clearance_mm: rnd(minFoldDist),
      touches_elements: touchedElements,
      touches_roles: [...touchedRoles],
      touches_hero: touchedRoles.has('hero'),
      touches_text: touchedRoles.has('text'),
    });
  }

  // Pick up to 3 diverse candidates (prioritize distinct directions / roles so Agent has meaningful trade-offs)
  rawCandidates.sort((a, b) => a.length_mm - b.length_mm);
  const picked = [];
  for (const cand of rawCandidates) {
    if (picked.length >= 3) break;
    // Ensure directional diversity if possible
    const tooClose = picked.some(
      (p) => Math.hypot(p.p2[0] - cand.p2[0], p.p2[1] - cand.p2[1]) < 4.0 && picked.length < rawCandidates.length - 1,
    );
    if (!tooClose) picked.push(cand);
  }
  return picked.length ? picked : rawCandidates.slice(0, 3);
}

/**
 * Fast approximate minimum remaining paper web width between distinct cutout polygons.
 */
function estimateMinPaperWeb(holesMp) {
  if (!holesMp || holesMp.length < 2) return 999;
  const sampleRing = (ring, maxPts = 24) => {
    const stride = Math.max(1, Math.floor((ring.length - 1) / maxPts));
    const pts = [];
    for (let i = 0; i < ring.length - 1; i += stride) pts.push(ring[i]);
    return pts;
  };
  const polys = holesMp.map((p) => ({ bb: ringBBox(p[0]), pts: sampleRing(p[0]) }));
  let minDist = 999;
  for (let i = 0; i < polys.length; i++) {
    for (let j = i + 1; j < polys.length; j++) {
      if (!bboxOverlap(polys[i].bb, polys[j].bb, 6.0)) continue;
      for (const a of polys[i].pts) {
        for (const b of polys[j].pts) {
          const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
          if (d < minDist) minDist = d;
        }
      }
    }
  }
  return rnd(minDist);
}

function multiPolyToSvgPath(mp) {
  return (mp || [])
    .map((poly) =>
      poly
        .map((ring) => ring.map((p, idx) => `${idx === 0 ? 'M' : 'L'}${rnd(p[0])} ${rnd(p[1])}`).join(' ') + 'Z')
        .join(' '),
    )
    .join(' ');
}

function buildPreviewSvg(sheetA, sheetWidth, height, dfmOverlay, snapshotSha) {
  const faceW = sheetWidth / 3;
  const f1 = faceW;
  const f2 = faceW * 2;
  const totalW = sheetWidth + GLUE_TAB_MM;
  const cutPath = multiPolyToSvgPath(sheetA.holes);
  const bridgePath = multiPolyToSvgPath(sheetA.bridges);

  const islandOverlays = (dfmOverlay.islands || [])
    .filter((isl) => isl.sheet === 'A')
    .map(
      (isl) =>
        `<rect x="${isl.bbox[0] - 1.5}" y="${isl.bbox[1] - 1.5}" width="${rnd(isl.bbox[2] - isl.bbox[0] + 3)}" height="${rnd(isl.bbox[3] - isl.bbox[1] + 3)}" fill="rgba(217,74,56,0.18)" stroke="#d94a38" stroke-width="0.9" stroke-dasharray="2.5 1.5"/>` +
        `<circle cx="${isl.centroid[0]}" cy="${isl.centroid[1]}" r="2.2" fill="#d94a38"/>`,
    )
    .join('');

  const creaseOverlays = (dfmOverlay.crease_hits || [])
    .filter((h) => h.sheet === 'A')
    .map((h) => `<line x1="${h.p1[0]}" y1="${h.p1[1]}" x2="${h.p2[0]}" y2="${h.p2[1]}" stroke="#d94a38" stroke-width="1.6"/>`)
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 ${rnd(totalW + 8)} ${rnd(height + 8)}" data-snapshot-sha256="${snapshotSha}">
  <rect x="0" y="0" width="${rnd(sheetWidth)}" height="${rnd(height)}" fill="#f7f3e8" stroke="#24302a" stroke-width="0.9"/>
  <polygon points="${rnd(sheetWidth)},0 ${rnd(totalW)},4 ${rnd(totalW)},${rnd(height - 4)} ${rnd(sheetWidth)},${rnd(height)}" fill="#e6e0d2" stroke="#24302a" stroke-width="0.7"/>
  <rect x="${rnd(f1 - CREASE_CLEARANCE_MM)}" y="0" width="${CREASE_CLEARANCE_MM * 2}" height="${rnd(height)}" fill="rgba(212,118,52,0.12)"/>
  <rect x="${rnd(f2 - CREASE_CLEARANCE_MM)}" y="0" width="${CREASE_CLEARANCE_MM * 2}" height="${rnd(height)}" fill="rgba(212,118,52,0.12)"/>
  <line x1="${rnd(f1)}" y1="0" x2="${rnd(f1)}" y2="${rnd(height)}" stroke="#d47634" stroke-width="0.7" stroke-dasharray="3 2"/>
  <line x1="${rnd(f2)}" y1="0" x2="${rnd(f2)}" y2="${rnd(height)}" stroke="#d47634" stroke-width="0.7" stroke-dasharray="3 2"/>
  <path d="${cutPath}" fill="#232c27" fill-opacity="0.86" fill-rule="evenodd"/>
  ${bridgePath ? `<path d="${bridgePath}" fill="#4c8c69" fill-opacity="0.92" fill-rule="evenodd"/>` : ''}
  ${islandOverlays}
  ${creaseOverlays}
</svg>`;
}

function buildPrintHtml(title, sheets, sheetWidth, height, paper, snapshotSha, mode) {
  const faceW = sheetWidth / 3;
  const totalW = sheetWidth + GLUE_TAB_MM;
  const renderPage = (label, holesMp, includeCuts) => {
    const cutPath = includeCuts ? multiPolyToSvgPath(holesMp) : '';
    return `<section class="sheet">
      <svg xmlns="http://www.w3.org/2000/svg" width="210mm" height="297mm" viewBox="0 0 210 297">
        <text x="14" y="16" font-size="4.2" fill="#222">纹造智作 SSOT · ${label} · 纸材 ${paper.id} · 快照 ${snapshotSha.slice(0, 12)}</text>
        <line x1="14" y1="22" x2="114" y2="22" stroke="#111" stroke-width="0.4"/>
        <text x="14" y="26.5" font-size="3" fill="#555">100 mm 校准线（请以 100% 比例打印并先用尺核对）</text>
        <g transform="translate(22, 36)">
          <rect x="0" y="0" width="${rnd(sheetWidth)}" height="${rnd(height)}" fill="none" stroke="#111" stroke-width="0.45"/>
          <polygon points="${rnd(sheetWidth)},0 ${rnd(totalW)},4 ${rnd(totalW)},${rnd(height - 4)} ${rnd(sheetWidth)},${rnd(height)}" fill="#efefef" stroke="#111" stroke-width="0.35"/>
          <line x1="${rnd(faceW)}" y1="0" x2="${rnd(faceW)}" y2="${rnd(height)}" stroke="#d47634" stroke-width="0.4" stroke-dasharray="3 2"/>
          <line x1="${rnd(faceW * 2)}" y1="0" x2="${rnd(faceW * 2)}" y2="${rnd(height)}" stroke="#d47634" stroke-width="0.4" stroke-dasharray="3 2"/>
          ${cutPath ? `<path d="${cutPath}" fill="#eaeaea" stroke="#111" stroke-width="0.35" fill-rule="evenodd"/>` : ''}
        </g>
      </svg>
    </section>`;
  };
  const pages =
    mode === 'trial'
      ? [renderPage('2页试折版 · 外壳 A（无镂空）', [], false), renderPage('2页试折版 · 外壳 B（无镂空）', [], false)]
      : [
          renderPage('5页完整版 1/5 · 外壳 A', sheets.A.holes, true),
          renderPage('5页完整版 2/5 · 外壳 B', sheets.B.holes, true),
          renderPage('5页完整版 3/5 · 内衬 L-A', [], false),
          renderPage('5页完整版 4/5 · 内衬 L-B', [], false),
          renderPage('5页完整版 5/5 · 桌面定位参考', [], false),
        ];
  return `<!doctype html><html lang="zh-CN" data-snapshot-sha256="${snapshotSha}" data-export-mode="${mode}"><meta charset="utf-8"><title>${title}</title>
<style>@page{size:A4;margin:0}body{margin:0;background:#eee;font-family:system-ui}.bar{max-width:780px;margin:16px auto;padding:12px 16px;background:#fff}.sheet{width:210mm;height:297mm;background:#fff;margin:10px auto;break-after:page}.sheet:last-child{break-after:auto}@media print{.bar{display:none}body{background:#fff}.sheet{margin:0}}</style>
<div class="bar"><strong>${title}</strong> · 快照 <code>${snapshotSha.slice(0, 12)}</code> · <button onclick="window.print()">打印</button></div>
${pages.join('')}</html>`;
}

/**
 * Main SSOT Vector DSL Evaluator & 5D DFM Auditor.
 */
export function evaluateVectorDesign(payload) {
  const height = Number(payload.height ?? 200);
  const width = Number(payload.width ?? 100);
  const paperId = payload.paper_grade || '180g';
  const paper = PAPER_PROFILES[paperId] || PAPER_PROFILES['180g'];
  const elements = Array.isArray(payload.elements) ? payload.elements : [];
  const protectedIds = new Set(payload.protected_element_ids || []);
  const anchor = payload.anchor || null;

  const faceW = width / 2;
  const sheetWidth = faceW * 3;
  const totalSheetW = sheetWidth + GLUE_TAB_MM;
  const a4Fit = totalSheetW <= 210 - 12 && height <= 297 - 24 && height >= 140 && height <= 220 && width >= 80 && width <= 110;
  const structureUnchanged = !anchor || (Math.abs(height - Number(anchor.height)) <= EPS && Math.abs(width - Number(anchor.width)) <= EPS);

  const warnings = [];
  if (!a4Fit) {
    warnings.push({
      code: 'out_of_a4',
      type: 'danger',
      title: `灯身尺寸 ${height} × ${width} mm 超出六棱 A4 安全范围（高 140–220 mm，宽 80–110 mm）`,
      detail: '结构尺寸不合法，2 页试折版与 5 页完整版均不可导出。',
    });
  }
  if (!structureUnchanged) {
    warnings.push({
      code: 'structure_changed',
      type: 'danger',
      title: `灯身结构尺寸偏离锁定锚点（${anchor.height} × ${anchor.width} mm）`,
      detail: '如需修改锁定结构尺寸，必须经用户单次确认令牌批准并重新审计。',
    });
  }

  // Check if any protected hero/text element was deleted to cheat green pass
  const presentIds = new Set(elements.map((e) => e.id));
  const deletedProtected = [...protectedIds].filter((id) => !presentIds.has(id));
  if (deletedProtected.length) {
    warnings.push({
      code: 'hero_deleted',
      type: 'danger',
      title: `检测到受保护主体/文字要素被删除：${deletedProtected.join('、')}`,
      detail: '禁止通过删除主体或题字来骗取 DFM 绿灯；请保留主体并通过合法桥位或安全微调修补。',
    });
  }

  const sheetOuter = [[closeRing([[0, 0], [sheetWidth, 0], [sheetWidth, height], [0, height]])]];
  const safeFaces = safeFaceRects(sheetWidth, height);
  const sheetData = {
    A: { cuts: [], bridges: [], meta: [] },
    B: { cuts: [], bridges: [], meta: [] },
  };

  for (const el of elements) {
    const op = el.op === 'bridge' ? 'bridge' : 'cut';
    const role = el.role || 'background';
    const built = buildElementMultiPoly(el, paper);
    warnings.push(...built.warnings);

    // Bridge width hard check
    if (op === 'bridge') {
      const bw = Number(el.width_mm ?? el.stroke_width ?? 0);
      if (bw > 0 && bw < paper.min_bridge_mm - EPS) {
        warnings.push({
          code: 'narrow_bridge',
          type: 'danger',
          element_id: el.id,
          title: `连接桥 ${el.id} 宽 ${bw} mm 低于 ${paper.id} 纸材安全下限（${paper.min_bridge_mm} mm）`,
          detail: `${paper.label} 要求桥宽 ≥ ${paper.min_bridge_mm} mm，禁止放宽硬红线。`,
        });
      }
    }

    const targets = [];
    if (el.coord_space === 'panorama') {
      const boxA = [[closeRing([[0, 0], [sheetWidth, 0], [sheetWidth, height], [0, height]])]];
      const boxB = [[closeRing([[sheetWidth, 0], [sheetWidth * 2, 0], [sheetWidth * 2, height], [sheetWidth, height]])]];
      let mpA = built.mp.length ? clipping.intersection(built.mp, boxA) : [];
      let mpB = built.mp.length ? shiftMultiPoly(clipping.intersection(built.mp, boxB), -sheetWidth, 0) : [];
      if (el.clip_to_safe_faces && safeFaces.length) {
        mpA = mpA.length ? clipping.intersection(mpA, safeFaces) : [];
        mpB = mpB.length ? clipping.intersection(mpB, safeFaces) : [];
      }
      if (mpA.length) targets.push(['A', mpA]);
      if (mpB.length) targets.push(['B', mpB]);
    } else {
      let mp = built.mp;
      if (el.clip_to_safe_faces && safeFaces.length && mp.length) {
        mp = clipping.intersection(mp, safeFaces);
      }
      const targetSheets = el.sheet === 'A' ? ['A'] : el.sheet === 'B' ? ['B'] : ['A', 'B'];
      for (const s of targetSheets) {
        if (mp.length) targets.push([s, mp]);
      }
    }

    for (const [sName, mp] of targets) {
      if (op === 'bridge') sheetData[sName].bridges.push(mp);
      else sheetData[sName].cuts.push(mp);
      sheetData[sName].meta.push({
        id: el.id,
        op,
        role,
        label: el.label || el.id,
        bbox: multiPolyBBox(mp),
        mp,
      });
    }
  }

  const folds = [faceW, faceW * 2];
  const dfmOverlay = { islands: [], crease_hits: [], bridges: [] };
  const sheetsOut = {};
  let totalIslands = 0;
  let minCrease = 999;
  let minMargin = 999;
  let minWeb = 999;
  let totalCutArea = 0;
  let totalSheetArea = sheetWidth * height * 2;
  let comX = 0;
  let comY = 0;
  let comWeight = 0;
  const bridgeCrossesHero = [];

  for (const sName of ['A', 'B']) {
    const rawCuts = sheetData[sName].cuts.length ? clipping.union(...sheetData[sName].cuts) : [];
    const bridgesMp = sheetData[sName].bridges.length ? clipping.union(...sheetData[sName].bridges) : [];
    const holes = rawCuts.length && bridgesMp.length ? clipping.difference(rawCuts, bridgesMp) : rawCuts;
    const retained = holes.length ? clipping.difference(sheetOuter, holes) : sheetOuter;

    sheetsOut[sName] = { holes, retained, bridges: bridgesMp };
    const sheetCutArea = multiPolyArea(holes);
    totalCutArea += sheetCutArea;

    // 1. Topology: detect stranded islands
    const outerIndex = retained.reduce(
      (bestIdx, poly, idx) => (Math.abs(ringAreaSigned(poly[0])) > Math.abs(ringAreaSigned(retained[bestIdx][0])) ? idx : bestIdx),
      0,
    );
    const outerRetainedPoly = retained[outerIndex];
    for (let idx = 0; idx < retained.length; idx++) {
      if (idx === outerIndex) continue;
      const islandPoly = retained[idx];
      const centroid = ringCentroid(islandPoly[0]);
      const bbox = ringBBox(islandPoly[0]);
      const islArea = rnd(Math.abs(ringAreaSigned(islandPoly[0])));
      const owner = sheetData[sName].meta.find((m) => m.op === 'cut' && bboxOverlap(bbox, m.bbox, 1.0));
      const candidates = computeCandidateBridges(islandPoly, outerRetainedPoly, sheetData[sName].meta, sheetWidth, height, paper);
      totalIslands += 1;
      dfmOverlay.islands.push({
        island_id: `isl_${sName}_${totalIslands}`,
        sheet: sName,
        centroid,
        bbox,
        area_mm2: islArea,
        owner_element_id: owner?.id || null,
        owner_role: owner?.role || 'background',
        candidate_bridges: candidates,
      });
    }

    // 2. Structural web width
    const sheetWeb = estimateMinPaperWeb(holes);
    if (sheetWeb < minWeb) minWeb = sheetWeb;

    // 3 & 4. Segment-level crease & margin check on holes and bridges
    const checkSegments = (mp, kind) => {
      for (const poly of mp || []) {
        for (const ring of poly) {
          for (let i = 0; i < ring.length - 1; i++) {
            const [x1, y1] = ring[i];
            const [x2, y2] = ring[i + 1];
            for (let fi = 0; fi < folds.length; fi++) {
              const d = segDistToVerticalLine(x1, x2, folds[fi]);
              if (d < minCrease) minCrease = d;
              if (d < CREASE_CLEARANCE_MM - EPS && dfmOverlay.crease_hits.length < 24) {
                dfmOverlay.crease_hits.push({
                  sheet: sName,
                  crease: fi === 0 ? 'F1' : 'F2',
                  kind,
                  p1: [rnd(x1), rnd(y1)],
                  p2: [rnd(x2), rnd(y2)],
                  distance_mm: rnd(d),
                });
              }
            }
            const dm = Math.min(x1, x2, sheetWidth - x1, sheetWidth - x2, y1, y2, height - y1, height - y2);
            if (dm < minMargin) minMargin = dm;
          }
        }
      }
    };
    checkSegments(holes, 'cut');
    checkSegments(bridgesMp, 'bridge');

    // 5. Center of mass & bridge-vs-hero overlap check
    for (const poly of holes || []) {
      const a = Math.abs(ringAreaSigned(poly[0]));
      const c = ringCentroid(poly[0]);
      comX += c[0] * a;
      comY += c[1] * a;
      comWeight += a;
    }
    for (const bMeta of sheetData[sName].meta.filter((m) => m.op === 'bridge')) {
      dfmOverlay.bridges.push({ id: bMeta.id, sheet: sName, bbox: bMeta.bbox });
      for (const hMeta of sheetData[sName].meta.filter((m) => m.op === 'cut' && (m.role === 'hero' || m.role === 'text'))) {
        if (bboxOverlap(bMeta.bbox, hMeta.bbox, 0)) {
          bridgeCrossesHero.push({ bridge_id: bMeta.id, target_id: hMeta.id, target_role: hMeta.role, sheet: sName });
        }
      }
    }
  }

  if (totalIslands > 0) {
    warnings.push({
      code: 'stranded_islands',
      type: 'danger',
      title: `存在 ${totalIslands} 处悬空孤岛纸片`,
      detail: '裁切后内部纸块会脱落；请从 dfm_overlay.islands[].candidate_bridges 中按语义选择合法桥位或调整构图。',
    });
  }
  if (minCrease < CREASE_CLEARANCE_MM - EPS) {
    warnings.push({
      code: 'crease_intrusion',
      type: 'danger',
      title: `切口或连接桥侵入 F1/F2 折线禁切带（实测最小距 ${rnd(minCrease)} mm < ${CREASE_CLEARANCE_MM} mm）`,
      detail: '请平移、缩放压线图元或开启跨面安全区裁剪以保留折脊。',
    });
  }
  if (minMargin < SEAM_MARGIN_MM - EPS) {
    warnings.push({
      code: 'seam_margin_intrusion',
      type: 'danger',
      title: `切口侵入 14 mm 边缘/胶舌禁切带（实测最小距 ${rnd(minMargin)} mm < ${SEAM_MARGIN_MM} mm）`,
      detail: '请将越界图元向内平移或缩小。',
    });
  }
  if (minWeb < paper.min_web_mm - EPS) {
    warnings.push({
      code: 'thin_paper_web',
      type: 'warning',
      title: `相邻镂空间剩余纸筋偏窄（近似 ${minWeb} mm < ${paper.min_web_mm} mm）`,
      detail: `在 ${paper.id} 纸材下局部过窄纸筋裁切易撕裂，建议微调元素间距。`,
    });
  }
  const cutRatio = rnd(totalCutArea / Math.max(1, totalSheetArea));
  if (cutRatio > 0.42) {
    warnings.push({
      code: 'excessive_cut_ratio',
      type: 'danger',
      title: `镂空面积比 ${(cutRatio * 100).toFixed(1)}% 过高（建议 ≤ 42%）`,
      detail: '过度镂空会导致纸灯站立软塌，请减小镂空面积或增加保留纸面。',
    });
  }

  const comOffsetMm =
    comWeight > 1e-3
      ? rnd(Math.hypot(comX / comWeight - sheetWidth / 2, comY / comWeight - height / 2))
      : 0;

  const dangerWarnings = warnings.filter((w) => w.type === 'danger');
  const structurePassed = a4Fit && structureUnchanged;
  const trialReady = structurePassed;
  const fullReady = structurePassed && totalIslands === 0 && dangerWarnings.length === 0;

  const snapshotPayload = {
    height,
    width,
    paper: paper.id,
    sheets: sheetsOut,
  };
  const snapshotSha = createHash('sha256').update(JSON.stringify(snapshotPayload)).digest('hex');

  return {
    product_type: 'hexagon_vector',
    params: { height, width, paper_grade: paper.id, lockStructure: payload.lockStructure ?? true },
    paper,
    geometry_sha256: snapshotSha,
    snapshot_sha256: snapshotSha,
    sheets: sheetsOut,
    dfm_overlay: dfmOverlay,
    preview_svg: buildPreviewSvg(sheetsOut.A, sheetWidth, height, dfmOverlay, snapshotSha),
    trial_print_html: trialReady ? buildPrintHtml('纹造智作 · 2页试折版', sheetsOut, sheetWidth, height, paper, snapshotSha, 'trial') : null,
    full_print_html: fullReady ? buildPrintHtml('纹造智作 · 5页完整版', sheetsOut, sheetWidth, height, paper, snapshotSha, 'full') : null,
    analysis: {
      structure: 'hexagon',
      paper_grade: paper.id,
      min_bridge_mm_required: paper.min_bridge_mm,
      min_web_mm_required: paper.min_web_mm,
      island_count: totalIslands,
      bridge_count: sheetData.A.bridges.length + sheetData.B.bridges.length,
      warning_count: warnings.length,
      danger_count: dangerWarnings.length,
      warnings,
      structure_passed: structurePassed,
      structure_unchanged: structureUnchanged,
      a4_fit: a4Fit,
      min_crease_clearance_mm: minCrease < 900 ? rnd(minCrease) : 99,
      min_seam_margin_mm: minMargin < 900 ? rnd(minMargin) : 99,
      min_paper_web_mm: minWeb < 900 ? minWeb : 99,
      cut_ratio: cutRatio,
      center_of_mass_offset_mm: comOffsetMm,
      bridge_crosses_hero: bridgeCrossesHero,
      hero_intact: deletedProtected.length === 0 && bridgeCrossesHero.length === 0,
      trial_ready: trialReady,
      full_ready: fullReady,
      geometry_clear: fullReady,
      snapshot_sha256: snapshotSha,
    },
  };
}
