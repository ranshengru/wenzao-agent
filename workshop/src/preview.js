import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';

export function createPreview(container){
  let renderer;
  try{renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});}
  catch{container.innerHTML='<div class="preview-fallback">当前浏览器暂不能显示立体外观。<br>平面设计、结构检查与纸样导出仍可使用。</div>';return {available:false,update(){},light(){return false;},view(){},dispose(){}};}
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));
  renderer.setClearColor('#e8e0d1');renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
  renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;
  container.append(renderer.domElement);renderer.domElement.setAttribute('aria-label','与当前纸样一致的四面灯罩外观，可拖动旋转');
  const scene=new THREE.Scene();scene.fog=new THREE.Fog('#e8e0d1',650,1100);
  const camera=new THREE.PerspectiveCamera(32,1,.1,1800);camera.position.set(235,145,280);
  const controls=new OrbitControls(camera,renderer.domElement);controls.target.set(0,-3,0);controls.enableDamping=true;controls.dampingFactor=.065;controls.enablePan=false;controls.minDistance=225;controls.maxDistance=540;controls.minPolarAngle=.13;controls.maxPolarAngle=Math.PI*.67;
  const hemisphere=new THREE.HemisphereLight('#fff7e4','#8e8066',1.7);scene.add(hemisphere);
  const key=new THREE.DirectionalLight('#fff3d5',3);key.position.set(-170,250,180);key.castShadow=true;key.shadow.mapSize.set(1536,1536);key.shadow.camera.left=-180;key.shadow.camera.right=180;key.shadow.camera.top=210;key.shadow.camera.bottom=-190;key.shadow.camera.near=20;key.shadow.camera.far=650;key.shadow.normalBias=.22;scene.add(key);
  const fill=new THREE.DirectionalLight('#f8f5e7',.75);fill.position.set(150,100,-160);scene.add(fill);
  const inner=new THREE.PointLight('#ffbe69',0,430,1.35);inner.position.set(0,-28,0);inner.castShadow=true;inner.shadow.mapSize.set(1024,1024);inner.shadow.camera.near=2;inner.shadow.normalBias=.16;scene.add(inner);
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(1800,1800),new THREE.MeshStandardMaterial({color:'#e8e0d1',roughness:1}));ground.rotation.x=-Math.PI/2;ground.position.y=-72.5;ground.receiveShadow=true;scene.add(ground);
  const grain=document.createElement('canvas');grain.width=256;grain.height=256;const ctx=grain.getContext('2d');
  let grainMap=null;
  if(ctx){let seed=12027;const data=ctx.createImageData(256,256);for(let i=0;i<data.data.length;i+=4){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const tone=238+(seed%18);data.data[i]=tone;data.data[i+1]=tone;data.data[i+2]=tone;data.data[i+3]=255;}ctx.putImageData(data,0,0);grainMap=new THREE.CanvasTexture(grain);grainMap.wrapS=grainMap.wrapT=THREE.RepeatWrapping;grainMap.repeat.set(1.1,1.7);grainMap.colorSpace=THREE.SRGBColorSpace;}
  const paper=new THREE.MeshPhysicalMaterial({color:'#f3e5c9',roughness:.91,metalness:0,map:grainMap,side:THREE.DoubleSide,shadowSide:THREE.DoubleSide,emissive:'#bd8b4e',emissiveIntensity:0});
  const unconnected=new THREE.MeshStandardMaterial({color:'#c2947c',roughness:.95,map:grainMap,side:THREE.DoubleSide});
  const lamp=new THREE.Group();scene.add(lamp);
  const base=new THREE.Mesh(new THREE.CylinderGeometry(22,23,3.5,48),new THREE.MeshStandardMaterial({color:'#b8aa8d',roughness:.86}));base.position.y=-69.2;base.castShadow=true;scene.add(base);
  const bulbMaterial=new THREE.MeshStandardMaterial({color:'#fff4d4',emissive:'#ffc77a',emissiveIntensity:0,roughness:.4});
  const bulb=new THREE.Mesh(new THREE.SphereGeometry(6,20,12),bulbMaterial);bulb.position.y=-61;scene.add(bulb);
  let lit=false,disposed=false,dirty=true,lastDesign=null,frameId;
  controls.addEventListener('change',()=>dirty=true);
  function clearLamp(){const geometries=new Set();for(const child of lamp.children)if(child.geometry)geometries.add(child.geometry);lamp.clear();for(const geometry of geometries)geometry.dispose();}
  function update(design,analysis={islands:[]}){
    if(design===lastDesign)return;lastDesign=design;clearLamp();
    const islands=new Set(analysis.islands||[]);
    const positions=[[0,0,45,0],[45,0,0,Math.PI/2],[0,0,-45,Math.PI],[-45,0,0,-Math.PI/2]];
    for(const polygon of design.retained){
      const shape=new THREE.Shape();polygon[0].forEach(([x,y],i)=>i?shape.lineTo(x-45,70-y):shape.moveTo(x-45,70-y));
      for(const ring of polygon.slice(1)){const hole=new THREE.Path();ring.forEach(([x,y],i)=>i?hole.lineTo(x-45,70-y):hole.moveTo(x-45,70-y));shape.holes.push(hole);}
      const geometry=new THREE.ExtrudeGeometry(shape,{depth:.5,bevelEnabled:true,bevelThickness:.06,bevelSize:.04,bevelSegments:1,steps:1,curveSegments:1});
      for(const [x,y,z,rotation] of positions){const mesh=new THREE.Mesh(geometry,islands.has(polygon)?unconnected:paper);mesh.position.set(x,y,z);mesh.rotation.y=rotation;mesh.castShadow=true;mesh.receiveShadow=true;lamp.add(mesh);}
    }
    dirty=true;
  }
  function view(name){const positions={iso:[235,145,280],front:[0,24,325],side:[325,24,0],top:[125,315,170]};camera.position.set(...(positions[name]||positions.iso));controls.target.set(0,-3,0);controls.update();dirty=true;}
  function light(){lit=!lit;inner.intensity=lit?1450:0;hemisphere.intensity=lit?.62:1.7;key.intensity=lit?.8:3;fill.intensity=lit?.35:.75;paper.emissiveIntensity=lit?.11:0;bulbMaterial.emissiveIntensity=lit?5:0;renderer.toneMappingExposure=lit?1.38:1.12;const bg=lit?'#807058':'#e8e0d1';renderer.setClearColor(bg);scene.fog.color.set(bg);ground.material.color.set(lit?'#aa9271':'#e8e0d1');dirty=true;return lit;}
  const observer=new ResizeObserver(()=>{const width=container.clientWidth,height=container.clientHeight;if(!width||!height)return;renderer.setSize(width,height);camera.aspect=width/height;camera.updateProjectionMatrix();dirty=true;});observer.observe(container);
  function animate(){if(disposed)return;frameId=requestAnimationFrame(animate);if(document.hidden)return;const moved=controls.update();if(dirty||moved){renderer.render(scene,camera);dirty=false;}}
  animate();
  return {available:true,update,light,view,dispose(){disposed=true;cancelAnimationFrame(frameId);observer.disconnect();controls.dispose();clearLamp();paper.dispose();unconnected.dispose();grainMap?.dispose();ground.geometry.dispose();ground.material.dispose();base.geometry.dispose();base.material.dispose();bulb.geometry.dispose();bulbMaterial.dispose();renderer.dispose();}};
}
