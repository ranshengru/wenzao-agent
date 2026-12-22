import './style.css';
import './sculpture.css';
import './assembly.css';
import './paper-lamp.css';
import {createPaperLampStudio} from './botanical-lamp-studio.js';
import {DEFAULTS,PROTECTED,generateDesign,repairDesign,analyzeDesign,pathData,cuttingSVG} from './geometry.js';
import {createPreview} from './preview.js';
import {planSections} from './plan-content.js';
import {sameParameters,serializeProject,readProject,normalizeTrialRecord,normalizeSculptureTrialRecord} from './project.js';
import {studioTemplate} from './studio-template.js';
import {createSculptureStudio} from './sculpture-studio.js';
const icons={expand:'<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/>',spark:'<path d="m12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5Z"/>',download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',undo:'<path d="M4 9h10a6 6 0 0 1 0 12M4 9l5-5M4 9l5 5"/>',arrow:'<path d="M5 12h14m-6-6 6 6-6 6"/>',check:'<path d="m5 12 4 4L19 6"/>',shield:'<path d="m12 3 8 4v6c0 5-8 9-8 9s-8-4-8-9V7Z"/><path d="m8 12 3 3 5-5"/>',sun:'<circle cx="12" cy="12" r="4"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/>',upload:'<path d="M12 16V4m-5 5 5-5 5 5M4 17v4h16v-4"/>',cube:'<path d="m12 2 9 5v10l-9 5-9-5V7Zm0 10 9-5M12 12 3 7m9 5v10"/>',info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v1"/>'};
const icon=(name)=>`<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]||icons.spark}</svg>`;
const motifs={flower:{name:'月轮团花',en:'MOON BLOSSOM',caption:'一轮圆月，花影相连',mini:'✳'},cloud:{name:'流云回环',en:'CLOUD RHYTHM',caption:'层叠回环，留住轻盈',mini:'☁'},mountain:{name:'山月之间',en:'MOUNTAIN MOON',caption:'以山为形，以月为窗',mini:'◒'}};
const $=id=>document.getElementById(id);
const STORAGE_KEY='wenzao.studio.v2';
let params={...DEFAULTS},base=generateDesign(params),design=base,analysis=analyzeDesign(design);
let trialRecords=[],sculptureTrials=[],sculptureState=null,initialName='我的第一盏纸艺灯',storageAvailable=true,loadIssue='',toastTimer,saveTimer,sliderTimer;
let previewVisited=false,paperExported=false,focusedPreview=false;
try {
  const saved=localStorage.getItem(STORAGE_KEY);
  if(saved){const restored=readProject(saved);params=restored.params;base=restored.base;design=restored.design;trialRecords=restored.trialRecords;sculptureTrials=restored.sculptureTrials;sculptureState=restored.sculpture;initialName=restored.name;}
}catch(error){storageAvailable=false;loadIssue='本机草稿暂未载入，可继续设计并下载工程。';}
const patternArt=new Map(Object.keys(motifs).map(key=>[key,pathData(generateDesign({pattern:key}).retained)]));
const patternThumb=key=>`<svg viewBox="-5 -5 100 150" role="img" aria-label="${motifs[key].name}实际纸样"><path d="${patternArt.get(key)}" fill="currentColor" fill-rule="evenodd"/></svg>`;
$('app').innerHTML=studioTemplate({params,motifs,icon,patternThumb});
$('project-name').value=initialName;
const sculptureStudio=createSculptureStudio($('model-root'),{initial:sculptureState,trialRecords:sculptureTrials,onChange:state=>{sculptureState=state;saveDraft();},onTrialsChange:records=>{sculptureTrials=records;saveDraft();},onSave:()=>exportProject(),onImport:()=>$('project-file').click(),toast});
const paperLampStudio=createPaperLampStudio($('lamp-root'),{toast,onModeChange:updateLampNav});
const preview=createPreview($('preview-3d'));
if(!preview.available){$('toggle-light').disabled=true;$('focus-preview').disabled=true;document.querySelectorAll('[data-camera]').forEach(b=>b.disabled=true);}
const today=new Date();$('trial-date').value=`${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
$('trial-date').max=$('trial-date').value;

function toast(text){clearTimeout(toastTimer);$('toast').textContent=text;$('toast').classList.add('show');toastTimer=setTimeout(()=>$('toast').classList.remove('show'),4200);}
function saveStatus(text,kind='saved'){$('save-state').replaceChildren();const dot=document.createElement('i');$('save-state').append(dot,document.createTextNode(text));$('save-state').dataset.state=kind;}
function saveDraft(){
  clearTimeout(saveTimer);
  if(!storageAvailable){saveStatus('仅当前页面','unavailable');return;}
  saveStatus('保存中','saving');
  saveTimer=setTimeout(()=>{try{localStorage.setItem(STORAGE_KEY,serializeProject(design,$('project-name').value,trialRecords,sculptureState,sculptureTrials));saveStatus('本机已保存');}catch(error){storageAvailable=false;saveStatus('请下载工程','unavailable');toast('本机存储暂不可用，请下载工程保存设计与记录。');}},350);
}
function rulerMarkup(){
  let markup='<path d="M0 -5H90M-6 0V140" fill="none" stroke="#a4a798" stroke-width=".14"/>';
  for(let n=0;n<=90;n+=5)markup+=`<path d="M${n} -5v${n%10===0?'-1.5':'-.7'}" stroke="#8a9485" stroke-width=".14"/>${n%10===0?`<text x="${n}" y="-7.8" text-anchor="middle" fill="#7b8778" font-size="2.2">${n}</text>`:''}`;
  for(let n=0;n<=140;n+=10)markup+=`<path d="M-6 ${n}h-1.3" stroke="#8a9485" stroke-width=".14"/><text x="-8.5" y="${n+.7}" text-anchor="end" fill="#7b8778" font-size="2.2">${n}</text>`;
  return markup;
}
function paintProgress(){
  $('step-design').classList.add('current');
  $('step-check').classList.toggle('complete',analysis.geometryClear);
  $('step-check').classList.toggle('attention',analysis.warnings.length>0);
  $('step-check').title=analysis.warnings.length?`${analysis.warnings.length}项几何提示`:'已支持的几何检查项未见异常';
  $('step-preview').classList.toggle('complete',previewVisited);
  $('step-export').classList.toggle('complete',paperExported);
}
function updateGuide(){
  $('sheet-preview').innerHTML=cuttingSVG(design);
  $('sheet-preview').firstElementChild.setAttribute('aria-label','当前设计的 A4 双面板纸样');
  $('sheet-status').textContent=analysis.warnings.length?`${analysis.warnings.length} 项几何提示`:'几何已连通';
  $('trial-snapshot').textContent=`将记录：${motifs[params.pattern].name} · 桥宽 ${params.bridgeWidth.toFixed(1)} mm · ${design.repaired?'运行过辅助修补':'未运行辅助修补'}`;
}
function render(){
  analysis=analyzeDesign(design);
  $('design-canvas').innerHTML=`<title>${motifs[params.pattern].name}，${analysis.islands.length}处悬空纸块，${design.bridges.length}处新增连接</title><defs><filter id="paper-shadow" x="-30%" y="-20%" width="170%" height="160%"><feDropShadow dx=".5" dy="1.8" stdDeviation="1.3" flood-color="#635439" flood-opacity=".21"/></filter></defs>${rulerMarkup()}<path d="${pathData(design.retained)}" fill="#faf2de" fill-rule="evenodd" stroke="#c8bfa7" stroke-width=".16" filter="url(#paper-shadow)"/><path d="M7 0V140M83 0V140M0 7H90M0 133H90" fill="none" stroke="#bab5a1" stroke-dasharray="1.3 1.8" stroke-width=".12"/>${analysis.islands.map(p=>`<path d="${pathData([p])}" fill="#cb8067" fill-opacity=".65" fill-rule="evenodd" stroke="#ae634c" stroke-width=".24"/>`).join('')}${design.bridges.map(b=>`<path d="${pathData(b.added)}" fill="#b17c45" stroke="#8c6239" stroke-width=".13"/>`).join('')}${params.protect?`<path d="${pathData(PROTECTED)}" fill="#b7819326" stroke="#966b7f" stroke-width=".3" stroke-dasharray="1.5 1.2"/><text x="45" y="39" font-size="2.3" fill="#8c6074" text-anchor="middle">中心保护区</text>`:''}`;
  $('canvas-state').textContent=design.repaired?`${analysis.islands.length?'修补尝试':'修补后'} · ${design.bridges.length} 处连接`:`原稿 · ${analysis.islands.length} 处悬空纸块`;
  $('canvas-index').textContent=`${String(Object.keys(motifs).indexOf(params.pattern)+1).padStart(2,'0')} / ${motifs[params.pattern].en}`;
  $('restore').disabled=!design.repaired;
  $('repair').disabled=design.repaired&&analysis.islands.length===0;
  $('repair').innerHTML=design.repaired&&analysis.islands.length===0?`${icon('check')}已完成连通修补`:`${icon('spark')}检查并辅助修补`;
  $('risk-status').textContent=analysis.warnings.length?`${analysis.warnings.length} 项需要留意`:'几何检查通过';
  $('risk-status').className=`status-badge ${analysis.warnings.length?'attention':'clear'}`;
  $('risk-icon').innerHTML=icon(analysis.warnings.length?'info':'check');
  $('risk-list').replaceChildren();
  if(!analysis.warnings.length){
    const item=document.createElement('div');item.className='risk-row success';
    const h=document.createElement('strong');h.textContent='纸面已连接到外框';
    const p=document.createElement('p');p.textContent=`新增 ${design.bridges.length} 处连接，改变面积 ${analysis.addedArea.toFixed(1)} mm²。接下来可以导出纸样试装。`;
    item.append(h,p);$('risk-list').append(item);
  }
  for(const warning of analysis.warnings){const item=document.createElement('div');item.className=`risk-row ${warning.type}`;const h=document.createElement('strong');h.textContent=warning.title;const p=document.createElement('p');p.textContent=warning.detail;item.append(h,p);$('risk-list').append(item);}
  $('stat-islands').textContent=analysis.islands.length;$('stat-bridges').textContent=design.bridges.length;$('stat-ratio').innerHTML=`${Math.round(analysis.ratio*100)}<small>%</small>`;
  $('profile-note').textContent=`修补桥宽起始参考 ≥ ${analysis.profile.minimum.toFixed(1)} mm，仍需纸样标定。`;
  for(const [key,value] of Object.entries(params)){if($(key)&&key!=='pattern'){if(key==='protect')$(key).checked=value;else $(key).value=key==='scale'?Math.round(value*100):value;}}
  $('scale-value').textContent=`${Math.round(params.scale*100)}%`;$('detail-value').textContent=params.detail;$('rotation-value').textContent=`${params.rotation}°`;$('bridgeWidth-value').textContent=`${params.bridgeWidth.toFixed(1)} mm`;
  document.querySelectorAll('[data-pattern]').forEach(b=>{b.classList.toggle('selected',b.dataset.pattern===params.pattern);b.setAttribute('aria-pressed',String(b.dataset.pattern===params.pattern));});
  preview.update(design,analysis);paintProgress();updateGuide();saveDraft();
}
function rebuild(){try{base=generateDesign(params);design=base;paperExported=false;render();}catch(error){toast(error.message);}}
function ensureCurrent(){clearTimeout(sliderTimer);if(!sameParameters(params,design.params))rebuild();}
for(const key of ['scale','detail','rotation','bridgeWidth'])$(key).addEventListener('input',()=>{params[key]=Number($(key).value)/(key==='scale'?100:1);$(key+'-value').textContent=key==='scale'?`${Math.round(params.scale*100)}%`:key==='rotation'?`${params.rotation}°`:key==='bridgeWidth'?`${params.bridgeWidth.toFixed(1)} mm`:params.detail;clearTimeout(sliderTimer);sliderTimer=setTimeout(rebuild,70);});
for(const key of ['material','protect'])$(key).addEventListener('change',()=>{params[key]=key==='protect'?$(key).checked:$(key).value;rebuild();});
document.querySelectorAll('[data-pattern]').forEach(b=>b.addEventListener('click',()=>{params.pattern=b.dataset.pattern;rebuild();}));
$('repair').addEventListener('click',()=>{clearTimeout(sliderTimer);base=generateDesign(params);design=repairDesign(base);paperExported=false;render();toast(analysis.islands.length?'仍有未连接纸块，请根据提示调整纹样或保护区。':`已添加 ${design.bridges.length} 处连接，接下来可预览和试装。`);});
$('restore').addEventListener('click',()=>{design=base;paperExported=false;render();toast('已恢复修补前的原稿。');});
$('reset-all').addEventListener('click',()=>{clearTimeout(sliderTimer);params={...DEFAULTS};rebuild();toast('已恢复初始参数，试制记录仍保留各自的参数快照。');});
$('project-name').addEventListener('input',saveDraft);
$('start-design').addEventListener('click',()=>$('workspace').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'}));
function viewedPreview(){previewVisited=true;paintProgress();}
$('preview-3d').addEventListener('pointerdown',viewedPreview,{passive:true});
$('toggle-light').addEventListener('click',()=>{const lit=preview.light();$('toggle-light').setAttribute('aria-pressed',String(lit));$('toggle-light').innerHTML=`${icon('sun')}${lit?'日光查看':'点亮预览'}`;$('preview-panel').classList.toggle('is-lit',lit);viewedPreview();});
$('focus-preview').addEventListener('click',()=>{focusedPreview=!focusedPreview;$('studio-grid').classList.toggle('preview-focus',focusedPreview);$('focus-preview').setAttribute('aria-pressed',String(focusedPreview));$('focus-preview').setAttribute('aria-label',focusedPreview?'缩小立体预览':'放大立体预览');viewedPreview();if(innerWidth<800)$('preview-panel').scrollIntoView({behavior:'smooth',block:'start'});});
document.querySelectorAll('[data-camera]').forEach(b=>b.addEventListener('click',()=>{preview.view(b.dataset.camera);document.querySelectorAll('[data-camera]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));viewedPreview();}));
function download(name,type,data){const url=URL.createObjectURL(new Blob([data],{type}));const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
const safeName=()=>($('project-name').value.trim()||'纹造纸艺').replace(/[<>:"/\\|?*\u0000-\u001f]/g,'-');
function exportPaper(){ensureCurrent();download(`${safeName()}-A4裁切图.svg`,'image/svg+xml;charset=utf-8',cuttingSVG(design));paperExported=true;paintProgress();toast(analysis.warnings.length?'纸样已生成；仍有几何提示，制作前请复核。':'纸样已生成，按100%打印两份，先量100mm校准线。');}
function exportProject(){if(!$('view-lamp').hidden){paperLampStudio.exportProject();return;}ensureCurrent();sculptureState=sculptureStudio.getState();download(`${safeName()}.json`,'application/json;charset=utf-8',serializeProject(design,$('project-name').value,trialRecords,sculptureState,sculptureTrials));toast(`工程已生成，包含 ${trialRecords.length} 条纹样记录和 ${sculptureTrials.length} 条造型试制记录。`);}
$('export-svg').addEventListener('click',exportPaper);$('guide-export-svg').addEventListener('click',exportPaper);
$('export-json').addEventListener('click',exportProject);$('save-project').addEventListener('click',exportProject);
$('import-json').addEventListener('click',()=>$('project-file').click());
$('project-file').addEventListener('change',async event=>{const file=event.target.files[0];if(!file)return;try{if(file.size>2_000_000)throw new Error('工程文件请小于2MB');const project=readProject(await file.text());clearTimeout(sliderTimer);params=project.params;base=project.base;design=project.design;trialRecords=project.trialRecords;sculptureTrials=project.sculptureTrials;$('project-name').value=project.name;sculptureStudio.setState(project.sculpture);sculptureStudio.setTrials(sculptureTrials);paperExported=false;render();renderTrialRecords();toast('造型、试制记录已按工程文件载入。');}catch(error){toast(`导入未完成：${error.message}`);}finally{event.target.value='';}});

function updateLampNav(mode=false){const attribute=mode==='library'?'data-lamp-library':mode?'data-lamp-guide':'data-lamp-design';document.querySelectorAll('.nav-button').forEach(el=>{const selected=!$('view-lamp').hidden&&el.hasAttribute(attribute);el.classList.toggle('active',selected);el.setAttribute('aria-current',selected?'page':'false');});}
function showView(route){
  const legacyGuide=route==='guide';if(['models','studio','gallery','guide'].includes(route))route='lamp';
  const researchViews={'pattern-study':'studio','pattern-gallery':'gallery','pattern-guide':'guide'};let view=researchViews[route]||route;
  if(!['lamp','experiments','studio','gallery','guide','plan'].includes(view)){route='lamp';view='lamp';}
  document.querySelectorAll('.view').forEach(el=>el.hidden=el.id!==`view-${view}`);updateLampNav();sculptureStudio.setActive(view==='experiments');paperLampStudio.setActive(view==='lamp');history.replaceState(null,'',`#${route}`);window.scrollTo({top:0,behavior:'auto'});
  if(view==='guide')updateGuide();if(view==='lamp')paperLampStudio.openDesign();if(legacyGuide)paperLampStudio.openAssembly();
}
document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>{showView(b.dataset.view);if(b.hasAttribute('data-lamp-guide'))paperLampStudio.openAssembly();else if(b.hasAttribute('data-lamp-library'))paperLampStudio.openLibrary();else if(b.hasAttribute('data-lamp-design'))paperLampStudio.openDesign();}));
for(const [key,motif] of Object.entries(motifs)){const card=document.createElement('button');card.className='gallery-card';card.innerHTML=`<div class="gallery-art">${patternThumb(key)}<span>${motif.en}</span><b>0${Object.keys(motifs).indexOf(key)+1}</b></div><div class="gallery-card-copy"><div><h2>${motif.name}</h2><span class="gallery-arrow">↗</span></div><p>${motif.caption}</p><span>用这枚纹样开始创作 ${icon('arrow')}</span></div>`;card.addEventListener('click',()=>{params={...DEFAULTS,pattern:key};rebuild();showView('pattern-study');requestAnimationFrame(()=>$('workspace').scrollIntoView({behavior:'smooth',block:'start'}));});$('gallery-grid').append(card);}
for(const section of planSections){const link=document.createElement('a');link.href=`#plan-${section.id}`;link.textContent=section.title;$('plan-toc').append(link);const article=document.createElement('article');article.className='plan-section';article.id=`plan-${section.id}`;const kicker=document.createElement('p');kicker.className='eyebrow';kicker.textContent=section.kicker;const h=document.createElement('h2');h.textContent=section.title;article.append(kicker,h);for(const text of section.body){const p=document.createElement('p');p.textContent=text;article.append(p);}if(section.bullets){const list=document.createElement('ul');for(const text of section.bullets){const item=document.createElement('li');item.textContent=text;list.append(item);}article.append(list);}$('plan-sections').append(article);}
function routeHash(){const hash=location.hash.slice(1);if(hash.startsWith('fold/')){if(hash==='fold/a4-star-lantern'||hash==='fold/paper-lamp'){showView('lamp');paperLampStudio.openAssembly();}else{showView('experiments');sculptureStudio.openLesson(hash.slice(5));}return;}if(hash==='model-collection'){showView('experiments');history.replaceState(null,'','#model-collection');document.getElementById(hash)?.scrollIntoView();return;}showView(hash.startsWith('plan-')?'plan':hash);if(hash.startsWith('plan-')){history.replaceState(null,'',`#${hash}`);document.getElementById(hash)?.scrollIntoView();}}
window.addEventListener('hashchange',routeHash);

const resultLabels={'not-started':'尚未进行',intact:'裁切完整',broken:'断裂或脱落',difficult:'裁切困难',stable:'稳定装配',loose:'装配较松',failed:'未完成装配'};
function renderTrialRecords(){
  $('trial-count').textContent=String(trialRecords.length).padStart(2,'0');$('trial-list').replaceChildren();$('export-trials').disabled=trialRecords.length===0;
  if(!trialRecords.length){const empty=document.createElement('div');empty.className='trial-empty';empty.innerHTML=`${icon('info')}<h3>还没有真实试制记录。</h3><p>不急着写下“成功”。先打印一份，观察它，再留下你的第一条记录。</p>`;$('trial-list').append(empty);return;}
  for(const record of [...trialRecords].reverse()){
    const item=document.createElement('article');item.className='trial-record';
    const meta=document.createElement('div');meta.className='trial-record-meta';const time=document.createElement('time');time.dateTime=record.date;time.textContent=record.date;const pattern=document.createElement('span');pattern.textContent=motifs[record.params.pattern].name;meta.append(time,pattern);
    const title=document.createElement('h3');title.textContent=record.paper;
    const conditions=document.createElement('p');conditions.className='trial-conditions';conditions.textContent=`打印 ${record.printScale}% · 桥宽 ${record.params.bridgeWidth.toFixed(1)} mm · ${record.repaired?'运行过辅助修补':'未运行辅助修补'} · 用户填写，未经平台核验`;
    const outcomes=document.createElement('div');outcomes.className='trial-outcomes';for(const key of ['cutResult','assemblyResult']){const tag=document.createElement('span');tag.textContent=resultLabels[record[key]];tag.dataset.result=record[key];outcomes.append(tag);}
    item.append(meta,title,conditions,outcomes);if(record.notes){const notes=document.createElement('p');notes.className='trial-record-notes';notes.textContent=record.notes;item.append(notes);}$('trial-list').append(item);
  }
}
$('trial-form').addEventListener('submit',event=>{event.preventDefault();try{ensureCurrent();if(trialRecords.length>=40)throw new Error('每个工程最多保留40条试制记录，请先导出工程归档。');const record=normalizeTrialRecord({date:$('trial-date').value,paper:$('trial-paper').value,printScale:Number($('trial-scale').value),cutResult:$('trial-cut').value,assemblyResult:$('trial-assembly').value,notes:$('trial-notes').value,params:{...design.params},repaired:design.repaired});trialRecords.push(record);renderTrialRecords();saveDraft();$('trial-notes').value='';toast('已保存本次记录及记录时的参数快照。');}catch(error){toast(error.message);}});
const csvCell=value=>{let text=String(value??'');if(/^[=+@-]/.test(text))text="'"+text;return '"'+text.replace(/"/g,'""')+'"';};
$('export-trials').addEventListener('click',()=>{if(!trialRecords.length){toast('还没有可导出的试制记录。');return;}const rows=[['日期','纹样','纸张与克重','打印比例%','桥宽mm','纹样尺度','细节','旋转角度','运行过辅助修补（不代表成功）','裁切结果','装配结果','备注','记录来源'],...trialRecords.map(r=>[r.date,motifs[r.params.pattern].name,r.paper,r.printScale,r.params.bridgeWidth,r.params.scale,r.params.detail,r.params.rotation,r.repaired?'是':'否',resultLabels[r.cutResult],resultLabels[r.assemblyResult],r.notes,'用户填写，未经平台核验'])];download(`${safeName()}-试制记录.csv`,'text/csv;charset=utf-8','\ufeff'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n'));toast('试制条件、结果与参数快照已生成 CSV。');});
document.querySelectorAll('.preflight-check').forEach(box=>box.addEventListener('change',()=>{$('preflight-status').textContent=`已勾选 ${document.querySelectorAll('.preflight-check:checked').length} / 4 项制作前检查`;}));
render();renderTrialRecords();routeHash();if(loadIssue)toast(loadIssue);
window.addEventListener('pagehide',()=>{clearTimeout(sliderTimer);clearTimeout(saveTimer);if(storageAvailable)try{ensureCurrent();sculptureState=sculptureStudio.getState();clearTimeout(saveTimer);localStorage.setItem(STORAGE_KEY,serializeProject(design,$('project-name').value,trialRecords,sculptureState,sculptureTrials));}catch{}});
