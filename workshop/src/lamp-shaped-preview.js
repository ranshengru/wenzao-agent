import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import clipping from 'polygon-clipping';
import {shapedLampPoint} from './lamp-shapes.js';

// Every displayed face is triangulated from the same retained paper polygons
// used by the A4 exporter. Split at creases so a band stays a rigid plane.
export function createShapedLampPreview(container){
  let renderer;try{renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});}catch{return {available:false,update(){},setActive(){},setLight(){},setConnections(){},setStage(){},view(){},dispose(){}};}
  container.append(renderer.domElement);renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));renderer.setClearColor(0,0);renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.domElement.setAttribute('aria-label','当前造型的三维纸灯，外壳、镂空和接缝与展开纸样一致');
  const scene=new THREE.Scene(),world=new THREE.Group(),camera=new THREE.PerspectiveCamera(35,1,1,2400),controls=new OrbitControls(camera,renderer.domElement);scene.add(world);
  controls.enableDamping=true;controls.enablePan=false;controls.enableZoom=false;controls.minDistance=90;controls.maxDistance=1100;controls.maxPolarAngle=Math.PI/2-.06;
  const ambient=new THREE.HemisphereLight(0xfff6e7,0x5b5550,1.5),key=new THREE.DirectionalLight(0xffefda,2),rim=new THREE.DirectionalLight(0xe4e5ec,.7),led=new THREE.PointLight(0xffc37a,3000,420,2);scene.add(ambient,key,rim,led);key.position.set(-200,500,240);key.castShadow=true;key.shadow.mapSize.set(2048,2048);Object.assign(key.shadow.camera,{left:-220,right:220,top:220,bottom:-220,near:1,far:1000});key.shadow.camera.updateProjectionMatrix();key.shadow.normalBias=.08;key.shadow.bias=-.00005;key.shadow.radius=8;rim.position.set(180,180,-150);
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(3000,3000),new THREE.MeshStandardMaterial({color:'#45413d',roughness:1}));floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);
  const lamp=new THREE.Group();scene.add(lamp);for(const [r,h,y,c,e] of [[15,5,2.5,'#b9aa8c',0],[10,17,13,'#ffe5b1',1]]){const mesh=new THREE.Mesh(new THREE.CylinderGeometry(r,r,h,32),new THREE.MeshStandardMaterial({color:c,roughness:.8,emissive:e?'#ffc378':'#000000',emissiveIntensity:e}));mesh.position.y=y;lamp.add(mesh);}
  const cord=new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(),new THREE.Vector3()]),new THREE.LineBasicMaterial({color:'#bcae95'}));scene.add(cord);
  const glueMaterial=new THREE.MeshStandardMaterial({color:'#c99e68',side:THREE.DoubleSide,roughness:1}),lineMaterial=new THREE.LineDashedMaterial({color:'#daaa6d',dashSize:2,gapSize:1,depthTest:false,toneMapped:false}),cueMaterial=new THREE.MeshBasicMaterial({color:'#c68d48',depthTest:false,toneMapped:false});
  let design,parts=[],mode='beauty',selected=0,progress=1,lit=true,connections=false,active=true,dirty=true,disposed=false,frame;
  function label(text){const c=document.createElement('canvas');c.width=256;c.height=64;const ctx=c.getContext('2d');ctx.fillStyle='#514637';ctx.fillRect(0,0,256,64);ctx.fillStyle='#ffe6b7';ctx.font='bold 32px sans-serif';ctx.textAlign='center';ctx.fillText(text,128,43);const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;const o=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,depthTest:false,toneMapped:false}));o.scale.set(34,8.5,1);o.renderOrder=10;return o;}
  function meshFrom(multi,p,material,tab=false){
    const shapes=multi.map(poly=>{const s=new THREE.Shape(poly[0].map(v=>new THREE.Vector2(...v)));for(const r of poly.slice(1))s.holes.push(new THREE.Path(r.map(v=>new THREE.Vector2(...v))));return s;});
    const geometry=new THREE.ShapeGeometry(shapes),a=geometry.getAttribute('position');geometry.userData.flat=Array.from({length:a.count},(_,i)=>[a.getX(i)-p.flatWidth/2,a.getY(i)]);const m=new THREE.Mesh(geometry,material);m.userData.tab=tab;m.castShadow=true;m.receiveShadow=true;return m;
  }
  function splitMesh(multi,p,material){
    const out=[];for(let j=1;j<p.rows.length;j++){const y0=p.rows[j-1].flatY,y1=p.rows[j].flatY,cut=clipping.intersection(multi,[[[[-100,y0],[p.flatWidth+100,y0],[p.flatWidth+100,y1],[-100,y1],[-100,y0]]]]);if(cut.length)out.push(meshFrom(cut,p,material));}
    if(p.flatHeight>p.bodyFlatHeight){const y=p.bodyFlatHeight,cut=clipping.intersection(multi,[[[[-100,y],[p.flatWidth+100,y],[p.flatWidth+100,p.flatHeight],[-100,p.flatHeight],[-100,y]]]]);if(cut.length)out.push(meshFrom(cut,p,material));}return out;
  }
  function clear(){world.traverse(o=>{o.geometry?.dispose();if(o.isSprite){o.material.map.dispose();o.material.dispose();}});for(const p of parts){p.paper.dispose();p.lining.dispose();}world.clear();parts=[];}
  function update(d){
    clear();design=d;selected=Math.min(selected,d.count-1);
    for(const p of d.panels){
      const group=new THREE.Group(),paper=new THREE.MeshStandardMaterial({color:d.color.hex,side:THREE.DoubleSide,roughness:.98,emissive:'#c48b48',emissiveIntensity:0}),lining=new THREE.MeshStandardMaterial({color:'#f5e9d0',side:THREE.DoubleSide,roughness:1,transparent:true,emissive:'#ffbc65',emissiveIntensity:0});
      const walls=splitMesh(p.retained,p,paper),liners=splitMesh(p.linerOutline,p,lining),tabs=p.tabs.map(t=>meshFrom([t.polygon],p,glueMaterial,true)),folds=p.foldYs.map((y,i)=>({y,label:label('F'+(i+1)),line:new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(),new THREE.Vector3()]),lineMaterial)}));
      for(const f of folds)f.label.scale.set(18,4.5,1);
      const name=label(p.id),linerLabel=label(p.linerId+' ↑'),joint=label(p.right),seam=new THREE.Line(new THREE.BufferGeometry(),lineMaterial),glue=new THREE.Group();
      // Small edge dots stay on the shell back while the separate liner moves.
      for(const r of p.rows)for(const x of [r.left-p.minX+Math.min(4,p.flatWidth*.12),r.right-p.minX-Math.min(4,p.flatWidth*.12)]){const dot=new THREE.Mesh(new THREE.SphereGeometry(.7,8,6),cueMaterial);dot.userData.flat=[x-p.flatWidth/2,Math.max(5,Math.min(p.bodyFlatHeight-5,r.flatY))];glue.add(dot);}
      group.add(...walls,...liners,...tabs,name,linerLabel,joint,seam,glue,...folds.flatMap(f=>[f.line,f.label]));world.add(group);parts.push({group,paper,lining,walls,liners,tabs,name,linerLabel,joint,seam,glue,folds});
    }
    const suspend=d.body.placement==='suspend';floor.position.y=-d.height/2-(suspend?d.body.fringe+60:0);lamp.position.y=suspend?-d.height*.05:-d.height/2;led.position.set(0,lamp.position.y+24,0);
    const cp=cord.geometry.getAttribute('position');cp.setXYZ(0,0,lamp.position.y+23,0);cp.setXYZ(1,0,d.height/2+65,0);cp.needsUpdate=true;cord.geometry.computeBoundingSphere();pose();applyLight();view();
  }
  function bend(mesh,i,roll,inside=0){const a=mesh.geometry.getAttribute('position');for(const [j,[x,y]] of mesh.geometry.userData.flat.entries())a.setXYZ(j,...shapedLampPoint(design,i,x,y,roll,inside,mesh.userData.tab));a.needsUpdate=true;mesh.geometry.computeVertexNormals();mesh.geometry.computeBoundingSphere();}
  function setLine(o,points){o.geometry.dispose();o.geometry=new THREE.BufferGeometry().setFromPoints(points.map(p=>new THREE.Vector3(...p)));o.computeLineDistances();}
  function pose(){
    if(!design)return;const single=['flat','fold','lining'].includes(mode),back=mode==='lining',roll=mode==='flat'||back?0:mode==='fold'?progress:1;
    world.rotation.y=mode==='beauty'?.28:0;
    for(const [i,obj] of parts.entries()){
      const p=design.panels[i],singleSelected=i===selected;obj.group.visible=!single||singleSelected;if(!obj.group.visible)continue;
      obj.group.position.set(0,0,0);if(mode==='join'&&singleSelected)obj.group.position.set(p.normal[0]*(1-progress)*35,0,p.normal[1]*(1-progress)*35);
      const gap=back?.4+(1-progress)*32:.45,sideGap=back?(1-progress)*Math.max(22,p.flatWidth*.85):0;obj.walls.forEach(m=>bend(m,i,roll));obj.liners.forEach(m=>{bend(m,i,roll,gap);m.position.set(p.tangent[0]*sideGap,0,p.tangent[1]*sideGap);m.visible=!['flat','fold'].includes(mode);});obj.tabs.forEach(m=>{bend(m,i,roll,.15);m.visible=single||connections||mode==='join';});
      obj.lining.opacity=back?.76:1;obj.lining.depthWrite=!back;obj.name.visible=single;obj.linerLabel.visible=back;obj.glue.visible=back&&progress<.98;
      obj.name.position.set(...shapedLampPoint(design,i,0,-8,roll));obj.linerLabel.position.set(...shapedLampPoint(design,i,0,p.bodyFlatHeight*.35,roll,gap+.5));obj.linerLabel.position.x+=p.tangent[0]*sideGap;obj.linerLabel.position.z+=p.tangent[1]*sideGap;for(const m of obj.glue.children)m.position.set(...shapedLampPoint(design,i,...m.userData.flat,roll,.6));
      const seamPoints=p.rows.map(r=>shapedLampPoint(design,i,r.right-p.minX-p.flatWidth/2,r.flatY,roll));setLine(obj.seam,seamPoints);obj.seam.visible=connections||(mode==='join'&&singleSelected);obj.joint.visible=obj.seam.visible;obj.joint.position.copy(new THREE.Vector3(...seamPoints[Math.floor(seamPoints.length/2)]));
      for(const f of obj.folds){const r=p.rows.find(r=>r.flatY===f.y),a=shapedLampPoint(design,i,r.left-p.minX-p.flatWidth/2,f.y,roll),b=shapedLampPoint(design,i,r.right-p.minX-p.flatWidth/2,f.y,roll);setLine(f.line,[a,b]);f.label.position.set(a[0]-p.tangent[0]*12,a[1],a[2]-p.tangent[1]*12);f.line.visible=f.label.visible=single||connections;}
    }
    lamp.visible=mode==='beauty'||mode==='finish';cord.visible=lamp.visible&&design.body.placement==='suspend';led.visible=lit&&lamp.visible;applyGlow();dirty=true;
  }
  function applyGlow(){const on=lit&&lamp.visible;for(const p of parts){p.paper.emissiveIntensity=on?.25:0;p.lining.emissiveIntensity=on?.65:0;}led.visible=on;}
  function applyLight(){const color=lit?'#29292b':'#cbc7c0';scene.background=new THREE.Color(color);scene.fog=new THREE.Fog(color,550,1400);container.closest('.lamp-stage')?.setAttribute('data-light',lit?'night':'day');floor.material.color.set(lit?'#45413d':'#cbc5b9');ambient.intensity=lit?1.05:2;key.intensity=lit?1.6:2.8;key.shadow.intensity=lit?.4:.55;renderer.toneMappingExposure=lit?1.15:1;lamp.children[1].material.emissiveIntensity=lit?1.3:0;applyGlow();dirty=true;}
  function view(){
    if(!design)return;const p=design.panels[selected],single=['flat','fold','lining'].includes(mode),scale=Math.max(design.height+design.body.fringe,design.width, single?p.flatHeight:0),distance=scale*2.5/Math.min(camera.aspect,1);
    if(single){const roll=mode==='flat'||mode==='lining'?0:progress,target=shapedLampPoint(design,selected,0,p.bodyFlatHeight/2,roll);controls.target.set(...target);const sign=mode==='lining'?-1:1;camera.position.set(target[0]+p.normal[0]*distance*sign,target[1]+scale*.12,target[2]+p.normal[1]*distance*sign);}
    else {controls.target.set(0,-design.body.fringe*.5,0);if(mode==='join'){camera.position.set(p.normal[0]*distance*1.15,scale*.45,p.normal[1]*distance*1.15);}else camera.position.set(distance*.58,scale*.48,distance*.85);}
    camera.lookAt(controls.target);controls.update();dirty=true;
  }
  const observer=new ResizeObserver(()=>{const w=container.clientWidth,h=container.clientHeight;if(w&&h){renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();view();dirty=true;}});observer.observe(container);controls.addEventListener('change',()=>dirty=true);
  function animate(){if(disposed)return;frame=requestAnimationFrame(animate);if(!active||document.hidden)return;if(controls.update()||dirty){renderer.render(scene,camera);dirty=false;}}animate();
  return {available:true,update,setActive(v){active=v;dirty=true;},setLight(v){lit=v;applyLight();},setConnections(v){connections=v;pose();},setStage(v,i=0,p=1){mode=v;selected=Math.max(0,Math.min(design?.count-1||0,i));progress=p;pose();},view,dispose(){disposed=true;cancelAnimationFrame(frame);observer.disconnect();controls.dispose();clear();floor.geometry.dispose();floor.material.dispose();lamp.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});cord.geometry.dispose();cord.material.dispose();glueMaterial.dispose();lineMaterial.dispose();cueMaterial.dispose();renderer.dispose();renderer.domElement.remove();}};
}
