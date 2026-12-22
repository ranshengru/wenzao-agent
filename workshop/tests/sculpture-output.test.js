import test from 'node:test';
import assert from 'node:assert/strict';
import {SCULPTURE_MODELS,buildSculpture} from '../src/sculptures.js';
import {flattenSculpture,sculptureSheetSVG,sculpturePrintDocument,sculptureOBJ} from '../src/sculpture-output.js';
import {serializeProject,readProject} from '../src/project.js';
import {generateDesign} from '../src/geometry.js';

test('逐面展开保留实际三维边长，相接边配对且只生成一次粘贴片',()=>{
  for(const meta of SCULPTURE_MODELS){
    const model=buildSculpture({model:meta.id}),net=flattenSculpture(model),pieces=net.pages.flat(),edges=new Map();
    assert.equal(pieces.length,model.faceCount,meta.id);
    const byPart=new Map();for(const piece of pieces){if(!byPart.has(piece.partIndex))byPart.set(piece.partIndex,[]);byPart.get(piece.partIndex).push(piece);}
    for(const piece of pieces){const faceIndex=Number(piece.id.split('.')[1])-1,part=model.parts[piece.partIndex],face=part.faces[faceIndex];
      for(let e=0;e<3;e++){const a=part.vertices[face[e]],b=part.vertices[face[(e+1)%3]],expected=Math.hypot(...a.map((v,i)=>v-b[i]));const pa=piece.points[e],pb=piece.points[(e+1)%3];assert.ok(Math.abs(Math.hypot(pa[0]-pb[0],pa[1]-pb[1])-expected)<1e-6,`${meta.id}/${piece.id}`);const edge=piece.edges[e];if(!edges.has(edge.id))edges.set(edge.id,[]);edges.get(edge.id).push(edge);}
      assert.ok(piece.x>=10&&piece.y>=35);assert.ok(piece.x+(piece.rotate?piece.height:piece.width)+4<=200+1e-6);assert.ok(piece.y+(piece.rotate?piece.width:piece.height)+4<=272+1e-6);
    }
    for(const [id,uses] of edges){assert.equal(uses.length,2,`${meta.id}/${id} edge must join two faces`);assert.equal(uses.filter(e=>e.tab).length,1,`${meta.id}/${id} one tab`);}
  }
});

test('打印文档包含全部毫米页面，OBJ 索引保持在有效顶点范围内',()=>{
  const model=buildSculpture({model:'roaming-whale'}),net=flattenSculpture(model),html=sculpturePrintDocument(model,'远游鲸');
  assert.equal((html.match(/width="210mm"/g)||[]).length,net.pages.length);
  assert.match(sculptureSheetSVG(model,net),/100 mm/);
  const linked=sculpturePrintDocument(model,'远游鲸',{tutorialURL:'http://123.206.210.91/workshop/#fold/roaming-whale'});assert.match(linked,/#fold\/roaming-whale/);
  const lines=sculptureOBJ(model).split('\n'),vertices=lines.filter(l=>l.startsWith('v ')),faces=lines.filter(l=>l.startsWith('f '));
  assert.equal(faces.length,model.faceCount);
  for(const face of faces)for(const index of face.slice(2).split(' ').map(Number))assert.ok(index>0&&index<=vertices.length);
});

test('造型参数随旧格式工程往返，导入忽略任意网格数据',()=>{
  const params={model:'ringed-planet',size:165,detail:9,twist:21,fullness:1.15,color:'blush'};
  const payload=JSON.parse(serializeProject(generateDesign(),'造型工程',[],params));payload.sculpture.parts='untrusted';
  const restored=readProject(JSON.stringify(payload));assert.deepEqual(restored.sculpture,params);
  delete payload.sculpture;assert.equal(readProject(JSON.stringify(payload)).sculpture,null);
});
