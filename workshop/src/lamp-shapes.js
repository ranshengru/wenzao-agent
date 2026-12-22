import clipping from 'polygon-clipping';

const close=ring=>[...ring,[...ring[0]]];
const path=multi=>multi.map(poly=>poly.map(r=>r.map(([x,y],i)=>`${i?'L':'M'}${x.toFixed(3)} ${y.toFixed(3)}`).join(' ')+'Z').join(' ')).join(' ');
const dot=(a,b)=>a.reduce((n,v,i)=>n+v*b[i],0);
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const add=(a,b)=>a.map((v,i)=>v+b[i]);
const mul=(a,s)=>a.map(v=>v*s);
const len=a=>Math.hypot(...a);
const unit=a=>mul(a,1/len(a));
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const polygon=points=>[close(points)];
const rectangle=(x,y,w,h)=>polygon([[x,y],[x+w,y],[x+w,y+h],[x,y+h]]);
const mapMulti=(multi,fn)=>multi.map(p=>p.map(r=>r.map(fn)));
function bounds(multi){const points=multi.flat(2);return {minX:Math.min(...points.map(p=>p[0])),maxX:Math.max(...points.map(p=>p[0])),minY:Math.min(...points.map(p=>p[1])),maxY:Math.max(...points.map(p=>p[1]))};}
export function lampSection(body){return Array.from({length:body.sides},(_,i)=>{const a=i/body.sides*Math.PI*2,r=body.section==='star'&&i%2?body.innerRatio:1;return [Math.sin(a)*r,Math.cos(a)*r*(body.section==='oval'?.42:1)];});}
function rowsFor(body,index,height,radius){
  const section=lampSection(body),v0=section[index],v1=section[(index+1)%section.length],tangent=unit(sub(v1,v0)),normal=[-tangent[1],tangent[0]],apothem=dot(v0,normal),left=dot(v0,tangent),right=dot(v1,tangent),rows=[];
  let flatY=0;
  body.profile.forEach(([y,r],i)=>{if(i){const [py,pr]=body.profile[i-1];flatY+=Math.hypot((y-py)*height,(r-pr)*radius*apothem);}rows.push({y:y*height,r:r*radius,flatY,left:left*r*radius,right:right*r*radius});});
  const minX=Math.min(...rows.map(r=>r.left)),maxX=Math.max(...rows.map(r=>r.right));
  return {rows,tangent,normal,apothem,minX,maxX};
}
function edgesAt(panel,y){
  const rows=panel.rows;let i=rows.findIndex((r,j)=>j>0&&y<=r.flatY+1e-8);if(i<1)i=rows.length-1;
  const a=rows[i-1],b=rows[i],t=Math.max(0,Math.min(1,(y-a.flatY)/(b.flatY-a.flatY)));
  return [a.left+(b.left-a.left)*t-panel.minX,a.right+(b.right-a.right)*t-panel.minX];
}
function pack(pieces){
  const pages=[];let page=[],x=14,y=40,rowHeight=0;
  for(const piece of pieces){const b=bounds(piece.outline),w=b.maxX-b.minX,h=b.maxY-b.minY;
    if(w>182+1e-6||h>234+1e-6)throw new Error('这个尺寸的展开纸片超出 A4，请减小高度或宽度。');
    if(x+w>196+1e-6){x=14;y+=rowHeight+12;rowHeight=0;}
    if(y+h>274+1e-6){if(page.length)pages.push(page);page=[];x=14;y=40;rowHeight=0;}
    page.push({...piece,x:x-b.minX,y:y-b.minY,bounds:b});x+=w+8;rowHeight=Math.max(rowHeight,h);
  }
  if(page.length)pages.push(page);return pages;
}

export function createShapedLampDesign(params,body,artwork){
  const radius=params.fullness*50,height=params.height,panels=[];
  for(let index=0;index<body.sides;index++){
    const data=rowsFor(body,index,height,radius),{rows,minX,maxX}=data,w=maxX-minX,h=rows.at(-1).flatY;
    const id=`P${String(index+1).padStart(2,'0')}`,linerId=`L${String(index+1).padStart(2,'0')}`,right=`J${String(index+1).padStart(2,'0')}`,left=`J${String((index+body.sides-1)%body.sides+1).padStart(2,'0')}`;
    const panel={...data,id,linerId,index,left,right,next:`P${String((index+1)%body.sides+1).padStart(2,'0')}`,flatWidth:w,flatHeight:h+body.fringe,bodyFlatHeight:h,foldYs:rows.slice(1,-1).map(r=>r.flatY),tabs:[]};
    let outer=[polygon([...rows.map(r=>[r.left-minX,r.flatY]),...rows.toReversed().map(r=>[r.right-minX,r.flatY])])];
    const rimDepth=body.rim==='plain'?0:Math.min(14,h*.09);
    if(rimDepth){const top=Array.from({length:33},(_,i)=>{const t=i/32,v=body.rim==='petal'?Math.sin(Math.PI*t):1-Math.abs((t*3)%1-.5)*2;return [w*t,rimDepth*(1-v)];});outer=clipping.intersection(outer,[polygon([...top,[w,h],[0,h]])]);}
    if(body.fringe){const [l,r]=edgesAt(panel,h),available=r-l,count=available>16?3:2,gap=Math.min(2,available*.1),strip=(available-gap*(count+1))/count,fringes=[];
      for(let k=0;k<count;k++)if(strip>1)fringes.push(rectangle(l+gap+(strip+gap)*k,h-.2,strip,body.fringe+.2));
      if(fringes.length)outer=clipping.union(outer,...fringes);
    }
    for(let j=1;j<rows.length;j++){
      const a=rows[j-1],b=rows[j],p0=[a.right-minX,a.flatY],p1=[b.right-minX,b.flatY],e=unit(sub(p1,p0)),length=len(sub(p1,p0)),trim=1.5;
      if(length<5)continue;
      let start=trim;if(a.flatY<rimDepth)start=Math.max(start,(rimDepth-a.flatY+1.5)/Math.max(e[1],.01));
      if(start>=length-trim)continue;
      const q0=add(p0,mul(e,start)),q1=add(p0,mul(e,length-trim)),out=[e[1],-e[0]],tabWidth=Math.min(7,w*.22),points=[add(q0,mul(out,-.2)),add(q1,mul(out,-.2)),add(q1,mul(out,tabWidth)),add(q0,mul(out,tabWidth))];
      panel.tabs.push({band:j-1,q0,q1,edge:e,out,width:tabWidth,polygon:polygon(points)});
    }
    panel.bodyOutline=outer;
    panel.cutOutline=panel.tabs.length?clipping.union(outer,...panel.tabs.map(t=>[t.polygon])):outer;
    if(panel.cutOutline.length!==1)throw new Error('纸片或胶舌未连通，请调整造型尺寸。');
    const safe=[],motifs=[];let bridges=0;
    for(let j=1;j<rows.length;j++){
      const start=Math.max(rows[j-1].flatY+4,j===1?rimDepth+4:0),end=rows[j].flatY-4,steps=params._singleBandArt?1:Math.max(1,Math.ceil((end-start)/65));
      for(let k=0;k<steps;k++){
        const y0=start+(end-start)*k/steps,y1=start+(end-start)*(k+1)/steps;if(y1-y0<12)continue;
        const [l0,r0]=edgesAt(panel,y0),[l1,r1]=edgesAt(panel,y1),space=Math.min(r0-l0,r1-l1)-8;
        if(space<6)continue;
        safe.push(polygon([[l0+4,y0],[r0-4,y0],[r1-4,y1],[l1+4,y1]]));
        const art=artwork(space,y1-y0,params,index+k),generated=art.holes;bridges+=art.bridgeCount||0;
        if(generated.length)motifs.push(mapMulti(generated,([x,y])=>{const [l,r]=edgesAt(panel,y+y0);return [l+4+x/space*(r-l-8),y+y0];}));
      }
    }
    let holes=[];if(motifs.length)holes=clipping.intersection(clipping.union(...motifs),outer,safe);
    panel.hangingHoles=[];
    if(body.placement==='suspend'&&index%Math.max(1,Math.floor(body.sides/4))===0){const y=Math.min(10,h*.1),[l,r]=edgesAt(panel,y);if(r-l>6){const hole=Array.from({length:20},(_,k)=>[(l+r)/2+1.4*Math.cos(k/20*Math.PI*2),y+1.4*Math.sin(k/20*Math.PI*2)]);panel.hangingHoles=[polygon(hole)];holes=holes.length?clipping.union(holes,panel.hangingHoles):panel.hangingHoles;}}
    panel.holes=holes;panel.retained=holes.length?clipping.difference(outer,holes):outer;
    if(panel.retained.length!==1||panel.retained[0].length<1)throw new Error('图案产生孤立纸片，请换一版构图。');
    const inset=rows.map(r=>{const margin=Math.min(4,(r.right-r.left)*.18);return {...r,left:r.left-minX+margin,right:r.right-minX-margin};});
    panel.linerOutline=clipping.intersection(outer,[polygon([...inset.map(r=>[r.left,r.flatY]),...inset.toReversed().map(r=>[r.right,r.flatY])])],[rectangle(-20,5,w+40,h-10)]);
    if(panel.hangingHoles.length)panel.linerOutline=clipping.difference(panel.linerOutline,panel.hangingHoles);
    panel.bridgeCount=bridges;
    panels.push(panel);
  }
  const pages=pack(panels.map(p=>({id:p.id,index:p.index,outline:p.cutOutline}))),linerPages=pack(panels.map(p=>({id:p.linerId,index:p.index,outline:p.linerOutline})));
  const guidePages=1,form=params._form;
  return {type:'faceted-lamp',structure:'faceted',body,params:Object.fromEntries(Object.entries(params).filter(([k])=>!k.startsWith('_'))),form,radius,height,width:radius*2,widthLabel:'外接直径',sides:body.sides,count:body.sides,panels,pages,linerPages,guidePages,printPageCount:pages.length+linerPages.length+guidePages,folds:[],creaseClearance:4,flatWidth:Math.max(...panels.map(p=>p.flatWidth)),flatHeight:Math.max(...panels.map(p=>p.flatHeight)),topOpening:body.profile[0][1]*radius*2,bottomOpening:body.profile.at(-1)[1]*radius*2,color:params._color,seams:panels.map(p=>({id:p.right,from:p.id,to:p.next,tabCount:p.tabs.length})),bridgeCount:panels.reduce((n,p)=>n+p.bridgeCount,0),holesPath:panels.map(p=>path(p.holes))};
}

export function shapedLampPoint(d,index,x,y,roll=1,inside=0,isTab=false){
  const p=d.panels[index],nx=x+p.flatWidth/2,rows=p.rows;let yy=d.height/2,zz=p.apothem*rows[0].r,angle=0;
  for(let j=1;j<rows.length;j++){const a=rows[j-1],b=rows[j],span=b.flatY-a.flatY,used=Math.max(0,Math.min(span,y-a.flatY));angle=-Math.atan2((b.r-a.r)*p.apothem,b.y-a.y)*roll;yy-=used*Math.cos(angle);zz-=used*Math.sin(angle);if(y<=b.flatY)break;}
  if(y>p.bodyFlatHeight){yy-=(y-p.bodyFlatHeight)*Math.cos(angle);zz-=(y-p.bodyFlatHeight)*Math.sin(angle);}
  yy+=inside*Math.sin(angle);zz-=inside*Math.cos(angle);const tx=nx+p.minX;
  const point=[p.tangent[0]*tx+p.normal[0]*zz,yy,p.tangent[1]*tx+p.normal[1]*zz];
  if(isTab&&roll>=.999){
    const tab=p.tabs.find(t=>{const delta=sub([nx,y],t.q0),along=dot(delta,t.edge),away=dot(delta,t.out);return along>=-2&&along<=len(sub(t.q1,t.q0))+2&&away>-.25;});
    if(tab){const delta=sub([nx,y],tab.q0),along=dot(delta,tab.edge),away=dot(delta,tab.out),a=shapedLampPoint(d,index,tab.q0[0]-p.flatWidth/2,tab.q0[1],1),b=shapedLampPoint(d,index,tab.q1[0]-p.flatWidth/2,tab.q1[1],1),edge=unit(sub(b,a)),next=d.panels[(index+1)%d.count],r0=next.rows[tab.band],r1=next.rows[tab.band+1],theta=-Math.atan2((r1.r-r0.r)*next.apothem,r1.y-r0.y),normal=[next.normal[0]*Math.cos(theta),-Math.sin(theta),next.normal[1]*Math.cos(theta)],into=unit(cross(normal,edge));return add(add(a,mul(edge,along)),add(mul(into,away),mul(normal,-inside)));}
  }
  return point;
}

export function shapedSheetSVG(d,page,frame,{liner=false,cutouts=true}={}){
  const pages=liner?d.linerPages:d.pages;if(!pages[page])throw new Error('纸样页不存在');
  const content=pages[page].map(placed=>{const p=d.panels[placed.index],outline=liner?p.linerOutline:p.cutOutline,folds=p.foldYs.map((y,i)=>{const [l,r]=edgesAt(p,y);return `<path d="M${l} ${y}H${r}" fill="none" stroke="#ae793b" stroke-width=".25" stroke-dasharray="1.8 1"/><text x="${(l+r)/2}" y="${y-1}" text-anchor="middle" font-size="2">F${i+1}</text>`;}).join('');
    const tabs=liner?'':p.tabs.map(t=>`<path d="${path([t.polygon])}" fill="#ece8dc"/><path d="M${t.q0.join(' ')}L${t.q1.join(' ')}" fill="none" stroke="#ae793b" stroke-width=".25" stroke-dasharray="1.8 1"/>`).join('');
    return `<g transform="translate(${placed.x} ${placed.y})" font-family="sans-serif" fill="#425842"><path d="${path(outline)}" fill="${liner?'#f2eee4':'white'}" stroke="#324b3a" stroke-width=".25"/>${tabs}${!liner&&cutouts?`<path d="${path(p.holes)}" fill="#dfe3d5" stroke="#324b3a" stroke-width=".17" fill-rule="evenodd"/>`:''}${folds}<text x="${(placed.bounds.minX+placed.bounds.maxX)/2}" y="${placed.bounds.minY-2}" text-anchor="middle" font-size="2.5">${liner?p.linerId+' ↑':p.id+' · '+p.right}</text></g>`;
  }).join('');
  return frame(d,`${d.body.name} / ${liner?'内衬模板':cutouts?'外壳纸片':'无镂空试折'}`,page,content,pages.length,liner?'复描到透光纸｜按同号外壳贴背面｜折线同位｜胶接边留空':cutouts?'实线裁切｜淡绿镂空去除｜灰胶舌保留｜橙虚线折叠':'只裁外轮廓｜保留胶舌｜本版不含内部镂空');
}
export function shapedGuideSVG(d,frame){
  const vertices=lampSection(d.body).map(([x,z])=>[105+x*d.radius*d.body.profile.at(-1)[1],100+z*d.radius*d.body.profile.at(-1)[1]]),labels=d.panels.map((p,i)=>`<text x="${vertices[i][0]}" y="${vertices[i][1]-3}" font-size="2.2" text-anchor="middle">${p.right}</text>`).join('');
  return frame(d,`${d.body.name} / 定位与接缝`,0,`<g fill="#344c3b" font-family="sans-serif"><path d="${path([polygon(vertices)])}" fill="#f3f0e7" stroke="#344c3b" stroke-width=".35"/>${labels}<text x="14" y="190" font-size="3">${d.count} 片外壳按 P01 → P${String(d.count).padStart(2,'0')} 顺序连接。</text><text x="14" y="201" font-size="3">每片右侧 J 编号胶舌，贴到下一片左边背面。</text><text x="14" y="212" font-size="3">L 编号内衬对应同号 P 外壳，沿同位横折线预折。</text><text x="14" y="225" font-size="3">定位图不是底座或承重结构；纸材与站立仍需实物试作。</text><text x="14" y="238" font-size="3">${d.body.placement==='suspend'?'穿线孔吊纸壳；成品悬挂 LED 与吊点独立，纸壳不承重。':'成品电池 LED 独立放置，按实物核对开口和光源间距。'}</text></g>`,1,'按100%打印｜仅用于识别片号、接缝与位置');
}

export function lampBodyThumbnail(body){
  const radius=45,height=body.defaultHeight*.55,section=lampSection(body),project=([x,y,z])=>[90+x*.8+z*.45,18+y-z*.24],faces=[];
  for(let i=0;i<section.length;i++)for(let j=1;j<body.profile.length;j++){const [y0,r0]=body.profile[j-1],[y1,r1]=body.profile[j],a=section[i],b=section[(i+1)%section.length],verts=[[a[0]*r0*radius,y0*height,a[1]*r0*radius],[b[0]*r0*radius,y0*height,b[1]*r0*radius],[b[0]*r1*radius,y1*height,b[1]*r1*radius],[a[0]*r1*radius,y1*height,a[1]*r1*radius]];faces.push({z:verts.reduce((n,v)=>n+v[2],0),points:verts.map(project),shade:i%3});}
  faces.sort((a,b)=>a.z-b.z);const colors=['#d8c4a0','#ead9b5','#bfaa86'];
  const drawing=faces.map(f=>`<polygon points="${f.points.map(v=>v.join(',')).join(' ')}" fill="${colors[f.shade]}" stroke="#a18d6b" stroke-width=".4"/>`).join('');
  const fringe=body.fringe?Array.from({length:7},(_,i)=>`<path d="M${64+i*8} ${18+height}v19" stroke="#d8c4a0" stroke-width="3"/>`).join(''):'';
  return `<svg viewBox="0 0 180 ${Math.ceil(height+50)}" aria-hidden="true">${drawing}${fringe}</svg>`;
}
