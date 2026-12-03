import test from 'node:test';
import assert from 'node:assert/strict';
import clipping from 'polygon-clipping';
import {evaluate} from '../geometry/worker.mjs';
import {area,PROTECTED} from '../geometry/core.js';

test('repair connects all three supported default patterns without deleting retained paper',()=>{
  for(const pattern of ['flower','cloud','mountain']){
    const original=evaluate({params:{pattern}});
    const repaired=evaluate({params:{pattern},repair:true,anchor:original.geometry});
    assert.equal(repaired.analysis.island_count,0);
    assert.equal(repaired.analysis.geometry_clear,true);
    assert.ok(area(clipping.difference(original.geometry,repaired.geometry))<1e-7);
    assert.notEqual(repaired.geometry_sha256,original.geometry_sha256);
  }
});

test('center protection rejects parameter changes relative to the initial geometry',()=>{
  const original=evaluate({params:{pattern:'mountain',scale:.7,protect:true}});
  const changed=evaluate({params:{pattern:'mountain',scale:.8,protect:true},repair:true,anchor:original.geometry});
  assert.ok(area(clipping.intersection(clipping.xor(original.geometry,changed.geometry),PROTECTED))>1e-7);
  assert.equal(changed.analysis.protected_unchanged,false);
  assert.equal(changed.analysis.geometry_clear,false);
  assert.ok(changed.analysis.warnings.some(w=>w.code==='protected_changed'));
});

test('protected repair keeps original center and reports the unresolved case',()=>{
  const original=evaluate({params:{pattern:'flower',protect:true}});
  const repaired=evaluate({params:{pattern:'flower',protect:true},repair:true,anchor:original.geometry});
  assert.equal(repaired.analysis.protected_unchanged,true);
  assert.ok(repaired.analysis.island_count>0);
  assert.equal(repaired.analysis.geometry_clear,false);
});
