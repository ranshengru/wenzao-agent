import test from 'node:test';
import assert from 'node:assert/strict';
import clipping from 'polygon-clipping';
import {
  LAMP_BODIES, LAMP_BODY_DEFAULT, LAMP_FORMS, createLampDesign,
  lampPoint, lampPrintDocument,
} from '../src/botanical-lamp.js';

const close=(a,b,tol=1e-6)=>Math.abs(a-b)<=tol;
const points=multi=>multi.flat(2);
const pageBounds=(pageItem)=>{
  const all=points(pageItem.outline);
  return {minX:Math.min(...all.map(p=>p[0])),maxX:Math.max(...all.map(p=>p[0])),minY:Math.min(...all.map(p=>p[1])),maxY:Math.max(...all.map(p=>p[1]))};
};
const pointDistance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
const makeBody=(body,height=body.defaultHeight,width=body.defaultWidth,extra={})=>createLampDesign({shape:body.id,height,fullness:width/100,...extra});

test('造型目录包含 24 个唯一 ID，含六棱默认款',()=>{
  const ids=LAMP_BODIES.map(body=>body.id);
  assert.equal(ids.length,24);
  assert.equal(new Set(ids).size,24);
  assert.ok(ids.includes('hexagon'));
  assert.equal(LAMP_BODY_DEFAULT,'hexagon');
});

test('24 种造型默认尺寸及最小/最大尺寸均能生成连通纸片',()=>{
  const failures=[];
  for(const body of LAMP_BODIES){
    for(const [height,width,variant] of [
      [body.defaultHeight,body.defaultWidth,'default'],
      [body.minHeight,body.minWidth,'minimum'],
      [body.maxHeight,body.maxWidth,'maximum'],
    ]){
      let d;
      try{d=makeBody(body,height,width);}catch(error){failures.push(`${body.id}/${variant}: ${error.message}`);continue;}
      assert.equal(d.body.id,body.id,`${body.id} 生成的造型元数据`);
      for(const panel of d.panels){
        assert.equal(panel.retained.length,1,`${body.id}/${panel.id} 外壳保留纸面连通`);
        if(panel.cutOutline)assert.equal(panel.cutOutline.length,1,`${body.id}/${panel.id} 含胶舌的外轮廓连通`);
        if(panel.linerOutline)assert.equal(panel.linerOutline.length,1,`${body.id}/${panel.linerId} 内衬连通`);
      }
    }
  }
  assert.deepEqual(failures,[],`无法生成的规格：${failures.join('；')}`);
});

test('每个通用造型的外壳胶舌与内衬纸片均落在 A4 可打印区域',()=>{
  const failures=[];
  for(const body of LAMP_BODIES.filter(b=>b.id!=='hexagon')){
    for(const [height,width,variant] of [
      [body.defaultHeight,body.defaultWidth,'default'],
      [body.minHeight,body.minWidth,'minimum'],
      [body.maxHeight,body.maxWidth,'maximum'],
    ]){
      let d;
      try{d=makeBody(body,height,width);}catch(error){failures.push(`${body.id}/${variant}: ${error.message}`);continue;}
      for(const pages of [d.pages,d.linerPages])for(const page of pages)for(const item of page){
        const b=pageBounds(item);
        assert.ok(b.minX+item.x>=12-1e-6,`${body.id}/${item.id} x最小 ${b.minX+item.x}`);
        assert.ok(b.maxX+item.x<=198+1e-6,`${body.id}/${item.id} x最大 ${b.maxX+item.x}`);
        assert.ok(b.minY+item.y>=30-1e-6,`${body.id}/${item.id} y最小 ${b.minY+item.y}`);
        assert.ok(b.maxY+item.y<=276+1e-6,`${body.id}/${item.id} y最大 ${b.maxY+item.y}`);
      }
    }
  }
  assert.deepEqual(failures,[],`A4展开失败：${failures.join('；')}`);
});

test('每个 profile ring 的相邻片边界在三维闭合后吻合',()=>{
  for(const body of LAMP_BODIES.filter(b=>b.id!=='hexagon')){
    const d=makeBody(body);
    for(let i=0;i<d.panels.length;i++){
      const a=d.panels[i],b=d.panels[(i+1)%d.panels.length];
      assert.equal(a.right,b.left,`${body.id}: ${a.id} 与 ${b.id} 的接缝编号`);
      assert.equal(a.rows.length,b.rows.length,`${body.id}: 相邻片profile行数`);
      for(let row=0;row<a.rows.length;row++){
        const ar=a.rows[row],br=b.rows[row];
        const rightX=ar.right-a.minX-a.flatWidth/2;
        const leftX=br.left-b.minX-b.flatWidth/2;
        const p=lampPoint(d,i,rightX,ar.flatY,1),q=lampPoint(d,(i+1)%d.panels.length,leftX,br.flatY,1);
        assert.ok(pointDistance(p,q)<1e-5,`${body.id} ${a.id}/${b.id} profile row ${row}: ${pointDistance(p,q)} mm`);
      }
    }
  }
});

test('每个 profile band 在 roll 0、0.5、1 时保持面内尺寸',()=>{
  for(const body of LAMP_BODIES.filter(b=>b.id!=='hexagon')){
    const d=makeBody(body);
    for(let i=0;i<d.panels.length;i++){
      const p=d.panels[i];
      for(let band=0;band<p.rows.length-1;band++){
        const row0=p.rows[band],row1=p.rows[band+1];
        const y=row0.flatY+(row1.flatY-row0.flatY)*.43;
        const x0=-p.flatWidth*.24,x1=p.flatWidth*.24,expected=x1-x0;
        for(const roll of [0,.5,1]){
          const a=lampPoint(d,i,x0,y,roll),b=lampPoint(d,i,x1,y,roll);
          assert.ok(close(pointDistance(a,b),expected,1e-5),`${body.id}/${p.id}/band${band} roll${roll}: ${pointDistance(a,b)} vs ${expected}`);
        }
        const x=-p.flatWidth*.1,y0=row0.flatY+(row1.flatY-row0.flatY)*.15,y1=row0.flatY+(row1.flatY-row0.flatY)*.85;
        for(const roll of [0,.5,1]){
          const a=lampPoint(d,i,x,y0,roll),b=lampPoint(d,i,x,y1,roll);
          assert.ok(close(pointDistance(a,b),y1-y0,1e-5),`${body.id}/${p.id}/band${band} 纵向 roll${roll}: ${pointDistance(a,b)} vs ${y1-y0}`);
        }
      }
    }
  }
});

test('通用造型完整/试折打印页数匹配 metadata，试折不输出图案镂空',()=>{
  for(const body of LAMP_BODIES.filter(b=>b.id!=='hexagon')){
    const d=makeBody(body,body.defaultHeight,body.defaultWidth,{form:LAMP_FORMS[3].id});
    const full=lampPrintDocument(d),trial=lampPrintDocument(d,{mode:'trial'});
    assert.equal((full.match(/class="sheet"/g)||[]).length,d.printPageCount,`${body.id} 完整页数`);
    assert.equal((trial.match(/class="sheet"/g)||[]).length,d.pages.length,`${body.id} 试折页数`);
    assert.doesNotMatch(trial,/fill="#dfe3d5"/,`${body.id} 试折不得包含图案镂空`);
    assert.match(full,new RegExp(d.body.name));
  }
  const hex=createLampDesign();
  assert.equal((lampPrintDocument(hex).match(/class="sheet"/g)||[]).length,5);
  assert.equal((lampPrintDocument(hex,{mode:'trial'}).match(/class="sheet"/g)||[]).length,2);
});

test('24 款由实际三维顶点生成不同的轮廓，花瓣和冠齿切边不会切断保留纸面',()=>{
  const outlines=new Set();
  for(const body of LAMP_BODIES){
    const d=makeBody(body),vertices=[];
    if(d.type==='faceted-lamp')for(const p of d.panels)for(const r of p.rows)vertices.push(lampPoint(d,p.index,r.left-p.minX-p.flatWidth/2,r.flatY));
    else for(let i=0;i<6;i++)vertices.push(lampPoint(d,Math.floor(i/3),-d.flatWidth/2+(i%3)*d.faceWidth,0),lampPoint(d,Math.floor(i/3),-d.flatWidth/2+(i%3)*d.faceWidth,d.height));
    outlines.add(JSON.stringify(vertices.map(v=>v.map(x=>+(x/d.radius).toFixed(4))).sort((a,b)=>a[1]-b[1]||a[0]-b[0]||a[2]-b[2])));
  }
  assert.equal(outlines.size,24);
  const body=LAMP_BODIES.find(b=>b.id==='star-bell');
  for(const form of LAMP_FORMS){const d=makeBody(body,body.maxHeight,body.maxWidth,{form:form.id,pattern:'sparse',motifScale:1.15,variation:42});for(const p of d.panels)assert.equal(p.retained.length,1);}
});

test('水母四个吊孔沿周向均匀分布，内衬不会挡住外壳穿线孔',()=>{
  const body=LAMP_BODIES.find(b=>b.id==='jellyfish'),d=makeBody(body),holes=d.panels.filter(p=>p.hangingHoles.length);
  assert.deepEqual(holes.map(p=>p.index),[0,4,8,12]);
  for(const p of holes)assert.deepEqual(clipping.intersection(p.linerOutline,p.hangingHoles),[]);
});
