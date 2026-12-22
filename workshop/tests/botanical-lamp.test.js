import test from 'node:test';
import assert from 'node:assert/strict';
import clipping from 'polygon-clipping';
import {LAMP_FORMS,LAMP_PATTERNS,normalizeLamp,createLampDesign,lampPoint,lampPrintDocument,lampSheetSVG,lampLinerSheetSVG,lampGuideSheetSVG} from '../src/botanical-lamp.js';
const dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
const cases=[];for(const form of LAMP_FORMS)for(const pattern of LAMP_PATTERNS)for(const height of [140,200,220])for(const fullness of [.8,1,1.1])cases.push({form:form.id,pattern:pattern.id,height,fullness});

test('六棱纸灯全部图案保留整片连通纸面，图案不会进入接缝与内衬胶接边框',()=>{
  for(const params of cases){const d=createLampDesign(params);for(const panel of d.panels){assert.equal(panel.retained.length,1);for(const poly of panel.holes){assert.equal(poly.length,1);for(const [x,y] of poly[0]){assert.ok(x>=14-1e-7&&x<=d.flatWidth-14+1e-7);assert.ok(y>=14-1e-7&&y<=d.height-14+1e-7);for(const fold of d.folds)assert.ok(Math.abs(x-fold)>=d.creaseClearance-1e-7);}}}}
});

test('J1 和最后闭合的 J2 均配对，10 mm 胶舌的整段对应下一片接收区',()=>{
  for(const params of cases){const d=createLampDesign(params);for(const panel of d.panels){const next=(panel.index+1)%d.count;assert.equal(panel.right,d.panels[next].left);for(const y of [0,d.height*.5,d.height])for(const along of [0,2,5,10]){
    const a=lampPoint(d,panel.index,d.flatWidth/2+along,y),b=lampPoint(d,next,-d.flatWidth/2+along,y);assert.ok(dist(a,b)<1e-7);
  }}}
});

test('六棱预折过程中每个平面保持长度与正交性，依次绕 F1 和 F2 转动',()=>{
  const d=createLampDesign();for(const roll of [0,.25,.5,.75,1])for(const x of [-d.flatWidth/2+5,-20,0,30,d.flatWidth/2-5]){
    const p=lampPoint(d,0,x,40,roll),px=lampPoint(d,0,x+.001,40,roll),py=lampPoint(d,0,x,40.001,roll),u=px.map((v,i)=>v-p[i]),v=py.map((n,i)=>n-p[i]);assert.ok(Math.abs(dist(p,px)-.001)<1e-8);assert.ok(Math.abs(dist(p,py)-.001)<1e-8);assert.ok(Math.abs(u.reduce((s,n,i)=>s+n*v[i],0))<1e-10);
  }
  const f1=d.folds[0]-d.flatWidth/2,f2=d.folds[1]-d.flatWidth/2;
  const p=lampPoint(d,0,f2,40,.5),q=lampPoint(d,0,f2+10,40,.5);
  assert.ok(Math.abs(p[2]-q[2])<1e-8,'F1 完成时 F2 尚未折起');
  const a=lampPoint(d,0,f1,40,.5),b=lampPoint(d,0,f1-10,40,.5);
  assert.ok(Math.abs(a[2]-b[2])>8,'F1 已折起');
});

test('最终截面是六个等长直边，尺寸和开口以六边形计算',()=>{
  for(const fullness of [.8,1,1.1]){
    const d=createLampDesign({fullness}),vertices=[];
    assert.equal(d.sides,6);assert.equal(d.type,'botanical-hexagon');
    for(let panel=0;panel<2;panel++)for(let i=0;i<3;i++)vertices.push(lampPoint(d,panel,-d.flatWidth/2+i*d.faceWidth,0));
    for(let i=0;i<6;i++){
      const a=vertices[i],b=vertices[(i+1)%6],mid=lampPoint(d,Math.floor(i/3),-d.flatWidth/2+(i%3+.5)*d.faceWidth,0);
      assert.ok(Math.abs(dist(a,b)-d.faceWidth)<1e-7);
      assert.ok(Math.abs(Math.hypot(a[0],a[2])-d.radius)<1e-7);
      assert.ok(dist(mid,a.map((v,j)=>(v+b[j])/2))<1e-7,'每个面在最终形态中也是平面');
    }
    assert.ok(Math.abs(d.topOpening-d.width*Math.cos(Math.PI/6))<1e-7);
  }
});

test('外壳、完整胶舌和两张内衬模板都落在普通 A4 可打印区域',()=>{
  for(const params of cases){const d=createLampDesign(params);assert.equal(d.pages.length,2);assert.equal(d.linerPages.length,2);for(const page of d.pages)for(const p of page)for(const [x,y] of d.cutOutline){assert.ok(x+p.x>=12&&x+p.x<=198);assert.ok(y+p.y>=30&&y+p.y<=276);}for(const page of d.linerPages)for(const p of page)for(const [x,y] of p.points){assert.ok(x+p.x>=12&&x+p.x<=198);assert.ok(y+p.y>=30&&y+p.y<=276);}}
});

test('独立打印文件包含完整 A/B 外壳、配对 J 编号、内衬方向与最后闭合说明',()=>{
  const d=createLampDesign(),html=lampPrintDocument(d);assert.equal((html.match(/class="sheet"/g)||[]).length,5);for(const text of ['L-A','L-B','J1','J2','F1','F2','↑ 顶部','100 mm','100%'])assert.ok(html.includes(text),text);assert.match(lampSheetSVG(d,0),/J1 胶面/);assert.match(lampSheetSVG(d,1),/J2 胶面/);assert.match(html,/B 的 J2 胶舌粘到 A/);
  for(const fold of d.folds){assert.ok(lampSheetSVG(d,0).includes(`M${fold.toFixed(3).replace(/\.?0+$/,'')} 0V`));}
  assert.match(lampLinerSheetSVG(d),/同位预折/);assert.match(lampGuideSheetSVG(d),/不是底座/);assert.doesNotMatch(html,/只卷不折|不折成多边形|直径/);
});

test('花窗在全部可选尺寸与疏密中保留中心及连接，避开折线和胶接区',()=>{
  for(let height=140;height<=220;height+=5)for(let width=80;width<=110;width+=5)for(const pattern of LAMP_PATTERNS){
    const d=createLampDesign({form:'window',height,fullness:width/100,pattern:pattern.id});
    assert.ok(d.bridgeCount>0);
    for(const p of d.panels){
      assert.equal(p.retained.length,1);
      for(let face=0;face<3;face++){
        if(pattern.id==='sparse'&&face!==1)continue;
        const min=Math.max(14,face*d.faceWidth+4),max=Math.min(d.flatWidth-14,(face+1)*d.faceWidth-4),x=(min+max)/2;
        for(const y of pattern.id==='lush'?[height*.34,height*.66]:[height*.48]){
          const centre=[[[x-1,y-1],[x+1,y-1],[x+1,y+1],[x-1,y+1],[x-1,y-1]]];
          assert.deepEqual(clipping.difference([centre],p.retained),[],'连接后仍保留花窗中心纸面');
        }
      }
      for(const poly of p.holes){assert.equal(poly.length,1);for(const [x,y] of poly[0]){assert.ok(x>=14-1e-7&&x<=d.flatWidth-14+1e-7&&y>=14-1e-7&&y<=height-14+1e-7);for(const fold of d.folds)assert.ok(Math.abs(x-fold)>=4-1e-7);}}
    }
  }
});

test('试折打印只含两页无镂空外壳，仍保留当前尺寸、折线及两个接缝',()=>{
  const d=createLampDesign({form:'window',height:175,fullness:.85}),full=lampPrintDocument(d),trial=lampPrintDocument(d,{mode:'trial'});
  assert.equal((full.match(/class="sheet"/g)||[]).length,5);assert.equal((trial.match(/class="sheet"/g)||[]).length,2);
  for(const html of [full,trial])for(const text of ['月轮花窗','175 mm','85 mm','F1','F2','J1','J2','100 mm','100%'])assert.ok(html.includes(text),text);
  assert.match(full,/data-lamp-form="window"/);assert.match(trial,/data-print-mode="trial"/);
  assert.doesNotMatch(trial,/fill="#dfe3d5"/);assert.match(full,/fill="#dfe3d5"/);
  assert.match(trial,/不含镂空/);assert.match(full,/花窗中心保留/);assert.throws(()=>lampPrintDocument(d,{mode:'unknown'}),/打印范围/);
});

test('图案大小与换版在支持范围内保持连通，构图可重复恢复',()=>{
  const old=normalizeLamp({form:'bamboo',height:200,fullness:1,color:'ivory',pattern:'balanced'});
  assert.equal(old.motifScale,1);assert.equal(old.variation,0);
  for(const form of LAMP_FORMS){
    const base=createLampDesign({form:form.id}),changed=createLampDesign({form:form.id,variation:1});
    assert.notDeepEqual(changed.holesPath,base.holesPath,'换版必须实际改变图案');
    assert.deepEqual(createLampDesign(changed.params).holesPath,changed.holesPath,'相同设计参数必须恢复同一构图');
    for(const motifScale of [.8,1.15])for(const variation of [0,1,42])for(const pattern of LAMP_PATTERNS)for(const [height,fullness] of [[140,.8],[220,1.1]]){
      const d=createLampDesign({form:form.id,motifScale,variation,pattern:pattern.id,height,fullness});
      for(const p of d.panels){assert.equal(p.retained.length,1);for(const poly of p.holes)for(const [x,y] of poly[0]){assert.ok(x>=14-1e-7&&x<=d.flatWidth-14+1e-7&&y>=14-1e-7&&y<=height-14+1e-7);for(const fold of d.folds)assert.ok(Math.abs(x-fold)>=4-1e-7);}}
    }
  }
  assert.throws(()=>normalizeLamp({motifScale:2}),/图案大小/);assert.throws(()=>normalizeLamp({variation:1.5}),/构图版本/);
});
