import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {SCULPTURE_COLORS} from './sculpture-output.js';
import {createFoldRig,sampleAssemblyRig,groupFoldProgress} from './fold-motion.js';

export function createSculpturePreview(container){
  let renderer;
  try{renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});}
  catch{container.innerHTML='<p class="sculpture-fallback">当前浏览器无法打开三维预览，仍可从下方实际模型缩略图选择造型并导出。</p>';return {available:false,update(){},setActive(){},setLight(){},setRotate(){},setExplode(){},setAssembly(){return null;},view(){},dispose(){}};}
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.8));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.22;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
  container.append(renderer.domElement);renderer.domElement.setAttribute('aria-label','当前纸艺造型，可拖动旋转和滚轮缩放');renderer.domElement.setAttribute('role','img');
  const scene=new THREE.Scene();const camera=new THREE.PerspectiveCamera(35,1,1,6000);
  const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.enablePan=false;controls.minDistance=120;controls.maxDistance=700;controls.minPolarAngle=.1;controls.maxPolarAngle=Math.PI*.8;controls.dampingFactor=.07;
  const hemi=new THREE.HemisphereLight('#fff7e8','#9a8c73',2.1);scene.add(hemi);
  const key=new THREE.DirectionalLight('#fff0d4',3.4);key.position.set(-180,260,200);key.castShadow=true;key.shadow.mapSize.set(1536,1536);Object.assign(key.shadow.camera,{left:-180,right:180,top:220,bottom:-180,near:10,far:750});key.shadow.normalBias=.2;scene.add(key);
  const rim=new THREE.DirectionalLight('#dae9e2',1.2);rim.position.set(170,100,-200);scene.add(rim);
  const inner=new THREE.PointLight('#ffc174',0,350,1.1);inner.position.set(0,0,0);scene.add(inner);
  const groundMaterial=new THREE.MeshStandardMaterial({color:'#e4ddce',roughness:1});
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(1600,1600),groundMaterial);ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground);
  const plinth=new THREE.Mesh(new THREE.CylinderGeometry(84,86,2,80),new THREE.MeshStandardMaterial({color:'#e2dac8',roughness:1}));plinth.receiveShadow=true;scene.add(plinth);
  const group=new THREE.Group();scene.add(group);
  const foldEdgeMaterial=new THREE.LineBasicMaterial({color:'#84916b',transparent:true,opacity:.42});
  const foldHighlight=new THREE.Mesh(new THREE.BufferGeometry(),new THREE.MeshBasicMaterial({color:'#d9954e',side:THREE.DoubleSide,transparent:true,opacity:.64,depthTest:false,depthWrite:false}));
  foldHighlight.geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(9),3));foldHighlight.renderOrder=8;foldHighlight.visible=false;scene.add(foldHighlight);
  const hingeHighlight=new THREE.Mesh(new THREE.CylinderGeometry(1,1,1,8),new THREE.MeshBasicMaterial({color:'#ba623d',depthTest:false}));hingeHighlight.renderOrder=9;hingeHighlight.visible=false;scene.add(hingeHighlight);
  const glueTabMaterial=new THREE.MeshBasicMaterial({color:'#e07845',side:THREE.DoubleSide,transparent:true,opacity:.95,depthTest:false,depthWrite:false});
  const glueTabGeometry=new THREE.BufferGeometry();glueTabGeometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(18),3));
  const glueTabMesh=new THREE.Mesh(glueTabGeometry,glueTabMaterial);glueTabMesh.renderOrder=10;glueTabMesh.visible=false;scene.add(glueTabMesh);
  const glueTabOutlineGeometry=new THREE.BufferGeometry();glueTabOutlineGeometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(12),3));
  const glueTabOutline=new THREE.LineLoop(glueTabOutlineGeometry,new THREE.LineBasicMaterial({color:'#773d2b',depthTest:false,transparent:true,opacity:.95}));glueTabOutline.renderOrder=11;glueTabOutline.visible=false;scene.add(glueTabOutline);
  let active=false,lit=false,rotate=false,explode=false,dirty=true,disposed=false,frameId,lastTime=0,current=null;
  let materials=[],currentView='iso',assembly=null,rigs=new Map(),meshMap=new Map();
  function clear(){for(const mesh of group.children){mesh.geometry?.dispose();mesh.userData.edges?.geometry.dispose();}group.clear();materials.forEach(m=>m.dispose());materials=[];}
  function update(model,label='纸艺造型'){
    current=model;clear();group.rotation.y=0;assembly=null;rigs=new Map();meshMap=new Map();foldHighlight.visible=false;hingeHighlight.visible=false;plinth.visible=true;
    const palette=SCULPTURE_COLORS[model.params.color]||SCULPTURE_COLORS.ivory;
    const material=new THREE.MeshPhysicalMaterial({color:palette.paper,side:THREE.DoubleSide,roughness:.82,metalness:0,flatShading:true,emissive:palette.paper,emissiveIntensity:lit?.27:0});
    const accent=new THREE.MeshPhysicalMaterial({color:palette.accent,side:THREE.DoubleSide,roughness:.88,flatShading:true,emissive:palette.accent,emissiveIntensity:lit?.2:0});materials=[material,accent];
    for(const [i,part] of model.parts.entries()){
      const position=new Float32Array(part.faces.flatMap(face=>face.flatMap(index=>part.vertices[index]))),geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(position,3));geometry.computeVertexNormals();
      const mesh=new THREE.Mesh(geometry,part.role==='accent'?accent:material);mesh.castShadow=true;mesh.receiveShadow=true;mesh.name=part.name;
      const center=new THREE.Vector3();for(const v of part.vertices)center.add(new THREE.Vector3(...v));center.divideScalar(part.vertices.length||1);
      if(center.length()<5)center.set(Math.cos(i*2.4)*15,i%2?10:-10,Math.sin(i*2.4)*15);
      mesh.userData.explosion=center.normalize().multiplyScalar(Math.max(12,model.params.size*.13));group.add(mesh);
      mesh.userData.rest=position.slice();mesh.userData.pose='rest';meshMap.set(part.id,mesh);
      const edgeGeometry=new THREE.BufferGeometry();edgeGeometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(part.faces.length*18),3));const edges=new THREE.LineSegments(edgeGeometry,foldEdgeMaterial);edges.visible=false;mesh.add(edges);mesh.userData.edges=edges;syncFoldEdges(mesh);
    }
    ground.position.y=-model.dimensions.height/2-10;plinth.position.y=ground.position.y+1;
    plinth.scale.setScalar(Math.max(model.dimensions.width,model.dimensions.depth)/165+.15);
    applyLight();applyExplosion();renderer.domElement.setAttribute('aria-label',`${label}实际三维模型，可拖动旋转和滚轮缩放`);dirty=true;
  }
  function applyExplosion(){for(const mesh of group.children)mesh.position.copy(mesh.userData.explosion).multiplyScalar(explode?1:0);dirty=true;}
  function syncFoldEdges(mesh){const source=mesh.geometry.getAttribute('position').array,target=mesh.userData.edges.geometry.getAttribute('position');let out=0;for(let face=0;face<source.length;face+=9)for(const vertex of [0,1,1,2,2,0])for(let axis=0;axis<3;axis++)target.array[out++]=source[face+vertex*3+axis];target.needsUpdate=true;mesh.userData.edges.geometry.computeBoundingSphere();}
  function restoreMesh(mesh){if(mesh.userData.pose!=='rest'){mesh.geometry.getAttribute('position').array.set(mesh.userData.rest);mesh.geometry.getAttribute('position').needsUpdate=true;mesh.geometry.computeVertexNormals();mesh.geometry.computeBoundingSphere();mesh.userData.pose='rest';syncFoldEdges(mesh);}mesh.position.set(0,0,0);}
  function sampleMesh(id,progress,offset){const rig=rigs.get(id),mesh=meshMap.get(id),attribute=mesh.geometry.getAttribute('position');const result=sampleAssemblyRig(rig,progress,attribute.array);attribute.needsUpdate=true;mesh.geometry.computeVertexNormals();mesh.geometry.computeBoundingSphere();syncFoldEdges(mesh);mesh.userData.pose='assembly';mesh.position.set(...rig.center).add(offset);mesh.visible=true;return result;}
  function updateGlueTab(rig,result,mesh){
    glueTabMesh.visible=false;glueTabOutline.visible=false;
    if(!rig||!result?.edgeId||!result.hinge||!mesh)return;
    const edge=[...rig.topology.edges.values()].find(item=>item.id===result.edgeId);
    if(!edge||edge.faces.length!==2)return;
    const tabFace=edge.tree?edge.childFace:edge.faces[0];
    if(tabFace!==result.face)return;
    const neighborFace=edge.faces.find(faceIndex=>faceIndex!==tabFace),face=rig.part.faces[tabFace],other=rig.part.faces[neighborFace];
    const attribute=mesh.geometry.getAttribute('position').array;
    const facePoint=(faceIndex,vertexIndex)=>{
      const local=rig.part.faces[faceIndex].indexOf(vertexIndex);
      return new THREE.Vector3(attribute[faceIndex*9+local*3],attribute[faceIndex*9+local*3+1],attribute[faceIndex*9+local*3+2]).add(mesh.position);
    };
    const a=new THREE.Vector3(...result.hinge[0]).add(mesh.position),b=new THREE.Vector3(...result.hinge[1]).add(mesh.position),axis=b.clone().sub(a),edgeLength=axis.length();
    if(edgeLength<1e-5)return;axis.normalize();
    const activeThird=face.find(vertex=>!edge.vertices.includes(vertex));
    if(activeThird===undefined)return;
    const currentInward=facePoint(tabFace,activeThird).sub(a);
    currentInward.addScaledVector(axis,-currentInward.dot(axis));
    if(currentInward.lengthSq()<1e-8)return;
    const from=currentInward.normalize().negate();
    const neighborThird=other.find(vertex=>!edge.vertices.includes(vertex));
    if(neighborThird===undefined)return;
    const targetVertices=rig.part.vertices.map(vertex=>new THREE.Vector3(...vertex).sub(new THREE.Vector3(...rig.center)));
    const targetA=targetVertices[edge.vertices[0]],targetB=targetVertices[edge.vertices[1]],targetThird=targetVertices[neighborThird];
    const targetAxis=targetB.clone().sub(targetA).normalize(),to=targetThird.clone().sub(targetA);
    to.addScaledVector(targetAxis,-to.dot(targetAxis));
    to.addScaledVector(axis,-to.dot(axis));
    if(to.lengthSq()<1e-8)return;to.normalize();
    const angle=Math.atan2(axis.dot(new THREE.Vector3().crossVectors(from,to)),Math.max(-1,Math.min(1,from.dot(to))));
    const flapDirection=from.applyAxisAngle(axis,angle*Math.max(0,Math.min(1,result.tabProgress??result.progress))).normalize();
    const inset=Math.min(2,edgeLength*.18),width=Math.min(4,edgeLength*.11),p0=a.clone().addScaledVector(axis,inset),p3=b.clone().addScaledVector(axis,-inset),p1=p0.clone().addScaledVector(flapDirection,width),p2=p3.clone().addScaledVector(flapDirection,width);
    const values=[p0,p1,p2,p0,p2,p3].flatMap(point=>point.toArray()),position=glueTabGeometry.getAttribute('position');
    position.array.set(values);position.needsUpdate=true;glueTabGeometry.computeVertexNormals();glueTabGeometry.computeBoundingSphere();glueTabMesh.visible=true;
    const outline=glueTabOutlineGeometry.getAttribute('position');outline.array.set([p0,p1,p2,p3].flatMap(point=>point.toArray()));outline.needsUpdate=true;glueTabOutlineGeometry.computeBoundingSphere();glueTabOutline.visible=true;
  }
  function visiblePoints(){const points=[];for(const mesh of group.children){if(!mesh.visible)continue;const a=mesh.geometry.getAttribute('position').array;for(let i=0;i<a.length;i+=3)points.push([a[i]+mesh.position.x,a[i+1]+mesh.position.y,a[i+2]+mesh.position.z]);}return points;}
  function setAssembly(plan,index=0,progress=0){
    if(!current)return null;
    if(!plan){assembly=null;controls.maxDistance=700;foldHighlight.visible=false;hingeHighlight.visible=false;glueTabMesh.visible=false;glueTabOutline.visible=false;plinth.visible=true;for(const mesh of group.children){mesh.visible=true;restoreMesh(mesh);mesh.userData.edges.visible=false;}for(const material of materials)material.polygonOffset=false;ground.position.y=-current.dimensions.height/2-10;plinth.position.y=ground.position.y+1;applyExplosion();view();return null;}
    if(!rigs.size)for(const [i,part] of current.parts.entries())rigs.set(part.id,createFoldRig(part,i));
    index=Math.max(0,Math.min(plan.steps.length-1,index));progress=Math.max(0,Math.min(1,progress));
    const changed=assembly?.plan!==plan||assembly?.index!==index,finished=assembly?.progress<1&&progress===1;
    assembly={plan,index,progress};const step=plan.steps[index],offset=new THREE.Vector3(current.params.size*.85,current.params.size*.05,0),attached=new Set(),held=new Set();
    controls.maxDistance=3000;group.rotation.y=0;plinth.visible=false;foldHighlight.visible=false;hingeHighlight.visible=false;glueTabMesh.visible=false;glueTabOutline.visible=false;
    for(const mesh of group.children)mesh.userData.edges.visible=true;for(const material of materials){material.polygonOffset=true;material.polygonOffsetFactor=1;material.polygonOffsetUnits=1;}
    for(const previous of plan.steps.slice(0,index)){if(previous.action==='fold')for(const id of previous.partIds)held.add(id);if(previous.action==='attach')for(const id of previous.partIds){attached.add(id);held.delete(id);}}
    for(const [id,mesh] of meshMap){mesh.visible=false;restoreMesh(mesh);if(attached.has(id)||step.action==='inspect'){mesh.visible=true;}else if(held.has(id)){mesh.visible=true;mesh.position.copy(offset);}}
    let result=null,partId='',total=0,completed=0,motionState=null;
    if(step.action==='prepare'){
      partId=plan.steps.find(s=>s.action==='fold')?.partIds[0];if(partId){result=sampleMesh(partId,0,new THREE.Vector3());total=rigs.get(partId).hingeCount;}
    }else if(step.action==='fold'){
      const state=groupFoldProgress(rigs,step.partIds,progress);motionState=state;total=state.total;completed=state.completed;partId=state.focus;
      for(const id of step.partIds){const value=state.parts.get(id),mesh=meshMap.get(id);if(id===state.focus){result=sampleMesh(id,value,offset);}else if(value===1){mesh.visible=true;restoreMesh(mesh);mesh.position.copy(offset);}}
    }else if(step.action==='attach'){
      const t=progress*progress*(3-2*progress);for(const id of step.partIds){const mesh=meshMap.get(id);mesh.visible=true;restoreMesh(mesh);mesh.position.copy(offset).multiplyScalar(1-t);}
    }
    if(result&&partId&&step.action==='fold'){
      const mesh=meshMap.get(partId);foldHighlight.geometry.getAttribute('position').array.set(result.triangle);foldHighlight.geometry.getAttribute('position').needsUpdate=true;foldHighlight.geometry.computeBoundingSphere();foldHighlight.position.copy(mesh.position);foldHighlight.visible=true;
      updateGlueTab(rigs.get(partId),result,mesh);
      if(result.hinge){const a=new THREE.Vector3(...result.hinge[0]),b=new THREE.Vector3(...result.hinge[1]),direction=b.clone().sub(a),length=direction.length();if(length>1e-6){hingeHighlight.position.copy(a.add(b).multiplyScalar(.5)).add(mesh.position);hingeHighlight.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),direction.normalize());const radius=Math.max(.13,current.params.size*.0017);hingeHighlight.scale.set(radius,length,radius);hingeHighlight.visible=true;}}
    }
    let floor=Infinity;for(const mesh of group.children){if(!mesh.visible)continue;const positions=mesh.geometry.getAttribute('position').array;for(let i=1;i<positions.length;i+=3)floor=Math.min(floor,positions[i]+mesh.position.y);}if(Number.isFinite(floor))ground.position.y=floor-7;
    if(changed||finished)view(step.action==='prepare'?'top':step.action==='fold'?'fold':step.camera);dirty=true;
    return {action:step.action,hingeCount:result?.hingeCount||0,completedHinges:result?.completedHinges||0,completedParts:completed,globalTotal:motionState?.total||0,globalCursor:motionState?.cursor||0,tabProgress:result?.tabProgress||0,
      phase:result?.phase||'assemble',faceCount:result?.faceCount||0,closureEdgeCount:result?.closureEdgeCount||0,completedClosureEdges:result?.completedClosureEdges||0,
      partId,partName:current.parts.find(p=>p.id===partId)?.name||'',faceId:result?.faceId||'',edgeId:result?.edgeId||''};
  }
  function applyLight(){const bg=lit?'#243e36':'#eae4d7';renderer.setClearColor(bg);groundMaterial.color.set(lit?'#31483c':'#e4ddce');plinth.material.color.set(lit?'#3c5548':'#e2dac8');hemi.intensity=lit?.68:2.1;key.intensity=lit?1.2:3.4;rim.intensity=lit?1.1:1.2;inner.intensity=lit?950:0;materials.forEach((m,i)=>m.emissiveIntensity=lit?(i?.2:.27):0);renderer.toneMappingExposure=lit?1.45:1.22;dirty=true;}
  function view(name='iso'){
    currentView=name;const directions={fold:[.72,.85,.91],iso:[.72,.36,.91],front:[0,.08,1],side:[1,.08,0],top:[.08,1,.12]},direction=new THREE.Vector3(...(directions[name]||directions.iso)).normalize();
    const right=new THREE.Vector3().crossVectors(new THREE.Vector3(0,1,0),direction).normalize(),up=new THREE.Vector3().crossVectors(direction,right).normalize(),tan=Math.tan(camera.fov*Math.PI/360);
    let distance=150;const target=new THREE.Vector3();
    if(current){const vertices=assembly?visiblePoints():current.parts.flatMap(part=>part.vertices);if(vertices.length&&assembly){for(let k=0;k<3;k++)target.setComponent(k,(Math.min(...vertices.map(p=>p[k]))+Math.max(...vertices.map(p=>p[k])))/2);}distance=0;for(const vertex of vertices){const point=new THREE.Vector3(...vertex).sub(target),depth=point.dot(direction);distance=Math.max(distance,depth+Math.abs(point.dot(right))/(tan*camera.aspect*.72),depth+Math.abs(point.dot(up))/(tan*.7));}distance=Math.max(assembly?100:130,distance);}
    camera.position.copy(direction.multiplyScalar(distance).add(target));controls.target.copy(target);controls.update();dirty=true;
  }
  controls.addEventListener('change',()=>dirty=true);
  const observer=new ResizeObserver(()=>{const width=container.clientWidth,height=container.clientHeight;if(width&&height){renderer.setSize(width,height);camera.aspect=width/height;camera.updateProjectionMatrix();view(currentView);}});observer.observe(container);
  function animate(time){if(disposed)return;frameId=requestAnimationFrame(animate);const elapsed=Math.min((time-lastTime)/1000,.06);lastTime=time;if(!active||document.hidden)return;if(rotate){group.rotation.y+=elapsed*.22;dirty=true;}const moved=controls.update();if(dirty||moved){renderer.render(scene,camera);dirty=false;}}
  view();animate(0);
  return {available:true,update,setActive(value){active=value;dirty=true;},setLight(value){lit=value;applyLight();},setRotate(value){rotate=value;dirty=true;},setExplode(value){explode=value;if(!assembly)applyExplosion();},setAssembly,view,dispose(){disposed=true;cancelAnimationFrame(frameId);observer.disconnect();controls.dispose();clear();ground.geometry.dispose();groundMaterial.dispose();plinth.geometry.dispose();plinth.material.dispose();foldHighlight.geometry.dispose();foldHighlight.material.dispose();hingeHighlight.geometry.dispose();hingeHighlight.material.dispose();glueTabGeometry.dispose();glueTabMaterial.dispose();glueTabOutlineGeometry.dispose();glueTabOutline.material.dispose();foldEdgeMaterial.dispose();renderer.dispose();}};
}
