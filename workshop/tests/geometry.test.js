import test from 'node:test';
import assert from 'node:assert/strict';
import clipping from 'polygon-clipping';
import {DEFAULTS,PANEL,PROTECTED,generateDesign,repairDesign,analyzeDesign,area,normalizeParams,cuttingSVG} from '../src/geometry.js';

test('切除域与保留域的面积分母一致',()=>{for(const pattern of ['flower','cloud','mountain']){const d=generateDesign({pattern});assert.ok(Math.abs(area(d.cuts)+area(d.retained)-PANEL.width*PANEL.height)<1e-5);assert.ok(analyzeDesign(d).islands.length>0);}});
test('候选桥确实连接保留材料，不通过删除悬空块掩盖问题',()=>{for(const pattern of ['flower','cloud','mountain']){const d=generateDesign({pattern});const r=repairDesign(d);assert.equal(analyzeDesign(r).islands.length,0);assert.ok(r.bridges.length>0);assert.ok(area(r.retained)>area(d.retained));assert.ok(area(clipping.difference(d.retained,r.retained))<1e-5);}});
test('保护区保持原始材料与留白，不能修补时返回明确拒绝',()=>{const d=generateDesign({...DEFAULTS,protect:true});const r=repairDesign(d);assert.ok(area(clipping.intersection(clipping.xor(d.retained,r.retained),PROTECTED))<1e-5);assert.ok(analyzeDesign(r).islands.length>0);assert.ok(r.unresolved.length>0);});
test('不足工艺宽度的桥不会显示为全部风险消除',()=>{const r=repairDesign(generateDesign({bridgeWidth:1.2}));assert.equal(analyzeDesign(r).islands.length,0);assert.ok(analyzeDesign(r).warnings.some(w=>w.code==='width'));});
test('导出为明确毫米尺寸和A4比例，保留校准线',()=>{const svg=cuttingSVG(repairDesign(generateDesign()));assert.ok(svg.includes('width="210mm"'));assert.ok(svg.includes('height="297mm"'));assert.ok(svg.includes('100 mm calibration line'));assert.ok(svg.includes('Solid: cut.'));});
test('工程导入参数拒绝非有限值、未知类型及越界值',()=>{for(const p of [{scale:Infinity},{detail:9.5},{pattern:'<script>'},{rotation:100},{bridgeWidth:0},{material:'laser-verified'}])assert.throws(()=>normalizeParams(p));});
