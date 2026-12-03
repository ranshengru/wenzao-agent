import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateHexagon, audit2DCutoutDFM} from '../geometry/worker.mjs';

test('六棱纸灯 6 种默认纹样均通过连通、折线避让与 A4 边界复检', () => {
  for (const form of ['bamboo', 'meadow', 'fern', 'window', 'cloud', 'mountain']) {
    const res = evaluateHexagon({params: {form, density: 'balanced', height: 200, width: 100}, repair: true});
    assert.equal(res.analysis.island_count, 0, form);
    assert.equal(res.analysis.a4_fit, true, form);
    assert.equal(res.analysis.geometry_clear, true, form);
    assert.ok(res.analysis.min_crease_clearance_mm >= 4.0 - 1e-6, `${form}: ${res.analysis.min_crease_clearance_mm}`);
    assert.ok(res.analysis.min_seam_margin_mm >= 14.0 - 1e-6, `${form}: ${res.analysis.min_seam_margin_mm}`);
    assert.equal(res.analysis.pages_trial, 2);
    assert.equal(res.analysis.pages_full, 5);
    assert.equal((res.trial_print_html.match(/class="sheet"/g) || []).length, 2);
    assert.equal((res.full_print_html.match(/class="sheet"/g) || []).length, 5);
  }
});

test('六棱花窗未修补时检测到悬空纸块，修补后连通且窄桥会触发提示', () => {
  const unrepaired = evaluateHexagon({params: {form: 'window', density: 'balanced'}, repair: false});
  assert.ok(unrepaired.analysis.island_count > 0);
  assert.equal(unrepaired.analysis.geometry_clear, false);

  const narrowBridge = evaluateHexagon({params: {form: 'window', density: 'balanced', bridgeWidth: 1.4}, repair: true});
  assert.equal(narrowBridge.analysis.island_count, 0);
  assert.equal(narrowBridge.analysis.geometry_clear, false);
  assert.ok(narrowBridge.analysis.warnings.some((w) => w.code === 'bridge_too_narrow'));

  const repaired = evaluateHexagon({params: {form: 'window', density: 'balanced', bridgeWidth: 2.6}, repair: true});
  assert.equal(repaired.analysis.island_count, 0);
  assert.equal(repaired.analysis.geometry_clear, true);
});

test('锁定灯身结构时改变尺寸会触发 structure_changed 冲突并阻止通过', () => {
  const initial = evaluateHexagon({params: {form: 'bamboo', height: 200, width: 100, lockStructure: true}});
  const changed = evaluateHexagon({
    params: {form: 'bamboo', height: 180, width: 100, lockStructure: true},
    anchor: initial.structure_anchor,
  });
  assert.equal(changed.analysis.structure_unchanged, false);
  assert.equal(changed.analysis.geometry_clear, false);
  assert.equal(changed.analysis.trial_ready, false);
  assert.ok(changed.analysis.warnings.some((w) => w.code === 'structure_changed'));

  const unlocked = evaluateHexagon({
    params: {form: 'bamboo', height: 180, width: 100, lockStructure: false},
    anchor: initial.structure_anchor,
  });
  assert.equal(unlocked.analysis.geometry_clear, true);
  assert.equal(unlocked.analysis.trial_ready, true);
});

test('通用 2D DFM 审计能检测折线侵入与环形孤岛', () => {
  // Valid simple rectangle cutout away from fold at x=50
  const ok = audit2DCutoutDFM({
    sheet_width_mm: 100,
    sheet_height_mm: 150,
    fold_lines_x_mm: [50],
    min_crease_clearance_mm: 4,
    min_margin_mm: 10,
    cutouts: [[[15, 20], [40, 20], [40, 60], [15, 60]]],
  });
  assert.equal(ok.dfm_passed, true);
  assert.equal(ok.island_count, 0);
  assert.ok(ok.min_crease_clearance_mm >= 10);

  // Crease violation (cutout reaches x=48, only 2mm from fold x=50)
  const creaseBad = audit2DCutoutDFM({
    sheet_width_mm: 100,
    sheet_height_mm: 150,
    fold_lines_x_mm: [50],
    min_crease_clearance_mm: 4,
    cutouts: [[[15, 20], [48, 20], [48, 60], [15, 60]]],
  });
  assert.equal(creaseBad.dfm_passed, false);
  assert.ok(creaseBad.warnings.some((w) => w.code === 'crease_violation'));

  // Ring cutout creates stranded inner island
  const ringIsland = audit2DCutoutDFM({
    sheet_width_mm: 100,
    sheet_height_mm: 150,
    cutouts: [[
      [[20, 20], [80, 20], [80, 80], [20, 80]],
      [[35, 35], [35, 65], [65, 65], [65, 35]],
    ]],
  });
  assert.equal(ringIsland.dfm_passed, false);
  assert.equal(ringIsland.island_count, 1);
  assert.ok(ringIsland.warnings.some((w) => w.code === 'stranded_islands'));
});
