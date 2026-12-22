import {Vector3,Matrix4,Quaternion} from 'three';
import {buildFacetTopology} from './facet-topology.js';

const clamp=n=>Math.max(0,Math.min(1,n));
const smooth=n=>{n=clamp(n);return n*n*(3-2*n);};
const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));

/** Build the shared face/edge tree used by A4 output and the assembly lesson. */
export function createFoldRig(part,partIndex=0){
  const topology=buildFacetTopology(part,partIndex),normals=[];
  for(const face of part.faces){
    const [a,b,c]=face.map(i=>new Vector3(...part.vertices[i]));
    const normal=new Vector3().crossVectors(b.clone().sub(a),c.clone().sub(a));
    normal.normalize();normals.push(normal);
  }
  const order=topology.order.map(node=>{
    if(node.parent<0)return node;
    const axis=new Vector3(...part.vertices[node.edge.vertices[1]]).sub(new Vector3(...part.vertices[node.edge.vertices[0]])).normalize();
    const childNormal=normals[node.face],parentNormal=normals[node.parent];
    const angle=Math.atan2(axis.dot(new Vector3().crossVectors(childNormal,parentNormal)),Math.max(-1,Math.min(1,childNormal.dot(parentNormal))));
    return {...node,axis,angle};
  });
  const nodes=part.faces.map(()=>null);for(const node of order)nodes[node.face]=node;
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
  for(const p of part.vertices)for(let k=0;k<3;k++){min[k]=Math.min(min[k],p[k]);max[k]=Math.max(max[k],p[k]);}
  const hingeCount=order.length-1,assemblyCount=hingeCount+topology.closureEdges.length;
  return {part,partIndex,topology,order,nodes,root:topology.root,hingeCount,assemblyCount,center:min.map((v,i)=>(v+max[i])/2),
    flattenRotation:new Quaternion().setFromUnitVectors(normals[topology.root],new Vector3(0,1,0)),
    transforms:part.faces.map(()=>new Matrix4()),scratch:new Matrix4()};
}

/** Sample by rotating about shared edges, rather than interpolating vertex positions. */
export function sampleFoldRig(rig,progress,output){
  if(!Number.isFinite(progress))throw new Error('造型转动进度必须是有限数');progress=clamp(progress);
  const positions=output?.length===rig.part.faces.length*9?output:new Float32Array(rig.part.faces.length*9),hingeCursor=progress*rig.hingeCount;
  rig.transforms[rig.root].identity();
  const pivot=new Vector3(),rotated=new Vector3(),point=new Vector3();
  for(const node of rig.order.slice(1)){
    const amount=smooth(hingeCursor-node.rank),rotation=rig.scratch.makeRotationAxis(node.axis,node.angle*(1-amount));
    pivot.set(...rig.part.vertices[node.edge.vertices[0]]);rotated.copy(pivot).applyMatrix4(rotation);
    rotation.setPosition(pivot.sub(rotated));rig.transforms[node.face].multiplyMatrices(rig.transforms[node.parent],rotation);
  }
  const q=new Quaternion().slerpQuaternions(rig.flattenRotation,new Quaternion(),smooth(progress));
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];let offset=0;
  for(const [index,face] of rig.part.faces.entries())for(const vertex of face){
    point.set(...rig.part.vertices[vertex]).applyMatrix4(rig.transforms[index]).applyQuaternion(q);
    for(let k=0;k<3;k++){const value=point.getComponent(k);positions[offset++]=value;min[k]=Math.min(min[k],value);max[k]=Math.max(max[k],value);}
  }
  const center=min.map((v,i)=>(v+max[i])/2);
  for(let i=0;i<positions.length;i++)positions[i]-=center[i%3];
  const focus=rig.order[Math.min(rig.order.length-1,Math.max(1,Math.floor(hingeCursor)+1))]||rig.order[0];
  const triangle=Array.from(positions.slice(focus.face*9,focus.face*9+9));
  const hinge=focus.edge?focus.edge.vertices.map(index=>{
    const local=rig.part.faces[focus.face].indexOf(index);return triangle.slice(local*3,local*3+3);
  }):null;
  return {positions,dimensions:max.map((v,i)=>v-min[i]),progress,face:focus.face,faceId:`${rig.partIndex+1}.${focus.face+1}`,
    edgeId:focus.edge?.id||'',hinge,triangle,hingeCount:rig.hingeCount,completedHinges:Math.min(rig.hingeCount,Math.floor(hingeCursor+1e-8))};
}

function triangleFrame(points){
  const origin=new Vector3(...points[0]),x=new Vector3(...points[1]).sub(origin).normalize(),
    third=new Vector3(...points[2]),normal=new Vector3().crossVectors(x,third.clone().sub(origin)).normalize(),
    y=new Vector3().crossVectors(normal,x).normalize(),matrix=new Matrix4().makeBasis(x,y,normal);
  return {origin,rotation:new Quaternion().setFromRotationMatrix(matrix)};
}

/** Lay independent printed facets flat, then place them in the same shared-edge tree as the print index. */
export function sampleAssemblyRig(rig,progress,output){
  if(!Number.isFinite(progress))throw new Error('拼片进度必须是有限数');
  progress=clamp(progress);
  const closureEdges=rig.topology.closureEdges,assemblyCursor=progress*rig.assemblyCount,
    faceCursor=Math.min(rig.hingeCount,assemblyCursor),closing=closureEdges.length>0&&assemblyCursor>=rig.hingeCount;
  const {part,order,center}=rig,positions=output?.length===part.faces.length*9?output:new Float32Array(part.faces.length*9),
    completed=Math.min(rig.hingeCount,Math.floor(faceCursor+1e-8));
  const maxRadius=Math.max(...part.vertices.map(vertex=>Math.hypot(...vertex.map((value,index)=>value-center[index])))),
    minY=Math.min(...part.vertices.map(vertex=>vertex[1])),stageOrigin=new Vector3(maxRadius+22,minY-center[1]-7,0),
    origin=new Vector3(),delta=new Quaternion(),turn=new Quaternion(),point=new Vector3();
  for(const node of order){
    const face=part.faces[node.face],target=face.map(index=>part.vertices[index].map((value,axis)=>value-center[axis]));let offset=node.face*9;
    if(node.parent<0||node.sequence<=faceCursor){
      for(const vertex of target)for(const value of vertex)positions[offset++]=value;
      continue;
    }
    if(node.sequence!==Math.min(order.length-1,Math.max(1,Math.floor(faceCursor)+1))){
      for(let i=0;i<9;i++)positions[offset++]=0;
      continue;
    }
    const [a,b,c]=face.map(index=>part.vertices[index]),ab=Math.hypot(...a.map((value,axis)=>b[axis]-value)),
      ac=Math.hypot(...a.map((value,axis)=>c[axis]-value)),bc=Math.hypot(...b.map((value,axis)=>c[axis]-value));
    if(ab<1e-8)throw new Error('纸样包含不能拼装的退化面片');
    const cx=(ac*ac+ab*ab-bc*bc)/(2*ab),height=Math.sqrt(Math.max(0,ac*ac-cx*cx));
    const flatLocal=[[0,0,0],[ab,0,0],[cx,0,height]],flat=flatLocal.map(vertex=>[
      vertex[0]+stageOrigin.x,vertex[1]+stageOrigin.y,vertex[2]+stageOrigin.z,
    ]),flatFrame=triangleFrame(flat),targetFrame=triangleFrame(target),
      targetOrigin=targetFrame.origin,rotation=delta.copy(targetFrame.rotation).multiply(flatFrame.rotation.clone().invert()),
      t=smooth(faceCursor-(node.sequence-1));
    turn.identity().slerp(rotation,t);origin.copy(flatFrame.origin).lerp(targetOrigin,t);
    for(const vertex of flat){
      point.set(...vertex).sub(flatFrame.origin).applyQuaternion(turn).add(origin);
      positions[offset++]=point.x;positions[offset++]=point.y;positions[offset++]=point.z;
    }
  }
  const closureCursor=closing?Math.max(0,Math.min(closureEdges.length,assemblyCursor-rig.hingeCount)):0,
    closureIndex=closing?Math.min(closureEdges.length-1,Math.max(0,Math.floor(closureCursor))):-1,
    closureEdge=closureIndex>=0?closureEdges[closureIndex]:null,
    focus=closureEdge?nodes[closureEdge.faces[0]]:order[Math.min(order.length-1,Math.max(1,Math.floor(faceCursor)+1))]||order[0],
    activeEdge=closureEdge||focus.edge,face=part.faces[focus.face],
    triangle=Array.from(positions.slice(focus.face*9,focus.face*9+9)),
    hinge=activeEdge?activeEdge.vertices.map(index=>{const local=face.indexOf(index);return triangle.slice(local*3,local*3+3);}):null;
  const tabProgress=closing?smooth(closureCursor-closureIndex):smooth(faceCursor-(focus.sequence-1));
  return {positions,progress,phase:closing?'close':'assemble',face:focus.face,faceId:`${rig.partIndex+1}.${focus.face+1}`,edgeId:activeEdge?.id||'',hinge,triangle,tabProgress,
    hingeCount:rig.hingeCount,assemblyCount:rig.assemblyCount,completedHinges:completed,faceCount:part.faces.length,sequence:focus.sequence||1,
    closureEdgeCount:closureEdges.length,completedClosureEdges:closing?Math.min(closureEdges.length,Math.floor(closureCursor+1e-8)):0};
}

export function groupFoldProgress(rigs,partIds,progress){
  const total=partIds.reduce((n,id)=>n+(rigs.get(id)?.assemblyCount||0),0),cursor=clamp(progress)*total;
  let offset=0,focus=partIds[0],focusOffset=0;const parts=new Map();
  for(const id of partIds){const count=rigs.get(id)?.assemblyCount||0,local=count?clamp((cursor-offset)/count):1;parts.set(id,local);if(cursor>=offset&&cursor<offset+count){focus=id;focusOffset=offset;}offset+=count;}
  if(progress>=1){focus=partIds.at(-1);focusOffset=total-(rigs.get(focus)?.assemblyCount||0);}
  return {parts,focus,total,cursor,focusOffset,completed:Math.min(total,Math.floor(cursor+1e-8))};
}

export function foldEdgeLengths(part,positions){
  return part.faces.map((face,index)=>face.map((v,e)=>({
    rest:distance(part.vertices[v],part.vertices[face[(e+1)%3]]),
    current:distance(Array.from(positions.slice(index*9+e*3,index*9+e*3+3)),Array.from(positions.slice(index*9+(e+1)%3*3,index*9+(e+1)%3*3+3))),
  })));
}
