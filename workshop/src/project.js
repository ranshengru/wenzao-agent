import {DEFAULTS,PANEL,normalizeParams,generateDesign,repairDesign,analyzeDesign} from './geometry.js';
import {normalizeSculpture} from './sculptures.js';

export const sameParameters=(a,b)=>Object.keys(DEFAULTS).every(key=>a[key]===b[key]);

const CUT_RESULTS=new Set(['not-started','intact','broken','difficult']);
const ASSEMBLY_RESULTS=new Set(['not-started','stable','loose','failed']);
const MAX_TRIAL_RECORDS=40;
const MAX_SCULPTURE_TRIAL_RECORDS=40;
let trialIdCounter=0;
let sculptureTrialIdCounter=0;

function makeTrialId(){
  trialIdCounter+=1;
  return `trial-${Date.now().toString(36)}-${trialIdCounter.toString(36)}-${Math.random().toString(36).slice(2,8)}`;
}

function makeSculptureTrialId(){
  sculptureTrialIdCounter+=1;
  return `sculpture-trial-${Date.now().toString(36)}-${sculptureTrialIdCounter.toString(36)}-${Math.random().toString(36).slice(2,8)}`;
}

function validDate(value){
  if(typeof value!=='string')return false;
  const match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if(!match)return false;
  const year=Number(match[1]),month=Number(match[2]),day=Number(match[3]);
  if(year<1||month<1||month>12)return false;
  const leap=year%4===0&&(year%100!==0||year%400===0);
  const days=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31];
  return day>=1&&day<=days[month-1];
}

function characterCount(value){return Array.from(value).length;}

export function normalizeTrialRecord(input){
  if(!input||typeof input!=='object'||Array.isArray(input))throw new Error('试制记录格式无效');
  const id=input.id===undefined?makeTrialId():input.id;
  if(typeof id!=='string'||!id.trim()||characterCount(id)>100)throw new Error('试制记录 ID 无效');
  if(!validDate(input.date))throw new Error('日期必须是有效的 YYYY-MM-DD 日期');
  const today=new Date();
  const latestDate=`${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
  if(input.date>latestDate)throw new Error('试制日期不能晚于今天');
  if(typeof input.paper!=='string'||!input.paper.trim()||characterCount(input.paper.trim())>80)throw new Error('纸材名称不能为空且不能超过80字');
  if(typeof input.printScale!=='number'||!Number.isFinite(input.printScale)||input.printScale<10||input.printScale>300)throw new Error('打印比例必须是10到300之间的有限数');
  if(!CUT_RESULTS.has(input.cutResult))throw new Error('裁切结果无效');
  if(!ASSEMBLY_RESULTS.has(input.assemblyResult))throw new Error('装配结果无效');
  if(input.cutResult==='not-started'&&input.assemblyResult==='not-started')throw new Error('至少填写一项实际试制结果');
  const notes=input.notes===undefined?'':input.notes;
  if(typeof notes!=='string'||characterCount(notes)>500)throw new Error('备注不能超过500字');
  if(!input.params||typeof input.params!=='object'||Array.isArray(input.params))throw new Error('记录参数无效');
  if(typeof input.repaired!=='boolean')throw new Error('修补状态必须为布尔值');
  return {
    id:id.trim(),
    date:input.date,
    paper:input.paper.trim(),
    printScale:input.printScale,
    cutResult:input.cutResult,
    assemblyResult:input.assemblyResult,
    notes,
    params:normalizeParams(input.params),
    repaired:input.repaired,
  };
}

export function normalizeTrialRecords(input){
  if(!Array.isArray(input))throw new Error('试制记录必须是数组');
  if(input.length>MAX_TRIAL_RECORDS)throw new Error(`试制记录最多保存${MAX_TRIAL_RECORDS}条`);
  return input.map(normalizeTrialRecord);
}

const SCULPTURE_CUT_RESULTS=new Set(['not-started','intact','broken','difficult']);
const SCULPTURE_ASSEMBLY_RESULTS=new Set(['not-started','stable','loose','failed']);
const inRangeInteger=(value,min,max)=>Number.isInteger(value)&&value>=min&&value<=max;

export function normalizeSculptureTrialRecord(input){
  if(!input||typeof input!=='object'||Array.isArray(input))throw new Error('造型试制记录格式无效');
  const id=input.id===undefined?makeSculptureTrialId():input.id;
  if(typeof id!=='string'||!id.trim()||characterCount(id)>120)throw new Error('造型试制记录 ID 无效');
  if(!validDate(input.date))throw new Error('试作日期必须是有效的 YYYY-MM-DD 日期');
  const today=new Date(),latestDate=`${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
  if(input.date>latestDate)throw new Error('试作日期不能晚于今天');
  if(typeof input.paper!=='string'||!input.paper.trim()||characterCount(input.paper.trim())>80)throw new Error('纸材不能为空且不能超过80字');
  if(typeof input.printScale!=='number'||!Number.isFinite(input.printScale)||input.printScale<10||input.printScale>300)throw new Error('打印比例必须是10到300之间的有限数');
  if(typeof input.calibrationLengthMm!=='number'||!Number.isFinite(input.calibrationLengthMm)||input.calibrationLengthMm<50||input.calibrationLengthMm>150)throw new Error('校准线实测值必须在50到150 mm之间');
  if(!SCULPTURE_CUT_RESULTS.has(input.cutResult))throw new Error('裁切结果无效');
  if(!SCULPTURE_ASSEMBLY_RESULTS.has(input.assemblyResult))throw new Error('装配结果无效');
  const params=normalizeSculpture(input.params);
  const scope=input.scope??'完整造型';
  if(typeof scope!=='string'||!scope.trim()||characterCount(scope)>80)throw new Error('试作范围无效');
  const componentIndex=input.componentIndex??null;
  if(componentIndex!==null&&!inRangeInteger(componentIndex,0,200))throw new Error('组件编号无效');
  const pageCount=input.pageCount,facetCount=input.facetCount,shortEdgeFacets=input.shortEdgeFacets;
  if(!inRangeInteger(pageCount,1,250))throw new Error('A4 页数必须是1到250之间的整数');
  if(!inRangeInteger(facetCount,1,10000))throw new Error('面片数量必须是1到10000之间的整数');
  if(!inRangeInteger(shortEdgeFacets,0,facetCount))throw new Error('短边筛查数量无效');
  const damagedFacets=input.damagedFacets??0;
  if(!inRangeInteger(damagedFacets,0,facetCount))throw new Error('损坏面片数无效');
  const cutFacets=input.cutFacets??0;
  if(!inRangeInteger(cutFacets,0,facetCount))throw new Error('完整裁出面片数无效');
  if(cutFacets+damagedFacets>facetCount)throw new Error('完整裁出与损坏面片数不能超过本次试作的总面片数');
  const optionalCount=(field,label)=>{
    const value=input[field];
    if(value===undefined||value===null)return null;
    if(!inRangeInteger(value,0,10000))throw new Error(`${label}必须是0到10000之间的整数`);
    return value;
  };
  const treeEdgeCount=optionalCount('treeEdgeCount','树边总数');
  const treeEdgesCompleted=optionalCount('treeEdgesCompleted','完成的树边数');
  const closureEdgeCount=optionalCount('closureEdgeCount','闭合边总数');
  const closureEdgesCompleted=optionalCount('closureEdgesCompleted','完成的闭合边数');
  if((treeEdgeCount===null)!==(treeEdgesCompleted===null)||(closureEdgeCount===null)!==(closureEdgesCompleted===null))throw new Error('树边和闭合边记录必须分别同时填写总数与完成数');
  if(treeEdgesCompleted!==null&&treeEdgesCompleted>treeEdgeCount)throw new Error('完成的树边数不能超过本次纸样树边总数');
  if(closureEdgesCompleted!==null&&closureEdgesCompleted>closureEdgeCount)throw new Error('完成的闭合边数不能超过本次纸样闭合边总数');
  const reworkCount=optionalCount('reworkCount','返工次数');
  const labelMisreads=optionalCount('labelMisreads','编号误读次数');
  const misalignments=optionalCount('misalignments','错配次数');
  const helpRequests=optionalCount('helpRequests','求助次数');
  const participantCode=input.participantCode??'';
  if(typeof participantCode!=='string'||participantCode.length>16||!/^[-A-Za-z0-9_]*$/.test(participantCode))throw new Error('试作者代号仅使用16位以内的字母、数字、短横线或下划线');
  const observationMode=input.observationMode??'not-assessed';
  if(!['not-assessed','static','3d','both'].includes(observationMode))throw new Error('使用说明方式无效');
  const independentCompletion=input.independentCompletion??'not-assessed';
  if(!['not-assessed','yes','no'].includes(independentCompletion))throw new Error('独立完成情况无效');
  const paperCraftExperience=input.paperCraftExperience??'not-assessed';
  if(!['not-assessed','none','some','frequent'].includes(paperCraftExperience))throw new Error('纸艺或模型经验记录无效');
  const durationMinutes=input.durationMinutes==null||input.durationMinutes===''?null:input.durationMinutes;
  if(durationMinutes!==null&&(!Number.isFinite(durationMinutes)||durationMinutes<0||durationMinutes>1440))throw new Error('用时必须在0到1440分钟之间');
  const notes=input.notes??'';
  if(typeof notes!=='string'||characterCount(notes)>500)throw new Error('试作备注不能超过500字');
  return {id:id.trim(),date:input.date,paper:input.paper.trim(),printScale:input.printScale,calibrationLengthMm:input.calibrationLengthMm,cutResult:input.cutResult,assemblyResult:input.assemblyResult,cutFacets,damagedFacets,treeEdgeCount,treeEdgesCompleted,closureEdgeCount,closureEdgesCompleted,reworkCount,participantCode:participantCode.trim(),observationMode,independentCompletion,paperCraftExperience,labelMisreads,misalignments,helpRequests,durationMinutes,notes,scope:scope.trim(),componentIndex,pageCount,facetCount,shortEdgeFacets,params};
}

export function normalizeSculptureTrialRecords(input){
  if(!Array.isArray(input))throw new Error('造型试制记录必须是数组');
  if(input.length>MAX_SCULPTURE_TRIAL_RECORDS)throw new Error(`造型试制记录最多保存${MAX_SCULPTURE_TRIAL_RECORDS}条`);
  return input.map(normalizeSculptureTrialRecord);
}

export function serializeProject(design,name,trialRecords=[],sculpture=null,sculptureTrials=[]){
  const records=normalizeTrialRecords(trialRecords);
  const sculptureRecords=normalizeSculptureTrialRecords(sculptureTrials);
  const report=analyzeDesign(design);
  return JSON.stringify({format:'wenzao-project',version:1,name,createdAt:new Date().toISOString(),params:{...design.params},repaired:design.repaired,panel:PANEL,geometry:design.retained,sculpture:sculpture?normalizeSculpture(sculpture):null,report:{islands:report.islands.length,bridges:design.bridges.length,warnings:report.warnings.map(w=>w.title)},trialRecords:records,sculptureTrials:sculptureRecords,notice:'参数化创作；造型面片是待试装草案，组件间定位尚需人工校对；工艺阈值未标定；试制记录由用户填写，未经平台核验。造型试制数据为使用者实测并填写，未经平台核验。repaired 表示运行过辅助修补，不代表修补成功。'},null,2);
}

export function readProject(text){
  const project=JSON.parse(text);
  if(project?.format!=='wenzao-project'||project.version!==1)throw new Error('不是支持的纹造工程');
  const params=normalizeParams(project.params);
  const base=generateDesign(params);
  const trialRecords=Object.hasOwn(project,'trialRecords')?normalizeTrialRecords(project.trialRecords):[];
  const sculptureTrials=Object.hasOwn(project,'sculptureTrials')?normalizeSculptureTrialRecords(project.sculptureTrials):[];
  const sculpture=project.sculpture==null?null:normalizeSculpture(project.sculpture);
  return {params,base,design:project.repaired===true?repairDesign(base):base,name:typeof project.name==='string'?project.name.slice(0,40):'导入的工程',trialRecords,sculpture,sculptureTrials};
}
