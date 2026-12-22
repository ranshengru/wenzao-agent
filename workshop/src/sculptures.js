const families=['生灵','花与海','折与光','幻想建筑'];
const palette={ivory:'#eadfca',amber:'#d99b4d',blush:'#d98d91',moss:'#819875'};
const accents={ivory:'#b38151',amber:'#6d776c',blush:'#718f86',moss:'#d4bd83'};

export const SCULPTURE_MODELS=[
  {id:'a4-star-lantern',name:'星棱双锥纸艺件',en:'A4 STAR BIPYRAMID',family:'折与光',description:'A4 参数化闭合双锥纸艺候选；默认 12 个独立三角面片，尚未打印或试装。',difficulty:'待试作',method:'六扇区环向面片连接上下尖点；默认 12 片，可用细节滑杆增加到 18 片。',notes:'纸材、胶舌、闭合和完整实物装配尚未验证；模型不含灯座、光源或电气结构。',color:'#e4c779',accent:'#bd8550',a4Candidate:false},
  {id:'moon-jelly',name:'海月水母',en:'MOON JELLY',family:'生灵',description:'圆穹伞盖下垂着轻摆的短触腕，像把一片潮汐折进灯影。',difficulty:'中等',method:'伞盖与触腕分件成形，环向折面组成半穹。',notes:'触腕与伞盖的拼接方式、纸张回弹和悬挂状态仍待试装。',color:'#e9d8bb',accent:'#c58e9b'},
  {id:'roaming-whale',name:'远游鲸',en:'ROAMING WHALE',family:'生灵',description:'长梭形鲸身、分叉尾鳍与胸鳍构成清晰的游动剪影。',difficulty:'中等',method:'鲸身沿纵向收分，尾鳍和胸鳍作为独立折片拼接。',notes:'鳍片与主体的连接强度尚未通过实物试片验证。',color:'#b8c6bd',accent:'#d8b985'},
  {id:'moon-fox',name:'月狐',en:'MOON FOX',family:'生灵',description:'尖耳、细吻和回旋的蓬尾形成一只侧身守望的狐形。',difficulty:'较高',method:'头、耳、四肢与卷尾分件组合，主体采用长截面收分。',notes:'细耳和卷尾需要独立裁片与连接设计，当前仅为数字造型。',color:'#d5ad8b',accent:'#a97953'},
  {id:'brocade-koi',name:'锦鲤',en:'BROCADE KOI',family:'生灵',description:'流线鱼身配分叉尾鳍与侧鳍，身体轴线带出前游姿态。',difficulty:'中等',method:'纵向鱼身分段收分，鳍片独立拼接，鳞片为少量浮雕片。',notes:'鳞片和鳍片的制作方法仍需根据纸材与工具试作。',color:'#d77d62',accent:'#ead7ae'},
  {id:'fold-butterfly',name:'蝴蝶',en:'FOLD BUTTERFLY',family:'生灵',description:'四片有棱线的翼面展开，前后翅大小不同，轮廓一眼可辨。',difficulty:'中等',method:'四翼与躯干分件，翼面用折线分区形成低多边形层次。',notes:'翅面折痕和躯干连接仍待纸样验证。',color:'#a9b6a0',accent:'#d8a179'},
  {id:'lotus-lantern',name:'莲花',en:'LOTUS LANTERN',family:'花与海',description:'宽阔的外瓣托起两层渐短花瓣，瓣尖朝上围成明显的盛放花杯。',difficulty:'较高',method:'外、中、内三层花瓣径向分件叠合，花心与短花蕊置于中央。',notes:'瓣片数量和叠装顺序需通过纸样确认，不代表可直接制作。',color:'#e6c8bd',accent:'#c89b68'},
  {id:'spiral-nautilus',name:'海螺',en:'SPIRAL NAUTILUS',family:'花与海',description:'逐渐放大的螺旋壳管围出醒目的卷曲生长线。',difficulty:'较高',method:'壳体由连续多边截面沿螺旋路径扫掠，口部单独收边。',notes:'连续螺旋纸片的裁切、弯折和接缝仍待试作。',color:'#c5aa87',accent:'#ede0c7'},
  {id:'cloud-bloom',name:'云朵',en:'CLOUD BLOOM',family:'花与海',description:'圆润起伏的云朵轮廓从中心向前后鼓起，呈现饱满体积。',difficulty:'入门',method:'同一云形轮廓沿厚度分层鼓起，形成封闭的数字网格。',notes:'数字网格未验证悬挂或自立表现。',color:'#d9ded3',accent:'#b7c2ad'},
  {id:'origami-starburst',name:'折纸星芒',en:'ORIGAMI STARBURST',family:'折与光',description:'尖瓣在厚薄不同的前后面间交替，中心向外汇聚成星芒。',difficulty:'中等',method:'前后中心面与放射尖瓣构成封闭折面多面体。',notes:'折线位置和拼接余量仍需展开草案与纸样核验。',color:'#e4c779',accent:'#bd8550'},
  {id:'spiral-leaf-lamp',name:'旋叶灯',en:'SPIRAL LEAF',family:'折与光',description:'多道窄缝环绕在椭球灯形上，封闭的纸色曲带沿高度缓慢旋升。',difficulty:'较高',method:'多片闭合薄带分件环绕成形，带间留缝形成透光边界。',notes:'曲带连接、纸材遮光率与实际透光效果尚未验证。',color:'#d8d2ba',accent:'#9aab84'},
  {id:'fold-mountain-orb',name:'折山球',en:'FOLDED MOUNTAIN',family:'折与光',description:'环向交替折脊与纵向起伏共同组成近球形的褶皱地貌。',difficulty:'较高',method:'褶皱球面由环向折脊和分层径向变化生成。',notes:'这是数字折面造型，不是可承力球壳或强度模型。',color:'#b8aa91',accent:'#89977d'},
  {id:'mushroom-cap',name:'蘑菇',en:'MUSHROOM CAP',family:'幻想建筑',description:'宽檐菌盖覆在收腰菌柄上，盖沿有轻微起伏，轮廓亲切易认。',difficulty:'中等',method:'菌盖与菌柄分件，菌盖使用环向折面和少量点状片。',notes:'菌盖悬挑和菌柄连接仍需实物支撑验证。',color:'#d7a078',accent:'#f0dfbb'},
  {id:'flying-saucer',name:'飞碟',en:'FLYING SAUCER',family:'幻想建筑',description:'宽扁舷缘、上下盘体和高起座舱形成经典飞碟剪影。',difficulty:'中等',method:'上下盘体分层叠合，环形舷缘和座舱独立拼装。',notes:'仅为装配外观概念，未包含电气或光源结构。',color:'#b8c0b5',accent:'#9bc0ba'},
  {id:'pagoda-glow',name:'宝塔',en:'PAGODA GLOW',family:'幻想建筑',description:'逐层收小的塔身托起宽檐翘角，顶部以短尖脊收束。',difficulty:'较高',method:'塔身和各层屋檐分件堆叠，屋檐边缘采用八向折面。',notes:'檐角与层间连接需单独裁切试装，不代表结构已验证。',color:'#d0bd9d',accent:'#aa7954'},
  {id:'ringed-planet',name:'星球环',en:'RINGED PLANET',family:'幻想建筑',description:'球形星体被倾斜宽环穿过，球环交叠制造鲜明的空间关系。',difficulty:'中等',method:'星体与环带分件，环带由多段截面扫掠成封闭环。',notes:'环带支撑与连接球体的位置仍待试作。',color:'#c7a181',accent:'#8b9caa'},
  {id:'sea-urchin',name:'海胆',en:'SEA URCHIN',family:'花与海',description:'低矮多面壳体向四周伸出长短相间的尖刺，突出放射轮廓。',difficulty:'中等',method:'壳体分面与独立短刺拼合，刺的数量随细节参数变化。',notes:'尖刺容易变形或脱落，当前不代表可承受触碰。',color:'#a8b49a',accent:'#d4bd85'},
].map(item=>({...item,color:({'a4-star-lantern':'amber','moon-jelly':'blush','roaming-whale':'moss','moon-fox':'amber','brocade-koi':'amber','fold-butterfly':'moss','lotus-lantern':'blush','spiral-nautilus':'ivory','cloud-bloom':'ivory','origami-starburst':'amber','spiral-leaf-lamp':'ivory','fold-mountain-orb':'moss','mushroom-cap':'amber','flying-saucer':'moss','pagoda-glow':'ivory','ringed-planet':'blush','sea-urchin':'moss'})[item.id]}));

export const SCULPTURE_DEFAULTS={model:'a4-star-lantern',size:90,detail:6,twist:0,fullness:1,color:'amber'};

const colorChoices={ivory:'#eadfca',amber:'#d99b4d',blush:'#d98d91',moss:'#819875'};
const TAU=Math.PI*2;
const EPS=1e-10;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const vadd=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const vsub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const vmul=(a,s)=>[a[0]*s,a[1]*s,a[2]*s];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const length=a=>Math.hypot(a[0],a[1],a[2]);
const unit=a=>{const n=length(a)||1;return a.map(x=>x/n);};
const rotateY=(p,a,c=[0,0,0])=>{const x=p[0]-c[0],z=p[2]-c[2],co=Math.cos(a),si=Math.sin(a);return[c[0]+x*co+z*si,p[1],c[2]-x*si+z*co];};
const rotateX=(p,a,c=[0,0,0])=>{const y=p[1]-c[1],z=p[2]-c[2],co=Math.cos(a),si=Math.sin(a);return[p[0],c[1]+y*co-z*si,c[2]+y*si+z*co];};

export function normalizeSculpture(input={}){
  if(!input||typeof input!=='object'||Array.isArray(input))throw new Error('造型参数格式无效');
  const model=input.model??SCULPTURE_DEFAULTS.model;
  if(!SCULPTURE_MODELS.some(item=>item.id===model))throw new Error('未知纸艺造型');
  const number=(key,min,max)=>{const value=Number(input[key]??SCULPTURE_DEFAULTS[key]);if(!Number.isFinite(value)||value<min||value>max)throw new Error(`参数 ${key} 超出支持范围`);return value;};
  const detail=number('detail',6,12);if(!Number.isInteger(detail))throw new Error('细节级别必须为整数');
  const color=input.color??SCULPTURE_DEFAULTS.color;if(!Object.hasOwn(colorChoices,color))throw new Error('未知纸艺配色');
  return {model,size:number('size',80,200),detail,twist:number('twist',-35,35),fullness:number('fullness',.7,1.3),color};
}

function signedVolume(vertices,faces){let volume=0;for(const [ia,ib,ic] of faces)volume+=dot(vertices[ia],cross(vertices[ib],vertices[ic]))/6;return volume;}
function orientOutward(vertices,faces){return signedVolume(vertices,faces)<0?faces.map(face=>[face[0],face[2],face[1]]):faces;}
function makePart(id,name,role,vertices,faces){
  faces=orientOutward(vertices,faces);
  return {id,name,role,vertices,faces};
}

function ellipsoid(id,name,role,center,radii,detail,perturb=0){
  const sides=Math.max(6,Math.round(detail*.7)),rows=Math.max(4,Math.round(detail*.52));
  const vertices=[ [center[0],center[1]+radii[1],center[2]] ],faces=[];
  for(let j=1;j<rows;j++){
    const phi=Math.PI*j/rows;
    for(let i=0;i<sides;i++){
      const theta=TAU*i/sides;
      const ridge=1+perturb*(.55*Math.max(0,Math.sin(theta*5+phi*2))+.45*Math.max(0,Math.cos(theta*3-phi*4)));
      vertices.push([center[0]+radii[0]*ridge*Math.sin(phi)*Math.cos(theta),center[1]+radii[1]*ridge*Math.cos(phi),center[2]+radii[2]*ridge*Math.sin(phi)*Math.sin(theta)]);
    }
  }
  const bottom=vertices.length;vertices.push([center[0],center[1]-radii[1],center[2]]);
  const first=1,last=1+(rows-2)*sides;
  for(let i=0;i<sides;i++)faces.push([0,first+(i+1)%sides,first+i]);
  for(let j=0;j<rows-2;j++)for(let i=0;i<sides;i++){
    const u=j*sides+i,un=j*sides+(i+1)%sides,l=(j+1)*sides+i,ln=(j+1)*sides+(i+1)%sides;
    faces.push([first+u,first+un,first+l],[first+un,first+ln,first+l]);
  }
  for(let i=0;i<sides;i++)faces.push([bottom,last+i,last+(i+1)%sides]);
  return makePart(id,name,role,vertices,faces);
}

function dome(id,name,role,center,radius,height,detail,wave=0){
  const sides=Math.max(7,Math.round(detail*.8)+1),rows=Math.max(4,Math.round(detail*.48));
  const vertices=[[center[0],center[1]+height,center[2]]],faces=[];
  for(let j=1;j<=rows;j++){
    const phi=Math.PI*.5*j/rows;
    for(let i=0;i<sides;i++){
      const t=TAU*i/sides,ruffle=1+wave*Math.cos(6*t)*Math.pow(Math.sin(phi),4);
      vertices.push([center[0]+radius*ruffle*Math.sin(phi)*Math.cos(t),center[1]+height*Math.cos(phi),center[2]+radius*ruffle*Math.sin(phi)*Math.sin(t)]);
    }
  }
  const first=1,last=1+(rows-1)*sides;
  for(let i=0;i<sides;i++)faces.push([0,first+(i+1)%sides,first+i]);
  for(let j=0;j<rows-1;j++)for(let i=0;i<sides;i++){
    const u=first+j*sides+i,un=first+j*sides+(i+1)%sides,l=u+sides,ln=un+sides;
    faces.push([u,un,l],[un,ln,l]);
  }
  const base=vertices.length;vertices.push([center[0],center[1],center[2]]);
  for(let i=0;i<sides;i++)faces.push([base,last+i,last+(i+1)%sides]);
  return makePart(id,name,role,vertices,faces);
}

function loftX(id,name,role,profile,sides){
  const vertices=[],faces=[];
  for(const [x,ry,rz,yc=0,zc=0] of profile)for(let i=0;i<sides;i++){
    const t=TAU*i/sides;vertices.push([x,yc+ry*Math.cos(t),zc+rz*Math.sin(t)]);
  }
  for(let r=0;r<profile.length-1;r++)for(let i=0;i<sides;i++){
    const u=r*sides+i,un=r*sides+(i+1)%sides,l=(r+1)*sides+i,ln=(r+1)*sides+(i+1)%sides;
    faces.push([u,un,l],[un,ln,l]);
  }
  const left=vertices.length;vertices.push([profile[0][0],profile[0][3]||0,profile[0][4]||0]);
  const right=vertices.length;vertices.push([profile.at(-1)[0],profile.at(-1)[3]||0,profile.at(-1)[4]||0]);
  for(let i=0;i<sides;i++){
    faces.push([left,(i+1)%sides,i]);
    const start=(profile.length-1)*sides;faces.push([right,start+i,start+(i+1)%sides]);
  }
  return makePart(id,name,role,vertices,faces);
}

function frustumY(id,name,role,profile,sides,wave=0){
  const vertices=[],faces=[];
  for(let r=0;r<profile.length;r++)for(let i=0;i<sides;i++){
    const t=TAU*i/sides,ruffle=1+wave*Math.cos(6*t);
    vertices.push([profile[r][1]*ruffle*Math.cos(t),profile[r][0]+(r===0||r===profile.length-1?0:wave*.06*Math.cos(6*t)),profile[r][2]*ruffle*Math.sin(t)]);
  }
  for(let r=0;r<profile.length-1;r++)for(let i=0;i<sides;i++){
    const u=r*sides+i,un=r*sides+(i+1)%sides,l=(r+1)*sides+i,ln=(r+1)*sides+(i+1)%sides;
    faces.push([u,l,un],[un,l,ln]);
  }
  const bottom=vertices.length;vertices.push([0,profile[0][0],0]);
  const top=vertices.length;vertices.push([0,profile.at(-1)[0],0]);
  for(let i=0;i<sides;i++){
    faces.push([bottom,i,(i+1)%sides]);
    const start=(profile.length-1)*sides;faces.push([top,start+(i+1)%sides,start+i]);
  }
  return makePart(id,name,role,vertices,faces);
}

function polygonArea(points){let a=0;for(let i=0;i<points.length;i++){const p=points[i],q=points[(i+1)%points.length];a+=p[0]*q[1]-q[0]*p[1];}return a/2;}
function cross2(a,b,c){return (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);}
function insideTriangle(p,a,b,c){const x=cross2(a,b,p),y=cross2(b,c,p),z=cross2(c,a,p);return x>=-EPS&&y>=-EPS&&z>=-EPS;}
function triangulate(points){
  const poly=polygonArea(points)>0?points.map(p=>[...p]):points.map(p=>[...p]).reverse();
  const indices=poly.map((_,i)=>i),triangles=[];let guard=0;
  while(indices.length>3&&guard++<poly.length*poly.length){
    let found=false;
    for(let k=0;k<indices.length;k++){
      const ia=indices[(k+indices.length-1)%indices.length],ib=indices[k],ic=indices[(k+1)%indices.length],a=poly[ia],b=poly[ib],c=poly[ic];
      if(cross2(a,b,c)<=EPS)continue;
      if(indices.some(ix=>ix!==ia&&ix!==ib&&ix!==ic&&insideTriangle(poly[ix],a,b,c)))continue;
      triangles.push([ia,ib,ic]);indices.splice(k,1);found=true;break;
    }
    if(!found)throw new Error('多边形轮廓无法三角剖分');
  }
  if(indices.length===3)triangles.push(indices);
  return {poly,triangles};
}

function extrudedPolygon(id,name,role,outline,thickness=.045,z=0,map=p=>p){
  const {poly,triangles}=triangulate(outline),count=poly.length,vertices=[];
  for(const side of [-1,1])for(const [x,y] of poly)vertices.push(map([x,y,z+side*thickness/2]));
  const faces=[];
  for(const [a,b,c] of triangles){faces.push([count+a,count+b,count+c],[c,b,a]);}
  for(let i=0;i<count;i++){
    const j=(i+1)%count;faces.push([i,j,count+j],[i,count+j,count+i]);
  }
  return makePart(id,name,role,vertices,faces);
}

function tube(id,name,role,path,radii,sides=7,closed=false){
  const vertices=[],faces=[],n=path.length;
  for(let i=0;i<n;i++){
    const tangent=unit(vsub(path[Math.min(n-1,i+1)],path[Math.max(0,i-1)]));
    let ref=Math.abs(tangent[1])<.88?[0,1,0]:[1,0,0];
    const u=unit(cross(tangent,ref)),v=unit(cross(tangent,u));
    for(let j=0;j<sides;j++){
      const a=TAU*j/sides,rad=vadd(vmul(u,Math.cos(a)*radii[i]),vmul(v,Math.sin(a)*radii[i]));
      vertices.push(vadd(path[i],rad));
    }
  }
  const segments=closed?n:n-1;
  for(let i=0;i<segments;i++)for(let j=0;j<sides;j++){
    const ni=(i+1)%n,nj=(j+1)%sides,a=i*sides+j,b=i*sides+nj,c=ni*sides+j,d=ni*sides+nj;
    faces.push([a,b,c],[b,d,c]);
  }
  if(!closed){
    const start=vertices.length;vertices.push([...path[0]]);const end=vertices.length;vertices.push([...path[n-1]]);
    for(let j=0;j<sides;j++){faces.push([start,(j+1)%sides,j]);const k=(n-1)*sides;faces.push([end,k+j,k+(j+1)%sides]);}
  }
  return makePart(id,name,role,vertices,faces);
}

const builder=(detail)=>{
  const parts=[],sides=Math.max(6,Math.round(detail*.72));
  return {
    parts,sides,detail,
    ellipsoid:(id,name,role,c,r,segments=sides,rings=Math.max(4,Math.round(detail*.52)),perturb=0)=>parts.push(ellipsoid(id,name,role,c,r,detail,perturb)),
    add:mesh=>parts.push(mesh),
    loft:(id,name,role,profile)=>parts.push(loftX(id,name,role,profile,sides)),
    frustum:(id,name,role,profile,wave=0)=>parts.push(frustumY(id,name,role,profile,sides,wave)),
    polygon:(id,name,role,points,thickness=.045,z=0,map=p=>p)=>parts.push(extrudedPolygon(id,name,role,points,thickness,z,map)),
    tube:(id,name,role,path,radii,segments=sides,closed=false)=>parts.push(tube(id,name,role,path,radii,segments,closed)),
  };
};

function addEllipsoid(b,id,name,role,c,r,detail=Math.max(5,b.detail-2),perturb=0){b.add(ellipsoid(id,name,role,c,r,detail,perturb));}
function addDome(b,id,name,role,c,r,h,wave=0){b.add(dome(id,name,role,c,r,h,b.detail,wave));}
function addLeaf(b,id,name,role,length,width,angle,y=0,full=b.params?.fullness??1){
  const prof=[[.015,.018,.018,y],[length*.25,.06*full,width*.58,y+.05],[length*.68,.065*full,width*.82,y+.10],[length,.012,.012,y]];
  const t=loftX(id,name,role,prof,b.sides);t.vertices=t.vertices.map(p=>rotateY(p,angle));b.add(t);
}

function buildJelly(b){
  addDome(b,'bell','伞盖','paper',[0,.28,0],.53,.40,.035);
  const count=5+b.detail%2;
  for(let i=0;i<count;i++){
    const a=TAU*i/count,r=.18+(i%2)*.12,x=Math.cos(a)*r,z=Math.sin(a)*r;
    const path=[];for(let k=0;k<6;k++){const t=k/5;path.push([x+.09*Math.sin(t*Math.PI*2+i)*t,.27-.78*t,z+.08*Math.sin(t*Math.PI+i*.7)*t]);}
    b.tube(`tentacle-${i}`,`触腕 ${i+1}`,i%3===0?'accent':'paper',path,path.map((_,k)=>.032*(1-k/7)),Math.max(5,Math.round(b.detail*.55)));
  }
  addEllipsoid(b,'bell-rim','伞缘','accent',[0,.275,0],[.48,.045,.48],b.detail);
}

function buildWhale(b){
  b.loft('whale-body','鲸身','paper',[[-.72,.025,.035,0,0],[-.60,.15,.16,0,0],[-.38,.26,.24,0,0],[0,.31,.27,0,0],[.30,.23,.20,0,0],[.48,.095,.11,0,0],[.57,.055,.07,0,0]]);
  const fluke=[[0,0],[.09,.14],[.28,.23],[.20,.09],[.38,0],[.20,-.09],[.28,-.23],[.09,-.14]];
  b.polygon('tail-fluke','水平尾鳍','accent',fluke,.04,0,p=>[.54+p[0],.015+p[2],p[1]]);
  const fin=[[0,.12],[.12,.38],[.29,.36],[.22,.10],[.11,-.04]];
  b.polygon('dorsal-fin','背鳍','paper',fin,.045,0,p=>[p[0]+.02,p[1]+.18,p[2]]);
  const flipper=[[0,0],[.17,.12],[.40,.20],[.33,.09],[.17,.04],[.08,-.015]];
  b.polygon('left-flipper','左胸鳍','accent',flipper,.035,0,p=>[-.02+p[0],-.05-Math.abs(p[1])*.18+p[2],p[1]]);
  b.polygon('right-flipper','右胸鳍','accent',flipper,.035,0,p=>[-.02+p[0],-.05-Math.abs(p[1])*.18+p[2],-p[1]]);
  for(const side of [-1,1])addEllipsoid(b,`whale-eye-${side}`,'眼点','accent',[-.48,.055,side*.16],[.022,.022,.018],6);
}

function buildFox(b){
  addEllipsoid(b,'fox-body','狐身','paper',[-.08,0,0],[.43,.25,.24]);
  addEllipsoid(b,'fox-neck','颈肩','accent',[.22,.11,0],[.23,.27,.23]);
  addEllipsoid(b,'fox-head','狐首','paper',[.38,.31,0],[.24,.22,.22]);
  b.loft('fox-muzzle','细吻','accent',[[.49,.08,.105,.27,0],[.62,.07,.07,.24,0],[.75,.018,.025,.22,0]]);
  const ear=[[0,0],[.02,.25],[.15,.04],[.20,-.02],[.07,.02]];
  b.polygon('left-ear','左尖耳','paper',ear,.05,0,p=>[p[0]+.25,p[1]+.43,p[2]-.11]);
  b.polygon('right-ear','右尖耳','paper',ear,.05,0,p=>[p[0]+.25,p[1]+.43,-p[2]+.11]);
  const tailPath=[[-.36,.01,0],[-.58,.03,.02],[-.76,.19,.05],[-.78,.43,.07],[-.60,.58,.08],[-.42,.47,.06]];
  b.tube('fox-tail','回旋蓬尾','accent',tailPath,[.12,.17,.20,.17,.12,.045],b.sides);
  for(let i=0;i<4;i++){const x=i<2?-.27:.20,z=i%2?-.14:.14;b.tube(`leg-${i}`,`狐足 ${i+1}`,'paper',[[x,-.12,z],[x+(i<2?-.02:.03),-.31,z],[x+(i<2?-.03:.04),-.43,z]],[.07,.055,.035],Math.max(5,b.detail));}
  addEllipsoid(b,'tail-tip','尾尖','paper',[-.42,.47,.06],[.09,.08,.09]);
}

function buildKoi(b){
  b.loft('koi-body','鲤身','paper',[[-.68,.018,.035,0,0],[-.55,.13,.13,0,0],[-.32,.24,.22,0,0],[0,.29,.25,0,0],[.31,.22,.20,0,0],[.53,.11,.12,0,0],[.62,.045,.06,0,0]]);
  const tail=[[-.02,0],[.13,.20],[.40,.29],[.27,.12],[.30,0],[.27,-.12],[.40,-.29],[.13,-.20]];
  b.polygon('koi-tail','分叉尾鳍','accent',tail,.035,0,p=>[p[0]+.55,p[1],p[2]]);
  b.polygon('koi-dorsal','背鳍','paper',[[-.10,0],[.05,.15],[.34,.17],[.25,.02]],.035,0,p=>[p[0],p[1]+.25,p[2]]);
  const pectoral=[[-.18,.01],[.02,.13],[.32,.05],[.15,-.07],[-.12,-.08]];
  for(const sign of [-1,1])b.polygon(`koi-fin-${sign}`,'胸鳍','accent',pectoral,.025,sign*.18,p=>[p[0]+.08,p[1]-.06,p[2]*sign]);
  for(let i=0;i<5;i++)for(const sign of [-1,1])addEllipsoid(b,`scale-${i}-${sign}`,'鳞片','accent',[-.27+i*.12,.05,sign*(.205-.018*Math.abs(i-2))],[.043,.028,.012],Math.max(6,b.detail-2));
}

function buildButterfly(b){
  const fore=[[.01,.02],[.06,.30],[.20,.53],[.42,.57],[.50,.46],[.43,.25],[.27,.10],[.10,-.01]];
  const hind=[[.03,.03],[.23,-.04],[.39,-.20],[.42,-.37],[.31,-.51],[.15,-.43],[.05,-.24]];
  for(const sign of [-1,1]){
    b.polygon(`forewing-${sign}`,'前翅','paper',fore,.035,.06,p=>[p[0]*sign,p[1],p[2]]);
    b.polygon(`hindwing-${sign}`,'後翅','accent',hind,.035,-.06,p=>[p[0]*sign,p[1],p[2]]);
    addEllipsoid(b,`wing-spot-${sign}`,'翼斑','accent',[sign*.27,.29,.085],[.055,.095,.012],Math.max(6,b.detail-2));
    const path=[[sign*.04,.20,0],[sign*.09,.34,0],[sign*.16,.44,.01]];b.tube(`antenna-${sign}`,'觸角','accent',path,[.018,.014,.005],5);
  }
  addEllipsoid(b,'butterfly-body','蝶身','paper',[0,0,0],[.07,.37,.075]);
  addEllipsoid(b,'butterfly-head','蝶首','accent',[0,.39,0],[.09,.09,.09]);
}

function buildLotus(b){
  const layers=[{count:8,length:.73,width:.16,base:.02,tip:.20,phase:0},{count:6,length:.56,width:.145,base:.085,tip:.52,phase:Math.PI/8},{count:4,length:.38,width:.12,base:.15,tip:.76,phase:Math.PI/4}];
  let index=0;
  for(let layer=0;layer<layers.length;layer++){
    const row=layers[layer];
    for(let i=0;i<row.count;i++){
      const angle=TAU*i/row.count+row.phase,full=b.params?.fullness??1;
      const profile=[[.015,.018,.02,row.base],[row.length*.25,.065*full,row.width*.55,row.base+.025],[row.length*.68,.075*full,row.width*full,row.base+.10],[row.length,.018,.022,row.tip]];
      const part=loftX(`lotus-petal-${index}`,`第${layer+1}层花瓣 ${i+1}`,index%7===0?'accent':'paper',profile,Math.max(6,b.sides-1));
      part.vertices=part.vertices.map(p=>rotateY(p,angle));b.add(part);index++;
    }
  }
  addEllipsoid(b,'lotus-heart','花心','accent',[0,.19,0],[.13,.075,.13]);
  for(let i=0;i<4;i++){const a=TAU*i/4;addEllipsoid(b,`stamen-${i}`,'短花蕊','paper',[.055*Math.cos(a),.29,.055*Math.sin(a)],[.018,.07,.018],6);}
}

function buildNautilus(b){
  const steps=18+Math.round(b.detail*.8),path=[],radii=[];
  for(let i=0;i<steps;i++){
    const t=i/(steps-1),a=t*Math.PI*5.2,r=.055+.49*t;
    path.push([r*Math.cos(a),r*Math.sin(a)+.03*Math.sin(t*Math.PI),.05*Math.sin(a*.45)]);
    radii.push(.075+.16*t);
  }
  b.tube('nautilus-coil','螺旋壳管','paper',path,radii,Math.max(6,b.detail-1));
  const end=path.at(-1),a=Math.atan2(end[1],end[0]);
  b.tube('nautilus-siphon','壳口短管','accent',[end,[end[0]+.20*Math.cos(a),end[1]+.20*Math.sin(a),end[2]+.06]],[.14,.08],Math.max(6,b.detail-1));
  addEllipsoid(b,'nautilus-core','壳心','accent',[0,0,0],[.10,.10,.09],Math.max(6,b.detail-2));
}

function buildCloud(b){
  const outline=[[-.58,-.20],[-.61,-.05],[-.56,.10],[-.46,.14],[-.40,.28],[-.25,.32],[-.14,.24],[-.08,.41],[.08,.48],[.23,.41],[.28,.27],[.41,.33],[.55,.25],[.60,.11],[.55,-.04],[.60,-.19],[.42,-.27],[-.42,-.27]];
  const n=outline.length,cx=outline.reduce((s,p)=>s+p[0],0)/n,cy=outline.reduce((s,p)=>s+p[1],0)/n;
  const rings=[{scale:1,depth:.018},{scale:.72,depth:.13},{scale:.40,depth:.20}],vertices=[],faces=[];
  for(const side of [-1,1])for(const ring of rings)for(const [x,y] of outline)vertices.push([cx+(x-cx)*ring.scale,cy+(y-cy)*ring.scale,side*ring.depth]);
  const ringSize=n,sideSize=3*ringSize;
  for(let side=0;side<2;side++){
    const base=side*sideSize;
    for(let r=0;r<2;r++)for(let i=0;i<n;i++){
      const j=(i+1)%n,a=base+r*n+i,b=base+r*n+j,c=base+(r+1)*n+i,d=base+(r+1)*n+j;
      faces.push([a,b,c],[b,d,c]);
    }
    const center=vertices.length;vertices.push([cx,cy,side===0?.225:-.225]);
    const inner=base+2*n;
    for(let i=0;i<n;i++){const j=(i+1)%n;faces.push(side===0?[inner+i,inner+j,center]:[inner+j,inner+i,center]);}
  }
  for(let i=0;i<n;i++){const j=(i+1)%n;faces.push([i,j,sideSize+j],[i,sideSize+j,sideSize+i]);}
  b.add(makePart('cloud-body','立体云朵','paper',vertices,faces));
}

function buildStar(b){
  const points=[];for(let i=0;i<24;i++){const a=TAU*i/24,r=i%2===0?.72:.34;points.push([r*Math.cos(a),r*Math.sin(a)]);}
  const tri=triangulate(points),ring=tri.poly,n=ring.length,vertices=[],faces=[];
  for(const [x,y] of ring)vertices.push([x,y,-.025]);
  for(const [x,y] of ring)vertices.push([x,y,.025]);
  const front=vertices.length;vertices.push([0,0,.23]);const back=vertices.length;vertices.push([0,0,-.23]);
  for(let i=0;i<n;i++){
    const j=(i+1)%n;faces.push([front,n+j,n+i],[back,i,j],[i,j,n+j],[i,n+j,n+i]);
  }
  // A raised front and rear center give the star its folded, radial planes.
  b.add(makePart('starburst-core','放射折面','paper',vertices,faces));
  addEllipsoid(b,'star-center','星心','accent',[0,0,.20],[.12,.12,.035],Math.max(6,b.detail-2));
}

function buildPinwheel(b){
  const count=7,steps=14+Math.round(b.detail*.3),rx=.47,ry=.58,rz=.43,turns=1.8;
  for(let band=0;band<count;band++){
    const centers=[],normals=[],widths=[],phase=TAU*band/count+.10;
    for(let i=0;i<steps;i++){
      const t=i/(steps-1),y=-.43+.86*t,theta=phase+turns*TAU*t,radial=Math.sqrt(Math.max(.08,1-(y/ry)**2));
      const center=[rx*radial*Math.cos(theta),y,rz*radial*Math.sin(theta)];
      const surface=unit([center[0]/(rx*rx),center[1]/(ry*ry),center[2]/(rz*rz)]);
      centers.push(center);normals.push(surface);
    }
    const vertices=[],faces=[];
    for(let i=0;i<steps;i++){
      const tangent=unit(vsub(centers[Math.min(steps-1,i+1)],centers[Math.max(0,i-1)]));
      const width=unit(cross(normals[i],tangent)),halfWidth=.12*(.68+.32*Math.sin(Math.PI*i/(steps-1)));
      widths.push(width);
      const c=centers[i],n=normals[i],w=widths[i],thickness=.018;
      vertices.push(vadd(vadd(c,vmul(w,halfWidth)),vmul(n,thickness)),vadd(vsub(c,vmul(w,halfWidth)),vmul(n,thickness)),vadd(vsub(c,vmul(w,halfWidth)),vmul(n,thickness*-1)),vadd(vadd(c,vmul(w,halfWidth)),vmul(n,thickness*-1)));
    }
    for(let i=0;i<steps-1;i++)for(let edge=0;edge<4;edge++){
      const next=(edge+1)%4,a=i*4+edge,b=i*4+next,c=(i+1)*4+edge,d=(i+1)*4+next;faces.push([a,b,c],[b,d,c]);
    }
    faces.push([0,1,2],[0,2,3]);
    const end=(steps-1)*4;faces.push([end,end+2,end+1],[end,end+3,end+2]);
    b.add(makePart(`spiral-band-${band}`,`螺旋灯带 ${band+1}`,'paper',vertices,faces));
  }
  addEllipsoid(b,'pinwheel-crown','灯顶点','accent',[0,.55,0],[.07,.035,.07],6);
}

function buildMountain(b){
  const folds=12+Math.round((b.detail-6)*1.5),sides=folds*2,rings=5+Math.round(b.detail*.3),radius=.57,vertices=[[0,radius,0]],faces=[];
  for(let j=1;j<rings;j++){
    const phi=Math.PI*j/rings;
    for(let i=0;i<sides;i++){
      const theta=TAU*i/sides,crease=Math.cos(folds*theta),horizontal=Math.cos((rings-1)*phi);
      const radial=radius*Math.sin(phi)*(1+.105*crease+.035*horizontal);
      vertices.push([radial*Math.cos(theta),radius*Math.cos(phi)+.022*radius*Math.sin(phi)*horizontal,radial*Math.sin(theta)]);
    }
  }
  const bottom=vertices.length;vertices.push([0,-radius,0]);
  const first=1,last=1+(rings-2)*sides;
  for(let i=0;i<sides;i++)faces.push([0,first+i,first+(i+1)%sides]);
  for(let j=0;j<rings-2;j++)for(let i=0;i<sides;i++){
    const a=first+j*sides+i,b=first+j*sides+(i+1)%sides,c=a+sides,d=b+sides;faces.push([a,c,b],[b,c,d]);
  }
  for(let i=0;i<sides;i++)faces.push([bottom,last+(i+1)%sides,last+i]);
  b.add(makePart('folded-orb','交替折脊球','paper',vertices,faces));
}

function buildMushroom(b){
  b.frustum('mushroom-stem','菌柄','paper',[[-.63,.10,.10],[-.50,.15,.13],[-.07,.11,.12],[.02,.21,.19]],.025);
  b.frustum('mushroom-cap','菌盖','accent',[[.02,.15,.15],[.09,.32,.31],[.20,.55,.54],[.31,.50,.49],[.47,.31,.30],[.55,.08,.08]],.035);
  const spots=8;for(let i=0;i<spots;i++){const a=TAU*i/spots,r=.31;addEllipsoid(b,`mushroom-spot-${i}`,'菌盖斑点','paper',[r*Math.cos(a),.30+.15*Math.sin(a*2),r*Math.sin(a)],[.045,.025,.045],Math.max(6,b.detail-2));}
}

function buildUfo(b){
  b.frustum('ufo-disc','飞碟舷盘','paper',[[-.10,.20,.20],[-.06,.47,.47],[0,.66,.62],[.05,.56,.54],[.11,.26,.25]],.018);
  addDome(b,'ufo-cockpit','座舱','accent',[0,.08,0],.29,.30,.015);
  b.frustum('ufo-underbody','下舱','accent',[[-.25,.25,.25],[-.18,.33,.33],[-.10,.20,.20]],.01);
  for(let i=0;i<8;i++){const a=TAU*i/8;addEllipsoid(b,`ufo-light-${i}`,'舷灯','accent',[.51*Math.cos(a),-.045,.49*Math.sin(a)],[.035,.025,.035],Math.max(6,b.detail-2));}
}

function buildPagoda(b){
  b.frustum('pagoda-base','塔基','accent',[[-.62,.31,.31],[-.53,.37,.37],[-.45,.29,.29]],.015);
  b.frustum('pagoda-spine','塔身','paper',[[-.53,.22,.22],[-.39,.20,.20],[-.11,.15,.15],[.13,.115,.115],[.38,.08,.08],[.55,.025,.025]],.012);
  const tiers=[[-.40,.57,.50],[-.08,.47,.43],[.20,.37,.35],[.42,.28,.27]];
  for(let i=0;i<tiers.length;i++){
    const [y,r,h]=tiers[i];
    b.frustum(`pagoda-roof-${i}`,`第 ${i+1} 层飞檐`,i%2?'accent':'paper',[[y-.055,r*.48,r*.48],[y-.018,r,r],[y+.055,r*.87,r*.87],[y+h*.28,r*.22,r*.22]],.045);
    addEllipsoid(b,`pagoda-finial-${i}`,'檐脊节点','accent',[0,y+.055,0],[r*.9,.025,r*.9],Math.max(6,b.detail-2));
  }
  b.frustum('pagoda-finial','塔刹','accent',[[.51,.055,.055],[.67,.025,.025],[.76,.008,.008]],.01);
}

function buildPlanet(b){
  addEllipsoid(b,'planet-core','行星','paper',[0,0,0],[.42,.40,.42],b.detail);
  for(let i=0;i<3;i++){
    const radius=.58+i*.045,path=[],radii=[],steps=Math.max(12,Math.round(b.detail*1.5));
    for(let j=0;j<steps;j++){const a=TAU*j/steps;path.push([radius*Math.cos(a),0,radius*Math.sin(a)]);radii.push(.034-(i%2)*.004);}
    b.tube(`planet-ring-${i}`,`星环 ${i+1}`,i===1?'accent':'paper',path,radii,Math.max(5,Math.round(b.detail*.5)),true);
  }
  addEllipsoid(b,'planet-moon','小衛星','accent',[.64,.12,0],[.11,.11,.11],Math.max(6,b.detail-1));
}

function buildUrchin(b){
  addEllipsoid(b,'urchin-shell','海膽壳','paper',[0,0,0],[.38,.34,.38],b.detail,.08);
  const count=12+Math.round((b.detail-6)*1.1);
  for(let i=0;i<count;i++){
    const y=1-2*(i+.5)/count,a=i*2.399963229728653,r=Math.sqrt(1-y*y),n=[r*Math.cos(a),y,r*Math.sin(a)],len=.22+.20*((i*7)%11)/10;
    const start=vmul(n,.29),end=vmul(n,.29+len),mid=vadd(vmul(n,.29+len*.56),[.035*Math.cos(a),.02*Math.sin(i),.025*Math.sin(a)]);
    b.tube(`urchin-spine-${i}`,`棘刺 ${i+1}`,i%5===0?'accent':'paper',[start,mid,end],[.035,.024,.004],Math.max(5,Math.round(b.detail*.65)));
  }
}

function buildA4StarLantern(b){
  const sectors=6+Math.round((b.detail-6)/2),radius=.48,halfHeight=.58,vertices=[[0,halfHeight,0],[0,-halfHeight,0]],faces=[];
  for(let i=0;i<sectors;i++){
    const angle=TAU*i/sectors;
    vertices.push([radius*Math.cos(angle),0,radius*Math.sin(angle)]);
  }
  for(let i=0;i<sectors;i++){
    const current=2+i,next=2+(i+1)%sectors;
    faces.push([0,next,current],[1,current,next]);
  }
  b.add(makePart('star-lantern-shell','星棱双锥主体','paper',vertices,faces));
}

const buildByModel={
  'a4-star-lantern':buildA4StarLantern,'moon-jelly':buildJelly,'roaming-whale':buildWhale,'moon-fox':buildFox,'brocade-koi':buildKoi,'fold-butterfly':buildButterfly,'lotus-lantern':buildLotus,'spiral-nautilus':buildNautilus,'cloud-bloom':buildCloud,'origami-starburst':buildStar,'spiral-leaf-lamp':buildPinwheel,'fold-mountain-orb':buildMountain,'mushroom-cap':buildMushroom,'flying-saucer':buildUfo,'pagoda-glow':buildPagoda,'ringed-planet':buildPlanet,'sea-urchin':buildUrchin,
};

function finish(parts,params){
  let min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
  for(const part of parts)for(const p of part.vertices){for(let k=0;k<3;k++){min[k]=Math.min(min[k],p[k]);max[k]=Math.max(max[k],p[k]);}}
  const center=min.map((n,i)=>(n+max[i])/2),vertical=Math.max((max[1]-min[1])/2,EPS),angle=params.twist*Math.PI/180;
  const transformed=parts.map(part=>{
    const vertices=part.vertices.map(p=>{
      let x=(p[0]-center[0])*params.fullness,z=(p[2]-center[2])*params.fullness,y=p[1]-center[1];
      const a=angle*y/vertical,co=Math.cos(a),si=Math.sin(a);[x,z]=[x*co+z*si,-x*si+z*co];
      return [x,y,z];
    });
    return {id:part.id,name:part.name,role:part.role,vertices,faces:part.faces};
  });
  const all=transformed.flatMap(part=>part.vertices);min=[Infinity,Infinity,Infinity];max=[-Infinity,-Infinity,-Infinity];
  for(const p of all)for(let k=0;k<3;k++){min[k]=Math.min(min[k],p[k]);max[k]=Math.max(max[k],p[k]);}
  const dims=max.map((n,i)=>n-min[i]),scale=params.size/Math.max(...dims),finalCenter=min.map((n,i)=>(n+max[i])/2);
  let faceCount=0;
  for(const part of transformed){part.vertices=part.vertices.map(p=>p.map((n,i)=>(n-finalCenter[i])*scale));faceCount+=part.faces.length;}
  const final=transformed.flatMap(part=>part.vertices);min=[Infinity,Infinity,Infinity];max=[-Infinity,-Infinity,-Infinity];
  for(const p of final)for(let k=0;k<3;k++){min[k]=Math.min(min[k],p[k]);max[k]=Math.max(max[k],p[k]);}
  return {parts:transformed,dimensions:{width:max[0]-min[0],height:max[1]-min[1],depth:max[2]-min[2]},faceCount};
}

export function buildSculpture(input={}){
  const params=normalizeSculpture(input),meta=SCULPTURE_MODELS.find(item=>item.id===params.model),b=builder(params.detail);b.params=params;
  buildByModel[params.model](b);
  const mesh=finish(b.parts,params);
  return {params,parts:mesh.parts,dimensions:mesh.dimensions,faceCount:mesh.faceCount,model:meta,color:colorChoices[params.color],accent:accents[params.color]};
}
