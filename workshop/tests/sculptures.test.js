import test from 'node:test';
import assert from 'node:assert/strict';
import { SCULPTURE_DEFAULTS, SCULPTURE_MODELS, buildSculpture, normalizeSculpture } from '../src/sculptures.js';

const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);

test('catalog contains 17 distinct, described paper sculpture models',()=>{
  assert.equal(SCULPTURE_MODELS.length,17);
  assert.equal(new Set(SCULPTURE_MODELS.map(item=>item.id)).size,17);
  for(const item of SCULPTURE_MODELS){
    assert.ok(item.name&&item.en&&item.description&&item.method&&item.notes);
    assert.ok(['生灵','花与海','折与光','幻想建筑'].includes(item.family));
  }
  assert.equal(SCULPTURE_DEFAULTS.model,SCULPTURE_MODELS[0].id);
});

test('every model builds centered, finite, non-degenerate outward triangle meshes',()=>{
  for(const item of SCULPTURE_MODELS){
    const result=buildSculpture({model:item.id});
    assert.ok(result.parts.length>0,item.id);
    assert.ok(result.faceCount>0,item.id);
    assert.ok(Math.abs(Math.max(result.dimensions.width,result.dimensions.height,result.dimensions.depth)-SCULPTURE_DEFAULTS.size)<1e-7,item.id);
    const bounds=[[Infinity,Infinity,Infinity],[-Infinity,-Infinity,-Infinity]];
    let faceCount=0;
    for(const part of result.parts){
      assert.ok(['paper','accent'].includes(part.role),`${item.id}/${part.id} role`);
      assert.ok(part.vertices.length>=4&&part.faces.length>0,`${item.id}/${part.id} mesh`);
      for(const p of part.vertices){
        assert.equal(p.length,3);
        for(let i=0;i<3;i++){
          assert.ok(Number.isFinite(p[i]),`${item.id}/${part.id} finite coordinate`);
          bounds[0][i]=Math.min(bounds[0][i],p[i]);bounds[1][i]=Math.max(bounds[1][i],p[i]);
        }
      }
      let volume=0;
      for(const face of part.faces){
        assert.equal(face.length,3);
        assert.ok(face.every(index=>Number.isInteger(index)&&index>=0&&index<part.vertices.length),`${item.id}/${part.id} index`);
        const [a,b,c]=face.map(index=>part.vertices[index]);
        const area2=Math.hypot(...cross(sub(b,a),sub(c,a)));
        assert.ok(area2>1e-8,`${item.id}/${part.id} degenerate triangle`);
        volume+=dot(a,cross(b,c))/6;
      }
      assert.ok(volume>1e-8,`${item.id}/${part.id} outward winding`);
      faceCount+=part.faces.length;
    }
    assert.equal(faceCount,result.faceCount,item.id);
    for(let axis=0;axis<3;axis++)assert.ok(Math.abs((bounds[0][axis]+bounds[1][axis])/2)<1e-7,`${item.id} centered axis ${axis}`);
  }
});

test('parameter validation applies defaults and rejects unsupported values',()=>{
  assert.deepEqual(normalizeSculpture(),SCULPTURE_DEFAULTS);
  assert.deepEqual(normalizeSculpture({size:80,detail:6,twist:-35,fullness:.7,color:'moss'}),{
    ...SCULPTURE_DEFAULTS,size:80,detail:6,twist:-35,fullness:.7,color:'moss'
  });
  for(const input of [
    {model:'missing'},{size:79},{size:201},{detail:5},{detail:6.5},{twist:-36},{twist:36},
    {fullness:.69},{fullness:1.31},{color:'violet'},
  ])assert.throws(()=>normalizeSculpture(input),undefined,JSON.stringify(input));
});

test('detail and twist alter generated geometry while size preserves the overall bound',()=>{
  const base=buildSculpture({model:'spiral-nautilus',size:140,detail:6,twist:0});
  const detailed=buildSculpture({model:'spiral-nautilus',size:140,detail:12,twist:0});
  const twisted=buildSculpture({model:'spiral-nautilus',size:140,detail:6,twist:30});
  const fingerprint=result=>JSON.stringify(result.parts.map(part=>part.vertices));
  assert.notEqual(fingerprint(base),fingerprint(detailed));
  assert.notEqual(fingerprint(base),fingerprint(twisted));
  for(const size of [80,140,200]){
    const result=buildSculpture({model:'moon-jelly',size});
    assert.ok(Math.abs(Math.max(result.dimensions.width,result.dimensions.height,result.dimensions.depth)-size)<1e-7);
  }
});
