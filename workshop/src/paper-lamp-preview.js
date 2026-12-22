import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {lampPoint,lampTabPoints,lampFootPoints} from './paper-lamp.js';

export function createPaperLampPreview(container){
  let renderer;
  try{renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});}catch{return {available:false,update(){},setActive(){},setLight(){},setConnections(){},setStage(){},view(){},dispose(){}};}
  container.append(renderer.domElement);
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.22;
  renderer.domElement.setAttribute('aria-label','月瓣纸灯三维预览，拖动旋转，滚轮缩放');
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(36,1,1,2000);
  const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.dampingFactor=.08;controls.minDistance=160;controls.maxDistance=700;controls.maxPolarAngle=Math.PI*.87;
  const body=new THREE.Group(),lamp=new THREE.Group();scene.add(body,lamp);
  const ambient=new THREE.HemisphereLight(0xfff0d5,0x344237,1.1);scene.add(ambient);
  const key=new THREE.DirectionalLight(0xffebca,2.1);key.position.set(-160,240,200);scene.add(key);
  const rim=new THREE.DirectionalLight(0xc7dfcc,.8);rim.position.set(160,100,-150);scene.add(rim);
  const light=new THREE.PointLight(0xffb14c,4600,650,2);light.castShadow=true;light.shadow.mapSize.set(2048,2048);light.shadow.camera.near=2;light.shadow.camera.far=400;light.shadow.bias=-.001;light.shadow.normalBias=.12;scene.add(light);
  const floorMaterial=new THREE.MeshStandardMaterial({color:0x17291e,roughness:1});
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(2200,2200),floorMaterial);floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);
  const battery=new THREE.Mesh(new THREE.CylinderGeometry(15,15,7,40),new THREE.MeshStandardMaterial({color:0xc4b697,roughness:.6,metalness:.2}));lamp.add(battery);
  const diffuser=new THREE.Mesh(new THREE.CylinderGeometry(11,13,15,40),new THREE.MeshStandardMaterial({color:0xffe8b1,emissive:0xffbd55,emissiveIntensity:1.5,roughness:.8}));lamp.add(diffuser);
  const cap=new THREE.Mesh(new THREE.SphereGeometry(11,24,16,0,Math.PI*2,0,Math.PI/2),new THREE.MeshStandardMaterial({color:0xffe8b1,emissive:0xffc25c,emissiveIntensity:2}));lamp.add(cap);
  const paper=new THREE.MeshPhysicalMaterial({color:0xeee0c5,side:THREE.DoubleSide,roughness:.92,metalness:0,emissive:0xf4b458,emissiveIntensity:.14});
  const glueMaterial=new THREE.MeshStandardMaterial({color:0xe7a057,side:THREE.DoubleSide,roughness:.9});
  const liningMaterial=new THREE.MeshBasicMaterial({color:0xffd994,side:THREE.DoubleSide});
  const edgeMaterial=new THREE.LineBasicMaterial({color:0x997d52,transparent:true,opacity:.25});
  const seamMaterial=new THREE.LineDashedMaterial({color:0xf4b066,dashSize:2,gapSize:1.4,depthTest:false});
  let design=null,panels=[],lit=true,connections=false,active=true,dirty=true,mode='beauty',seam=0,progress=1,disposed=false,frame;
  function shapeGeometry(points,holes=[]){
    const shape=new THREE.Shape(points.map(p=>new THREE.Vector2(...p)));
    for(const hole of holes)shape.holes.push(new THREE.Path(hole.map(p=>new THREE.Vector2(...p))));
    const geometry=new THREE.ShapeGeometry(shape);
    geometry.userData.flat=Array.from(geometry.getAttribute('position').array);
    return geometry;
  }
  function setFace(mesh,panelIndex,segmentIndex,fold){
    const position=mesh.geometry.getAttribute('position'),flat=mesh.geometry.userData.flat;
    for(let i=0;i<position.count;i++)position.setXYZ(i,...lampPoint(design,panelIndex,segmentIndex,[flat[i*3],flat[i*3+1]],fold));
    position.needsUpdate=true;mesh.geometry.computeVertexNormals();mesh.geometry.computeBoundingSphere();
  }
  function setQuad(mesh,points){
    const a=mesh.geometry.getAttribute('position');a.array.set([points[0],points[1],points[2],points[0],points[2],points[3]].flat());a.needsUpdate=true;mesh.geometry.computeVertexNormals();mesh.geometry.computeBoundingSphere();
  }
  function quad(material){const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(new Float32Array(18),3));return new THREE.Mesh(geometry,material);}
  function tag(text){
    const canvas=document.createElement('canvas');canvas.width=128;canvas.height=64;const ctx=canvas.getContext('2d');ctx.fillStyle='#294a37';ctx.beginPath();ctx.roundRect(8,7,112,50,12);ctx.fill();ctx.fillStyle='#fff5dc';ctx.font='bold 30px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,64,33);
    const material=new THREE.SpriteMaterial({map:new THREE.CanvasTexture(canvas),depthTest:false,transparent:true});const sprite=new THREE.Sprite(material);sprite.scale.set(18,9,1);sprite.renderOrder=10;return sprite;
  }
  function clear(){body.traverse(object=>{if(object.geometry)object.geometry.dispose();if(object.isSprite){object.material.map.dispose();object.material.dispose();}});body.clear();panels=[];}
  function update(next){
    design=next;clear();paper.color.set(design.color.hex);
    for(let i=0;i<design.count;i++){
      const group=new THREE.Group(),faces=[],tabs=[],linings=[];body.add(group);
      for(const segment of design.segments){
        const face=new THREE.Mesh(shapeGeometry(segment.polygon,segment.holes),paper);face.castShadow=true;face.receiveShadow=true;group.add(face);faces.push(face);
        const tab=quad(glueMaterial);tab.castShadow=true;group.add(tab);tabs.push(tab);
      }
      for(const patch of design.liningPatches){const mesh=new THREE.Mesh(shapeGeometry(patch.points),liningMaterial);mesh.userData.segment=patch.segment;group.add(mesh);linings.push(mesh);}
      const foot=quad(paper);foot.castShadow=true;foot.receiveShadow=true;group.add(foot);
      const curve=new THREE.BufferGeometry();curve.setAttribute('position',new THREE.Float32BufferAttribute(new Float32Array(design.profile.length*3),3));const edge=new THREE.Line(curve,seamMaterial);edge.renderOrder=8;group.add(edge);
      const label=tag(`J${i+1}`);group.add(label);panels.push({group,faces,tabs,linings,foot,edge,label});
    }
    floor.position.y=-design.height/2-.4;
    battery.position.y=-design.height/2+3.5;diffuser.position.y=-design.height/2+14.5;cap.position.y=-design.height/2+22;
    light.position.set(0,-design.height/2+35,0);pose();applyLight();view();
  }
  function pose(){
    if(!design)return;
    body.rotation.y=mode==='beauty'?-.10:0;
    for(let i=0;i<panels.length;i++){
      const p=panels[i],focusOnly=mode==='flat'||mode==='fold',fold=mode==='flat'?0:mode==='fold'?progress:1;
      p.group.visible=focusOnly?i===0:mode==='join'&&seam<7?i<=seam+1:true;
      if(!p.group.visible)continue;
      const theta=Math.PI*2*i/design.count,offset=mode==='join'&&seam<7&&i===seam+1?(1-progress)*65:0;
      p.group.position.set(Math.sin(theta)*offset,0,Math.cos(theta)*offset);
      p.faces.forEach((face,j)=>setFace(face,i,j,fold));
      for(const lining of p.linings){setFace(lining,i,lining.userData.segment,fold);lining.position.set(-Math.sin(theta)*.3,0,-Math.cos(theta)*.3);}
      const selected=(mode==='join'||mode==='finish')&&i===seam,glue=focusOnly?0:selected?progress:1;
      p.tabs.forEach((tab,j)=>{setQuad(tab,lampTabPoints(design,i,j,fold,glue));tab.material=selected||connections||focusOnly?glueMaterial:paper;tab.visible=connections||focusOnly||selected||mode==='beauty';});
      setQuad(p.foot,lampFootPoints(design,i,fold));
      const pos=p.edge.geometry.getAttribute('position');design.profile.forEach((ring,j)=>{const segment=Math.min(j,design.segments.length-1);pos.setXYZ(j,...lampPoint(design,i,segment,[ring.width/2,ring.s],fold));});pos.needsUpdate=true;p.edge.geometry.computeBoundingSphere();p.edge.computeLineDistances();p.edge.visible=connections||selected;
      const ring=design.profile[Math.floor(design.profile.length/2)],point=lampPoint(design,i,Math.min(Math.floor(design.segments.length/2),design.segments.length-1),[ring.width/2,ring.s],fold);p.label.position.set(...point);p.label.position.multiplyScalar(1.04);p.label.visible=connections||selected;
    }
    floor.position.y=mode==='flat'||mode==='fold'?Math.min(-design.height/2-.4,design.height/2-design.flatHeight-1):-design.height/2-.4;
    lamp.visible=mode==='beauty'||mode==='finish';dirty=true;
  }
  function applyLight(){renderer.setClearColor(lit?'#15251b':'#e8e3d7');floorMaterial.color.set(lit?'#182b20':'#e3ddce');ambient.intensity=lit?.9:2;key.intensity=lit?1.3:3;rim.intensity=lit?.6:1.1;light.intensity=lit?4600:0;paper.emissiveIntensity=lit?.25:0;liningMaterial.color.set(lit?'#ffe5a5':'#f5efdf');diffuser.material.emissiveIntensity=lit?1.8:0;cap.material.emissiveIntensity=lit?2.5:0;dirty=true;}
  function view(){const h=design?.height||175,target=new THREE.Vector3(0,-4,0);controls.target.copy(target);camera.position.set(h*1.40,h*.47,h*1.85);camera.lookAt(target);controls.update();dirty=true;}
  const observer=new ResizeObserver(()=>{const w=container.clientWidth,h=container.clientHeight;if(w&&h){renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();dirty=true;}});observer.observe(container);
  controls.addEventListener('change',()=>dirty=true);
  function animate(){if(disposed)return;frame=requestAnimationFrame(animate);if(!active||document.hidden)return;const changed=controls.update();if(dirty||changed){renderer.render(scene,camera);dirty=false;}}
  animate();
  return {available:true,update,setActive(value){active=value;dirty=true;},setLight(value){lit=value;applyLight();},setConnections(value){connections=value;pose();},setStage(value,index=0,valueProgress=1){mode=value;seam=index;progress=valueProgress;pose();},view,dispose(){disposed=true;cancelAnimationFrame(frame);observer.disconnect();controls.dispose();clear();for(const mesh of [battery,diffuser,cap,floor]){mesh.geometry.dispose();mesh.material.dispose();}paper.dispose();glueMaterial.dispose();edgeMaterial.dispose();seamMaterial.dispose();renderer.dispose();}};
}
