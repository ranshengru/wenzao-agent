import test from 'node:test';
import assert from 'node:assert/strict';
import { SCULPTURE_MODELS, buildSculpture } from '../src/sculptures.js';
import { buildAssemblyPlan } from '../src/assembly-plans.js';

test('all current models have a complete step plan with ordered fold and placement pairs',()=>{
  for(const model of SCULPTURE_MODELS){
    const result=buildSculpture({model:model.id});
    const plan=buildAssemblyPlan(model.id);
    const actual=new Set(result.parts.map(part=>part.id));
    assert.equal(plan.modelId,model.id);
    assert.equal(plan.title,model.name);
    assert.equal(plan.steps[0].action,'prepare',`${model.id}: first step`);
    assert.equal(plan.steps.at(-1).action,'inspect',`${model.id}: last step`);
    assert.equal(plan.steps.at(-1).id,'inspect',`${model.id}: finished state`);
    assert.ok(plan.steps.length>=4&&plan.steps.length<=16,`${model.id}: step count ${plan.steps.length}`);
    assert.ok(plan.steps.every(step=>Number.isFinite(step.duration)&&step.duration>0),`${model.id}: durations`);

    const folds=plan.steps.filter(step=>step.action==='fold');
    const attaches=plan.steps.filter(step=>step.action==='attach');
    assert.ok(folds.length>0,`${model.id}: fold steps`);
    assert.equal(folds.length,attaches.length,`${model.id}: each fold group has a placement step`);
    const assigned=new Set();
    for(let i=0;i<folds.length;i++){
      const fold=folds[i],attach=attaches[i];
      assert.ok(plan.steps.indexOf(fold)<plan.steps.indexOf(attach),`${model.id}: fold comes before attach`);
      assert.deepEqual(fold.partIds,attach.partIds,`${model.id}: paired group IDs`);
      assert.ok(fold.partIds.length>0,`${model.id}: non-empty fold group`);
      for(const partId of fold.partIds){
        assert.ok(actual.has(partId),`${model.id}: known part ${partId}`);
        assert.ok(!assigned.has(partId),`${model.id}: part assigned once ${partId}`);
        assigned.add(partId);
      }
    }
    assert.deepEqual(assigned,actual,`${model.id}: every actual part is covered`);
    assert.ok(plan.steps.every(step=>['prepare','fold','attach','inspect'].includes(step.action)),`${model.id}: supported actions`);
    assert.ok(plan.steps.every(step=>['iso','front','side','top'].includes(step.camera)),`${model.id}: supported camera`);
  }
});

test('plan accepts a model parameter object and rejects unknown IDs',()=>{
  assert.deepEqual(buildAssemblyPlan({model:'roaming-whale'}),buildAssemblyPlan('roaming-whale'));
  assert.throws(()=>buildAssemblyPlan('not-a-sculpture'),/未知造型/);
  assert.throws(()=>buildAssemblyPlan({}),/未知造型/);
});

test('plans cover the actual mesh for every model at detail levels 6 and 12',()=>{
  for(const model of SCULPTURE_MODELS)for(const detail of [6,12]){
    const mesh=buildSculpture({model:model.id,detail});
    const plan=buildAssemblyPlan(mesh);
    const actual=new Set(mesh.parts.map(part=>part.id));
    const covered=new Set(plan.steps.filter(step=>step.action==='fold').flatMap(step=>step.partIds));
    assert.deepEqual(covered,actual,`${model.id} detail ${detail}`);
  }
  const low=buildSculpture({model:'sea-urchin',detail:6});
  const high=buildSculpture({model:'sea-urchin',detail:12});
  assert.notEqual(low.parts.filter(part=>part.id.startsWith('urchin-spine-')).length,high.parts.filter(part=>part.id.startsWith('urchin-spine-')).length);
});

test('prefix groups include newly added tentacles, spines, and full-height bands',()=>{
  const cases=[
    ['moon-jelly','tentacle-99'],
    ['sea-urchin','urchin-spine-99'],
    ['spiral-leaf-lamp','spiral-band-99'],
  ];
  for(const [modelId,newId] of cases){
    const mesh=buildSculpture({model:modelId});
    const source=mesh.parts.find(part=>part.id.startsWith(newId.split(/\d/)[0]));
    assert.ok(source,`${modelId} template part`);
    const plan=buildAssemblyPlan({...mesh,parts:[...mesh.parts,{...source,id:newId}]});
    const covered=new Set(plan.steps.filter(step=>step.action==='fold').flatMap(step=>step.partIds));
    assert.ok(covered.has(newId),`${modelId} dynamic ID ${newId}`);
  }
  const lamp=buildAssemblyPlan(buildSculpture({model:'spiral-leaf-lamp'}));
  const bandGroups=lamp.steps.filter(step=>step.action==='fold'&&step.partIds.some(id=>id.startsWith('spiral-band-')));
  assert.deepEqual(bandGroups.map(step=>step.title.split('：').at(-1)),['第一组曲带','第二组曲带','第三组曲带']);
  assert.ok(bandGroups.every(step=>!/(上段|中段|下段)/.test(step.title+step.description)));
});

