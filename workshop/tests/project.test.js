import test from 'node:test';
import assert from 'node:assert/strict';
import clipping from 'polygon-clipping';
import {DEFAULTS,generateDesign,repairDesign,analyzeDesign,area} from '../src/geometry.js';
import {sameParameters,serializeProject,readProject} from '../src/project.js';

test('导出前参数比较与属性顺序无关，避免丢失已采纳的连接桥',()=>{
  const design=repairDesign(generateDesign(DEFAULTS));
  assert.equal(sameParameters({...DEFAULTS},design.params),true);
  assert.equal(sameParameters({...DEFAULTS,rotation:2},design.params),false);
});

test('已修补工程保存后导入，重建相同材料域和连接数量',()=>{
  for(const pattern of ['flower','cloud','mountain']){
    const design=repairDesign(generateDesign({pattern}));
    const saved=serializeProject(design,'导出复现');
    const imported=readProject(saved);
    assert.equal(imported.name,'导出复现');
    assert.equal(imported.design.bridges.length,design.bridges.length);
    assert.equal(analyzeDesign(imported.design).islands.length,0);
    assert.ok(area(clipping.xor(imported.design.retained,design.retained))<1e-5);
  }
});

test('工程导入忽略文件内任意几何，按受支持参数重建',()=>{
  const saved=JSON.parse(serializeProject(generateDesign(),'安全重建'));
  saved.geometry=[];
  assert.ok(area(readProject(JSON.stringify(saved)).design.retained)>0);
  assert.throws(()=>readProject('{"format":"other","version":1}'));
});
