import test from 'node:test';
import assert from 'node:assert/strict';
import {LAMP_FORMS,LAMP_PATTERNS,createLampDesign,lampPoint,lampTabPoints,lampSheetSVG,lampPrintDocument} from '../src/paper-lamp.js';

const sub=(a,b)=>a.map((x,i)=>x-b[i]);
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const distance=(a,b)=>Math.hypot(...sub(a,b));
function inTriangle(p,a,b,c){const u=sub(b,a),v=sub(c,a),w=sub(p,a),uu=dot(u,u),vv=dot(v,v),uv=dot(u,v),wu=dot(w,u),wv=dot(w,v),den=uu*vv-uv*uv,x=(vv*wu-uv*wv)/den,y=(uu*wv-uv*wu)/den;return x>=-1e-7&&y>=-1e-7&&x+y<=1+1e-7;}
function margin(point,polygon,i){const a=polygon[i],b=polygon[(i+1)%polygon.length],dx=b[0]-a[0],dy=b[1]-a[1];return (dx*(point[1]-a[1])-dy*(point[0]-a[0]))/Math.hypot(dx,dy);}
const cases=[];
for(const form of LAMP_FORMS)for(const pattern of LAMP_PATTERNS)for(const height of [140,175,200])for(const fullness of [.8,1,1.2])cases.push({form:form.id,pattern:pattern.id,height,fullness});

test('所有纸灯参数的接缝实际重合，每条 J 编号恰有一个胶舌侧和一个接收侧',()=>{
  for(const params of cases){const d=createLampDesign(params),uses=new Map();
    for(const panel of d.panels){for(const id of [panel.left,panel.right])uses.set(id,(uses.get(id)||0)+1);for(const seg of d.segments)for(const u of [0,.25,.5,.75,1]){
      const s=seg.a.s+(seg.b.s-seg.a.s)*u,w=seg.a.width+(seg.b.width-seg.a.width)*u;
      const a=lampPoint(d,panel.index,seg.index,[w/2,s]),b=lampPoint(d,(panel.index+1)%d.count,seg.index,[-w/2,s]);
      assert.ok(distance(a,b)<1e-7,JSON.stringify(params)+' '+panel.right);
    }}
    assert.equal(uses.size,d.count);assert.ok([...uses.values()].every(v=>v===2));assert.equal(d.seams.length,d.count);assert.ok(d.topOpening>0&&d.bottomOpening>40);
  }
});

test('胶舌折起后落在下一瓣实际纸面内，包含最后 H→A 的闭合缝',()=>{
  for(const params of cases){const d=createLampDesign(params);for(const panel of d.panels)for(const seg of d.segments){
    const next=(panel.index+1)%d.count,face=seg.polygon.map(p=>lampPoint(d,next,seg.index,p)),normal=cross(sub(face[1],face[0]),sub(face[2],face[0])),length=Math.hypot(...normal);
    for(const point of lampTabPoints(d,panel.index,seg.index,1,1)){
      assert.ok(Math.abs(dot(normal,sub(point,face[0]))/length)<1e-6,'tab must lie on receiver plane');
      assert.ok(inTriangle(point,face[0],face[1],face[2])||inTriangle(point,face[0],face[2],face[3]),JSON.stringify(params)+' '+panel.right+'.'+(seg.index+1));
    }
  }}
});

test('连续瓣片的压折演示保持各片纸面尺寸，胶舌根部没有被画成裁切线',()=>{
  const d=createLampDesign();
  for(const seg of d.segments)for(const fold of [0,.2,.5,.8,1])for(let i=0;i<4;i++)for(let j=0;j<i;j++){
    const expected=distance(seg.polygon[i],seg.polygon[j]),actual=distance(lampPoint(d,0,seg.index,seg.polygon[i],fold),lampPoint(d,0,seg.index,seg.polygon[j],fold));assert.ok(Math.abs(actual-expected)<1e-7);
  }
  for(const seg of d.segments)assert.ok(!d.cutOutline.some((p,i)=>distance(p,seg.tab[0])<1e-8&&distance(d.cutOutline[(i+1)%d.cutOutline.length],seg.tab[3])<1e-8),'tab root must stay attached');
  assert.match(lampSheetSVG(d),/J1\.1/);assert.match(lampSheetSVG(d),/J8\.1/);
});

test('透光孔避开 10 mm 接缝区，内衬有可裁切模板和覆盖孔洞的粘贴余量',()=>{
  for(const params of cases){const d=createLampDesign(params);assert.ok(d.liningPatches.length>0,JSON.stringify(params));
    for(const seg of d.segments)for(const hole of seg.holes)for(const p of hole)for(let i=0;i<4;i++)assert.ok(margin(p,seg.polygon,i)>=(i%2?10:3.5)-1e-7);
    for(const patch of d.liningPatches)for(const p of d.segments[patch.segment].holes.flat())for(let i=0;i<4;i++)assert.ok(margin(p,patch.points,i)>=1.9,'liner must extend beyond each aperture');
    assert.equal(d.linerPages.flat().length,d.liningPatches.length*d.count);
  }
});

test('A4 外壳及内衬全部落在页面内，打印文件包含每个瓣片及其对应内衬',()=>{
  for(const params of cases){const d=createLampDesign(params);assert.equal(d.pages.flat().length,d.count);
    for(const panel of d.pages.flat())for(const point of d.cutOutline){assert.ok(panel.x+point[0]>=10&&panel.x+point[0]<=200);assert.ok(panel.y+point[1]>=28&&panel.y+point[1]<=276);}
    for(const patch of d.linerPages.flat())for(const p of patch.points){assert.ok(patch.x+p[0]>=10&&patch.x+p[0]<=200);assert.ok(patch.y+p[1]>=28&&patch.y+p[1]<=273);}
  }
  const d=createLampDesign(),html=lampPrintDocument(d);assert.equal((html.match(/class="sheet"/g)||[]).length,d.pages.length+d.linerPages.length);assert.match(html,/L-A\./);assert.match(html,/L-H\./);assert.match(html,/H 右侧 J8/);assert.match(html,/关闭“适应页面”/);
});
