import test from 'node:test';
import assert from 'node:assert/strict';
import {buildSculpture,SCULPTURE_MODELS} from '../src/sculptures.js';
import {createFoldRig,sampleFoldRig,foldEdgeLengths,groupFoldProgress} from '../src/fold-motion.js';

test('16种造型的每个组件都能沿共享边组成完整折叠树',()=>{
  for(const meta of SCULPTURE_MODELS){const model=buildSculpture({model:meta.id});for(const [i,part] of model.parts.entries()){
    const rig=createFoldRig(part,i);assert.equal(rig.order.length,part.faces.length,`${meta.id}/${part.id}`);assert.equal(rig.hingeCount,part.faces.length-1);
    const flat=sampleFoldRig(rig,0),folded=sampleFoldRig(rig,1);let maxY=0;
    for(let p=1;p<flat.positions.length;p+=3)maxY=Math.max(maxY,Math.abs(flat.positions[p]));assert.ok(maxY<.0002,`${meta.id}/${part.id} starts planar`);
    const expected=part.faces.flatMap(face=>face.flatMap(index=>part.vertices[index].map((v,k)=>v-rig.center[k])));
    for(let p=0;p<expected.length;p++)assert.ok(Math.abs(folded.positions[p]-expected[p])<.0002,`${meta.id}/${part.id} closes to actual mesh`);
  }}
});

test('中途折面保持三角形边长，共享树边没有拉伸或脱开',()=>{
  for(const id of ['moon-jelly','roaming-whale','origami-starburst','spiral-leaf-lamp']){
    const model=buildSculpture({model:id});for(const [i,part] of model.parts.entries()){
      const rig=createFoldRig(part,i);
      for(const progress of [.13,.46,.83]){const sample=sampleFoldRig(rig,progress);
        for(const face of foldEdgeLengths(part,sample.positions))for(const edge of face)assert.ok(Math.abs(edge.rest-edge.current)<.0003,`${id}/${part.id} rigid edge`);
        for(const node of rig.order.slice(1))for(const vertex of node.edge.vertices){const a=part.faces[node.face].indexOf(vertex),b=part.faces[node.parent].indexOf(vertex),start=node.face*9+a*3,parent=node.parent*9+b*3;
          for(let axis=0;axis<3;axis++)assert.ok(Math.abs(sample.positions[start+axis]-sample.positions[parent+axis])<.0003,`${id}/${part.id} hinge shared`);
        }
      }
    }
  }
});

test('分组逐折进度顺序一致，首尾可定位到真实边号',()=>{
  const model=buildSculpture({model:'roaming-whale'}),rigs=new Map(model.parts.map((part,i)=>[part.id,createFoldRig(part,i)])),ids=model.parts.map(p=>p.id);
  const start=groupFoldProgress(rigs,ids,0),end=groupFoldProgress(rigs,ids,1);assert.equal(start.completed,0);assert.equal(end.completed,end.total);
  for(const value of end.parts.values())assert.equal(value,1);
  const part=rigs.get(ids[0]),sample=sampleFoldRig(part,.4);assert.match(sample.edgeId,/^1-\d+$/);assert.ok(sample.hinge?.length===2);assert.throws(()=>sampleFoldRig(part,NaN),/有限数/);
});
