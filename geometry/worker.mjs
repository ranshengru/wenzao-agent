import readline from 'node:readline';
import {createHash} from 'node:crypto';
import clipping from 'polygon-clipping';
import {generateDesign,repairDesign,analyzeDesign,panelSVG,cuttingSVG,pathData,area,PROTECTED} from './core.js';
import {evaluateHexagon,audit2DCutoutDFM} from './hexagon_lamp.js';
import {evaluateVectorDesign} from './vector_dsl.js';

export {evaluateHexagon,audit2DCutoutDFM,evaluateVectorDesign};

export function evaluate(payload) {
  const base=generateDesign(payload.params);
  const design=payload.repair?repairDesign(base):base;
  const report=analyzeDesign(design);
  const unchanged=!payload.anchor || area(clipping.intersection(clipping.xor(design.retained,payload.anchor),PROTECTED))<1e-7;
  const protectedOK=!design.params.protect || unchanged;
  const warnings=report.warnings.map(w=>({...w}));
  if(!protectedOK)warnings.push({code:'protected_changed',type:'danger',title:'中心区域与初始版本不一致',detail:'本次参数变化改变了锁定的中心纸面或留白，候选没有被采用。'});
  let svg=panelSVG(design);
  const overlay=report.islands.map(p=>`<path d="${pathData([p])}" fill="#c56f56" fill-opacity=".75" fill-rule="evenodd"/>`).join('')+
    design.bridges.map(b=>`<path d="${pathData(b.added)}" fill="#659179" fill-opacity=".9"/>`).join('')+
    (design.params.protect?`<path d="${pathData(PROTECTED)}" fill="none" stroke="#97677b" stroke-width=".4" stroke-dasharray="2 1"/>`:'');
  svg=svg.replace('</svg>',overlay+'</svg>');
  return {params:design.params,geometry:design.retained,preview_svg:svg,cutting_svg:cuttingSVG(design),repaired:Boolean(payload.repair),
    geometry_sha256:createHash('sha256').update(JSON.stringify(design.retained)).digest('hex'),
    analysis:{island_count:report.islands.length,warning_count:warnings.length,warnings,bridge_count:design.bridges.length,
      protected_unchanged:unchanged,geometry_clear:report.geometryClear&&protectedOK,added_area_mm2:report.addedArea,cut_ratio:report.ratio}};
}

if(process.argv[1] && import.meta.url===new URL(`file://${process.argv[1]}`).href){
  const input=readline.createInterface({input:process.stdin,crlfDelay:Infinity});
  for await(const line of input){
    try{
      if(Buffer.byteLength(line)>2_000_000)throw new Error('工具输入过大');
      const request=JSON.parse(line);
      if(request.op==='evaluate'){
        process.stdout.write(JSON.stringify({ok:true,result:evaluate(request.payload)})+'\n');
      }else if(request.op==='evaluate_hexagon'){
        process.stdout.write(JSON.stringify({ok:true,result:evaluateHexagon(request.payload)})+'\n');
      }else if(request.op==='audit_polygons'){
        process.stdout.write(JSON.stringify({ok:true,result:audit2DCutoutDFM(request.payload)})+'\n');
      }else if(request.op==='evaluate_vector'){
        process.stdout.write(JSON.stringify({ok:true,result:evaluateVectorDesign(request.payload)})+'\n');
      }else{
        throw new Error('未知几何工具');
      }
    }catch(error){process.stdout.write(JSON.stringify({ok:false,error:String(error.message).slice(0,180)})+'\n');}
  }
}
