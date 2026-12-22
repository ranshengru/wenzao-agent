import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {lampPoint} from './botanical-lamp.js';
import {createShapedLampPreview} from './lamp-shaped-preview.js';

export function createPaperLampPreview(container){
  let child=createHexagonPreview(container),kind='hexagon',active=true,lit=true,connections=false,state=['beauty',0,1];
  return {get available(){return child.available;},update(d){const next=d.type==='faceted-lamp'?'faceted':'hexagon';if(kind!==next){child.dispose();container.replaceChildren();child=next==='faceted'?createShapedLampPreview(container):createHexagonPreview(container);kind=next;}child.update(d);child.setActive(active);child.setLight(lit);child.setConnections(connections);child.setStage(...state);},setActive(v){active=v;child.setActive(v);},setLight(v){lit=v;child.setLight(v);},setConnections(v){connections=v;child.setConnections(v);},setStage(...v){state=v;child.setStage(...v);},view(){child.view();},dispose(){child.dispose();}};
}

function createHexagonPreview(container){
  let renderer;try{renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});}catch{return {available:false,update(){},setActive(){},setLight(){},setConnections(){},setStage(){},view(){},dispose(){}};}
  container.append(renderer.domElement);renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));renderer.setClearColor(0x000000,0);renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1;renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.domElement.setAttribute('aria-label','六棱纸灯三维预览，图案、内衬、折线与 A4 纸样一致');
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(35,1,1,2000),controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.enablePan=false;controls.enableZoom=false;controls.minDistance=180;controls.maxDistance=750;controls.maxPolarAngle=Math.PI/2-.08;
  // A lit, opaque ground receives the model's actual shadows. Only the distant
  // ground fades into the backdrop; paper and interface labels remain clear.
  const stage=container.closest('.lamp-stage');
  const ambient=new THREE.HemisphereLight(0xf0efec,0x5c554c,1);scene.add(ambient);
  const key=new THREE.DirectionalLight(0xfff1d9,2);key.position.set(-180,600,200);key.castShadow=true;key.shadow.mapSize.set(2048,2048);Object.assign(key.shadow.camera,{left:-240,right:240,top:240,bottom:-240,near:1,far:1200});key.shadow.camera.updateProjectionMatrix();key.shadow.normalBias=.04;key.shadow.bias=-.000025;key.shadow.radius=18;scene.add(key);
  const rim=new THREE.DirectionalLight(0xe5e7eb,.65);rim.position.set(160,130,-100);scene.add(rim);
  // The translucent lining diffuses the LED. Its effective fill does not cast
  // crisp botanical silhouettes through the paper onto the tabletop.
  const light=new THREE.PointLight(0xffc681,4400,380,2);scene.add(light);
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(3000,3000),new THREE.MeshStandardMaterial({color:'#44403b',roughness:1,metalness:0}));floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);
  // Thin paper scatters some of the LED's light. Keep its falloff tied to the
  // source in world space, including when the shade rotates; this is a visual
  // approximation of paper transmission rather than a second external light.
  const paperGlow={value:0},paperLightPosition={value:light.position};
  function diffusePaper(material,strength){
    material.onBeforeCompile=shader=>{
      shader.uniforms.paperGlow=paperGlow;shader.uniforms.paperLightPosition=paperLightPosition;
      shader.vertexShader='varying vec3 vPaperWorldPosition;\n'+shader.vertexShader;
      shader.vertexShader=shader.vertexShader.replace('#include <worldpos_vertex>','#include <worldpos_vertex>\nvPaperWorldPosition=(modelMatrix*vec4(transformed,1.0)).xyz;');
      shader.fragmentShader='uniform float paperGlow;\nuniform vec3 paperLightPosition;\nvarying vec3 vPaperWorldPosition;\n'+shader.fragmentShader;
      shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
        float paperDistance=length(vPaperWorldPosition-paperLightPosition);
        float paperScatter=paperGlow*${strength.toFixed(2)}*(0.08+2400.0/(paperDistance*paperDistance+1800.0));
        totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.0,0.61,0.26)*paperScatter;`);
    };
    material.customProgramCacheKey=()=>`paper-scatter-${strength}`;return material;
  }
  const grainPixels=new Uint8Array(256*256);let seed=2381;
  for(let i=0;i<grainPixels.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;grainPixels[i]=112+(seed>>>27);}
  const paperGrain=new THREE.DataTexture(grainPixels,256,256,THREE.RedFormat);paperGrain.wrapS=paperGrain.wrapT=THREE.RepeatWrapping;paperGrain.repeat.set(3,4);paperGrain.magFilter=paperGrain.minFilter=THREE.LinearFilter;paperGrain.needsUpdate=true;
  const battery=new THREE.Group();scene.add(battery);
  for(const [r,h,y,color,emissive] of [[16,6,3,'#c0b594',0],[12,15,13,'#ffedc9',1.4]]){const material=new THREE.MeshStandardMaterial({color,roughness:.7,fog:false,emissive:emissive?'#ffbf62':'#000000',emissiveIntensity:emissive}),mesh=new THREE.Mesh(new THREE.CylinderGeometry(r,r,h,40),material);mesh.position.y=y;battery.add(mesh);}
  const world=new THREE.Group();scene.add(world);
  const glue=new THREE.MeshStandardMaterial({color:'#d89550',roughness:.9,side:THREE.DoubleSide,fog:false});
  const lining=diffusePaper(new THREE.MeshStandardMaterial({color:'#eee3cd',emissive:'#d9d0bf',emissiveIntensity:0,roughness:1,side:THREE.DoubleSide,transparent:true,fog:false}),3.4);
  const seamMaterial=new THREE.LineDashedMaterial({color:'#f2b777',dashSize:2,gapSize:1.3,depthTest:false,fog:false,toneMapped:false});
  const linerOutlineMaterial=new THREE.LineBasicMaterial({color:'#a46b2c',depthTest:false,fog:false,toneMapped:false});
  const glueCueMaterial=new THREE.MeshBasicMaterial({color:'#c78d41',fog:false,toneMapped:false});
  let design=null,panels=[],lit=true,connections=false,active=true,dirty=true,mode='beauty',seam=0,progress=1,frame,disposed=false;
  function paperTexture(panel){
    const mask=document.createElement('canvas');mask.width=1024;mask.height=Math.round(1024*design.height/design.flatWidth);const ctx=mask.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,mask.width,mask.height);ctx.scale(mask.width/design.flatWidth,mask.height/design.height);ctx.fillStyle='black';
    for(const poly of panel.holes){ctx.beginPath();for(const ring of poly){ring.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();}ctx.fill('evenodd');}
    const tex=new THREE.CanvasTexture(mask);tex.colorSpace=THREE.NoColorSpace;tex.anisotropy=renderer.capabilities.getMaxAnisotropy();return tex;
  }
  function mesh(x0,x1,y0,y1,material){
    const rows=4,vertices=[],uv=[],indices=[],flat=[];
    // Duplicate vertices at the actual crease positions: every face stays
    // planar and its normal remains distinct from the neighbouring face.
    const edges=[x0,...design.folds.map(x=>x-design.flatWidth/2).filter(x=>x>x0&&x<x1),x1];
    for(let band=1;band<edges.length;band++){
      const start=edges[band-1],end=edges[band],cols=Math.max(2,Math.ceil((end-start)/1.6)),base=flat.length;
      for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){const x=start+(end-start)*i/cols,y=y0+(y1-y0)*j/rows;vertices.push(0,0,0);flat.push([x,y]);uv.push((x-x0)/(x1-x0),1-j/rows);}
      for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){const a=base+j*(cols+1)+i,b=a+1,c=a+cols+1,d=c+1;indices.push(a,c,b,b,c,d);}
    }
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geometry.setIndex(indices);geometry.userData.flat=flat;
    return new THREE.Mesh(geometry,material);
  }
  function tag(text,large=false){const canvas=document.createElement('canvas');canvas.width=large?256:128;canvas.height=64;const ctx=canvas.getContext('2d');ctx.fillStyle='#514637';ctx.fillRect(0,0,canvas.width,64);ctx.fillStyle='#ffe6b7';ctx.font='bold 34px sans-serif';ctx.textAlign='center';ctx.fillText(text,canvas.width/2,45);const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,depthTest:false,fog:false,toneMapped:false}));sprite.scale.set(large?32:16,8,1);sprite.renderOrder=10;return sprite;}
  function clear(){world.traverse(o=>{o.geometry?.dispose();if(o.isSprite){o.material.map.dispose();o.material.dispose();}else if(o.material?.userData.paper){o.material.alphaMap.dispose();o.material.dispose();}});world.clear();panels=[];}
  function update(d){
    design=d;clear();
    for(const panel of d.panels){
      const group=new THREE.Group(),material=diffusePaper(new THREE.MeshStandardMaterial({color:d.color.hex,alphaMap:paperTexture(panel),alphaTest:.55,side:THREE.DoubleSide,roughness:.98,metalness:0,bumpMap:paperGrain,bumpScale:.045,fog:false}),.9);material.userData.paper=true;
      const wall=mesh(-d.flatWidth/2,d.flatWidth/2,0,d.height,material),liner=mesh(-d.flatWidth/2+12,d.flatWidth/2-12,12,d.height-12,lining),tab=mesh(d.flatWidth/2,d.flatWidth/2+10,2,d.height-2,glue);wall.castShadow=true;wall.receiveShadow=true;liner.castShadow=true;group.add(wall,liner,tab);
      const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute([0,0,0,0,0,0],3));const line=new THREE.Line(geometry,seamMaterial),label=tag(panel.right);
      const creases=d.folds.map((x,i)=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([0,0,0,0,0,0],3));const line=new THREE.Line(g,seamMaterial),label=tag('F'+(i+1));group.add(line,label);return {x:x-d.flatWidth/2,line,label};});
      const linerOutline=new THREE.LineLoop(new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(new Array(12).fill(0),3)),linerOutlineMaterial),linerLabel=tag(`L-${panel.id} ↑`,true),backLabel=tag(`${panel.id} 背面`,true),glueMarks=new THREE.Group();
      const gluePoints=[];
      for(const y of [18,d.height/2,d.height-18])for(const x of [-d.flatWidth/2+12.8,d.flatWidth/2-12.8])gluePoints.push([x,y]);
      for(let face=0;face<3;face++)for(const y of [12.8,d.height-12.8])gluePoints.push([-d.flatWidth/2+(face+.5)*d.faceWidth,y]);
      for(const point of gluePoints){const cue=new THREE.Mesh(new THREE.SphereGeometry(1,8,6),glueCueMaterial);cue.userData.paperPoint=point;glueMarks.add(cue);}
      group.add(line,label,linerOutline,linerLabel,backLabel,glueMarks);world.add(group);panels.push({group,wall,liner,tab,line,label,creases,linerOutline,linerLabel,backLabel,glueMarks});
    }
    floor.position.y=-d.height/2;battery.position.y=-d.height/2;light.position.set(0,-d.height/2+27,0);pose();applyLight();view();
  }
  function bend(object,index,roll,inside=0){const pos=object.geometry.getAttribute('position');for(const [i,p] of object.geometry.userData.flat.entries())pos.setXYZ(i,...lampPoint(design,index,p[0],p[1],roll,inside));pos.needsUpdate=true;object.geometry.computeVertexNormals();object.geometry.computeBoundingSphere();}
  function pose(){
    if(!design)return;
    world.rotation.y=mode==='beauty'?.32:0;
    for(const [index,p] of panels.entries()){
      const single=['flat','fold','lining'].includes(mode),applying=mode==='lining';p.group.visible=!single||index===seam;if(!p.group.visible)continue;
      let roll=mode==='flat'||applying?0:mode==='fold'?progress:1;p.group.position.set(0,0,0);
      if((mode==='join'&&seam===1||mode==='finish')&&index===1){roll=.70+.30*progress;const target=lampPoint(design,1,-design.flatWidth/2,0,1),current=lampPoint(design,1,-design.flatWidth/2,0,roll);p.group.position.set(...target.map((v,i)=>v-current[i]));}
      else if(mode==='join'&&seam===0&&index===1)p.group.position.x=(1-progress)*65;
      const linerGap=applying?.35+(1-progress)*34:.35;
      bend(p.wall,index,roll);bend(p.liner,index,roll,linerGap);bend(p.tab,index,roll,.15);p.liner.visible=!['flat','fold'].includes(mode);p.tab.visible=connections||single||mode==='join'||mode==='finish';
      p.linerOutline.visible=p.linerLabel.visible=p.backLabel.visible=applying;p.glueMarks.visible=applying&&progress<.98;
      if(applying){
        const corners=[[-design.flatWidth/2+12,12],[design.flatWidth/2-12,12],[design.flatWidth/2-12,design.height-12],[-design.flatWidth/2+12,design.height-12]],outline=p.linerOutline.geometry.getAttribute('position');
        corners.forEach(([x,y],i)=>outline.setXYZ(i,...lampPoint(design,index,x,y,0,linerGap)));outline.needsUpdate=true;p.linerOutline.geometry.computeBoundingSphere();
        p.linerLabel.position.set(...lampPoint(design,index,0,28,0,linerGap+.5));p.backLabel.position.set(...lampPoint(design,index,-design.flatWidth/2+24,5,0,.5));
        for(const cue of p.glueMarks.children)cue.position.set(...lampPoint(design,index,...cue.userData.paperPoint,0,.6));
      }
      const selected=(mode==='join'||mode==='finish')&&index===(mode==='finish'?1:seam),pos=p.line.geometry.getAttribute('position');pos.setXYZ(0,...lampPoint(design,index,design.flatWidth/2,0,roll));pos.setXYZ(1,...lampPoint(design,index,design.flatWidth/2,design.height,roll));pos.needsUpdate=true;p.line.geometry.computeBoundingSphere();p.line.computeLineDistances();p.line.visible=connections||selected;p.label.position.set(...lampPoint(design,index,design.flatWidth/2,design.height*.45,roll));p.label.position.x*=1.05;p.label.visible=connections||selected;
      for(const crease of p.creases){const pos=crease.line.geometry.getAttribute('position');pos.setXYZ(0,...lampPoint(design,index,crease.x,0,roll));pos.setXYZ(1,...lampPoint(design,index,crease.x,design.height,roll));pos.needsUpdate=true;crease.line.geometry.computeBoundingSphere();crease.line.computeLineDistances();crease.line.visible=connections||single;crease.label.position.set(...lampPoint(design,index,crease.x,design.height*.15,roll));crease.label.visible=connections||single;}
    }
    lining.opacity=mode==='lining'?.78:1;lining.depthWrite=mode!=='lining';
    battery.visible=mode==='beauty'||mode==='finish';light.visible=lit&&battery.visible;paperGlow.value=light.visible?1:0;dirty=true;
  }
  function applyLight(){
    const backdrop=lit?'#29292b':'#cbc7c0';scene.background=new THREE.Color(backdrop);scene.fog=new THREE.Fog(backdrop,430,1050);if(stage)stage.dataset.light=lit?'night':'day';
    renderer.toneMappingExposure=lit?1.1:1.05;
    ambient.intensity=lit?.75:2;key.intensity=lit?1.4:2.8;key.shadow.intensity=lit?.38:.55;rim.intensity=lit?.65:.8;light.intensity=lit?4400:0;light.visible=lit&&battery.visible;paperGlow.value=light.visible?1:0;
    floor.material.color.set(lit?'#44403b':'#cbc5b9');
    lining.color.set(lit?'#fff0d2':'#f1ebde');lining.emissiveIntensity=lit?0:.45;
    seamMaterial.color.set(lit?'#f1be74':'#9d6527');
    battery.children[1].material.emissiveIntensity=lit?1.1:0;
    dirty=true;
  }
  function view(){
    const h=design?.height||200,sign=seam===1?-1:1;controls.target.set(0,-h*.12,0);
    if(mode==='lining')camera.position.set(-sign*h*.7,h*.48,-sign*h*2.85);
    else if(mode==='flat')camera.position.set(sign*h*.4,h*.4,sign*h*2.85);
    else if(mode==='fold')camera.position.set(-sign*h*1.35,h*.62,sign*h*2.4);
    else if(mode==='join'&&seam===1)camera.position.set(-h*1.35,h*.62,-h*2.25);
    else camera.position.set(h*1.35,h*.62,h*2.25);
    camera.lookAt(controls.target);controls.update();dirty=true;
  }
  const observer=new ResizeObserver(()=>{const w=container.clientWidth,h=container.clientHeight;if(w&&h){renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();dirty=true;}});observer.observe(container);controls.addEventListener('change',()=>dirty=true);
  function animate(){if(disposed)return;frame=requestAnimationFrame(animate);if(!active||document.hidden)return;const changed=controls.update();if(changed||dirty){renderer.render(scene,camera);dirty=false;}}animate();
  return {available:true,update,setActive(value){active=value;dirty=true;},setLight(value){lit=value;applyLight();},setConnections(value){connections=value;pose();},setStage(value,index=0,p=1){mode=value;seam=index;progress=p;pose();},view,dispose(){disposed=true;cancelAnimationFrame(frame);observer.disconnect();controls.dispose();clear();floor.geometry.dispose();floor.material.dispose();paperGrain.dispose();battery.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});glue.dispose();lining.dispose();seamMaterial.dispose();linerOutlineMaterial.dispose();glueCueMaterial.dispose();renderer.dispose();}};
}
