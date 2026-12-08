import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateVectorDesign, PAPER_PROFILES } from '../geometry/vector_dsl.js';

test('通用 svg_path 贝塞尔与数学尺规原语可生成合法六棱纸样并嵌入 SSOT 快照哈希', () => {
  const res = evaluateVectorDesign({
    height: 200,
    width: 100,
    paper_grade: '180g',
    elements: [
      {
        id: 'bezier_drop',
        type: 'svg_path',
        role: 'hero',
        sheet: 'A',
        d: 'M 75 62 Q 86 78 75 94 Q 64 78 75 62 Z',
      },
      {
        id: 'arch_curve',
        type: 'arc_band',
        role: 'hero',
        sheet: 'A',
        cx: 75,
        cy: 132,
        r_outer: 14,
        r_inner: 9,
        start_deg: 200,
        end_deg: 340,
      },
      {
        id: 'smooth_branch',
        type: 'polyline_smooth',
        role: 'background',
        sheet: 'B',
        points: [[64, 150], [72, 125], [82, 105], [76, 80]],
        stroke_width: 3.2,
      },
    ],
  });

  assert.equal(res.analysis.island_count, 0);
  assert.equal(res.analysis.full_ready, true);
  assert.equal(res.analysis.min_crease_clearance_mm >= 4.0, true);
  assert.ok(res.snapshot_sha256 && res.snapshot_sha256.length === 64);
  assert.ok(res.preview_svg.includes(res.snapshot_sha256));
  assert.ok(res.full_print_html.includes(res.snapshot_sha256));
});

test('跨面环绕构图在 A/B 两片视觉呼应的同时保留 F1/F2 折脊与 14 mm 胶舌安全带', () => {
  const res = evaluateVectorDesign({
    height: 200,
    width: 100,
    paper_grade: '180g',
    elements: [
      {
        id: 'panorama_mountains',
        type: 'wave_ridge',
        role: 'background',
        coord_space: 'panorama',
        clip_to_safe_faces: true,
        x0: 10,
        x1: 290,
        base_y: 120,
        amplitude: 16,
        cycles: 2.5,
        thickness: 7,
      },
    ],
  });

  assert.ok(res.sheets.A.holes.length >= 2, '外壳 A 应切分出跨面呼应镂空');
  assert.ok(res.sheets.B.holes.length >= 2, '外壳 B 应切分出跨面呼应镂空');
  assert.equal(res.analysis.island_count, 0);
  assert.ok(res.analysis.min_crease_clearance_mm >= 4.0 - 1e-6);
  assert.ok(res.analysis.min_seam_margin_mm >= 14.0 - 1e-6);
  assert.equal(res.analysis.full_ready, true);
});

test('文字镂空最小字号红线：180g 下 12mm 拦截，24mm 合法', () => {
  const tooSmall = evaluateVectorDesign({
    height: 200,
    width: 100,
    paper_grade: '180g',
    elements: [
      { id: 'small_txt', type: 'stencil_text', role: 'text', sheet: 'A', text: 'W', cx: 75, cy: 100, font_height_mm: 12 },
    ],
  });
  assert.equal(tooSmall.analysis.full_ready, false);
  assert.ok(tooSmall.analysis.warnings.some((w) => w.code === 'text_too_small'));

  const okSize = evaluateVectorDesign({
    height: 200,
    width: 100,
    paper_grade: '180g',
    elements: [
      { id: 'ok_txt', type: 'stencil_text', role: 'text', sheet: 'A', text: 'W', cx: 75, cy: 100, font_height_mm: 24 },
    ],
  });
  assert.equal(okSize.analysis.warnings.some((w) => w.code === 'text_too_small'), false);
  assert.equal(okSize.analysis.full_ready, true);
});

test('三档纸材动态桥宽下限：1.7mm 桥宽在 250g 通过，在 180g 与 120g 拦截', () => {
  assert.equal(PAPER_PROFILES['120g'].min_bridge_mm, 2.2);
  assert.equal(PAPER_PROFILES['180g'].min_bridge_mm, 1.8);
  assert.equal(PAPER_PROFILES['250g'].min_bridge_mm, 1.5);

  const makePayload = (paper) => ({
    height: 200,
    width: 100,
    paper_grade: paper,
    elements: [
      { id: 'ring_cut', type: 'arc_band', role: 'hero', sheet: 'A', cx: 75, cy: 100, r_outer: 16, r_inner: 9, start_deg: 0, end_deg: 360 },
      { id: 'b1', type: 'bridge_segment', op: 'bridge', sheet: 'A', p1: [75, 83], p2: [75, 92], width_mm: 1.7 },
    ],
  });

  assert.equal(evaluateVectorDesign(makePayload('250g')).analysis.full_ready, true);
  const r180 = evaluateVectorDesign(makePayload('180g'));
  assert.equal(r180.analysis.full_ready, false);
  assert.ok(r180.analysis.warnings.some((w) => w.code === 'narrow_bridge'));
  const r120 = evaluateVectorDesign(makePayload('120g'));
  assert.equal(r120.analysis.full_ready, false);
  assert.ok(r120.analysis.warnings.some((w) => w.code === 'narrow_bridge'));
});

test('审计员只算账不代修：返回合法候选桥位，选桥后通过，且严禁删主体骗绿灯', () => {
  // Ring cutout creates 1 stranded island on Sheet A; adjacent text element sits below it
  const baseElements = [
    { id: 'hero_ring', type: 'arc_band', role: 'hero', sheet: 'A', cx: 75, cy: 96, r_outer: 15, r_inner: 8.5, start_deg: 0, end_deg: 360 },
    { id: 'title_w', type: 'stencil_text', role: 'text', sheet: 'A', text: 'W', cx: 75, cy: 132, font_height_mm: 20 },
  ];

  const draft = evaluateVectorDesign({
    height: 200,
    width: 100,
    paper_grade: '180g',
    elements: baseElements,
    protected_element_ids: ['hero_ring', 'title_w'],
  });
  assert.equal(draft.analysis.island_count, 1);
  assert.equal(draft.analysis.full_ready, false);
  assert.equal(draft.analysis.trial_ready, true);
  assert.ok(draft.dfm_overlay.islands.length === 1);
  const candidates = draft.dfm_overlay.islands[0].candidate_bridges;
  assert.ok(candidates.length >= 2, `期望至少 2 个合法候选桥位，实得 ${candidates.length}`);

  // Agent chooses one legal candidate bridge -> island becomes 0 and full_ready unlocks
  const chosen = candidates[0];
  const repaired = evaluateVectorDesign({
    height: 200,
    width: 100,
    paper_grade: '180g',
    protected_element_ids: ['hero_ring', 'title_w'],
    elements: [
      ...baseElements,
      { id: 'chosen_bridge', type: 'bridge_segment', op: 'bridge', sheet: 'A', p1: chosen.p1, p2: chosen.p2, width_mm: chosen.width_mm },
    ],
  });
  assert.equal(repaired.analysis.island_count, 0);
  assert.equal(repaired.analysis.full_ready, true);

  // Attempting to cheat green pass by deleting protected hero/text must FAIL
  const cheated = evaluateVectorDesign({
    height: 200,
    width: 100,
    paper_grade: '180g',
    protected_element_ids: ['hero_ring', 'title_w'],
    elements: [baseElements[1]],
  });
  assert.equal(cheated.analysis.full_ready, false);
  assert.ok(cheated.analysis.warnings.some((w) => w.code === 'hero_deleted'));
});
