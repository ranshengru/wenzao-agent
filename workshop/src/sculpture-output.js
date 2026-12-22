import {buildFacetTopology} from './facet-topology.js';

const escapeXML=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
export const SCULPTURE_COLORS={ivory:{name:'月白',paper:'#e9dfc9',accent:'#b38d57'},amber:{name:'蜜杏',paper:'#d9a56b',accent:'#72513e'},blush:{name:'烟粉',paper:'#e0c5c0',accent:'#98706d'},moss:{name:'雾青',paper:'#99b4a7',accent:'#536e61'}};
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const length=a=>Math.hypot(...a);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const dot=(a,b)=>a.reduce((n,v,i)=>n+v*b[i],0);
const rgb=hex=>hex.match(/[a-f\d]{2}/gi).map(v=>parseInt(v,16));
const shade=(hex,light)=>'rgb('+rgb(hex).map(v=>Math.round(Math.min(255,Math.max(0,v*light)))).join(',')+')';

/** Project the actual mesh to a lightweight, shaded gallery thumbnail. */
export function sculptureThumbnail(model,{color=model.params.color,label='纸艺造型',width=400,height=320}={}){
  const palette=SCULPTURE_COLORS[color]||SCULPTURE_COLORS.ivory;
  const ay=-.48,ax=.22;
  const rotate=([x,y,z])=>{const X=x*Math.cos(ay)+z*Math.sin(ay),Z=-x*Math.sin(ay)+z*Math.cos(ay);return [X,y*Math.cos(ax)-Z*Math.sin(ax),y*Math.sin(ax)+Z*Math.cos(ax)];};
  const triangles=[];
  for(const part of model.parts){
    const vertices=part.vertices.map(rotate);
    for(const face of part.faces){const points=face.map(i=>vertices[i]),normal=cross(sub(points[1],points[0]),sub(points[2],points[0]));const magnitude=length(normal);if(magnitude<1e-8)continue;
      // Closed parts are outward oriented; open paper leaves remain double sided.
      if(normal[2]<0)continue;
      const light=.72+.31*Math.max(0,dot(normal,[-.4,.7,.6])/magnitude);
      triangles.push({points,depth:points.reduce((n,p)=>n+p[2],0)/3,fill:shade(part.role==='accent'?palette.accent:palette.paper,light)});
    }
  }
  triangles.sort((a,b)=>a.depth-b.depth);
  const all=model.parts.flatMap(part=>part.vertices.map(rotate));
  const minX=Math.min(...all.map(p=>p[0])),maxX=Math.max(...all.map(p=>p[0])),minY=Math.min(...all.map(p=>p[1])),maxY=Math.max(...all.map(p=>p[1]));
  const scale=Math.min((width-80)/(maxX-minX||1),(height-65)/(maxY-minY||1));
  const project=p=>[(p[0]-(minX+maxX)/2)*scale+width/2,(-(p[1]-(minY+maxY)/2))*scale+height/2-5];
  return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeXML(label)}实际三维网格预览"><ellipse cx="${width/2}" cy="${height-22}" rx="${Math.min(115,(maxX-minX)*scale*.36)}" ry="9" fill="#435147" opacity=".08"/>${triangles.map(t=>`<polygon points="${t.points.map(p=>project(p).map(n=>n.toFixed(2)).join(',')).join(' ')}" fill="${t.fill}" stroke="${t.fill}" stroke-width=".35" stroke-linejoin="round"/>`).join('')}</svg>`;
}

/** Each printed triangle is an independent piece; edge IDs and assembly order use the lesson topology. */
export function flattenSculpture(model,{partIndices=model.parts.map((_,index)=>index)}={}){
  const pieces=[],components=[];let shortEdges=0;
  for(const partIndex of partIndices){
    const part=model.parts[partIndex];
    if(!part)throw new Error('所选组件不存在，请重新选择造型');
    const topology=buildFacetTopology(part,partIndex),orderByFace=new Map(topology.order.map(node=>[node.face,node]));
    const treeSteps=topology.order.slice(1).map(node=>({sequence:node.sequence+1,parentFaceId:`${partIndex+1}.${node.parent+1}`,faceId:`${partIndex+1}.${node.face+1}`,edgeId:node.edge.id}));
    const closurePairs=topology.closureEdges.map(edge=>({edgeId:edge.id,faceIds:edge.faces.map(faceIndex=>`${partIndex+1}.${faceIndex+1}`),tabFaceId:`${partIndex+1}.${edge.faces[0]+1}`}));
    components.push({id:part.id,name:part.name,partIndex,faceIds:topology.order.map(node=>`${partIndex+1}.${node.face+1}`),treeSteps,closurePairs,
      closureEdges:topology.closureEdges.map(edge=>edge.id),boundaryEdges:topology.boundaryEdges.map(edge=>edge.id)});
    for(const [faceIndex,face] of part.faces.entries()){
      const world=face.map(i=>part.vertices[i]),ab=length(sub(world[1],world[0])),ac=length(sub(world[2],world[0])),bc=length(sub(world[2],world[1]));
      if(Math.min(ab,ac,bc)<4)shortEdges++;
      const cx=(ac*ac+ab*ab-bc*bc)/(2*ab),cy=Math.sqrt(Math.max(0,ac*ac-cx*cx));
      if(ab<1e-7||cy<1e-7)throw new Error('模型包含不能展开的退化面片');
      const points=[[0,0],[ab,0],[cx,cy]],tabs=[],edges=[],node=orderByFace.get(faceIndex);
      for(let e=0;e<3;e++){
        const key=[face[e],face[(e+1)%3]].sort((a,b)=>a-b).join(':'),edge=topology.edges.get(key);
        const a=points[e],b=points[(e+1)%3],dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy),n=[dy/l,-dx/l];
        const tab=edge.faces.length===2&&(edge.tree?edge.childFace===faceIndex:edge.faces[0]===faceIndex);
        if(tab){const height=Math.min(4,l*.11),inset=Math.min(2,l*.18);tabs.push([[a[0]+dx/l*inset,a[1]+dy/l*inset],[a[0]+dx/l*inset+n[0]*height,a[1]+dy/l*inset+n[1]*height],[b[0]-dx/l*inset+n[0]*height,b[1]-dy/l*inset+n[1]*height],[b[0]-dx/l*inset,b[1]-dy/l*inset]]);}
        edges.push({id:edge.id,a,b,paired:edge.faces.length===2,tree:edge.tree,tab,label:[(a[0]+b[0])/2-n[0]*1.6,(a[1]+b[1])/2-n[1]*1.6]});
      }
      const all=[...points,...tabs.flat()],minX=Math.min(...all.map(p=>p[0])),maxX=Math.max(...all.map(p=>p[0])),minY=Math.min(...all.map(p=>p[1])),maxY=Math.max(...all.map(p=>p[1]));
      pieces.push({id:`${partIndex+1}.${faceIndex+1}`,part:part.name,partIndex,points,tabs,edges,sequence:node.sequence,parentFace:node.parent<0?'':`${partIndex+1}.${node.parent+1}`,parentEdgeId:node.edge?.id||'',minX,minY,width:maxX-minX,height:maxY-minY});
    }
  }
  const pages=[];let page=[],x=10,y=35,row=0;
  for(const piece of pieces){
    let w=piece.width+7,h=piece.height+8,rotate=false;
    const rotatedWidth=piece.height+7,rotatedHeight=piece.width+8;
    const fitsA4=(width,height)=>width<=190&&height<=237;
    const currentFit=fitsA4(w,h),rotatedFit=fitsA4(rotatedWidth,rotatedHeight);
    const currentPressure=Math.max(w/190,h/237),rotatedPressure=Math.max(rotatedWidth/190,rotatedHeight/237);
    if((!currentFit&&rotatedFit)||(currentFit&&rotatedFit&&rotatedPressure+.02<currentPressure)){w=rotatedWidth;h=rotatedHeight;rotate=true;}
    if(w>190||h>237)throw new Error('有面片超出 A4 可打印范围，请减小模型尺寸');
    if(x+w>200){x=10;y+=row;row=0;}
    if(y+h>272){pages.push(page);page=[];x=10;y=35;row=0;}
    page.push({...piece,x,y,rotate});x+=w;row=Math.max(row,h);
  }
  if(page.length)pages.push(page);
  return {pages,faceCount:pieces.length,shortEdges,components,partIndices:[...partIndices]};
}

export function sculptureSheetSVG(model,layout,pageIndex=0,name='纸艺造型',scopeLabel='全模型',tutorialURL=''){
  const page=layout.pages[pageIndex];if(!page)throw new Error('展开页不存在');
  const treeEdges=layout.components.reduce((sum,item)=>sum+Math.max(0,item.faceIds.length-1),0),closureEdges=layout.components.reduce((sum,item)=>sum+item.closureEdges.length,0);
  const poly=points=>points.map(p=>p.map(n=>n.toFixed(3)).join(',')).join(' ');
  const pieces=page.map(piece=>{
    const smallDimension=Math.min(piece.width,piece.height);
    const edgeFont=Math.min(2.9,Math.max(1.4,smallDimension*.075));
    const faceFont=Math.min(3.6,Math.max(1.8,smallDimension*.092));
    const stepFont=Math.min(2.4,Math.max(1.2,smallDimension*.06));
    const centerX=(piece.points.reduce((n,p)=>n+p[0],0)/3).toFixed(3),centerY=(piece.points.reduce((n,p)=>n+p[1],0)/3).toFixed(3);
    const stepX=(Number(centerX)+(piece.rotate?faceFont*1.5:0)).toFixed(3),stepY=(Number(centerY)+(piece.rotate?0:faceFont*1.5)).toFixed(3);
    const readable=(x,y,content)=>`<g transform="${piece.rotate?`rotate(-90 ${x} ${y})`:''}">${content}</g>`;
    return `<g aria-label="${escapeXML(piece.id)}，逐片装配顺序 ${piece.sequence+1}${piece.parentEdgeId?`，对接边 ${piece.parentEdgeId}`:'，基准面'}" transform="translate(${piece.x.toFixed(3)} ${piece.y.toFixed(3)}) ${piece.rotate?`translate(${piece.height.toFixed(3)} 0) rotate(90)`:''} translate(${(-piece.minX+2).toFixed(3)} ${(-piece.minY+2).toFixed(3)})">${piece.tabs.map(tab=>`<polygon points="${poly(tab)}" fill="#f1e6d5" stroke="#444" stroke-width=".13"/>`).join('')}<polygon points="${poly(piece.points)}" fill="white" stroke="#222" stroke-width=".13"/>${piece.edges.map(edge=>`<path d="M${edge.a.join(',')}L${edge.b.join(',')}" fill="none" stroke="${edge.tab?'#a97544':'#222'}" stroke-width=".15" ${edge.tab?'stroke-dasharray="1 .6"':''}/>${edge.paired?readable(edge.label[0].toFixed(3),edge.label[1].toFixed(3),`<text x="${edge.label[0].toFixed(3)}" y="${edge.label[1].toFixed(3)}" text-anchor="middle" font-family="sans-serif" font-size="${edgeFont.toFixed(2)}" fill="#665541" stroke="white" stroke-width=".7" paint-order="stroke">${edge.id}</text>`):''}`).join('')}${readable(centerX,centerY,`<text x="${centerX}" y="${centerY}" text-anchor="middle" dominant-baseline="central" font-family="sans-serif" font-size="${faceFont.toFixed(2)}" font-weight="600" fill="#374c40" stroke="white" stroke-width=".8" paint-order="stroke">${piece.id}</text>`)}${piece.sequence>0&&smallDimension>9?readable(stepX,stepY,`<text x="${stepX}" y="${stepY}" text-anchor="middle" font-family="sans-serif" font-size="${stepFont.toFixed(2)}" fill="#8a795f">步 ${piece.sequence+1}</text>`):''}</g>`;
  }).join('');
  const tutorialLabel=/^https?:\/\//.test(tutorialURL)?`<text x="10" y="31" font-size="2.1">3D 逐片装配演示：${escapeXML(tutorialURL)}</text>`:'';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="210mm" height="297mm" viewBox="0 0 210 297"><title>${escapeXML(name)} · ${escapeXML(scopeLabel)} · A4 面片 ${pageIndex+1}/${layout.pages.length}</title><rect width="210" height="297" fill="white"/><g font-family="sans-serif" fill="#333"><text x="10" y="12" font-size="4">纹造工坊 / ${escapeXML(name)} · ${escapeXML(scopeLabel)}</text><text x="10" y="19" font-size="2.8">A4 面片 ${pageIndex+1} / ${layout.pages.length} · 打印 100% · 单位 mm</text><text x="10" y="25" font-size="2.35">${layout.faceCount} 个独立面片 · 实线裁切 · 橙色虚线折胶舌 · 同号边粘接</text>${tutorialLabel}</g><g font-family="sans-serif" fill="#6b745e" font-size="2.25"><text x="128" y="11">面片号 1.9：第1组件第9片</text><text x="128" y="16">边号 1-3：同号边对位粘接</text><text x="128" y="21">步 N：装配顺序；无步号为基准片</text></g>${pieces}<g font-family="sans-serif" fill="#555" font-size="2.5"><text x="10" y="280">逐片对位：${treeEdges} 条树边；最后处理 ${closureEdges} 条闭合边。数字纸样尚未实物验证。</text><text x="10" y="285">100 mm 校准线</text></g><path d="M95 284H195M95 282V286M195 282V286" stroke="#222" stroke-width=".2" fill="none"/></svg>`;
}

export function sculpturePrintDocument(model,name,{tutorialURL='',partIndices=null,scopeLabel='全模型'}={}){
  const layout=flattenSculpture(model,partIndices?{partIndices}:{});
  const treeEdges=layout.components.reduce((sum,item)=>sum+item.treeSteps.length,0);
  const closureEdges=layout.components.reduce((sum,item)=>sum+item.closurePairs.length,0);
  const scoped=partIndices?.length===1,component=scoped?model.parts[partIndices[0]]:null;
  const scope=scoped?`单组件试片：${component.name}`:'完整造型草案';
  const safeTutorialURL=/^https?:\/\//.test(tutorialURL)?tutorialURL:'';
  const tutorial=safeTutorialURL?`<p class="screen-only"><a href="${escapeXML(safeTutorialURL)}" target="_blank" rel="noopener noreferrer">打开这个造型的 3D 逐片装配演示 ↗</a>。纸样与演示使用同一组件、面片和共享边编号。</p>`:'';
  const offlineAssemblyGuide=layout.components.map(item=>`<section class="assembly-guide-component"><h2>${escapeXML(item.name)} · 离线装配对照</h2><p>先找到基准面片 <b>${item.faceIds[0]}</b>。每一步按面片号与同号共享边对位；橙色胶舌所在面片是贴合侧。以下顺序来自数字拓扑，不代表接缝已通过实物验证。</p><h3>逐片对位 · ${item.treeSteps.length} 条装配树边</h3><ol>${item.treeSteps.map(step=>`<li>第 ${step.sequence} 步：拿面片 <b>${step.faceId}</b>，将边 <b>${step.edgeId}</b> 对到已装配面片 <b>${step.parentFaceId}</b> 的同号边。</li>`).join('')}</ol><h3>最后闭合 · ${item.closurePairs.length} 条闭合边</h3><ol>${item.closurePairs.map(pair=>`<li>对接面片 <b>${pair.faceIds[0]}</b> 与 <b>${pair.faceIds[1]}</b> 的边 <b>${pair.edgeId}</b>；纸样胶舌在面片 <b>${pair.tabFaceId}</b>。</li>`).join('')}</ol></section>`).join('');
  return `<!doctype html>
<html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeXML(name)} · A4 面片试作纸样</title>
<style>
@page{size:A4;margin:0}*{box-sizing:border-box}body{margin:0;background:#e9e5dc;color:#294637;font-family:system-ui,sans-serif}
aside{max-width:800px;margin:28px auto;padding:24px;background:#fffdf6;line-height:1.8}h1{font-size:24px}
.print-actions{display:flex;gap:10px;flex-wrap:wrap}.print-action,.guide-action{border:0;border-radius:8px;padding:12px 18px;background:#294637;color:white;font:600 16px system-ui,sans-serif;cursor:pointer}.guide-action{background:#f0ece1;color:#294637;border:1px solid #c9c5b7}
.offline-assembly-guide{margin-top:24px}.assembly-guide-component{width:auto;height:auto;margin:16px 0;padding:20px;background:#fff;border:1px solid #d8d6cc;border-radius:8px;line-height:1.55;break-after:auto}.assembly-guide-component h2{margin-top:0}.assembly-guide-component h3{margin-bottom:6px}.assembly-guide-component ol{padding-left:24px}.assembly-guide-component li{margin-bottom:5px}
section.pattern-sheet{width:210mm;height:297mm;margin:20px auto;background:white;break-after:page}svg{display:block;width:210mm;height:297mm}
@media print{
 body{background:white}aside{display:none}section.pattern-sheet{margin:0}
 body.printing-guide aside{display:block;max-width:none;margin:0;padding:12mm;background:white}
 body.printing-guide .paper-title,body.printing-guide .print-intro,body.printing-guide .print-actions,body.printing-guide .screen-only,body.printing-guide .offline-assembly-guide>summary{display:none}
 body.printing-guide section.pattern-sheet{display:none}
 body.printing-guide .offline-assembly-guide{display:block}
 body.printing-guide .assembly-guide-component{width:auto;height:auto;margin:0;padding:0;border:0;border-radius:0;background:white;break-after:page}
 body.printing-guide .assembly-guide-component:last-child{break-after:auto}
}
</style>
<aside>
  <h1 class="paper-title">${escapeXML(name)} · A4 面片试作纸样</h1>
  <div class="print-actions"><button class="print-action" type="button" onclick="window.print()">打印纸样 / 另存为 PDF</button><button class="guide-action" type="button" onclick="window.printAssemblyGuide()">打印装配对照（可选 A4）</button></div>
  <div class="print-intro"><p>${scope}：${layout.faceCount} 个独立三角片，排在 ${layout.pages.length} 张 A4 纸样上。只需普通 A4 幅面，不需要 A3 或特殊尺寸；本造型按上方页数打印，手工制作还需剪刀和胶水或胶带。选择“打印纸样”后，纸张选 A4、缩放选 100%（实际大小），关闭“适应页面”；也可另存为 PDF。装配对照可直接在此离线查看，不必另打印；如需纸质对照，再单独打印 A4。打印后先量 100 mm 校准线。面片号“组件.面片”用于认片，边号“组件-边”相同则对位粘接；片上的“步 N”是装配顺序，无步号的是基准片。橙色虚线是胶舌折线，先折舌再粘接。</p><p>这些是分开裁切的面片，不是一整张连续展开网。装配对照可离线查看或另选一张 A4 打印。当前数字装配树含 ${treeEdges} 条逐片对位边和 ${closureEdges} 条闭合边。${scoped?'本文件只含一个组件，不含组件间连接，也不代表整模可装配。':'多组件间的位置仍按模型示意；定位接头、纸张强度、粘贴公差和完整实物装配尚未验证。'}</p><p>${layout.shortEdges?`软件标记 ${layout.shortEdges} 个三角面含短于 4 mm 的边；请先检查小面片能否裁切和粘合。`:''}4 mm 是数字初筛值，不是通用可制作标准。建议先试作一个组件并记录结果。${tutorial}</p><p>模型：${escapeXML(model.params.model)}；尺寸参考 ${model.params.size} mm。纸样与装配对照都没有实物验证记录。</p></div>
  <details class="offline-assembly-guide"><summary>离线查看逐步装配对照（不需要网络）</summary>${offlineAssemblyGuide}</details>
</aside>
<script>window.printAssemblyGuide=()=>{const guide=document.querySelector('.offline-assembly-guide');guide.open=true;document.body.classList.add('printing-guide');window.print()};window.addEventListener('afterprint',()=>{document.body.classList.remove('printing-guide');const guide=document.querySelector('.offline-assembly-guide');if(guide)guide.open=false});</script>
${layout.pages.map((_,i)=>`<section class="pattern-sheet">${sculptureSheetSVG(model,layout,i,name,scoped?component.name:scopeLabel,safeTutorialURL)}</section>`).join('')}
</html>`;
}

export function sculptureOBJ(model,name='WENZAO'){
  let offset=1;const rows=[`# ${name.replace(/[\r\n]/g,' ')}`, '# WENZAO procedural paper sculpture. Units: millimeters. Assembly not validated.'];
  for(const part of model.parts){rows.push(`o ${part.id}`);for(const v of part.vertices)rows.push('v '+v.map(n=>n.toFixed(6)).join(' '));for(const face of part.faces)rows.push('f '+face.map(i=>i+offset).join(' '));offset+=part.vertices.length;}
  return rows.join('\n')+'\n';
}
