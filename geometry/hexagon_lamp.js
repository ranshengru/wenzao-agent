/**
 * Hexagonal paper lamp parametric generator, DFM constraint auditor,
 * and general-purpose 2D craft/laser-cut DFM analyzer.
 *
 * Hexagonal panel layout and botanical silhouette formulas are adapted with
 * attribution from the user's local wenzao-workshop/src/botanical-lamp.js.
 * Structure anchor locking, quantitative crease/seam clearance auditing,
 * bridge-width checks, annotated DFM previews, and generic 2D polygon DFM
 * auditing are newly implemented for wenzao-agent & paper-craft-dfm-mcp.
 */
import {createHash} from 'node:crypto';
import clipping from 'polygon-clipping';

export const HEX_FORMS = [
  {id: 'bamboo', name: '月下竹影', en: 'MOONLIT BAMBOO', description: '疏竹与一弯月，留一室安静的光。'},
  {id: 'meadow', name: '风吹麦浪', en: 'MEADOW LIGHT', description: '细长的麦穗，在纸与光之间舒展。'},
  {id: 'fern', name: '林间蕨影', en: 'FERN SHADOW', description: '把林间细密的叶序，留在温暖的纸上。'},
  {id: 'window', name: '月轮花窗', en: 'MOON WINDOW', description: '圆环与四瓣花，带自动连接桥保留中心纸面。'},
  {id: 'cloud', name: '流云小窗', en: 'CLOUD WINDOWS', description: '把几朵圆润的云，留在纸与光之间。'},
  {id: 'mountain', name: '山月之间', en: 'MOUNTAIN MOON', description: '起伏的山形与小月亮，围成安静的风景。'},
];

export const HEX_DENSITIES = [
  {id: 'sparse', name: '疏朗'},
  {id: 'balanced', name: '自然'},
  {id: 'lush', name: '繁茂'},
];

export const HEX_DEFAULTS = {
  form: 'bamboo',
  density: 'balanced',
  height: 200,
  width: 100, // diagonal width in mm (80..110 => fullness 0.8..1.1)
  motifScale: 1.0,
  variation: 0,
  bridgeWidth: 2.6,
  creaseClearance: 4.0,
  lockStructure: true,
};

const rnd = (n) => Number(n.toFixed(3));
const path = (points) => points.map((p, i) => (i ? 'L' : 'M') + p.map(rnd).join(' ')).join(' ') + 'Z';
const multiPath = (polygons) => polygons.map((poly) => poly.map(path).join(' ')).join(' ');
const close = (poly) => {
  if (!poly.length) return poly;
  const first = poly[0], last = poly[poly.length - 1];
  return (first[0] === last[0] && first[1] === last[1]) ? poly : [...poly, [...first]];
};

function ringArea(ring) {
  let sum = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    sum += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  }
  return Math.abs(sum) / 2;
}

export function multiPolyArea(mp) {
  let total = 0;
  for (const poly of mp || []) {
    if (!poly.length) continue;
    total += ringArea(poly[0]);
    for (let i = 1; i < poly.length; i++) total -= ringArea(poly[i]);
  }
  return Math.max(0, total);
}

function circle(cx, cy, r, n = 48) {
  return Array.from({length: n}, (_, i) => [
    cx + r * Math.cos((i / n) * Math.PI * 2),
    cy + r * Math.sin((i / n) * Math.PI * 2),
  ]);
}

function leaf(root, tip, width) {
  const dx = tip[0] - root[0], dy = tip[1] - root[1], len = Math.hypot(dx, dy);
  if (len < 1e-6) return [root, tip, root];
  const nx = -dy / len, ny = dx / len, a = [], b = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16, w = Math.sin(Math.PI * t) * width / 2;
    const cx = root[0] + dx * t, cy = root[1] + dy * t;
    a.push([cx + nx * w, cy + ny * w]);
    b.push([cx - nx * w, cy - ny * w]);
  }
  return [...a, ...b.reverse().slice(1, -1)];
}

function stroke(points, width) {
  const sections = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
    if (len < 1e-6) continue;
    const nx = (-dy / len) * width / 2, ny = (dx / len) * width / 2;
    sections.push([close([
      [a[0] + nx, a[1] + ny],
      [b[0] + nx, b[1] + ny],
      [b[0] - nx, b[1] - ny],
      [a[0] - nx, a[1] - ny],
    ])]);
  }
  for (const p of points) sections.push([close(circle(p[0], p[1], width / 2, 12))]);
  return sections;
}

export function normalizeHexagonParams(input = {}) {
  const p = {...HEX_DEFAULTS, ...input};
  if (input.pattern && !input.density && HEX_DENSITIES.some((d) => d.id === input.pattern)) {
    p.density = input.pattern;
  }
  if (input.fullness !== undefined && input.width === undefined) {
    p.width = Number(input.fullness) * 100;
  }
  if (!HEX_FORMS.some((v) => v.id === p.form)) {
    throw new Error(`不支持的六棱纸灯纹样：${p.form}`);
  }
  if (!HEX_DENSITIES.some((v) => v.id === p.density)) {
    throw new Error(`不支持的疏密档位：${p.density}`);
  }
  p.height = Number(p.height);
  p.width = Number(p.width);
  p.motifScale = Number(p.motifScale);
  p.variation = Number(p.variation);
  p.bridgeWidth = Number(p.bridgeWidth);
  p.creaseClearance = Number(p.creaseClearance);
  p.lockStructure = Boolean(p.lockStructure);

  if (!Number.isFinite(p.height) || p.height < 140 || p.height > 220) {
    throw new Error('六棱纸灯高度须在 140–220 mm 之间，以保证单页 A4 可打印。');
  }
  if (!Number.isFinite(p.width) || p.width < 80 || p.width > 110) {
    throw new Error('六棱纸灯对角宽须在 80–110 mm 之间，以保证展开外壳与 10 mm 胶舌落在 A4 内。');
  }
  if (!Number.isFinite(p.motifScale) || p.motifScale < 0.8 || p.motifScale > 1.15) {
    throw new Error('图案大小须在 80%–115%（0.8–1.15）之间。');
  }
  if (!Number.isInteger(p.variation) || p.variation < 0 || p.variation > 999) {
    throw new Error('构图版本须为 0–999 的整数。');
  }
  if (!Number.isFinite(p.bridgeWidth) || p.bridgeWidth < 1.2 || p.bridgeWidth > 4.2) {
    throw new Error('花窗连接桥宽须在 1.2–4.2 mm 之间。');
  }
  if (!Number.isFinite(p.creaseClearance) || p.creaseClearance < 2.0 || p.creaseClearance > 8.0) {
    throw new Error('折线安全避让距离须在 2.0–8.0 mm 之间。');
  }
  return {
    form: p.form,
    density: p.density,
    height: rnd(p.height),
    width: rnd(p.width),
    motifScale: rnd(p.motifScale),
    variation: p.variation,
    bridgeWidth: rnd(p.bridgeWidth),
    creaseClearance: rnd(p.creaseClearance),
    lockStructure: p.lockStructure,
  };
}

function makeWindowArt(width, height, params, repair) {
  const faceWidth = width / 3;
  const density = {sparse: 0, balanced: 1, lush: 2}[params.density];
  const clearance = params.creaseClearance;
  const objects = [], bridges = [], frames = [];
  for (let face = 0; face < 3; face++) {
    const min = Math.max(14, face * faceWidth + clearance);
    const max = Math.min(width - 14, (face + 1) * faceWidth - clearance);
    frames.push([close([[min, 14], [max, 14], [max, height - 14], [min, height - 14]])]);
    if (density === 0 && face !== 1) continue;
    const cx = (min + max) / 2;
    const r = Math.min(16, (max - min) * 0.4) * params.motifScale;
    const shift = Math.sin(params.variation * 0.73 + face * 0.8) * height * 0.035 * (params.variation ? 1 : 0);
    const centers = (density === 2 ? [height * 0.34, height * 0.66] : [height * 0.48]).map((y) => y + shift);
    for (const cy of centers) {
      const outer = circle(cx, cy, r * 0.66);
      const inner = circle(cx, cy, r * 0.43);
      objects.push([close(outer), close(inner).reverse()]);
      for (let i = 0; i < 4; i++) {
        const angle = Math.PI / 4 + i * Math.PI / 2;
        const dx = Math.cos(angle), dy = Math.sin(angle);
        objects.push([close(leaf([cx + dx * r * 0.48, cy + dy * r * 0.48], [cx + dx * r, cy + dy * r], r * 0.44))]);
      }
      if (repair) {
        const half = params.bridgeWidth / 2;
        for (const sign of [-1, 1]) {
          const y0 = cy + sign * (r * 0.43 - 1);
          const y1 = cy + sign * (r * 0.66 + 1);
          bridges.push([close([
            [cx - half, Math.min(y0, y1)],
            [cx + half, Math.min(y0, y1)],
            [cx + half, Math.max(y0, y1)],
            [cx - half, Math.max(y0, y1)],
          ])]);
        }
      }
    }
  }
  const outer = [close([[0, 0], [width, 0], [width, height], [0, height]])];
  const raw = clipping.intersection(clipping.union(...objects), frames);
  const safeBridges = (repair && bridges.length) ? clipping.intersection(clipping.union(...bridges), frames) : [];
  const holes = safeBridges.length ? clipping.difference(raw, safeBridges) : raw;
  const retained = clipping.difference(outer, holes);
  return {holes, retained, bridges: safeBridges, bridgeCount: repair ? bridges.length : 0};
}

function makeLandscapeArt(width, height, params) {
  const faceWidth = width / 3;
  const density = {sparse: 0, balanced: 1, lush: 2}[params.density];
  const clearance = params.creaseClearance;
  const objects = [], frames = [];
  for (let face = 0; face < 3; face++) {
    const min = Math.max(14, face * faceWidth + clearance);
    const max = Math.min(width - 14, (face + 1) * faceWidth - clearance);
    frames.push([close([[min, 14], [max, 14], [max, height - 14], [min, height - 14]])]);
    if (density === 0 && face !== 1) continue;
    const cx = (min + max) / 2;
    const r = Math.min(17, (max - min) * 0.4) * params.motifScale;
    const shift = params.variation ? Math.sin(params.variation * 0.73 + face) * height * 0.035 : 0;
    for (const centre of density === 2 ? [height * 0.34, height * 0.67] : [height * 0.5]) {
      const cy = centre + shift;
      if (params.form === 'cloud') {
        for (const [dx, dy, size] of [[-0.42, 0.1, 0.4], [0, -0.24, 0.55], [0.4, 0.1, 0.43], [0, 0.14, 0.45]]) {
          objects.push([close(circle(cx + dx * r, cy + dy * r, size * r))]);
        }
      } else {
        objects.push([close([
          [cx - r, cy + r * 0.6],
          [cx - r * 0.15, cy - r * 0.7],
          [cx + r * 0.18, cy - r * 0.1],
          [cx + r * 0.5, cy - r * 0.5],
          [cx + r, cy + r * 0.6],
        ])]);
        objects.push([close(circle(cx + r * 0.35, cy - r * 1.02, r * 0.18))]);
      }
    }
  }
  const holes = clipping.intersection(clipping.union(...objects), frames);
  const outer = [close([[0, 0], [width, 0], [width, height], [0, height]])];
  const retained = clipping.difference(outer, holes);
  return {holes, retained, bridges: [], bridgeCount: 0};
}

function makeBotanicalArt(width, height, params, index, repair) {
  if (params.form === 'window') return makeWindowArt(width, height, params, repair);
  if (['cloud', 'mountain'].includes(params.form)) return makeLandscapeArt(width, height, params);
  const objects = [];
  const density = {sparse: 0, balanced: 1, lush: 2}[params.density];
  const faceWidth = width / 3;
  const clearance = params.creaseClearance;
  for (let face = 0; face < 3; face++) {
    if (density === 0 && face === 1) continue;
    const min = Math.max(14, face * faceWidth + clearance);
    const max = Math.min(width - 14, (face + 1) * faceWidth - clearance);
    const count = params.form === 'meadow' && density > 0 ? 2 : 1;
    const cell = (max - min) / count;
    for (let i = 0; i < count; i++) {
      const phase = params.variation * 0.73;
      const x = min + cell * (i + 0.5);
      const bottom = height - 17;
      const baseTop = height * (0.37 + 0.12 * Math.sin((face + i) * 2.1 + index * 1.7 + phase));
      const top = bottom - (bottom - baseTop) * params.motifScale;
      const bend = ((face + i) % 2 ? 1 : -1) * Math.min(2.5, cell * 0.09) * (1 + 0.12 * Math.sin(phase));
      const stem = Array.from({length: 13}, (_, j) => {
        const t = j / 12;
        return [x + bend * t * t, bottom + (top - bottom) * t];
      });
      objects.push(...stroke(stem, params.form === 'bamboo' ? 2 : 1.5));
      const nodes = params.form === 'fern' ? 6 + density : params.form === 'meadow' ? 4 + density : 3 + density;
      for (let j = 0; j < nodes; j++) {
        const t = params.form === 'meadow' ? 0.72 + j * 0.045 : 0.23 + j * (0.69 / (nodes - 1));
        const root = [x + bend * t * t, bottom + (top - bottom) * t];
        const sides = params.form === 'bamboo' ? [j % 2 ? 1 : -1] : [-1, 1];
        for (const sign of sides) {
          const length = (
            params.form === 'meadow'
              ? Math.min(9, cell * 0.38)
              : Math.min(21, cell * 0.60) * (params.form === 'fern' ? (0.96 - j * 0.075) : (0.85 + (j % 2) * 0.14))
          ) * params.motifScale;
          const rise = params.form === 'meadow' ? length * 0.95 : params.form === 'fern' ? length * 0.44 : length * 0.60;
          objects.push([close(leaf(
            root,
            [root[0] + sign * length * 0.80, root[1] - rise],
            params.form === 'meadow' ? 3.3 : params.form === 'fern' ? 3.1 : 5.5,
          ))]);
        }
      }
    }
  }
  if (params.form === 'bamboo') {
    const cx = width / 2 + Math.sin(params.variation * 0.73) * 2;
    const cy = height * 0.17;
    const r = 11 * params.motifScale;
    const moon = clipping.difference([close(circle(cx, cy, r))], [close(circle(cx + 4.6, cy - 2.3, 9.8))]);
    objects.push(...moon);
  }
  const frame = Array.from({length: 3}, (_, i) => [close([
    [Math.max(14, i * faceWidth + clearance), 14],
    [Math.min(width - 14, (i + 1) * faceWidth - clearance), 14],
    [Math.min(width - 14, (i + 1) * faceWidth - clearance), height - 14],
    [Math.max(14, i * faceWidth + clearance), height - 14],
  ])]);
  const union = clipping.union(...objects);
  const cropped = clipping.intersection(union, frame);
  const holes = clipping.union(...cropped.map((poly) => [poly[0]]));
  const outer = [close([[0, 0], [width, 0], [width, height], [0, height]])];
  const retained = clipping.difference(outer, holes);
  return {holes, retained, bridges: [], bridgeCount: 0};
}

const EPS = 1e-6;

function measureClearances(holes, flatWidth, height, folds, bridges = []) {
  let minCrease = Infinity;
  let minMarginX = Infinity;
  let minMarginY = Infinity;
  let nestedIslands = 0;

  const inspectPolys = (polys, countNested) => {
    for (const poly of polys || []) {
      if (countNested && poly.length > 1) nestedIslands += poly.length - 1;
      for (const ring of poly) {
        for (let idx = 0; idx < ring.length; idx++) {
          const [x1, y1] = ring[idx];
          const [x2, y2] = ring[(idx + 1) % ring.length];
          for (const fold of folds) {
            if ((x1 - fold) * (x2 - fold) <= 0) {
              minCrease = 0;
            } else {
              const d = Math.min(Math.abs(x1 - fold), Math.abs(x2 - fold));
              if (d < minCrease) minCrease = d;
            }
          }
          const mx = Math.min(x1, flatWidth - x1, x2, flatWidth - x2);
          const my = Math.min(y1, height - y1, y2, height - y2);
          if (mx < minMarginX) minMarginX = mx;
          if (my < minMarginY) minMarginY = my;
        }
      }
    }
  };

  inspectPolys(holes, true);
  inspectPolys(bridges, false);

  return {
    min_crease_clearance_mm: Number.isFinite(minCrease) ? rnd(minCrease) : null,
    min_seam_margin_mm: Number.isFinite(minMarginX) ? rnd(minMarginX) : null,
    min_top_bottom_margin_mm: Number.isFinite(minMarginY) ? rnd(minMarginY) : null,
    nested_islands: nestedIslands,
  };
}

export function buildHexagonDesign(input = {}, {repair = true} = {}) {
  const params = normalizeHexagonParams(input);
  const form = HEX_FORMS.find((v) => v.id === params.form);
  const radius = params.width / 2;
  const sides = 6;
  const faceWidth = 2 * radius * Math.sin(Math.PI / sides);
  const apothem = radius * Math.cos(Math.PI / sides);
  const flatWidth = faceWidth * 3;
  const height = params.height;
  const folds = [faceWidth, faceWidth * 2];
  const panels = Array.from({length: 2}, (_, index) => {
    const art = makeBotanicalArt(flatWidth, height, params, index, repair);
    return {
      id: index ? 'B' : 'A',
      linerId: index ? 'L-B' : 'L-A',
      index,
      left: index ? 'J1' : 'J2',
      right: index ? 'J2' : 'J1',
      next: index ? 'A' : 'B',
      flatWidth,
      flatHeight: height,
      ...art,
    };
  });
  const cutOutline = [
    [-flatWidth / 2, 0],
    [flatWidth / 2, 0],
    [flatWidth / 2 + 10, 2],
    [flatWidth / 2 + 10, height - 2],
    [flatWidth / 2, height],
    [-flatWidth / 2, height],
  ];
  const pages = panels.map((p) => [{...p, x: 14 + flatWidth / 2, y: 45}]);
  const linerPages = panels.map((p) => [{
    id: 'L-' + p.id,
    panel: p.id,
    points: [[12, 12], [flatWidth - 12, 12], [flatWidth - 12, height - 12], [12, height - 12]],
    x: 18,
    y: 34,
  }]);
  return {
    type: 'botanical-hexagon',
    structure: 'hexagon',
    params,
    form,
    radius,
    sides,
    faceWidth,
    apothem,
    folds,
    glueTabWidth: 10,
    creaseClearance: params.creaseClearance,
    count: 2,
    height,
    width: params.width,
    acrossFlats: apothem * 2,
    flatWidth,
    flatHeight: height,
    cutOutline,
    panels,
    pages,
    linerPages,
    guidePages: 1,
    printPageCount: pages.length + linerPages.length + 1,
    trialPageCount: pages.length,
    bridgeCount: panels.reduce((n, p) => n + p.bridgeCount, 0),
  };
}

function hexagonPanelSVG(d, p, {cutouts = true} = {}) {
  const w = d.flatWidth, h = d.height;
  const folds = d.folds.map((x, i) =>
    `<path d="M${rnd(x)} 0V${h}" fill="none" stroke="#ae793b" stroke-dasharray="1.8 1" stroke-width=".25"/>` +
    `<text x="${rnd(x)}" y="6" text-anchor="middle" font-size="2.3" fill="#946331">F${i + 1}</text>`
  ).join('');
  return `<g transform="translate(${rnd(p.x - w / 2)} ${p.y})" font-family="sans-serif" fill="#425842">` +
    `<path d="${path(d.cutOutline.map((v) => [v[0] + w / 2, v[1]]))}" fill="white" stroke="#324b3a" stroke-width=".25"/>` +
    `<path d="M${rnd(w)} 2h8v${h - 4}h-8Z" fill="#ece8dc"/>` +
    `<path d="M${rnd(w)} 0V${h}" fill="none" stroke="#ae793b" stroke-dasharray="1.8 1" stroke-width=".25"/>` +
    `${folds}` +
    `${cutouts ? `<path d="${multiPath(p.holes)}" fill="#dfe3d5" stroke="#324b3a" stroke-width=".17" fill-rule="evenodd"/>` : ''}` +
    `<text x="${rnd(w / 2)}" y="-10" text-anchor="middle" font-size="4">${cutouts ? '外壳' : '试折外壳'} ${p.id} · 六棱${d.form.name}</text>` +
    `<text x="${rnd(w / 2)}" y="-4" text-anchor="middle" font-size="2.4">左接 ${p.left}｜右胶舌 ${p.right} → ${p.next} 左侧｜内衬 L-${p.id}</text>` +
    `<text x="${rnd(w + 4)}" y="${rnd(h / 2)}" text-anchor="middle" font-size="2.5" transform="rotate(90 ${rnd(w + 4)} ${rnd(h / 2)})">${p.right} 胶面 · 保留不剪</text>` +
    `<path d="M5 3v${h - 6}M5 3h3M5 ${h - 3}h3" fill="none" stroke="#aab39b" stroke-dasharray="1 1.4" stroke-width=".18"/>` +
    `<text x="9" y="${rnd(h / 2)}" font-size="2.1" text-anchor="middle" transform="rotate(-90 9 ${rnd(h / 2)})">${p.left} 接收区 · 胶舌粘在背面</text>` +
    `</g>`;
}

function sheetFrame(d, title, page, content, total, legend) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="210mm" height="297mm" viewBox="0 0 210 297">` +
    `<rect width="210" height="297" fill="white"/>` +
    `<g font-family="sans-serif" fill="#344c3b">` +
    `<text x="14" y="13" font-size="4" font-weight="700">纹造智作 · 六棱${d.form.name} / ${title}</text>` +
    `<text x="14" y="20" font-size="2.5">A4 · 100% 原尺寸 · ${page + 1}/${total} 页 · 高 ${d.height} mm × 对角宽 ${rnd(d.width)} mm</text>` +
    `<text x="14" y="26" font-size="2.3">${legend}</text>` +
    `</g>${content}` +
    `<g stroke="#344c3b" stroke-width=".3"><path d="M14 285H114M14 283V287M114 283V287" fill="none"/></g>` +
    `<text x="64" y="282" text-anchor="middle" font-family="sans-serif" font-size="2.5" fill="#344c3b">100 mm 校准线</text></svg>`;
}

export function hexagonSheetSVG(d, page = 0, {cutouts = true} = {}) {
  if (!d.pages[page]) throw new Error('纸样页不存在');
  return sheetFrame(
    d,
    cutouts ? '外壳 A / B' : '先试折 / 无镂空',
    page,
    hexagonPanelSVG(d, d.pages[page][0], {cutouts}),
    2,
    cutouts ? '实线裁切｜淡绿图案去除｜灰色胶舌保留｜橙虚线只压折、不剪断' : '先裁外轮廓｜保留胶舌｜只试折线与接口｜此版不含镂空',
  );
}

export function hexagonLinerSheetSVG(d, page = 0) {
  const p = d.linerPages[page]?.[0];
  if (!p) throw new Error('内衬页不存在');
  const folds = d.folds.map((x, i) =>
    `<path d="M${rnd(x)} 12V${d.height - 12}" fill="none" stroke="#ae793b" stroke-dasharray="1.8 1" stroke-width=".25"/>` +
    `<text x="${rnd(x)}" y="19" text-anchor="middle" font-size="2.3" fill="#946331">F${i + 1}</text>`
  ).join('');
  return sheetFrame(
    d,
    '透光内衬模板',
    page,
    `<g transform="translate(${p.x} ${p.y})" font-family="sans-serif">` +
      `<path d="${path(p.points)}" fill="#f3f0e7" stroke="#344c3b" stroke-width=".25"/>${folds}` +
      `<text x="${rnd(d.flatWidth / 2)}" y="6" text-anchor="middle" font-size="3.5" fill="#344c3b">↑ 顶部 / ${p.id}</text>` +
      `<text x="${rnd(d.flatWidth / 2)}" y="${rnd(d.height / 2)}" text-anchor="middle" font-size="3" fill="#75866e">先预折，再贴外壳 ${p.panel} 背面</text>` +
      `<text x="${rnd(d.flatWidth / 2)}" y="${rnd(d.height / 2 + 7)}" text-anchor="middle" font-size="2.4" fill="#75866e">周边少量点胶，折线附近留空</text>` +
      `</g>`,
    2,
    '复描到透光纸｜沿 F1 / F2 同位预折｜顶部朝上｜两侧接缝区留空',
  );
}

export function hexagonGuideSheetSVG(d) {
  const cx = 105, cy = 98;
  const vertices = Array.from({length: 6}, (_, i) => [cx + d.radius * Math.cos(i * Math.PI / 3), cy + d.radius * Math.sin(i * Math.PI / 3)]);
  return sheetFrame(
    d,
    '桌面六边形定位图',
    0,
    `<g font-family="sans-serif" fill="#344c3b">` +
      `<path d="${path(vertices)}" fill="#f3f0e7" stroke="#344c3b" stroke-width=".45"/>` +
      `<circle cx="${cx}" cy="${cy}" r="16" fill="#fff4d9" stroke="#ae793b" stroke-dasharray="1.5 1" stroke-width=".3"/>` +
      `<text x="${cx}" y="${cy - 2}" text-anchor="middle" font-size="3">成品 LED</text>` +
      `<text x="${cx}" y="${cy + 4}" text-anchor="middle" font-size="2.4">中心示意</text>` +
      `<text x="${rnd(cx + d.radius + 4)}" y="${cy + 1}" font-size="3">J1</text>` +
      `<text x="${rnd(cx - d.radius - 4)}" y="${cy + 1}" text-anchor="end" font-size="3">J2</text>` +
      `<path d="M${rnd(cx - d.radius)} 159H${rnd(cx + d.radius)}" fill="none" stroke="#344c3b" stroke-width=".25"/>` +
      `<text x="105" y="166" text-anchor="middle" font-size="3">对角宽 ${rnd(d.width)} mm · 每边 ${rnd(d.faceWidth)} mm</text>` +
      `<text x="14" y="187" font-size="3.2">外壳与内衬先沿 F1 / F2 预折，再将内衬贴到背面。</text>` +
      `<text x="14" y="197" font-size="3">A 的 J1 胶舌贴 B 左边背面；B 的 J2 胶舌贴 A 左边背面。</text>` +
      `<text x="14" y="207" font-size="3">六个角对齐图中顶点，按压胶缝并等待稳定，再移开此图。</text>` +
      `<text x="14" y="224" font-size="3.2" font-weight="700">此图只辅助对齐，不是底座，也不是结构支撑。</text>` +
      `</g>`,
    1,
    '不用裁下｜按 100% 打印后平放桌面｜仅辅助检查六个角的位置',
  );
}

export function hexagonPrintDocument(d, {mode = 'full', snapshotSha256 = '', taskVersion = 1} = {}) {
  if (!['full', 'trial'].includes(mode)) throw new Error('未知打印范围');
  const trial = mode === 'trial';
  const count = trial ? d.trialPageCount : d.printPageCount;
  const sheets = d.pages.map((_, i) => hexagonSheetSVG(d, i, {cutouts: !trial}));
  if (!trial) {
    sheets.push(
      ...d.linerPages.map((_, i) => hexagonLinerSheetSVG(d, i)),
      hexagonGuideSheetSVG(d),
    );
  }
  const densityName = HEX_DENSITIES.find((p) => p.id === d.params.density)?.name || d.params.density;
  const shaNote = snapshotSha256 ? ` · 快照指纹 ${snapshotSha256.slice(0, 16)} · 版本 v${taskVersion}` : '';
  return `<!doctype html><html lang="zh-CN"><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">` +
    `<title>纹造智作-六棱${d.form.name}-${d.height}mm-${trial ? `先试折${count}页` : `完整${count}页纸样`}</title>` +
    `<style>@page{size:A4;margin:0}*{box-sizing:border-box}body{margin:0;background:#e8e5dc;color:#304b37;font:16px/1.8 system-ui,sans-serif}` +
    `.instructions{max-width:850px;margin:28px auto;padding:24px;background:#fffdf8}.sheet{width:210mm;height:297mm;margin:12px auto;background:white;break-after:page}` +
    `.sheet:last-of-type{break-after:auto}.sheet svg{display:block;width:210mm;height:297mm}button{padding:11px 22px;background:#33523a;color:white;border:0;cursor:pointer}` +
    `@media print{body{background:white}.instructions{display:none}.sheet{margin:0}}</style>` +
    `<body data-print-mode="${mode}" data-lamp-shape="hexagon" data-lamp-form="${d.params.form}" data-lamp-height="${d.height}" data-lamp-width="${rnd(d.width)}" data-snapshot-sha256="${snapshotSha256}" data-task-version="${taskVersion}">` +
    `<section class="instructions"><h1>六棱纸灯 · ${d.form.name} · ${trial ? '先试折（2 页无镂空外壳）' : '完整版（5 页全套纸样）'}</h1>` +
    `<p>规格：高 ${d.height} mm × 对角宽 ${rnd(d.width)} mm（每面宽 ${rnd(d.faceWidth)} mm）· 疏密：${densityName} · 图案比例 ${Math.round(d.params.motifScale * 100)}% · 折线避让 ≥ ${d.params.creaseClearance} mm${shaNote}。</p>` +
    `<p>${trial ? '试折版仅打印 2 页无镂空外壳，先验证折线 F1/F2 与接缝 J1/J2 闭合顺序。' : '完整版含 2 页外壳、2 页 L-A/L-B 透光内衬与 1 页桌面六边形定位图。'}</p>` +
    `<button type="button" onclick="window.print()">打印 ${count} 页 / 另存 PDF</button>` +
    `<p>请选择 A4、100% 原尺寸并关闭“适应页面”，打印后先核对底部 100 mm 校准线。</p></section>` +
    `${sheets.map((svg) => `<section class="sheet">${svg}</section>`).join('')}</body></html>`;
}

function buildAnnotatedPreviewSVG(d, analysis) {
  const p = d.panels[0];
  const w = d.flatWidth, h = d.height, pad = 16;
  const totalW = w + 10 + pad * 2;
  const totalH = h + pad * 2 + 10;
  const clearance = d.params.creaseClearance;

  const creaseBands = d.folds.map((x, i) =>
    `<rect x="${rnd(x - clearance)}" y="0" width="${rnd(clearance * 2)}" height="${h}" fill="#d97706" fill-opacity=".14"/>` +
    `<path d="M${rnd(x)} 0V${h}" fill="none" stroke="#b45309" stroke-dasharray="3 2" stroke-width=".55"/>` +
    `<text x="${rnd(x)}" y="-4" text-anchor="middle" font-size="4.2" fill="#92400e">F${i + 1} (±${clearance}mm)</text>`
  ).join('');

  const bridgeOverlay = (p.bridges && p.bridges.length)
    ? `<path d="${multiPath(p.bridges)}" fill="#2f7d5b" fill-opacity=".85"/>`
    : '';

  const islandOverlay = p.retained.slice(1).map((poly) =>
    `<path d="${multiPath([poly])}" fill="#c54b32" fill-opacity=".72" fill-rule="evenodd"/>`
  ).join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${rnd(totalW)} ${rnd(totalH)}" role="img" aria-label="六棱纸灯外壳 A 展开与约束安全带预览">` +
    `<rect width="${rnd(totalW)}" height="${rnd(totalH)}" fill="#f8f6ef"/>` +
    `<g transform="translate(${pad} ${pad + 6})" font-family="sans-serif">` +
    `<path d="${path(d.cutOutline.map((v) => [v[0] + w / 2, v[1]]))}" fill="#ffffff" stroke="#2c4435" stroke-width=".6"/>` +
    `<rect x="0" y="0" width="14" height="${h}" fill="#94a3b8" fill-opacity=".16"/>` +
    `<rect x="${rnd(w - 14)}" y="0" width="14" height="${h}" fill="#94a3b8" fill-opacity=".16"/>` +
    `<path d="M${rnd(w)} 2h10v${h - 4}h-10Z" fill="#e7e2d3" stroke="#7c735e" stroke-width=".35"/>` +
    `${creaseBands}` +
    `<path d="${multiPath(p.holes)}" fill="#3d5a46" fill-opacity=".22" stroke="#2c4435" stroke-width=".35" fill-rule="evenodd"/>` +
    `${bridgeOverlay}${islandOverlay}` +
    `<text x="${rnd(w / 2)}" y="${rnd(h + 9)}" text-anchor="middle" font-size="4.4" fill="#334155">外壳 A（A/B 共 2 片 · 6 面 · 高 ${d.height}mm × 对角宽 ${rnd(d.width)}mm · ${analysis.geometry_clear ? 'DFM 通过' : '存在待处理项'}）</text>` +
    `</g></svg>`;
}

export function evaluateHexagon(payload = {}) {
  const params = normalizeHexagonParams(payload.params || {});
  const repair = payload.repair !== undefined ? Boolean(payload.repair) : true;
  const design = buildHexagonDesign(params, {repair});
  const anchor = payload.anchor || null;

  const warnings = [];
  let totalIslands = 0;
  let minCrease = Infinity;
  let minSeam = Infinity;
  let totalCutArea = 0;
  let totalSheetArea = 0;

  for (const panel of design.panels) {
    const extraComponents = Math.max(0, panel.retained.length - 1);
    const m = measureClearances(panel.holes, design.flatWidth, design.height, design.folds, panel.bridges);
    totalIslands += Math.max(extraComponents, m.nested_islands);
    if (m.min_crease_clearance_mm !== null && m.min_crease_clearance_mm < minCrease) minCrease = m.min_crease_clearance_mm;
    if (m.min_seam_margin_mm !== null && m.min_seam_margin_mm < minSeam) minSeam = m.min_seam_margin_mm;
    totalCutArea += multiPolyArea(panel.holes);
    totalSheetArea += design.flatWidth * design.height;
  }

  let trialA4Fit = true;
  for (const page of design.pages) {
    for (const p of page) {
      for (const [x, y] of design.cutOutline) {
        const px = x + p.x, py = y + p.y;
        if (px < 12 - EPS || px > 198 + EPS || py < 30 - EPS || py > 276 + EPS) trialA4Fit = false;
      }
    }
  }
  let linerA4Fit = true;
  for (const page of design.linerPages) {
    for (const p of page) {
      for (const [x, y] of p.points) {
        const px = x + p.x, py = y + p.y;
        if (px < 12 - EPS || px > 198 + EPS || py < 30 - EPS || py > 276 + EPS) linerA4Fit = false;
      }
    }
  }
  const a4Fit = trialA4Fit && linerA4Fit;
  const seamsPaired = design.panels.length === 2
    && design.panels[0].right === design.panels[1].left
    && design.panels[1].right === design.panels[0].left
    && design.glueTabWidth === 10;
  const foldsValid = design.folds.length === 2
    && Math.abs(design.folds[0] - design.faceWidth) < EPS
    && Math.abs(design.folds[1] - design.faceWidth * 2) < EPS;

  const structureSpec = {
    structure: 'hexagon',
    height: design.height,
    width: design.width,
    folds: design.folds.map(rnd),
    glueTabWidth: design.glueTabWidth,
  };
  const structureUnchanged = !anchor || (
    anchor.structure === 'hexagon' &&
    Math.abs((anchor.height ?? design.height) - design.height) < 1e-6 &&
    Math.abs((anchor.width ?? design.width) - design.width) < 1e-6
  );

  if (params.lockStructure && !structureUnchanged) {
    warnings.push({
      code: 'structure_changed',
      type: 'danger',
      title: '灯身结构尺寸与初始锁定不一致',
      detail: `当前锁定为高 ${anchor.height} mm × 对角宽 ${anchor.width} mm（F1/F2 折线与 J1/J2 胶舌已锁定），改变灯身尺寸需用户显式确认。`,
    });
  }
  if (totalIslands > 0) {
    warnings.push({
      code: 'stranded_islands',
      type: 'danger',
      title: `存在 ${totalIslands} 处悬空/孤立纸片`,
      detail: '部分镂空内部形成未连接外框的孤岛，裁切时会脱落，需添加连接桥或调整纹样。',
    });
  }
  if (Number.isFinite(minCrease) && minCrease < 4.0 - 1e-6) {
    warnings.push({
      code: 'crease_clearance_low',
      type: 'warning',
      title: `切口距折线最小仅 ${rnd(minCrease)} mm`,
      detail: '低于推荐 4.0 mm 折线安全带，手工沿 F1/F2 预折时容易撕裂或折歪。',
    });
  }
  if (Number.isFinite(minSeam) && minSeam < 14.0 - 1e-6) {
    warnings.push({
      code: 'seam_clearance_low',
      type: 'danger',
      title: `切口侵入接缝与内衬胶接区（最小边距 ${rnd(minSeam)} mm）`,
      detail: '两侧 14 mm 区域用于 J1/J2 胶舌粘合与内衬定位，不得被镂空切口侵入。',
    });
  }
  if (params.form === 'window' && repair && params.bridgeWidth < 1.8 - EPS) {
    warnings.push({
      code: 'bridge_too_narrow',
      type: 'warning',
      title: `花窗连接桥宽 ${params.bridgeWidth} mm 偏窄`,
      detail: '低于 1.8 mm（含 1.8 mm 为合格线）在普通 120–180 g 卡纸手工裁切时易断裂，建议调至 2.2–3.0 mm。',
    });
  }
  if (!seamsPaired || !foldsValid) {
    warnings.push({
      code: 'structure_geometry_invalid',
      type: 'danger',
      title: '折线或接缝配对校验未通过',
      detail: 'F1/F2 折线或 J1/J2 10 mm 胶舌未通过配对校验，2 页试折版与 5 页完整版均不可导出。',
    });
  }
  if (!a4Fit) {
    warnings.push({
      code: 'a4_overflow',
      type: 'danger',
      title: '纸样超出 A4 安全打印边界',
      detail: '外壳、10 mm 胶舌或内衬模板超出了普通 A4（12–198 mm × 30–276 mm）可打印区。',
    });
  }

  const cutRatio = totalSheetArea > 0 ? rnd(totalCutArea / totalSheetArea) : 0;
  const structurePassed = a4Fit && seamsPaired && foldsValid && (!params.lockStructure || structureUnchanged);
  const trialSelfCheckOk = trialA4Fit && seamsPaired && foldsValid;
  const trialClear = structurePassed && trialSelfCheckOk;
  const geometryClear = structurePassed && totalIslands === 0 && warnings.length === 0;

  const analysis = {
    structure: 'hexagon',
    island_count: totalIslands,
    bridge_count: design.bridgeCount,
    warning_count: warnings.length,
    warnings,
    protected_unchanged: structureUnchanged,
    structure_unchanged: structureUnchanged,
    structure_passed: structurePassed,
    trial_self_check_ok: trialSelfCheckOk,
    min_crease_clearance_mm: Number.isFinite(minCrease) ? rnd(minCrease) : null,
    min_seam_margin_mm: Number.isFinite(minSeam) ? rnd(minSeam) : null,
    a4_fit: a4Fit,
    trial_ready: trialClear,
    full_ready: geometryClear,
    geometry_clear: geometryClear,
    cut_ratio: cutRatio,
    pages_trial: design.trialPageCount,
    pages_full: design.printPageCount,
    folds_mm: design.folds.map(rnd),
    face_width_mm: rnd(design.faceWidth),
    glue_tab_mm: design.glueTabWidth,
  };

  const geometryPayload = {
    ...structureSpec,
    panels: design.panels.map((p) => ({id: p.id, retained: p.retained})),
  };
  const sha = createHash('sha256').update(JSON.stringify(geometryPayload)).digest('hex');
  const taskVersion = Number(payload.task_version || 1);

  return {
    product_type: 'hexagon_lamp',
    params,
    structure_anchor: structureSpec,
    geometry_sha256: sha,
    repaired: repair,
    analysis,
    preview_svg: buildAnnotatedPreviewSVG(design, analysis),
    sheet_a_svg: hexagonSheetSVG(design, 0, {cutouts: true}),
    sheet_b_svg: hexagonSheetSVG(design, 1, {cutouts: true}),
    trial_sheet_a_svg: hexagonSheetSVG(design, 0, {cutouts: false}),
    trial_print_html: hexagonPrintDocument(design, {mode: 'trial', snapshotSha256: sha, taskVersion}),
    full_print_html: hexagonPrintDocument(design, {mode: 'full', snapshotSha256: sha, taskVersion}),
  };
}

/**
 * General-purpose 2D paper-craft / laser-cut DFM auditor for arbitrary polygons.
 * Used directly by the reusable `paper-craft-dfm-mcp` Connector on Agentic Hub.
 */
export function audit2DCutoutDFM(payload = {}) {
  const sheetWidth = Number(payload.sheet_width_mm);
  const sheetHeight = Number(payload.sheet_height_mm);
  if (!Number.isFinite(sheetWidth) || sheetWidth <= 10 || !Number.isFinite(sheetHeight) || sheetHeight <= 10) {
    throw new Error('sheet_width_mm 和 sheet_height_mm 必须是大于 10 的有效毫米数值。');
  }
  const minMargin = Number(payload.min_margin_mm ?? 10.0);
  const minCreaseClearance = Number(payload.min_crease_clearance_mm ?? 4.0);
  const foldLinesX = Array.isArray(payload.fold_lines_x_mm) ? payload.fold_lines_x_mm.map(Number).filter(Number.isFinite) : [];
  const foldLinesY = Array.isArray(payload.fold_lines_y_mm) ? payload.fold_lines_y_mm.map(Number).filter(Number.isFinite) : [];
  const rawCutouts = Array.isArray(payload.cutouts) ? payload.cutouts : [];

  const outer = [close([[0, 0], [sheetWidth, 0], [sheetWidth, sheetHeight], [0, sheetHeight]])];
  const cutoutPolys = [];
  for (const item of rawCutouts) {
    if (Array.isArray(item) && item.length >= 3 && Array.isArray(item[0]) && typeof item[0][0] === 'number') {
      cutoutPolys.push([close(item.map(([x, y]) => [Number(x), Number(y)]))]);
    } else if (Array.isArray(item) && item.length >= 1 && Array.isArray(item[0]) && Array.isArray(item[0][0])) {
      cutoutPolys.push(item.map((ring) => close(ring.map(([x, y]) => [Number(x), Number(y)]))));
    } else {
      throw new Error('cutouts 必须是二维坐标点列表（Polygon 或 Ring 列表）。');
    }
  }

  const holes = cutoutPolys.length ? clipping.union(...cutoutPolys) : [];
  const retained = holes.length ? clipping.difference(outer, holes) : [outer];

  const extraComponents = Math.max(0, retained.length - 1);
  let nestedIslands = 0;
  let minCrease = Infinity;
  let minMarginFound = Infinity;
  let outOfBounds = false;

  for (const poly of holes) {
    if (poly.length > 1) nestedIslands += poly.length - 1;
    for (const ring of poly) {
      for (let idx = 0; idx < ring.length; idx++) {
        const [x1, y1] = ring[idx];
        const [x2, y2] = ring[(idx + 1) % ring.length];
        if (x1 < 0 || x1 > sheetWidth || y1 < 0 || y1 > sheetHeight) outOfBounds = true;
        const m = Math.min(x1, sheetWidth - x1, y1, sheetHeight - y1, x2, sheetWidth - x2, y2, sheetHeight - y2);
        if (m < minMarginFound) minMarginFound = m;
        for (const fx of foldLinesX) {
          if ((x1 - fx) * (x2 - fx) <= 0) {
            minCrease = 0;
          } else {
            const d = Math.min(Math.abs(x1 - fx), Math.abs(x2 - fx));
            if (d < minCrease) minCrease = d;
          }
        }
        for (const fy of foldLinesY) {
          if ((y1 - fy) * (y2 - fy) <= 0) {
            minCrease = 0;
          } else {
            const d = Math.min(Math.abs(y1 - fy), Math.abs(y2 - fy));
            if (d < minCrease) minCrease = d;
          }
        }
      }
    }
  }

  const islandCount = Math.max(extraComponents, nestedIslands);
  const warnings = [];
  if (outOfBounds) {
    warnings.push({code: 'cutout_out_of_bounds', severity: 'error', message: '存在超出材料外框边界的切口顶点。'});
  }
  if (islandCount > 0) {
    warnings.push({code: 'stranded_islands', severity: 'error', message: `检测到 ${islandCount} 处未与外框连通的孤立纸片/材料碎块。`});
  }
  if (Number.isFinite(minMarginFound) && minMarginFound < minMargin - 1e-6) {
    warnings.push({code: 'margin_violation', severity: 'warning', message: `切口距边界最小距离 ${rnd(minMarginFound)} mm，小于要求边距 ${minMargin} mm。`});
  }
  if (Number.isFinite(minCrease) && minCrease < minCreaseClearance - 1e-6) {
    warnings.push({code: 'crease_violation', severity: 'error', message: `切口距折线最小距离 ${rnd(minCrease)} mm，小于折线安全避让要求 ${minCreaseClearance} mm。`});
  }
  const a4Fit = (sheetWidth <= 198 && sheetHeight <= 276) || (sheetWidth <= 276 && sheetHeight <= 198);
  if (payload.require_a4 && !a4Fit) {
    warnings.push({code: 'a4_overflow', severity: 'error', message: `板材尺寸 ${sheetWidth}×${sheetHeight} mm 超出标准 A4 安全打印范围。`});
  }

  const cutArea = multiPolyArea(holes);
  const sheetArea = sheetWidth * sheetHeight;
  const cutRatio = sheetArea > 0 ? rnd(cutArea / sheetArea) : 0;
  if (cutRatio > 0.55) {
    warnings.push({code: 'excessive_cut_ratio', severity: 'warning', message: `镂空面积占比 ${(cutRatio * 100).toFixed(1)}% 过高，纸材或薄板结构易变形。`});
  }

  return {
    dfm_passed: warnings.every((w) => w.severity !== 'error') && islandCount === 0 && !outOfBounds,
    strict_clear: warnings.length === 0,
    sheet_mm: [sheetWidth, sheetHeight],
    a4_fit: a4Fit,
    retained_components: retained.length,
    island_count: islandCount,
    cut_ratio: cutRatio,
    min_margin_mm: Number.isFinite(minMarginFound) ? rnd(minMarginFound) : null,
    min_crease_clearance_mm: Number.isFinite(minCrease) ? rnd(minCrease) : null,
    warnings,
    geometry_sha256: createHash('sha256').update(JSON.stringify(retained)).digest('hex'),
  };
}
