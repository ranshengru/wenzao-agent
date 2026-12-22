import clipping from 'polygon-clipping';
import {LAMP_BODIES,LAMP_BODY_DEFAULT} from './lamp-form-catalog.js';
import {createShapedLampDesign,shapedLampPoint,shapedSheetSVG,shapedGuideSVG,lampBodyThumbnail} from './lamp-shapes.js';
export {LAMP_BODIES,LAMP_BODY_DEFAULT,lampBodyThumbnail};

export const LAMP_FORMS=[
  {id:'bamboo',name:'月下竹影',en:'MOONLIT BAMBOO',description:'疏竹与一弯月，留一室安静的光。'},
  {id:'meadow',name:'风吹麦浪',en:'MEADOW LIGHT',description:'细长的麦穗，在纸与光之间舒展。'},
  {id:'fern',name:'林间蕨影',en:'FERN SHADOW',description:'把林间细密的叶序，留在温暖的纸上。'},
  {id:'window',name:'月轮花窗',en:'MOON WINDOW',description:'圆环与四瓣花，留住中心相连的纸面。'},
  {id:'cloud',name:'流云小窗',en:'CLOUD WINDOWS',description:'把几朵圆润的云，留在纸与光之间。'},
  {id:'mountain',name:'山月之间',en:'MOUNTAIN MOON',description:'起伏的山形与小月亮，围成安静的风景。'},
];
export const LAMP_PATTERNS=[{id:'sparse',name:'疏朗'},{id:'balanced',name:'自然'},{id:'lush',name:'繁茂'}];
export const LAMP_COLORS=[{id:'ivory',name:'月白',hex:'#e8ddc6'},{id:'blush',name:'浅杏',hex:'#d0ac91'},{id:'sage',name:'雾青',hex:'#aebaa4'}];
export const LAMP_DEFAULTS={shape:LAMP_BODY_DEFAULT,form:'bamboo',pattern:'balanced',height:200,fullness:1,color:'ivory',motifScale:1,variation:0};
export function normalizeLamp(input={}){
  const p={...LAMP_DEFAULTS,...input};
  const body=LAMP_BODIES.find(b=>b.id===p.shape);if(!body)throw new Error('未知纸灯造型');
  if(!LAMP_FORMS.some(v=>v.id===p.form)||!LAMP_PATTERNS.some(v=>v.id===p.pattern)||!LAMP_COLORS.some(v=>v.id===p.color))throw new Error('未知植物纸灯样式');
  p.height=Number(p.height);p.fullness=Number(p.fullness);p.motifScale=Number(p.motifScale);p.variation=Number(p.variation);
  if(!Number.isFinite(p.height)||p.height<body.minHeight||p.height>body.maxHeight||!Number.isFinite(p.fullness)||p.fullness<body.minWidth/100-1e-8||p.fullness>body.maxWidth/100+1e-8)throw new Error('尺寸超出当前造型的 A4 范围');
  if(!Number.isFinite(p.motifScale)||p.motifScale<.8||p.motifScale>1.15||!Number.isInteger(p.variation)||p.variation<0||p.variation>999)throw new Error('图案大小或构图版本超出范围');
  return Object.fromEntries(Object.keys(LAMP_DEFAULTS).map(k=>[k,p[k]]));
}
const rnd=n=>Number(n.toFixed(3));
const path=points=>points.map((p,i)=>(i?'L':'M')+p.map(rnd).join(' ')).join(' ')+'Z';
const multiPath=polygons=>polygons.map(poly=>poly.map(path).join(' ')).join(' ');
const close=poly=>[...poly,[...poly[0]]];
function circle(cx,cy,r,n=48){return Array.from({length:n},(_,i)=>[cx+r*Math.cos(i/n*Math.PI*2),cy+r*Math.sin(i/n*Math.PI*2)]);}
function leaf(root,tip,width){
  const dx=tip[0]-root[0],dy=tip[1]-root[1],len=Math.hypot(dx,dy),nx=-dy/len,ny=dx/len,a=[],b=[];
  for(let i=0;i<=16;i++){const t=i/16,w=Math.sin(Math.PI*t)*width/2,cx=root[0]+dx*t,cy=root[1]+dy*t;a.push([cx+nx*w,cy+ny*w]);b.push([cx-nx*w,cy-ny*w]);}
  return [...a,...b.toReversed().slice(1,-1)];
}
function stroke(points,width){
  const sections=[];
  for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i],dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy),nx=-dy/len*width/2,ny=dx/len*width/2;sections.push([close([[a[0]+nx,a[1]+ny],[b[0]+nx,b[1]+ny],[b[0]-nx,b[1]-ny],[a[0]-nx,a[1]-ny]])]);}
  for(const p of points)sections.push([close(circle(...p,width/2,12))]);
  return sections;
}
function makeWindowArt(width,height,params){
  const faceWidth=width/3,density={sparse:0,balanced:1,lush:2}[params.pattern],objects=[],bridges=[],frames=[];
  for(let face=0;face<3;face++){
    const min=Math.max(14,face*faceWidth+4),max=Math.min(width-14,(face+1)*faceWidth-4);
    frames.push([close([[min,14],[max,14],[max,height-14],[min,height-14]])]);
    if(density===0&&face!==1)continue;
    const cx=(min+max)/2,r=Math.min(16,(max-min)*.4)*params.motifScale,shift=Math.sin(params.variation*.73+face*.8)*height*.035*(params.variation?1:0),centers=(density===2?[height*.34,height*.66]:[height*.48]).map(y=>y+shift);
    for(const cy of centers){
      const outer=circle(cx,cy,r*.66),inner=circle(cx,cy,r*.43);
      objects.push([close(outer),close(inner).reverse()]);
      for(let i=0;i<4;i++){
        const angle=Math.PI/4+i*Math.PI/2,dx=Math.cos(angle),dy=Math.sin(angle);
        objects.push([close(leaf([cx+dx*r*.48,cy+dy*r*.48],[cx+dx*r,cy+dy*r],r*.44))]);
      }
      // Two short retained bridges cross the ring inside this face's safe area.
      // They reconnect its centre without entering a crease or a glue margin.
      const half=1.3;
      for(const sign of [-1,1]){
        const y0=cy+sign*(r*.43-1),y1=cy+sign*(r*.66+1);
        bridges.push([close([[cx-half,Math.min(y0,y1)],[cx+half,Math.min(y0,y1)],[cx+half,Math.max(y0,y1)],[cx-half,Math.max(y0,y1)]])]);
      }
    }
  }
  const outer=[close([[0,0],[width,0],[width,height],[0,height]])],raw=clipping.intersection(clipping.union(...objects),frames);
  const before=clipping.difference(outer,raw),safeBridges=clipping.intersection(clipping.union(...bridges),frames);
  const holes=clipping.difference(raw,safeBridges),retained=clipping.difference(outer,holes);
  if(before.length<=retained.length||retained.length!==1||holes.some(poly=>poly.length>1))throw new Error('花窗连接未通过检查，请换一种疏密或尺寸。');
  return {holes,retained,bridgeCount:bridges.length};
}
function makeLandscapeArt(width,height,params){
  const faceWidth=width/3,density={sparse:0,balanced:1,lush:2}[params.pattern],objects=[],frames=[];
  for(let face=0;face<3;face++){
    const min=Math.max(14,face*faceWidth+4),max=Math.min(width-14,(face+1)*faceWidth-4);
    frames.push([close([[min,14],[max,14],[max,height-14],[min,height-14]])]);
    if(density===0&&face!==1)continue;
    const cx=(min+max)/2,r=Math.min(17,(max-min)*.4)*params.motifScale,shift=params.variation?Math.sin(params.variation*.73+face)*height*.035:0;
    for(const centre of density===2?[height*.34,height*.67]:[height*.5]){
      const cy=centre+shift;
      if(params.form==='cloud'){
        for(const [dx,dy,size] of [[-.42,.1,.4],[0,-.24,.55],[.4,.1,.43],[0,.14,.45]])objects.push([close(circle(cx+dx*r,cy+dy*r,size*r))]);
      }else{
        objects.push([close([[cx-r,cy+r*.6],[cx-r*.15,cy-r*.7],[cx+r*.18,cy-r*.1],[cx+r*.5,cy-r*.5],[cx+r,cy+r*.6]])]);
        objects.push([close(circle(cx+r*.35,cy-r*1.02,r*.18))]);
      }
    }
  }
  const holes=clipping.intersection(clipping.union(...objects),frames),outer=[close([[0,0],[width,0],[width,height],[0,height]])],retained=clipping.difference(outer,holes);
  if(retained.length!==1||holes.some(poly=>poly.length>1))throw new Error('图案未通过连通检查，请调整图案大小。');
  return {holes,retained,bridgeCount:0};
}
function makeArt(width,height,params,index){
  if(params.form==='window')return makeWindowArt(width,height,params);
  if(['cloud','mountain'].includes(params.form))return makeLandscapeArt(width,height,params);
  const objects=[],density={sparse:0,balanced:1,lush:2}[params.pattern],faceWidth=width/3;
  // Each botanical composition belongs to a flat face. Continuous blank bands
  // beside both creases remain available for scoring and folding by hand.
  for(let face=0;face<3;face++){
    if(density===0&&face===1)continue;
    const min=Math.max(14,face*faceWidth+4),max=Math.min(width-14,(face+1)*faceWidth-4);
    const count=params.form==='meadow'&&density>0?2:1,cell=(max-min)/count;
    for(let i=0;i<count;i++){
    const phase=params.variation*.73,x=min+cell*(i+.5),bottom=height-17,baseTop=height*(.37+.12*Math.sin((face+i)*2.1+index*1.7+phase)),top=bottom-(bottom-baseTop)*params.motifScale,bend=((face+i)%2?1:-1)*Math.min(2.5,cell*.09)*(1+.12*Math.sin(phase));
    const stem=Array.from({length:13},(_,j)=>{const t=j/12;return [x+bend*t*t,bottom+(top-bottom)*t];});objects.push(...stroke(stem,params.form==='bamboo'?2:1.5));
    const nodes=params.form==='fern'?6+density:params.form==='meadow'?4+density:3+density;
    for(let j=0;j<nodes;j++){
      const t=params.form==='meadow'?.72+j*.045:.23+j*(.69/(nodes-1)),root=[x+bend*t*t,bottom+(top-bottom)*t];
      const sides=params.form==='bamboo'?[j%2?1:-1]:[-1,1];
      for(const sign of sides){
        const length=(params.form==='meadow'?Math.min(9,cell*.38):Math.min(21,cell*.60)*(params.form==='fern'?(.96-j*.075):(.85+(j%2)*.14)))*params.motifScale;
        const rise=params.form==='meadow'?length*.95:params.form==='fern'?length*.44:length*.60;
        objects.push([close(leaf(root,[root[0]+sign*length*.80,root[1]-rise],params.form==='meadow'?3.3:params.form==='fern'?3.1:5.5))]);
      }
    }
    }
  }
  if(params.form==='bamboo'){
    const cx=width/2+Math.sin(params.variation*.73)*2,cy=height*.17,r=11*params.motifScale;
    const moon=clipping.difference([close(circle(cx,cy,r))],[close(circle(cx+4.6,cy-2.3,9.8))]);objects.push(...moon);
  }
  const frame=Array.from({length:3},(_,i)=>[close([[Math.max(14,i*faceWidth+4),14],[Math.min(width-14,(i+1)*faceWidth-4),14],[Math.min(width-14,(i+1)*faceWidth-4),height-14],[Math.max(14,i*faceWidth+4),height-14]])]);
  const union=clipping.union(...objects),cropped=clipping.intersection(union,frame);
  // Cut away enclosed scraps within the plant silhouette; no isolated paper islands remain.
  const holes=clipping.union(...cropped.map(poly=>[poly[0]]));
  const outer=[close([[0,0],[width,0],[width,height],[0,height]])];
  const retained=clipping.difference(outer,holes);
  if(retained.length!==1||holes.some(poly=>poly.length>1))throw new Error('图案产生孤立纸片，请降低疏密后复查');
  return {holes,retained,bridgeCount:0};
}
// Narrow trapezoid faces need motifs drawn for their actual space. Keep the
// leaf cuts separate from the stem so shrinking a panel cannot strand a scrap.
function makeFaceArt(w,h,p,index){
  const parts=[],poly=points=>[close(points)],density={sparse:0,balanced:1,lush:2}[p.pattern],phase=p.variation*.73+index*.45;
  const cx=w*(.5+(p.variation?Math.sin(phase)*.025:0)),ys=density===2?[h*.30,h*.70]:[h*.5],size=Math.min(p.motifScale,1.15);
  if(p.form==='window'){
    for(const cy of ys){const r=Math.min(w*.28,h/(density===2?7:4))*size,inner=Math.max(r*.48,r-.9),gap=Math.min(.55,.6/r);
      for(const offset of [0,Math.PI]){const a=-Math.PI/2+gap+offset,b=Math.PI/2-gap+offset,outer=Array.from({length:25},(_,i)=>[cx+r*Math.cos(a+(b-a)*i/24),cy+r*Math.sin(a+(b-a)*i/24)]),inside=Array.from({length:25},(_,i)=>[cx+inner*Math.cos(b-(b-a)*i/24),cy+inner*Math.sin(b-(b-a)*i/24)]);parts.push(poly([...outer,...inside]));}
      for(let i=0;i<4;i++){const a=Math.PI/4+i*Math.PI/2;parts.push(poly(leaf([cx+Math.cos(a)*r*1.2,cy+Math.sin(a)*r*1.2],[cx+Math.cos(a)*r*1.65,cy+Math.sin(a)*r*1.65],Math.max(.65,r*.3))));}
    }
  }else if(p.form==='cloud'||p.form==='mountain'){
    for(const cy of ys){const r=Math.min(w*.36,h/(density===2?6:3.5))*size;
      if(p.form==='cloud'){const shapes=[[-.42,.1,.4],[0,-.24,.55],[.4,.1,.43],[0,.14,.45]].map(([dx,dy,s])=>poly(circle(cx+dx*r,cy+dy*r,s*r,28)));parts.push(...clipping.union(...shapes).map(q=>[q[0]]));}
      else{parts.push(poly([[cx-r,cy+r*.5],[cx-r*.15,cy-r*.7],[cx+r*.18,cy-r*.1],[cx+r*.5,cy-r*.5],[cx+r,cy+r*.5]]));parts.push(poly(circle(cx+r*.35,cy-r*1.15,Math.max(.5,r*.17),20)));}
    }
  }else{
    const top=h*(.25+(p.variation?Math.sin(phase)*.035:0)),bottom=h*.9,stemHalf=.35,levels=p.form==='fern'?5+density:p.form==='meadow'?4+density:3+density;
    parts.push(poly([[cx-stemHalf,top],[cx+stemHalf,top],[cx+stemHalf,bottom],[cx-stemHalf,bottom]]));
    for(let j=0;j<levels;j++){
      const y=bottom-(bottom-top)*(.13+j*.72/(levels-1)),signs=p.form==='bamboo'?[j%2?1:-1]:[-1,1],reach=Math.min(w*.35,h*.15)*size;
      for(const sign of signs){const root=[cx+sign*1.25,y],tip=[cx+sign*(1.25+reach),y-Math.min(reach*.65,(bottom-top)/levels*.65)];parts.push(poly(leaf(root,tip,Math.max(.65,Math.min(w*.13,(bottom-top)/levels*.28)))));}
    }
    if(p.form==='bamboo'){const r=Math.min(w*.17,h*.09),cy=h*.12;parts.push(...clipping.difference(poly(circle(cx,cy,r,28)),poly(circle(cx+r*.45,cy-r*.23,r*.88,28))));}
  }
  return {holes:parts.length?clipping.union(...parts):[],bridgeCount:p.form==='window'?ys.length*2:0};
}
export function createLampDesign(input={}){
  const params=normalizeLamp(input),body=LAMP_BODIES.find(b=>b.id===params.shape),form=LAMP_FORMS.find(v=>v.id===params.form);
  if(body.id!=='hexagon')return createShapedLampDesign({...params,_form:form,_color:LAMP_COLORS.find(v=>v.id===params.color)},body,makeFaceArt);
  const radius=params.fullness*50,sides=6,faceWidth=2*radius*Math.sin(Math.PI/sides),apothem=radius*Math.cos(Math.PI/sides),width=faceWidth*3,height=params.height;
  const folds=[faceWidth,faceWidth*2];
  const panels=Array.from({length:2},(_,index)=>({id:index?'B':'A',linerId:index?'L-B':'L-A',index,left:index?'J1':'J2',right:index?'J2':'J1',next:index?'A':'B',flatWidth:width,flatHeight:height,...makeArt(width,height,params,index)}));
  const cutOutline=[[-width/2,0],[width/2,0],[width/2+10,2],[width/2+10,height-2],[width/2,height],[-width/2,height]];
  const pages=panels.map(p=>[{...p,x:14+width/2,y:45}]);
  const linerPages=panels.map(p=>[{id:'L-'+p.id,panel:p.id,points:[[12,12],[width-12,12],[width-12,height-12],[12,height-12]],x:18,y:34}]);
  return {type:'botanical-hexagon',structure:'hexagon',body,params,form,radius,sides,faceWidth,apothem,folds,creaseClearance:4,count:2,height,width:radius*2,widthLabel:'对角宽',acrossFlats:apothem*2,flatWidth:width,flatHeight:height,cutOutline,panels,pages,linerPages,guidePages:1,printPageCount:pages.length+linerPages.length+1,bridgeCount:panels.reduce((n,p)=>n+p.bridgeCount,0),topOpening:apothem*2,bottomOpening:apothem*2,color:LAMP_COLORS.find(v=>v.id===params.color),segments:[{index:0,holes:panels[0].holes,tab:[] }],seams:panels.map(p=>({id:p.right,from:p.id,to:p.next,tabCount:1})),profile:[{y:0,s:0,r:radius,width},{y:height,s:height,r:radius,width}],holesPath:panels.map(p=>multiPath(p.holes))};
}
export function lampPoint(design,panelIndex,x,y,roll=1,inside=0){
  if(design.type==='faceted-lamp')return shapedLampPoint(design,panelIndex,x,y,roll,inside);
  const theta=panelIndex*Math.PI,sign=x<0?-1:1;
  let remaining=Math.abs(x),face=0,tangent=0,normal=design.apothem-inside;
  // Rigid faces rotate around vertical creases. The next face after the right
  // edge is the glue tab, so it follows the receiving face at final closure.
  while(remaining>1e-9){
    const length=Math.min(remaining,face===0?design.faceWidth/2:design.faceWidth);
    const first=Math.min(1,roll*2),second=Math.max(0,roll*2-1);
    const angle=face===0?0:sign*Math.PI/3*((sign<0?first:second)+(face-1)*roll);
    tangent+=sign*length*Math.cos(angle);normal-=sign*length*Math.sin(angle);remaining-=length;face++;
  }
  return [Math.sin(theta)*normal+Math.cos(theta)*tangent,design.height/2-y,Math.cos(theta)*normal-Math.sin(theta)*tangent];
}
export function lampPanelSVG(d,p,{cutouts=true}={}){
  const w=d.flatWidth,h=d.height;
  const folds=d.folds.map((x,i)=>`<path d="M${rnd(x)} 0V${h}" fill="none" stroke="#ae793b" stroke-dasharray="1.8 1" stroke-width=".25"/><text x="${rnd(x)}" y="6" text-anchor="middle" font-size="2.3" fill="#946331">F${i+1}</text>`).join('');
  return `<g transform="translate(${rnd(p.x-w/2)} ${p.y})" font-family="sans-serif" fill="#425842"><path d="${path(d.cutOutline.map(v=>[v[0]+w/2,v[1]]))}" fill="white" stroke="#324b3a" stroke-width=".25"/><path d="M${rnd(w)} 2h8v${h-4}h-8Z" fill="#ece8dc"/><path d="M${rnd(w)} 0V${h}" fill="none" stroke="#ae793b" stroke-dasharray="1.8 1" stroke-width=".25"/>${folds}${cutouts?`<path d="${multiPath(p.holes)}" fill="#dfe3d5" stroke="#324b3a" stroke-width=".17" fill-rule="evenodd"/>`:''}<text x="${rnd(w/2)}" y="-10" text-anchor="middle" font-size="4">${cutouts?'外壳':'试折外壳'} ${p.id} · 六棱${d.form.name}</text><text x="${rnd(w/2)}" y="-4" text-anchor="middle" font-size="2.4">左接 ${p.left}｜右胶舌 ${p.right} → ${p.next} 左侧｜内衬 L-${p.id}</text><text x="${rnd(w+4)}" y="${rnd(h/2)}" text-anchor="middle" font-size="2.5" transform="rotate(90 ${rnd(w+4)} ${rnd(h/2)})">${p.right} 胶面 · 保留不剪</text><path d="M5 3v${h-6}M5 3h3M5 ${h-3}h3" fill="none" stroke="#aab39b" stroke-dasharray="1 1.4" stroke-width=".18"/><text x="9" y="${rnd(h/2)}" font-size="2.1" text-anchor="middle" transform="rotate(-90 9 ${rnd(h/2)})">${p.left} 接收区 · 胶舌粘在背面</text></g>`;
}
function sheetFrame(d,title,page,content,total=2,legend='实线裁切｜淡绿图案去除｜灰色胶舌保留｜橙虚线只压折、不剪断'){
  const generic=d.type==='faceted-lamp',name=generic?`${d.body.name} · ${d.form.name}`:`六棱${d.form.name}`;
  const dimensions=generic?`高 ${d.height} mm × ${d.widthLabel||'宽度'} ${rnd(d.width)} mm · ${d.sides} 面`:`高 ${d.height} mm × 对角宽 ${rnd(d.width)} mm`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="210mm" height="297mm" viewBox="0 0 210 297"><rect width="210" height="297" fill="white"/><g font-family="sans-serif" fill="#344c3b"><text x="14" y="13" font-size="4" font-weight="700">纹造 · ${name} / ${title}</text><text x="14" y="20" font-size="2.5">A4 · 100% 原尺寸 · ${page+1}/${total} 页 · ${dimensions}</text><text x="14" y="26" font-size="2.3">${legend}</text></g>${content}<g stroke="#344c3b" stroke-width=".3"><path d="M14 285H114M14 283V287M114 283V287" fill="none"/></g><text x="64" y="282" text-anchor="middle" font-family="sans-serif" font-size="2.5" fill="#344c3b">100 mm 校准线</text></svg>`;
}
export function lampSheetSVG(d,page=0,{cutouts=true}={}){if(d.type==='faceted-lamp')return shapedSheetSVG(d,page,sheetFrame,{cutouts});if(!d.pages[page])throw new Error('纸样页不存在');return sheetFrame(d,cutouts?'外壳 A / B':'先试折 / 无镂空',page,lampPanelSVG(d,d.pages[page][0],{cutouts}),2,cutouts?'实线裁切｜淡绿图案去除｜灰色胶舌保留｜橙虚线只压折、不剪断':'先裁外轮廓｜保留胶舌｜只试折线与接口｜此版不含镂空');}
export function lampLinerSheetSVG(d,page=0){
  if(d.type==='faceted-lamp')return shapedSheetSVG(d,page,sheetFrame,{liner:true});
  const p=d.linerPages[page]?.[0];if(!p)throw new Error('内衬页不存在');
  const folds=d.folds.map((x,i)=>`<path d="M${rnd(x)} 12V${d.height-12}" fill="none" stroke="#ae793b" stroke-dasharray="1.8 1" stroke-width=".25"/><text x="${rnd(x)}" y="19" text-anchor="middle" font-size="2.3" fill="#946331">F${i+1}</text>`).join('');
  return sheetFrame(d,'透光内衬模板',page,`<g transform="translate(${p.x} ${p.y})" font-family="sans-serif"><path d="${path(p.points)}" fill="#f3f0e7" stroke="#344c3b" stroke-width=".25"/>${folds}<text x="${rnd(d.flatWidth/2)}" y="6" text-anchor="middle" font-size="3.5" fill="#344c3b">↑ 顶部 / ${p.id}</text><text x="${rnd(d.flatWidth/2)}" y="${rnd(d.height/2)}" text-anchor="middle" font-size="3" fill="#75866e">先预折，再贴外壳 ${p.panel} 背面</text><text x="${rnd(d.flatWidth/2)}" y="${rnd(d.height/2+7)}" text-anchor="middle" font-size="2.4" fill="#75866e">周边少量点胶，折线附近留空</text></g>`,2,'复描到透光纸｜沿 F1 / F2 同位预折｜顶部朝上｜两侧接缝区留空');
}
export function lampGuideSheetSVG(d){
  if(d.type==='faceted-lamp')return shapedGuideSVG(d,sheetFrame);
  const cx=105,cy=98,vertices=Array.from({length:6},(_,i)=>[cx+d.radius*Math.cos(i*Math.PI/3),cy+d.radius*Math.sin(i*Math.PI/3)]);
  return sheetFrame(d,'桌面六边形定位图',0,`<g font-family="sans-serif" fill="#344c3b"><path d="${path(vertices)}" fill="#f3f0e7" stroke="#344c3b" stroke-width=".45"/><circle cx="${cx}" cy="${cy}" r="16" fill="#fff4d9" stroke="#ae793b" stroke-dasharray="1.5 1" stroke-width=".3"/><text x="${cx}" y="${cy-2}" text-anchor="middle" font-size="3">成品 LED</text><text x="${cx}" y="${cy+4}" text-anchor="middle" font-size="2.4">中心示意</text><text x="${rnd(cx+d.radius+4)}" y="${cy+1}" font-size="3">J1</text><text x="${rnd(cx-d.radius-4)}" y="${cy+1}" text-anchor="end" font-size="3">J2</text><path d="M${rnd(cx-d.radius)} 159H${rnd(cx+d.radius)}" fill="none" stroke="#344c3b" stroke-width=".25"/><text x="105" y="166" text-anchor="middle" font-size="3">对角宽 ${rnd(d.width)} mm · 每边 ${rnd(d.faceWidth)} mm</text><text x="14" y="187" font-size="3.2">外壳与内衬先沿 F1 / F2 预折，再将内衬贴到背面。</text><text x="14" y="197" font-size="3">A 的 J1 胶舌贴 B 左边背面；B 的 J2 胶舌贴 A 左边背面。</text><text x="14" y="207" font-size="3">六个角对齐图中顶点，按压胶缝并等待稳定，再移开此图。</text><text x="14" y="224" font-size="3.2" font-weight="700">此图只辅助对齐，不是底座，也不是结构支撑。</text><text x="14" y="234" font-size="3">纸太软时可能变形；纸张挺度与站立效果需要实物验证。</text><text x="14" y="244" font-size="3">LED 尺寸与间距按实物核对，勿用明火或高温光源。</text></g>`,1,'不用裁下｜按 100% 打印后平放桌面｜仅辅助检查六个角的位置');
}
export function lampPrintDocument(d,{mode='full',includeExtras=true}={}){
  if(!['full','trial'].includes(mode))throw new Error('未知打印范围');
  const trial=mode==='trial',legacy=d.structure==='hexagon'||d.body?.id==='hexagon',count=(trial||!includeExtras)?d.pages.length:d.printPageCount;
  const sheets=d.pages.map((_,i)=>lampSheetSVG(d,i,{cutouts:!trial}));
  if(!trial&&includeExtras)sheets.push(...d.linerPages.map((_,i)=>lampLinerSheetSVG(d,i)),...Array.from({length:d.guidePages||1},(_,i)=>lampGuideSheetSVG(d,i)));
  const bodyName=d.body?.name||(legacy?'六棱纸灯':'纸灯'),itemName=d.form?.name||'当前图案';
  const sizeText=legacy?`高 ${d.height} mm × 对角宽 ${rnd(d.width)} mm`:`高 ${d.height} mm × ${d.widthLabel||'宽度'} ${rnd(d.width)} mm · ${d.sides} 面`;
  const pageSummary=legacy?`外壳 2 页、内衬模板 2 页、定位参考 ${d.guidePages||1} 页。试折版打印 2 页无镂空外壳。`:`外壳纸片 ${d.pages.length} 页、内衬模板 ${d.linerPages.length} 页、定位参考 ${d.guidePages||0} 页。试折版打印 ${d.pages.length} 页无镂空纸片。`;
  const seamInstructions=legacy?`<li>将 A 的 J1 胶舌粘到 B 左边接收区的背面，顶底对齐。保持六棱折面，将 B 的 J2 胶舌粘到 A 左边接收区背面，从上下开口按压胶缝。</li>`:`<li>依照片号和 J 接缝编号连接。${d.seams[0]?`先将 ${d.seams[0].from} 的 ${d.seams[0].id} 接缝片粘到 ${d.seams[0].to} 的接收边背面。`:''}沿灯身顺序完成 ${d.seams.length} 条接缝，并从开口按压最后一条。</li>`;
  const finishInstructions=legacy?`<li>用最后一页六边形定位图辅助对齐，等待胶接稳定。定位图不是底座或支撑件。</li><li>成品电池 LED 独立放在桌面，再罩上灯罩。另备纸张、透光纸、胶、裁切工具和尺子；勿用明火或高温光源。</li>`:`<li>用定位参考辅助核对各片顺序，等待胶接稳定。定位图不是底座或支撑件。</li><li>${d.body?.placement==='suspend'?'悬挂款需另备独立吊点与成品悬挂 LED；纸壳不承重。':'成品电池 LED 独立放置，按实物核对灯身开口与光源间距。'}另备透光纸、胶、裁切工具和尺子；勿用明火或高温光源。</li>`;
  const cutSteps=legacy?`<li>${trial?'裁出 A、B 外轮廓，保留灰色胶舌；本试折版不含镂空。':'裁出 A、B 外轮廓和淡绿镂空，保留灰色胶舌；橙色虚线只压折，不剪断。'}</li><li>沿 F1 / F2 预折，胶舌根部也轻折。每片形成三个平面，相邻面内角约 120°。</li>`:`<li>${trial?'裁下灯身纸片并保留灰色接缝片；本试折版不含镂空。':'裁下灯身纸片并去除淡绿镂空，保留灰色接缝片；橙色虚线只压折，不剪断。'}</li><li>沿每片标出的 F 折线依次轻压折叠，连接前先按片号排好顺序。</li>`;
  const linerInstructions=legacy?`<li>将 L-A、L-B 复描到透光纸并裁下，按对应 F1 / F2 同位预折。暂时展开，按“↑ 顶部”贴到对应外壳背面，周边少量点胶，折线附近留空；左右各留出接缝带，不覆盖胶舌和接收区。</li>`:`<li>依照 L 片号将内衬模板复描到透光纸并裁下；按对应纸片的顶部和横向折线定位，预折后逐片贴在背面。周边少量点胶，折线和接缝边留空。</li>`;
  const foldSummary=legacy?'图案避开折线两侧至少 4 mm，J1/J2 各有 10 mm 胶舌。':`全套共 ${d.panels.reduce((n,p)=>n+(p.foldYs?.length||0),0)} 条横向折线；接缝片按 J 编号对应粘合。`;
  const bodyPlacement=d.body?.placement==='suspend'?'悬挂结构需独立吊点和成品悬挂 LED；纸壳不承重。': '灯身可尝试桌面摆放，稳定性仍需实物验证。';
  const bridgeInstruction=d.bridgeCount?(legacy?`花窗中心保留 ${d.bridgeCount} 处连接，裁切时不要剪断。`:`图案保留 ${d.bridgeCount} 处连接，裁切时不要剪断。`):'';
  return `<!doctype html><html lang="zh-CN"><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>纹造-${bodyName}-${itemName}-${d.height}mm-${trial?`先试折${count}页`:`完整${count}页纸样`}</title>
<style>@page{size:A4;margin:0}*{box-sizing:border-box}body{margin:0;background:#e8e5dc;color:#304b37;font:16px/1.9 system-ui,sans-serif}.instructions{max-width:850px;margin:30px auto;padding:28px;background:#fffdf8}.instructions h1{font-size:28px;line-height:1.5}.sheet{width:210mm;height:297mm;margin:12px auto;background:white;break-after:page}.sheet:last-of-type{break-after:auto}.sheet svg{display:block;width:210mm;height:297mm}button{padding:13px 25px;background:#33523a;color:white;border:0;font:inherit;cursor:pointer}@media print{body{background:white}.instructions{display:none}.sheet{margin:0}}@media screen and (max-width:820px){.instructions{margin:0;padding:22px}.sheet{margin:16px 0}}</style>
<body data-print-mode="${mode}" data-lamp-shape="${d.body?.id||'hexagon'}" data-lamp-form="${d.params.form}" data-lamp-height="${d.height}" data-lamp-width="${rnd(d.width)}" data-motif-scale="${d.params.motifScale}" data-variation="${d.params.variation}"><section class="instructions"><h1>${bodyName} · ${itemName} · ${trial?'先试折，再做镂空':'当前设计纸样'}</h1>
<p>当前设计：${sizeText}。</p>
<p>图案：${LAMP_PATTERNS.find(p=>p.id===d.params.pattern).name} · 大小 ${Math.round(d.params.motifScale*100)}% · 第 ${d.params.variation+1} 版构图。</p>
<p>${trial?`本次只打印 ${count} 页无镂空灯身纸片，先核对尺寸、折线和接缝。试折版不用于展示最终图案。`:pageSummary+' 内衬模板用于复描到另备的透光纸；定位参考只辅助对齐。'}</p>
<button type="button" onclick="window.print()">打印 ${count} 页 / 另存 PDF</button><p>选择 A4、100% 原尺寸，关闭“适应页面”；打印后先量 100 mm 校准线。预览纸色不会印在纸样上。</p>
<ol>${cutSteps}${trial?'':linerInstructions}${seamInstructions}${trial?'':finishInstructions}</ol>
<p>${foldSummary}${bridgeInstruction} ${bodyPlacement}数字检查不能代替真实纸材、裁切、胶接、站立和光影试作。</p></section>
${sheets.map(svg=>`<section class="sheet">${svg}</section>`).join('')}</body></html>`;
}
export function createAgentVectorDesign(ssotTask, colorId = 'ivory') {
  const p = ssotTask.params || {};
  const shapeId = ssotTask.shape || p.shape || 'hexagon';
  const colorObj = LAMP_COLORS.find((c) => c.id === colorId) || LAMP_COLORS[0];
  const cleanTitle = (ssotTask.title || '我的纸灯').trim();
  const sheets = ssotTask.sheets || { A: { holes: [], retained: [], bridges: [] }, B: { holes: [], retained: [], bridges: [] } };

  // Non-hexagon body: map AI SSOT cutouts onto ANY of the 23 shaped lamp bodies for real 3D + A4 print!
  const chosenBody = LAMP_BODIES.find((b) => b.id === shapeId);
  if (chosenBody && chosenBody.id !== 'hexagon') {
    const srcW = Number(ssotTask.width || p.width || 100) * 1.5;
    const srcH = Number(ssotTask.height || p.height || 200);
    const faceW = srcW / 3;
    const bodyHeight = Math.max(chosenBody.minHeight, Math.min(chosenBody.maxHeight, Number(ssotTask.height || p.height || chosenBody.defaultHeight)));
    const bodyWidth = Math.max(chosenBody.minWidth, Math.min(chosenBody.maxWidth, Number(ssotTask.width || p.width || chosenBody.defaultWidth)));
    const shapedParams = {
      ...LAMP_DEFAULTS,
      shape: chosenBody.id,
      height: bodyHeight,
      fullness: bodyWidth / 100,
      color: colorId,
      _singleBandArt: true,
      _form: { id: 'agent_vector', name: cleanTitle, en: '', description: ssotTask.request || '' },
      _color: colorObj,
    };
    const buildArtwork = (useOuterOnly = false) => (space, bandH, _, idx) => {
      const sheetHoles = (idx % 2 === 0 ? sheets.A?.holes : sheets.B?.holes) || sheets.A?.holes || [];
      if (!sheetHoles.length) return { holes: [], bridgeCount: 0 };
      const faceIdx = idx % 3;
      const fx0 = faceIdx * faceW;
      const fx1 = fx0 + faceW;
      const mapped = [];
      for (const poly of sheetHoles) {
        const rings = useOuterOnly ? [poly[0]] : poly;
        const pts = rings[0] || [];
        if (pts.length < 3) continue;
        const cx = pts.reduce((s, v) => s + v[0], 0) / pts.length;
        const cy = pts.reduce((s, v) => s + v[1], 0) / pts.length;
        if (cx < fx0 - 4 || cx > fx1 + 4) continue;
        // Map normalized face coords into [0..space] x [0..bandH]
        const mappedPoly = rings.map((ring) =>
          ring.map(([x, y]) => [
            Math.max(0.5, Math.min(space - 0.5, ((x - fx0) / faceW) * space)),
            Math.max(0.5, Math.min(bandH - 0.5, (y / srcH) * bandH)),
          ]),
        );
        mapped.push(mappedPoly);
      }
      // Fallback: if this face slice was empty, project central face (face 1) so every panel has light cutouts
      if (!mapped.length && sheetHoles.length) {
        const c0 = faceW;
        for (const poly of sheetHoles) {
          const rings = useOuterOnly ? [poly[0]] : poly;
          const pts = rings[0] || [];
          if (pts.length < 3) continue;
          const cx = pts.reduce((s, v) => s + v[0], 0) / pts.length;
          if (cx < c0 - 4 || cx > c0 + faceW + 4) continue;
          mapped.push(
            rings.map((ring) =>
              ring.map(([x, y]) => [
                Math.max(0.5, Math.min(space - 0.5, ((x - c0) / faceW) * space)),
                Math.max(0.5, Math.min(bandH - 0.5, (y / srcH) * bandH)),
              ]),
            ),
          );
        }
      }
      return { holes: mapped, bridgeCount: 0 };
    };
    let shaped;
    try {
      shaped = createShapedLampDesign(shapedParams, chosenBody, buildArtwork(true));
    } catch {
      shaped = createShapedLampDesign(shapedParams, chosenBody, () => ({ holes: [], bridgeCount: 0 }));
    }
    return {
      ...shaped,
      isAgentSSOT: true,
      version: ssotTask.version || 1,
      snapshotSha256: ssotTask.snapshot_sha256 || '',
    };
  }

  const height = Number(ssotTask.height || p.height || 200);
  const diagWidth = Number(ssotTask.width || p.width || 100);
  const radius = diagWidth / 2;
  const sides = 6;
  const faceWidth = 2 * radius * Math.sin(Math.PI / sides);
  const apothem = radius * Math.cos(Math.PI / sides);
  const flatWidth = faceWidth * 3;
  const folds = [faceWidth, faceWidth * 2];
  const body = LAMP_BODIES.find((b) => b.id === 'hexagon') || LAMP_BODIES[0];
  const panels = ['A', 'B'].map((id, index) => {
    const s = sheets[id] || { holes: [], retained: [], bridges: [] };
    return {
      id,
      linerId: `L-${id}`,
      index,
      left: index ? 'J1' : 'J2',
      right: index ? 'J2' : 'J1',
      next: index ? 'A' : 'B',
      flatWidth,
      flatHeight: height,
      holes: s.holes || [],
      retained: s.retained || [],
      bridgeCount: (s.bridges || []).length,
    };
  });
  const cutOutline = [[-flatWidth / 2, 0], [flatWidth / 2, 0], [flatWidth / 2 + 10, 2], [flatWidth / 2 + 10, height - 2], [flatWidth / 2, height], [-flatWidth / 2, height]];
  const pages = panels.map((panel) => [{ ...panel, x: 14 + flatWidth / 2, y: 45 }]);
  const linerPages = panels.map((panel) => [{ id: `L-${panel.id}`, panel: panel.id, points: [[12, 12], [flatWidth - 12, 12], [flatWidth - 12, height - 12], [12, height - 12]], x: 18, y: 34 }]);
  return {
    type: 'botanical-hexagon',
    structure: 'hexagon',
    isAgentSSOT: true,
    version: ssotTask.version || 1,
    snapshotSha256: ssotTask.snapshot_sha256 || '',
    body,
    params: { ...LAMP_DEFAULTS, shape: 'hexagon', height, fullness: diagWidth / 100, color: colorId },
    form: { id: 'agent_vector', name: cleanTitle, en: '', description: ssotTask.request || '' },
    radius,
    sides,
    faceWidth,
    apothem,
    folds,
    creaseClearance: 4,
    count: 2,
    height,
    width: diagWidth,
    widthLabel: '对角宽',
    acrossFlats: apothem * 2,
    flatWidth,
    flatHeight: height,
    cutOutline,
    panels,
    pages,
    linerPages,
    guidePages: 1,
    printPageCount: 5,
    bridgeCount: ssotTask.analysis?.bridge_count || 0,
    topOpening: apothem * 2,
    bottomOpening: apothem * 2,
    color: colorObj,
    segments: [{ index: 0, holes: panels[0].holes, tab: [] }],
    seams: panels.map((panel) => ({ id: panel.right, from: panel.id, to: panel.next, tabCount: 1 })),
    profile: [{ y: 0, s: 0, r: radius, width: flatWidth }, { y: height, s: height, r: radius, width: flatWidth }],
    holesPath: panels.map((panel) => multiPath(panel.holes)),
  };
}
export function botanicalThumbnail(d){return `<svg viewBox="0 0 ${rnd(d.flatWidth)} ${d.height}" aria-hidden="true"><rect x="2" y="2" width="${rnd(d.flatWidth-4)}" height="${d.height-4}" rx="4" fill="#d8c4a0"/><path d="${d.holesPath[0]}" fill="#fff1ce" fill-rule="evenodd"/></svg>`;}
