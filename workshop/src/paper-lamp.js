const TAU=Math.PI*2;
export const LAMP_FORMS=[
  {id:'moon-petal',name:'月瓣',en:'MOON PETAL',description:'像一枚将开的花苞，光从叶隙慢慢透出来。',radius:.34,profile:[[0,.42],[.15,.73],[.35,.96],[.58,1],[.80,.84],[1,.60]]},
  {id:'willow',name:'柳影',en:'WILLOW LIGHT',description:'修长的灯身，接住一束安静的暖光。',radius:.27,profile:[[0,.64],[.20,.93],[.55,1],[.83,.87],[1,.64]]},
  {id:'moon-window',name:'月窗',en:'MOON WINDOW',description:'舒展的八面花窗，把日常照得柔软一点。',radius:.31,profile:[[0,.86],[.14,1],[.86,1],[1,.86]]},
];
export const LAMP_PATTERNS=[{id:'leaves',name:'花叶'},{id:'stars',name:'星雨'},{id:'petals',name:'花露'}];
export const LAMP_COLORS=[{id:'ivory',name:'月白',hex:'#eee0c5'},{id:'blush',name:'浅杏',hex:'#dcbca9'},{id:'sage',name:'雾青',hex:'#aebda5'}];
export const LAMP_DEFAULTS={form:'moon-petal',pattern:'leaves',height:175,fullness:1,color:'ivory'};
export function normalizeLamp(input={}){
  const p={...LAMP_DEFAULTS,...input};
  if(!LAMP_FORMS.some(v=>v.id===p.form)||!LAMP_PATTERNS.some(v=>v.id===p.pattern)||!LAMP_COLORS.some(v=>v.id===p.color))throw new Error('未知纸灯样式');
  p.height=Number(p.height);p.fullness=Number(p.fullness);
  if(!Number.isFinite(p.height)||p.height<140||p.height>200||!Number.isFinite(p.fullness)||p.fullness<.8||p.fullness>1.2)throw new Error('纸灯尺寸超出 A4 设计范围');
  return Object.fromEntries(Object.keys(LAMP_DEFAULTS).map(k=>[k,p[k]]));
}
const add=(a,b)=>a.map((v,i)=>v+b[i]);
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const scale=(v,s)=>v.map(n=>n*s);
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=v=>scale(v,1/Math.hypot(...v));
const round=v=>Number(v.toFixed(3));
export const polygonPath=points=>points.map((p,i)=>(i?'L':'M')+p.map(round).join(' ')).join(' ')+'Z';
const line=(a,b)=>`M${a.map(round).join(' ')}L${b.map(round).join(' ')}`;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function leaf(cx,cy,length,width,angle=0,diamond=false){
  const points=[];
  for(let i=0;i<(diamond?4:20);i++){
    const a=TAU*i/(diamond?4:20),co=Math.cos(a),x=(diamond?co:co*Math.abs(co))*width/2,y=Math.sin(a)*length/2;
    points.push([cx+x*Math.cos(angle)-y*Math.sin(angle),cy+x*Math.sin(angle)+y*Math.cos(angle)]);
  }
  return points;
}
function tabAlong(a,b,width){
  const d=sub(b,a),len=Math.hypot(...d),t=scale(d,1/len),n=[t[1],-t[0]],inset=Math.min(2.5,len*.13);
  const p=add(a,scale(t,inset)),q=add(b,scale(t,-inset));
  return [p,add(add(p,scale(n,width)),scale(t,2)),add(add(q,scale(n,width)),scale(t,-2)),q];
}
function safeAperture(hole,polygon){
  return hole.every(point=>polygon.every((a,i)=>{const b=polygon[(i+1)%polygon.length],dx=b[0]-a[0],dy=b[1]-a[1],distance=(dx*(point[1]-a[1])-dy*(point[0]-a[0]))/Math.hypot(dx,dy);return distance>=(i===1||i===3?10:3.5);}));
}
export function createLampDesign(input={}){
  const params=normalizeLamp(input),form=LAMP_FORMS.find(v=>v.id===params.form),count=8,half=Math.PI/count,radius=Math.max(params.height*form.radius*params.fullness,40,28/form.profile.at(-1)[1]);
  let s=0;
  const profile=form.profile.map(([t,r],i)=>{const y=t*params.height,rr=r*radius;if(i){const [pt,pr]=form.profile[i-1];s+=Math.hypot(y-pt*params.height,(rr-pr*radius)*Math.cos(half));}return {y,r:rr,s,width:2*rr*Math.sin(half)};});
  const segments=profile.slice(0,-1).map((a,i)=>{
    const b=profile[i+1],polygon=[[-a.width/2,a.s],[a.width/2,a.s],[b.width/2,b.s],[-b.width/2,b.s]],holes=[],length=b.s-a.s;
    const rows=Math.max(1,Math.floor((length-10)/19));
    for(let row=0;row<rows;row++){
      const u=(row+.5)/rows,cy=a.s+length*u,width=a.width+(b.width-a.width)*u;
      const apertureLength=Math.min(18,length/rows-8),apertureWidth=Math.min(5.2,(width-21)*.5);
      if(apertureLength<7||apertureWidth<3.5)continue;
      const candidates=[];
      if(params.pattern==='leaves'){
        if(width>39)for(const sign of [-1,1])candidates.push(leaf(sign*width*.15,cy,apertureLength,apertureWidth,sign*.12));
        else candidates.push(leaf(0,cy,apertureLength,apertureWidth));
      }else if(params.pattern==='stars'){
        candidates.push(leaf(0,cy,Math.min(12,apertureLength),Math.min(8,width-22),0,true));
      }else{
        candidates.push(leaf(0,cy,apertureLength,Math.min(8,apertureWidth*1.2)));
      }
      const safe=candidates.filter(hole=>safeAperture(hole,polygon));
      if(safe.length)holes.push(...safe);
      else {const fallback=leaf(0,cy,Math.min(12,apertureLength),3.8);if(safeAperture(fallback,polygon))holes.push(fallback);}
    }
    return {index:i,a,b,polygon,holes,tab:tabAlong([a.width/2,a.s],[b.width/2,b.s],8)};
  });
  const last=profile.at(-1),foot=[[-last.width/2+2,last.s],[last.width/2-2,last.s],[Math.max(2,last.width/2-6),last.s+8],[-Math.max(2,last.width/2-6),last.s+8]];
  const outline=[...profile.map(p=>[-p.width/2,p.s]),...profile.toReversed().map(p=>[p.width/2,p.s])];
  const cutOutline=[[-profile[0].width/2,0],[profile[0].width/2,0],...segments.flatMap(seg=>[...seg.tab,[seg.b.width/2,seg.b.s]]),foot[1],foot[2],foot[3],foot[0],[-last.width/2,last.s],...profile.slice(0,-1).toReversed().map(p=>[-p.width/2,p.s])];
  const all=[...outline,...foot,...segments.flatMap(v=>v.tab)],minX=Math.min(...all.map(p=>p[0])),maxX=Math.max(...all.map(p=>p[0]));
  const panels=Array.from({length:count},(_,i)=>({index:i,id:String.fromCharCode(65+i),left:`J${i||count}`,right:`J${i+1}`,next:String.fromCharCode(65+(i+1)%count)}));
  const liningPatches=segments.filter(seg=>seg.holes.length).map(seg=>{
    const points=seg.holes.flat(),s0=Math.min(...points.map(p=>p[1]))-2,s1=Math.max(...points.map(p=>p[1]))+2;
    const halfWidth=s=>(seg.a.width+(seg.b.width-seg.a.width)*(s-seg.a.s)/(seg.b.s-seg.a.s))/2-6;
    return {segment:seg.index,points:[[-halfWidth(s0),s0],[halfWidth(s0),s0],[halfWidth(s1),s1],[-halfWidth(s1),s1]]};
  });
  const linerPages=[];let lx=12,ly=31,rowHeight=0;
  for(const panel of panels)for(const patch of liningPatches){
    const xs=patch.points.map(p=>p[0]),ys=patch.points.map(p=>p[1]),min=Math.min(...xs),top=Math.min(...ys),w=Math.max(...xs)-min,h=Math.max(...ys)-top;
    if(lx+w>198){lx=12;ly+=rowHeight+12;rowHeight=0;}
    if(!linerPages.length||ly+h>272){linerPages.push([]);lx=12;ly=31;rowHeight=0;}
    linerPages.at(-1).push({id:`L-${panel.id}.${patch.segment+1}`,panel:panel.id,segment:patch.segment,points:patch.points,x:lx-min,y:ly-top});lx+=w+8;rowHeight=Math.max(rowHeight,h);
  }
  const pages=[];let x=12;
  for(const panel of panels){const width=maxX-minX;if(!pages.length||x+width>198){pages.push([]);x=12;}pages.at(-1).push({...panel,x:x-minX,y:37});x+=width+7;}
  if(last.s+8+37>276)throw new Error('当前灯形展开超出 A4 高度，请减小高度或饱满度');
  return {params,form,count,half,radius,profile,segments,foot,outline,cutOutline,panels,pages,liningPatches,linerPages,height:params.height,width:2*radius,flatHeight:last.s+8,topOpening:profile[0].r*2,bottomOpening:last.r*2,seams:panels.map(p=>({id:p.right,from:p.id,to:p.next,tabCount:segments.length})),color:LAMP_COLORS.find(v=>v.id===params.color)};
}
export function lampPoint(design,panelIndex,segmentIndex,point,fold=1){
  const theta=TAU*panelIndex/design.count,n=[Math.sin(theta),0,Math.cos(theta)],t=[Math.cos(theta),0,-Math.sin(theta)];
  let radial=design.profile[0].r*Math.cos(design.half),y=design.height/2;
  for(let i=0;i<segmentIndex;i++){const seg=design.segments[i],angle=Math.atan2((seg.b.r-seg.a.r)*Math.cos(design.half),seg.b.y-seg.a.y)*fold,len=seg.b.s-seg.a.s;radial+=Math.sin(angle)*len;y-=Math.cos(angle)*len;}
  const seg=design.segments[segmentIndex],angle=Math.atan2((seg.b.r-seg.a.r)*Math.cos(design.half),seg.b.y-seg.a.y)*fold,along=point[1]-seg.a.s;
  return add(add(scale(n,radial+Math.sin(angle)*along),scale(t,point[0])),[0,y-Math.cos(angle)*along,0]);
}
export function lampTabPoints(design,panelIndex,segmentIndex,fold=1,glue=1){
  const segment=design.segments[segmentIndex],points=segment.tab.map(p=>lampPoint(design,panelIndex,segmentIndex,p,fold));
  if(glue===0||fold<.999)return points;
  const a=points[0],axis=unit(sub(points[3],a)),middle=scale(add(points[0],points[3]),.5),outside=sub(points[1],a),from=unit(sub(outside,scale(axis,dot(outside,axis))));
  const target=lampPoint(design,(panelIndex+1)%design.count,segmentIndex,[0,(segment.a.s+segment.b.s)/2]),toward=sub(target,middle),to=unit(sub(toward,scale(axis,dot(toward,axis))));
  const angle=Math.atan2(dot(axis,cross(from,to)),dot(from,to))*glue;
  return points.map(p=>{const v=sub(p,a);return add(a,add(add(scale(v,Math.cos(angle)),scale(cross(axis,v),Math.sin(angle))),scale(axis,dot(axis,v)*(1-Math.cos(angle)))));});
}
export function lampFootPoints(design,panelIndex,fold=1){
  const index=design.segments.length-1,seg=design.segments[index],theta=TAU*panelIndex/design.count,n=[Math.sin(theta),0,Math.cos(theta)],t=[Math.cos(theta),0,-Math.sin(theta)],radial=design.profile.at(-1).r*Math.cos(design.half);
  if(fold<.999)return design.foot.map(p=>lampPoint(design,panelIndex,index,p,fold));
  return design.foot.map(([x,s])=>add(add(scale(n,radial-(s-seg.b.s)),scale(t,x)),[0,-design.height/2,0]));
}
export function lampPanelSVG(design,panel,{labels=true}={}){
  const p=panel,foldColor='#b57738',last=design.profile.at(-1);
  const tabs=design.segments.map((seg,i)=>`<path d="${polygonPath(seg.tab)}" fill="#ede5d2" stroke="none"/><path d="${line(seg.tab[0],seg.tab[3])}" stroke="${foldColor}" stroke-width=".25" stroke-dasharray="1.5 1"/>${labels?`<text x="${round(seg.a.width/2+(seg.b.width-seg.a.width)/4+3.5)}" y="${round((seg.a.s+seg.b.s)/2)}" font-size="2" text-anchor="middle" transform="rotate(90 ${round(seg.a.width/2+(seg.b.width-seg.a.width)/4+3.5)} ${round((seg.a.s+seg.b.s)/2)})">${p.right}.${i+1}</text>`:''}`).join('');
  return `<g transform="translate(${round(p.x||0)} ${round(p.y||0)})" font-family="sans-serif" fill="#33473b"><path d="${polygonPath(design.cutOutline)}" fill="white" stroke="#3f4b41" stroke-width=".25"/>${tabs}${design.segments.flatMap(seg=>seg.holes).map(hole=>`<path d="${polygonPath(hole)}" fill="#f5f3ec" stroke="#3f4b41" stroke-width=".22"/>`).join('')}${design.profile.slice(1,-1).map(r=>`<path d="M${round(-r.width/2)} ${round(r.s)}H${round(r.width/2)}" fill="none" stroke="${foldColor}" stroke-dasharray="1.6 1" stroke-width=".2"/>`).join('')}<path d="M${round(-last.width/2+2)} ${round(last.s)}H${round(last.width/2-2)}" fill="none" stroke="${foldColor}" stroke-dasharray="1.6 1" stroke-width=".25"/>${labels?`<text y="-8" text-anchor="middle" font-size="4" font-weight="700">瓣片 ${p.id}</text><text y="-3.5" text-anchor="middle" font-size="2.2">左 ${p.left} · 右 ${p.right} → ${p.next}</text>${design.segments.map((seg,i)=>`<text x="${round(-Math.min(seg.a.width,seg.b.width)/2+2.4)}" y="${round((seg.a.s+seg.b.s)/2)}" font-size="2" transform="rotate(-90 ${round(-Math.min(seg.a.width,seg.b.width)/2+2.4)} ${round((seg.a.s+seg.b.s)/2)})" text-anchor="middle">${p.left}.${i+1}</text>`).join('')}<text y="${round(last.s+5)}" text-anchor="middle" font-size="1.9">底脚向内折</text>`:''}</g>`;
}
export function lampSheetSVG(design,pageIndex=0){
  const page=design.pages[pageIndex];if(!page)throw new Error('纸样页不存在');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="210mm" height="297mm" viewBox="0 0 210 297" role="img" aria-label="${design.form.name}纸灯第${pageIndex+1}页"><rect width="210" height="297" fill="white"/><g fill="#33473b" font-family="sans-serif"><text x="12" y="12" font-size="4.3" font-weight="700">纹造 · ${design.form.name}纸灯</text><text x="12" y="18" font-size="2.6">A4 · 100% 原尺寸 · 第 ${pageIndex+1} / ${design.pages.length} 页 · 高 ${design.height} mm</text><text x="12" y="24" font-size="2.4">实线裁切｜虚线压折｜灰舌涂胶｜同号 J 接缝对位｜镂空内部去除</text></g>${page.map(p=>lampPanelSVG(design,p)).join('')}<path d="M12 285H112M12 283V287M112 283V287" stroke="#33473b" stroke-width=".3"/><text x="62" y="282" text-anchor="middle" fill="#33473b" font-family="sans-serif" font-size="2.5">100 mm 校准线</text><text x="198" y="285" text-anchor="end" fill="#33473b" font-family="sans-serif" font-size="2.2">先量校准线，再裁切</text></svg>`;
}
export function lampLinerSheetSVG(design,pageIndex=0){
  const page=design.linerPages[pageIndex];if(!page)throw new Error('内衬页不存在');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="210mm" height="297mm" viewBox="0 0 210 297"><rect width="210" height="297" fill="white"/><g font-family="sans-serif" fill="#33473b"><text x="12" y="12" font-size="4" font-weight="700">纹造 · ${design.form.name}纸灯 / 透光内衬</text><text x="12" y="18" font-size="2.5">第 ${pageIndex+1} / ${design.linerPages.length} 页 · 100% 打印后复描到透光纸</text><text x="12" y="24" font-size="2.3">衬片粘在同编号瓣片、同段背面；只在衬片边缘薄涂胶，避开透光孔。</text>${page.map(p=>`<g transform="translate(${round(p.x)} ${round(p.y)})"><path d="${polygonPath(p.points)}" fill="#f4f0e7" stroke="#33473b" stroke-width=".2"/><text x="0" y="${round(Math.min(...p.points.map(v=>v[1]))-2)}" font-size="2.3" text-anchor="middle">${p.id} → ${p.panel} 第${p.segment+1}段背面</text></g>`).join('')}<path d="M12 285H112M12 283V287M112 283V287" fill="none" stroke="#33473b" stroke-width=".3"/><text x="62" y="282" font-size="2.5" text-anchor="middle">100 mm 校准线</text></g></svg>`;
}
export function lampPrintDocument(design){
  return `<!doctype html><html lang="zh-CN"><meta charset="UTF-8"><title>纹造-${esc(design.form.name)}纸灯-A4纸样</title><style>@page{size:A4;margin:0}*{box-sizing:border-box}body{margin:0;background:#e8e5dc;color:#30453a;font-family:system-ui,sans-serif}.instructions{max-width:850px;margin:32px auto;padding:24px 32px;background:white;line-height:1.8}.instructions h1{font-size:28px}.instructions strong{color:#915c26}.sheet{width:210mm;height:297mm;margin:12px auto;background:white;break-after:page}.sheet:last-child{break-after:auto}.sheet svg{display:block;width:210mm;height:297mm}button{background:#254737;color:white;border:0;padding:12px 24px;cursor:pointer}@media print{body{background:white}.instructions{display:none}.sheet{margin:0}}</style><section class="instructions"><h1>${esc(design.form.name)}纸灯 · 外壳 ${design.pages.length} 张 A4 ＋ 内衬模板 ${design.linerPages.length} 页</h1><p>8 个连续瓣片，每个瓣片的内部横虚线只折不剪。先裁出外轮廓与镂空，再压折轮廓。<strong>右侧灰色胶舌保留，不能剪掉。</strong></p><ol><li>按 A4、100% 原尺寸打印外壳 ${design.pages.length} 页和内衬模板 ${design.linerPages.length} 页，关闭“适应页面”；实测 100 mm 校准线。</li><li>裁出 A–H 瓣片并去除花叶孔。用内衬模板复描裁切透光纸，将 L-A.2 等衬片粘在对应瓣片、对应段背面；薄涂胶在衬片边缘，避开透光孔和 J 接缝胶面。再沿横虚线轻压折，底脚向内折。</li><li>将 A 右侧 J1.1–J1.${design.segments.length} 胶舌粘到 B 左侧同号位置，保持上下对齐。依次接 B→C→D→E→F→G→H。</li><li>最后从上、下开口伸入按压，将 H 右侧 J8 胶舌与 A 左侧 J8 对齐，完成闭合。</li><li>灯罩上下都留口，底脚放在桌面；成品电池 LED 小灯独立放在灯罩内部，先核对尺寸和间距。请勿放入蜡烛、明火或高温光源。</li></ol><p>数字设计包含 ${design.count} 条编号纵缝、${design.count*design.segments.length} 个胶舌。开口约：顶部 ${design.topOpening.toFixed(0)} mm、底部 ${design.bottomOpening.toFixed(0)} mm。暖光预览包含透光纸内衬；需要另外准备透光纸与成品电池 LED。建议先用普通纸核对接口，再用较挺纸材复试；纸厚、站立和真实光影仍待实物确认。</p><button onclick="window.print()">打印全部 A4 纸样 / 另存为 PDF</button></section>${design.pages.map((_,i)=>`<section class="sheet">${lampSheetSVG(design,i)}</section>`).join('')}${design.linerPages.map((_,i)=>`<section class="sheet">${lampLinerSheetSVG(design,i)}</section>`).join('')}</html>`;
}
