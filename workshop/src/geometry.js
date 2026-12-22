import clipping from 'polygon-clipping';

export const PANEL = { width: 90, height: 140 };
export const DEFAULTS = { pattern: 'flower', scale: 0.94, detail: 8, rotation: 0, bridgeWidth: 2.6, material: 'manual', protect: false };
export const PROFILES = {
  manual: { name: '手工裁切 · 白卡纸', minimum: 2.2, note: '连接宽度为试制起始参数，尚未完成材料标定。' },
  plotter: { name: '精细裁切 · 待标定', minimum: 1.4, note: '仅作参数探索；使用设备前需完成对应工艺试片。' },
};
const EPS = 1e-7;
export function rect(x, y, width, height) { return [[[x,y],[x+width,y],[x+width,y+height],[x,y+height],[x,y]]]; }
export const PANEL_GEOMETRY = [rect(0,0,PANEL.width,PANEL.height)];
export const PROTECTED = [rect(25,42,40,56)];
function ellipse(cx,cy,rx,ry,angle=0,steps=56) {
  const points=[];
  for(let i=0;i<=steps;i++) { const t=i/steps*Math.PI*2; const x=rx*Math.cos(t),y=ry*Math.sin(t); points.push([cx+x*Math.cos(angle)-y*Math.sin(angle),cy+x*Math.sin(angle)+y*Math.cos(angle)]); }
  return points;
}
function annulus(cx,cy,outer,inner) { return [ellipse(cx,cy,outer,outer),ellipse(cx,cy,inner,inner).reverse()]; }
function transform(poly, scale, rotation) {
  const a=rotation/180*Math.PI;
  return poly.map(ring=>ring.map(([x,y])=>{ x=(x-45)*scale;y=(y-70)*scale;return [45+x*Math.cos(a)-y*Math.sin(a),70+x*Math.sin(a)+y*Math.cos(a)]; }));
}
export function ringArea(ring) { let sum=0;for(let i=0;i<ring.length-1;i++)sum+=ring[i][0]*ring[i+1][1]-ring[i+1][0]*ring[i][1];return Math.abs(sum/2); }
export function polygonArea(polygon) { return Math.max(0,ringArea(polygon[0])-polygon.slice(1).reduce((n,r)=>n+ringArea(r),0)); }
export function area(multi) { return multi.reduce((n,p)=>n+polygonArea(p),0); }
export function pathData(multi) { return multi.map(poly=>poly.map(r=>r.map(([x,y],i)=>`${i?'L':'M'}${x.toFixed(4)},${y.toFixed(4)}`).join(' ')+'Z').join(' ')).join(' '); }
export function normalizeParams(input={}) {
  const number=(key,min,max)=>{const n=Number(input[key]??DEFAULTS[key]);if(!Number.isFinite(n)||n<min||n>max)throw new Error(`参数 ${key} 超出支持范围`);return n;};
  const pattern=input.pattern??DEFAULTS.pattern;if(!['flower','cloud','mountain'].includes(pattern))throw new Error('未知纹样类型');
  const material=input.material??DEFAULTS.material;if(!Object.hasOwn(PROFILES,material))throw new Error('未知工艺参数');
  const detail=number('detail',6,12);if(!Number.isInteger(detail))throw new Error('纹样数量必须为整数');
  return {pattern,material,scale:number('scale',.7,1.08),detail,rotation:number('rotation',-20,20),bridgeWidth:number('bridgeWidth',1.2,4.2),protect:input.protect===true};
}
export function generateDesign(input={}) {
  const params=normalizeParams(input), motifs=[];
  if(params.pattern==='flower') {
    motifs.push(annulus(45,70,24,18));
    for(let i=0;i<params.detail;i++) {const a=i/params.detail*Math.PI*2;motifs.push([ellipse(45+28*Math.cos(a),70+28*Math.sin(a),7,3.5,a)]);}
    motifs.push([ellipse(45,70,4.3,4.3)]);
    for(let i=0;i<4;i++){const a=i/4*Math.PI*2;motifs.push([ellipse(45+10*Math.cos(a),70+10*Math.sin(a),2.2,2.2)]);}
    motifs.push([ellipse(45,21,2.3,2.3)],[ellipse(45,119,2.3,2.3)]);
  } else if(params.pattern==='cloud') {
    motifs.push(annulus(35,45,14,9.8),annulus(55,72,15,10.8),annulus(36,99,13,9));
    for(let i=0;i<params.detail/2;i++){const y=29+i*22;motifs.push([ellipse(i%2?64:23,y,5.2,2.3,-.3)]);}
  } else {
    motifs.push(annulus(57,40,13,9));
    motifs.push([[[13,103],[31,73],[43,95],[56,69],[78,104],[13,103]]]);
    motifs.push([[[16,113],[28,102],[41,115],[55,103],[74,117],[16,113]]]);
    for(let i=0;i<params.detail/2;i++)motifs.push([ellipse(23+i*10,27+(i%2)*5,1.3,1.3)]);
  }
  const cutShapes=motifs.map(p=>transform(p,params.scale,params.rotation));
  const cuts=clipping.intersection(clipping.union(...cutShapes),PANEL_GEOMETRY);
  const retained=clipping.difference(PANEL_GEOMETRY,cuts);
  return {params,cuts,retained,bridges:[],unresolved:[],repaired:false};
}
function pointInRing(point,ring) {
  let inside=false;const [x,y]=point;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){const [xi,yi]=ring[i],[xj,yj]=ring[j];if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)inside=!inside;}
  return inside;
}
function contains(point,poly) {return pointInRing(point,poly[0])&&!poly.slice(1).some(r=>pointInRing(point,r));}
export function splitComponents(retained) {
  const nonempty=retained.filter(p=>polygonArea(p)>EPS);
  const anchor=nonempty.findIndex(p=>contains([.05,.05],p));
  return {anchor:anchor<0?null:nonempty[anchor], islands:nonempty.filter((p,i)=>i!==anchor)};
}
function closestOnSegment(p,a,b){const dx=b[0]-a[0],dy=b[1]-a[1];const d=dx*dx+dy*dy;const t=d?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/d)):0;return[a[0]+t*dx,a[1]+t*dy];}
function candidatesBetween(island,anchor) {
  const candidates=[];
  for(const p of island[0].slice(0,-1)) {
    const close=[];
    for(const ring of anchor) for(let i=0;i<ring.length-1;i++){const q=closestOnSegment(p,ring[i],ring[i+1]);const distance=Math.hypot(p[0]-q[0],p[1]-q[1]);if(distance>1e-6&&distance<38)close.push({a:p,b:q,length:distance});}
    close.sort((a,b)=>a.length-b.length);candidates.push(...close.slice(0,3));
  }
  return candidates.sort((a,b)=>a.length-b.length);
}
function bridgeShape(a,b,width){const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy),ux=dx/len,uy=dy/len,px=-uy*width/2,py=ux*width/2;const p=[a[0]-ux*width,a[1]-uy*width],q=[b[0]+ux*width,b[1]+uy*width];return[[[p[0]+px,p[1]+py],[q[0]+px,q[1]+py],[q[0]-px,q[1]-py],[p[0]-px,p[1]-py],[p[0]+px,p[1]+py]]];}
export function repairDesign(base) {
  let retained=base.retained;const bridges=[];const unresolved=[];
  const width=base.params.bridgeWidth;
  for(let step=0;step<12;step++) {
    const {anchor,islands}=splitComponents(retained);if(!islands.length)break;
    if(!anchor){unresolved.push('未找到与外框连接的保留材料');break;}
    const all=islands.flatMap(island=>candidatesBetween(island,anchor)).sort((a,b)=>a.length-b.length);
    let accepted=false;
    for(const candidate of all) {
      const polygon=clipping.intersection([bridgeShape(candidate.a,candidate.b,width)],PANEL_GEOMETRY);
      const added=clipping.difference(polygon,retained);
      if(area(added)<EPS)continue;
      if(base.params.protect&&area(clipping.intersection(added,PROTECTED))>EPS)continue;
      const proposed=clipping.union(retained,polygon);
      if(splitComponents(proposed).islands.length>=islands.length)continue;
      bridges.push({...candidate,width,polygon,added,areaAdded:area(added)});retained=proposed;accepted=true;break;
    }
    if(!accepted){unresolved.push(base.params.protect?'当前候选连接会改变保护区，未应用违规候选，等待人工调整。':'当前直桥候选无法完成连接，请调整纹样尺度或旋转。');break;}
  }
  return {...base,retained,cuts:clipping.difference(PANEL_GEOMETRY,retained),bridges,unresolved,repaired:true};
}
export function analyzeDesign(design) {
  const {islands}=splitComponents(design.retained),profile=PROFILES[design.params.material];
  const ratio=1-area(design.retained)/(PANEL.width*PANEL.height);
  const warnings=[];
  if(islands.length)warnings.push({type:'danger',title:`${islands.length} 处悬空保留块`,detail:'这些纸片未连接到外框，裁掉周围区域后会脱落。',code:'islands'});
  if(design.bridges.length&&design.params.bridgeWidth<profile.minimum)warnings.push({type:'warning',title:'连接桥宽度低于当前设定',detail:`已知修补桥宽 ${design.params.bridgeWidth.toFixed(1)} mm；当前工艺起始值 ${profile.minimum.toFixed(1)} mm，需调整并试制。`,code:'width'});
  if(ratio>.6)warnings.push({type:'warning',title:'镂空比例较高',detail:'仅依据面积作提示，不代表实际强度计算；请通过同批纸张试片确认。',code:'ratio'});
  const edgeHit=area(clipping.intersection(design.cuts,[rect(0,0,6,140),rect(84,0,6,140),rect(0,0,90,6),rect(0,134,90,6)]));
  if(edgeHit>EPS)warnings.push({type:'warning',title:'图案接近外框',detail:'部分切除区域进入 6 mm 边框参考区，请缩小纹样或调整旋转。',code:'frame'});
  for(const message of design.unresolved)warnings.push({type:'warning',title:'需要人工确认',detail:message,code:'unresolved'});
  return {islands,warnings,ratio,retainedArea:area(design.retained),addedArea:design.bridges.reduce((n,b)=>n+b.areaAdded,0),profile,geometryClear:!warnings.length};
}
export function panelSVG(design, {color='#fbf5e9',cutColor='none'}={}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="90mm" height="140mm" viewBox="0 0 90 140"><path d="${pathData(design.retained)}" fill="${color}" fill-rule="evenodd" stroke="${cutColor}" stroke-width=".1"/></svg>`;
}
export function cuttingSVG(design) {
  const drawing=pathData(design.cuts);
  const report=analyzeDesign(design);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="210mm" height="297mm" viewBox="0 0 210 297"><title>纹造工坊 · A4 双面板纸样</title><desc>单位毫米。100%比例打印两份组成四面灯罩。黑实线裁切，橙虚线折叠。需先试制。连接桥宽${design.params.bridgeWidth.toFixed(1)}毫米。</desc><rect width="210" height="297" fill="white"/><g fill="none" stroke="#222" stroke-width="0.15"><path d="M10 22H190V30H200V170H190V178H10Z M100 22V30 M100 170V178"/><g transform="translate(10 30)"><path d="${drawing}"/></g><g transform="translate(100 30)"><path d="${drawing}"/></g></g><g fill="none" stroke="#ab5f39" stroke-width=".15" stroke-dasharray="2 1"><path d="M10 30H190M10 170H190M100 30V170M190 30V170"/></g><g font-family="sans-serif" fill="#555" font-size="3"><text x="10" y="195">WENZAO / PRINT AT 100% / NO FIT TO PAGE</text><text x="10" y="201">2 identical sheets = 4 panels / 90 x 140 mm each</text><text x="10" y="207">Solid: cut. Dashed: fold. Right 10 mm strip: glue tab.</text><text x="10" y="213">Geometry: ${report.islands.length} disconnected / ${report.warnings.length} alerts. Paper trial required.</text><text x="10" y="221">100 mm calibration line</text></g><path d="M10 225H110M10 223V227M110 223V227" fill="none" stroke="#222" stroke-width=".2"/></svg>`;
}
