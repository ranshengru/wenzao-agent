import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULTS,generateDesign} from '../src/geometry.js';
import {normalizeTrialRecord,normalizeTrialRecords,serializeProject,readProject} from '../src/project.js';

function failedTrial(overrides={}){
  return {
    id:'trial-failure-1',
    date:'2026-10-25',
    paper:'普通卡纸 180g',
    printScale:100,
    cutResult:'broken',
    assemblyResult:'failed',
    notes:'桥位在手工裁切时断裂，样件未完成装配。',
    params:{...DEFAULTS,pattern:'cloud',bridgeWidth:1.8,rotation:7},
    repaired:true,
    ...overrides,
  };
}

test('真实失败试制记录随 version 1 工程往返并保留参数快照',()=>{
  const design=generateDesign(DEFAULTS);
  const record=normalizeTrialRecord(failedTrial());
  const saved=serializeProject(design,'失败样件记录',[record]);
  const imported=readProject(saved);
  assert.equal(imported.trialRecords.length,1);
  assert.deepEqual(imported.trialRecords[0],record);
  assert.equal(imported.trialRecords[0].cutResult,'broken');
  assert.equal(imported.trialRecords[0].assemblyResult,'failed');
  assert.deepEqual(imported.trialRecords[0].params,{...DEFAULTS,pattern:'cloud',bridgeWidth:1.8,rotation:7});
});

test('旧 version 1 工程没有试制记录字段时载入为空数组',()=>{
  const legacy={format:'wenzao-project',version:1,name:'旧工程',params:{...DEFAULTS},repaired:false,geometry:{ignored:'arbitrary'}};
  const imported=readProject(JSON.stringify(legacy));
  assert.deepEqual(imported.trialRecords,[]);
  assert.equal(imported.name,'旧工程');
});

test('拒绝无效日期、空纸材、没有实际结果和未知结果',()=>{
  assert.throws(()=>normalizeTrialRecord(failedTrial({date:'2026-02-30'})),/有效的 YYYY-MM-DD/);
  assert.throws(()=>normalizeTrialRecord(failedTrial({date:'2026-2-03'})),/有效的 YYYY-MM-DD/);
  assert.throws(()=>normalizeTrialRecord(failedTrial({paper:'   '})),/纸材名称不能为空/);
  assert.throws(()=>normalizeTrialRecord(failedTrial({cutResult:'not-started',assemblyResult:'not-started'})),/至少填写一项实际试制结果/);
  assert.throws(()=>normalizeTrialRecord(failedTrial({cutResult:'success'})),/裁切结果无效/);
  assert.throws(()=>normalizeTrialRecord(failedTrial({assemblyResult:'unknown'})),/装配结果无效/);
});

test('缺少 ID 时生成标识，且数组数量与输入类型受限',()=>{
  const {id,...withoutId}=failedTrial();
  const normalized=normalizeTrialRecord(withoutId);
  assert.match(normalized.id,/^trial-/);
  assert.throws(()=>normalizeTrialRecords(null),/必须是数组/);
  assert.throws(()=>normalizeTrialRecords(Array.from({length:41},()=>failedTrial())),/最多保存40条/);
});

test('已有试制结果拒绝未来日期，导出附带记录来源说明',()=>{
  assert.throws(()=>normalizeTrialRecord(failedTrial({date:'9999-01-01'})),/不能晚于今天/);
  const saved=JSON.parse(serializeProject(generateDesign(DEFAULTS),'记录来源',[failedTrial()]));
  assert.match(saved.notice,/用户填写，未经平台核验/);
  assert.match(saved.notice,/不代表修补成功/);
});
