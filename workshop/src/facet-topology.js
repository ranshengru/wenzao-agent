const sub=(a,b)=>a.map((value,index)=>value-b[index]);
const cross=(a,b)=>[
  a[1]*b[2]-a[2]*b[1],
  a[2]*b[0]-a[0]*b[2],
  a[0]*b[1]-a[1]*b[0],
];
const length=vector=>Math.hypot(...vector);

/** Shared face/edge IDs and the breadth-first assembly tree used by print and 3D lessons. */
export function buildFacetTopology(part,partIndex=0){
  if(!part?.faces?.length||!part?.vertices?.length)throw new Error('组件没有可演示的面片');
  const edges=new Map(),neighbors=part.faces.map(()=>[]),areas=[];
  for(const [faceIndex,face] of part.faces.entries()){
    if(!Array.isArray(face)||face.length!==3||face.some(index=>!Number.isInteger(index)||!part.vertices[index]))throw new Error(`组件包含无效面片 ${faceIndex+1}`);
    const [a,b,c]=face.map(index=>part.vertices[index]);
    const normal=cross(sub(b,a),sub(c,a)),area=length(normal);
    if(!Number.isFinite(area)||area<1e-8)throw new Error('组件包含退化面片');
    areas.push(area);
    for(let i=0;i<3;i++){
      const vertices=[face[i],face[(i+1)%3]],key=[...vertices].sort((x,y)=>x-y).join(':');
      if(!edges.has(key))edges.set(key,{id:`${partIndex+1}-${edges.size+1}`,key,vertices,faces:[],tree:false});
      edges.get(key).faces.push(faceIndex);
    }
  }
  for(const edge of edges.values()){
    if(edge.faces.length>2)throw new Error('有共享边连接了超过两片纸面');
    if(edge.faces.length===2){
      const [a,b]=edge.faces;
      neighbors[a].push({face:b,edge});
      neighbors[b].push({face:a,edge});
    }
  }
  const root=areas.indexOf(Math.max(...areas)),rootNode={face:root,parent:-1,rank:-1,sequence:0,depth:0,edge:null};
  const visited=new Set([root]),order=[rootNode],nodes=part.faces.map(()=>null);
  nodes[root]=rootNode;
  let cursor=0;
  while(cursor<order.length){
    const parent=order[cursor++];
    for(const adjacent of neighbors[parent.face]){
      if(visited.has(adjacent.face))continue;
      visited.add(adjacent.face);adjacent.edge.tree=true;adjacent.edge.parentFace=parent.face;adjacent.edge.childFace=adjacent.face;
      const node={face:adjacent.face,parent:parent.face,rank:order.length-1,sequence:order.length,depth:parent.depth+1,edge:adjacent.edge};
      order.push(node);nodes[node.face]=node;
    }
  }
  if(order.length!==part.faces.length)throw new Error('组件包含互不相连的面片，请拆分为单独组件');
  const sharedEdges=[...edges.values()].filter(edge=>edge.faces.length===2);
  const closureEdges=sharedEdges.filter(edge=>!edge.tree);
  return {part,partIndex,edges,sharedEdges,closureEdges,boundaryEdges:[...edges.values()].filter(edge=>edge.faces.length===1),neighbors,areas,root,order,nodes};
}
