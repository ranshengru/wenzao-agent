import {LAMP_FORMS,LAMP_PATTERNS,LAMP_COLORS,LAMP_BODIES,LAMP_BODY_DEFAULT,LAMP_DEFAULTS,normalizeLamp,createLampDesign,createAgentVectorDesign,lampSheetSVG,lampLinerSheetSVG,lampGuideSheetSVG,lampPrintDocument,botanicalThumbnail,lampBodyThumbnail} from './botanical-lamp.js';
import {createPaperLampPreview} from './botanical-lamp-preview.js';
import {mountAiPanel} from './ai-panel.js';

const steps=[
  {title:'准备材料',short:'准备',mode:'beauty',summary:'先看清材料和打印范围。',description:'准备普通 A4 纸、尺子、裁切工具、胶和另备的透光纸。先量打印页上的 100 mm 校准线；第一次可先打印两页无镂空试折版。成品 LED 是独立电池灯，不用明火或高温光源。'},
  {title:'裁切外壳',short:'裁切',mode:'flat',summary:'选 A 或 B，按图例裁切并保留胶舌。',description:'先确认 100 mm 校准线。实线裁外轮廓，浅色图案区域去除；灰色胶舌保留，橙色虚线只压折、不剪断。试折版不含镂空，可先检查尺寸与接缝。'},
  {title:'预折外壳',short:'预折',mode:'fold',summary:'选一片外壳，依次轻压 F1、F2。',description:'印刷面朝外，用尺沿 F1、F2 轻压折线，胶舌根部也轻折。每片形成三个平面，相邻面内角约 120°，不要压成死折。'},
  {title:'贴透光内衬',short:'内衬',mode:'lining',summary:'选 L-A 或 L-B，对准顶部和 F1、F2。',description:'先将模板复描到透光纸并裁下。L-A 对应外壳 A，L-B 对应 B。顶部箭头朝上，沿 F1、F2 同位预折，展开后贴到外壳背面。棕金小点示意周边点胶；折线附近、两侧胶舌和接收区留空。胶点不是额外零件。'},
  {title:'连接外壳',short:'连接',mode:'join',summary:'先贴 J1，再贴 J2，围成六棱。',description:'J1：A 右侧胶舌粘到 B 左侧接收区背面，顶底对齐。J2：B 右侧胶舌粘回 A 左侧背面，从上下开口按压胶缝。编号与纸样一致。'},
  {title:'点亮并检查',short:'点亮',mode:'finish',summary:'对齐六个角，等待胶接稳定，再罩住电池 LED。',description:'定位图只辅助对齐，不是底座或支撑件。按实物核对电池 LED 的尺寸与间距，确认灯罩站稳。预览光影只是视觉近似；勿用明火或高温光源。'},
];
const thumb=form=>botanicalThumbnail(createLampDesign({...LAMP_DEFAULTS,form:form.id}));
const geometryForms=new Set(['window','cloud','mountain']);
const bodyThumbnail=body=>lampBodyThumbnail(body);

export function createPaperLampStudio(root,{toast=()=>{},onModeChange=()=>{}}={}){
  let params={...LAMP_DEFAULTS};
  try{const saved=localStorage.getItem('wenzao.botanical-lamp.v1');if(saved)params=normalizeLamp(JSON.parse(saved));}catch{}
  let design=createLampDesign(params),night=true,previewNight=true,connections=false,currentStep=-1,progress=0,panel=0,seam=0,frame=0,page=0;
  root.innerHTML=`
    <section class="lamp-heading"><div><p class="lamp-kicker">PAPER & LIGHT</p><h1>让一室光，<em>慢下来。</em></h1></div><p>选现成图案，或描述你想要的图案，做成可打印的 A4 纸样。</p></section>
    <section class="lamp-atelier" aria-label="纸灯设计与制作">
      <div class="lamp-stage" data-light="night">
        <div class="lamp-stage-top">
          <span id="lamp-stage-name"></span>
          <div id="lamp-stage-view-toggle" class="lamp-stage-view-toggle" hidden>
            <button type="button" data-stage-view="3d" class="is-active">3D 亮灯</button>
            <button type="button" data-stage-view="2d">2D 微调</button>
          </div>
          <span id="lamp-stage-mode">3D 预览</span>
        </div>
        <div id="lamp-canvas"></div>
        <div id="lamp-2d-overlay" class="lamp-2d-overlay" hidden></div>
        <div class="lamp-stage-foot" id="lamp-stage-foot"><span>拖动旋转</span><div><button id="lamp-light" aria-label="切换到日光预览" aria-pressed="true">日光</button><button id="lamp-connections" aria-pressed="false">接缝</button><button id="lamp-view-reset" aria-label="重置观察视角">↺</button></div></div>
        <div class="lamp-stage-caption"><span id="lamp-stage-dimensions"></span><small id="lamp-stage-tag" hidden></small></div>
        <div id="lamp-stage-instruction" class="lamp-stage-instruction" hidden></div>
      </div>
      <aside class="lamp-inspector">
        <div class="lamp-inspector-heading"><span>纸灯设计</span><span id="lamp-edition"></span></div>
        <div class="lamp-mode-switch" role="tablist" aria-label="设计模式切换">
          <button type="button" id="lamp-mode-manual" class="is-active" role="tab" aria-selected="true">选现成样式（24 造型）</button>
          <button type="button" id="lamp-mode-ai" role="tab" aria-selected="false">✦ 按想法画一盏</button>
        </div>
        <h2 id="lamp-name"></h2>
        <div id="lamp-ai-controls" hidden></div>
        <div id="lamp-design-controls">
          <div class="lamp-body-current"><span>当前造型</span><strong id="lamp-body-current"></strong><button id="lamp-change-body" type="button">更换造型</button></div>
          <div class="lamp-form-options" aria-label="推荐图案">${LAMP_FORMS.slice(0,4).map(f=>`<button data-lamp-form="${f.id}" aria-pressed="false"><span class="lamp-thumb">${thumb(f)}</span><span>${f.name}</span></button>`).join('')}</div>
          <button id="lamp-open-library" class="lamp-library-link">造型与作品库 <span>→</span></button>
          <details class="lamp-options"><summary>尺寸、疏密与预览纸色</summary>
            <div class="lamp-field"><span class="lamp-label">构图疏密</span><div class="lamp-pattern-options">${LAMP_PATTERNS.map(p=>`<button data-lamp-pattern="${p.id}" aria-pressed="false">${p.name}</button>`).join('')}</div></div>
            <div class="lamp-range"><label for="lamp-motif-scale">图案大小<output id="lamp-motif-scale-value"></output></label><input id="lamp-motif-scale" type="range" min="80" max="115" step="5" value="100"></div>
            <button id="lamp-new-variation" class="lamp-variation-button">换一版构图 <span id="lamp-variation-value"></span></button>
            <div class="lamp-range"><label for="lamp-height">高度<output id="lamp-height-value"></output></label><input id="lamp-height" type="range" min="140" max="220" step="5" value="200"></div>
            <div class="lamp-range"><label for="lamp-fullness">宽度<output id="lamp-fullness-value"></output></label><input id="lamp-fullness" type="range" min="80" max="110" step="1" value="100"></div>
            <div class="lamp-colors" aria-label="预览纸色"><span class="lamp-label">预览纸色</span>${LAMP_COLORS.map(c=>`<button data-lamp-color="${c.id}" aria-pressed="false" style="--lamp-swatch:${c.hex}"><i></i><span>${c.name}</span></button>`).join('')}</div>
            <p class="lamp-fine-print">纸色仅供预览，纸样按白纸打印。</p>
          </details>
          <div class="lamp-design-actions"><button id="lamp-show-assembly" class="lamp-primary">开始制作 <span>→</span></button><button id="lamp-print-current" class="lamp-secondary">打印当前设计 <span>↗</span></button></div>
          <p class="lamp-making-summary" id="lamp-making-summary"></p>
          <details class="lamp-readiness"><summary>制作前准备</summary><p>另备透光纸、胶、裁切工具和尺子。先打印无镂空试折版，检查折线与接缝。</p><p id="lamp-placement-note"></p></details>
        </div>
        <div id="lamp-lesson" hidden>
          <nav class="lamp-step-tabs" aria-label="制作步骤">${steps.map((s,i)=>`<button data-lamp-step="${i}" aria-current="false"><span>${i+1}</span> ${s.short}</button>`).join('')}</nav>
          <h3 id="lamp-step-title"></h3><p id="lamp-step-summary"></p>
          <div id="lamp-prepare-print" class="lamp-prepare-print" hidden><button id="lamp-prepare-full" class="lamp-primary">打印完整纸样 · 5 页 ↗</button></div>
          <details id="lamp-step-more" class="lamp-step-more"><summary>操作要点</summary><p id="lamp-step-description"></p></details>
          <label id="lamp-panel-field" class="lamp-choice-field" hidden><span id="lamp-panel-label">当前纸片</span><select id="lamp-panel-select"></select></label>
          <label id="lamp-seam-field" class="lamp-choice-field" hidden><span>当前接缝</span><select id="lamp-seam-select"></select></label>
          <div id="lamp-motion" hidden><label class="lamp-progress-label" for="lamp-progress"><span>动作进度</span><output id="lamp-progress-value">0%</output></label><input id="lamp-progress" type="range" min="0" max="1000" value="0"><div class="lamp-play-controls"><button id="lamp-step-prev" aria-label="上一步">←</button><button id="lamp-play" class="lamp-primary">播放动作</button><button id="lamp-step-next" aria-label="下一步">→</button></div></div>
          <div id="lamp-step-navigation" class="lamp-step-navigation"><button id="lamp-step-prev-static" aria-label="上一步">← 上一步</button><button id="lamp-step-next-static" class="lamp-primary">下一步 →</button></div>
          <div class="lamp-lesson-links"><button id="lamp-lesson-sheets" class="lamp-text-button">打印纸样 ↗</button><button id="lamp-beauty" class="lamp-text-button">返回设计</button></div>
        </div>
      </aside>
    </section>
    <section id="lamp-library" class="lamp-library" hidden aria-labelledby="lamp-library-title">
      <div class="lamp-library-heading">
        <div>
          <p class="lamp-kicker">LAMP & WORKS LIBRARY</p>
          <h2 id="lamp-library-title">造型与作品库</h2>
        </div>
        <button id="lamp-close-library" class="ai-pill-btn">← 返回设计</button>
      </div>
      <div class="lamp-library-tabs" role="tablist" aria-label="库分类">
        <button type="button" data-lib-tab="works" role="tab" aria-selected="false">我的作品 <span id="lamp-lib-works-count" class="ai-count-badge">0</span></button>
        <button type="button" data-lib-tab="bodies" role="tab" aria-selected="true" class="is-active">灯身造型 · 24 种</button>
        <button type="button" data-lib-tab="patterns" role="tab" aria-selected="false">经典纹样 · 6 种</button>
      </div>
      <section id="lamp-lib-panel-works" class="lamp-library-group" hidden>
        <p class="lamp-lib-note">保存在此浏览器（清缓存或换设备后不可见）。打开旧作品将继续编辑那一盏，每盏灯只保留一张作品卡与版本历史。</p>
        <div id="lamp-lib-works-grid" class="ai-gallery-grid"></div>
      </section>
      <section id="lamp-lib-panel-bodies" class="lamp-library-group lamp-body-library">
        <div class="lamp-library-grid">${LAMP_BODIES.map((b,i)=>`<button class="lamp-library-card lamp-body-card" data-library-body="${b.id}" aria-pressed="${b.id===params.shape}"><span class="lamp-library-thumb">${bodyThumbnail(b)}</span><span class="lamp-library-copy"><span class="lamp-body-category">${String(i+1).padStart(2,'0')} · ${b.family}</span><strong>${b.name}</strong><small>${b.description}</small></span><span class="lamp-library-use">${b.level} · ${b.sides} 面${b.placement==='suspend'?' · 悬挂':''}</span></button>`).join('')}</div>
      </section>
      <section id="lamp-lib-panel-patterns" class="lamp-library-group lamp-pattern-library" hidden>
      ${LAMP_FORMS.some(f=>!geometryForms.has(f.id))?`<section class="lamp-library-group"><h3>植物图案</h3><div class="lamp-library-grid">${LAMP_FORMS.filter(f=>!geometryForms.has(f.id)).map(f=>`<button class="lamp-library-card" data-library-form="${f.id}"><span class="lamp-library-thumb">${thumb(f)}</span><span class="lamp-library-copy"><strong>${f.name}</strong><small>${f.description}</small></span><span class="lamp-library-use">应用图案</span></button>`).join('')}</div></section>`:''}
      ${LAMP_FORMS.some(f=>geometryForms.has(f.id))?`<section class="lamp-library-group"><h3>几何图案</h3><div class="lamp-library-grid">${LAMP_FORMS.filter(f=>geometryForms.has(f.id)).map(f=>`<button class="lamp-library-card" data-library-form="${f.id}"><span class="lamp-library-thumb">${thumb(f)}</span><span class="lamp-library-copy"><strong>${f.name}</strong><small>${f.description}</small></span><span class="lamp-library-use">应用图案</span></button>`).join('')}</div></section>`:''}
      </section>
    </section>
    <section id="lamp-sheets" class="lamp-sheets" hidden>
      <div class="lamp-section-heading"><h2>打印纸样</h2><button id="lamp-hide-sheets" class="lamp-text-button">收起 ↑</button></div>
      <div class="lamp-sheet-layout"><div>
        <label class="lamp-sheet-type-label">预览纸样<select id="lamp-sheet-type"><option value="shell">灯身纸片</option><option value="liner">透光内衬</option><option value="guide">定位参考</option></select></label>
        <div id="lamp-sheet-preview" class="lamp-sheet-preview"></div><div class="lamp-sheet-pagination"><button id="lamp-sheet-prev" aria-label="上一页纸样">←</button><span id="lamp-sheet-number"></span><button id="lamp-sheet-next" aria-label="下一页纸样">→</button></div>
      </div><div class="lamp-sheet-copy">
        <h3>打印当前设计</h3><div id="lamp-print-facts" class="lamp-print-facts"></div>
        <button id="lamp-download" class="lamp-primary">打印完整纸样 <span>↗</span></button>
        <p class="lamp-print-reminder">打开打印版后选 A4、100%，关闭“适应页面”，先量 100 mm 校准线。</p>
        <details class="lamp-key"><summary>纸样怎么看</summary><ul><li>实线：裁外轮廓和图案镂空。</li><li>橙色虚线：沿线轻压折，不要剪断。</li><li>灰色接缝片：保留，按 J 编号依次粘到接收边背面。</li><li>透光内衬：按纸片编号复描到透光纸，沿对应折线预折后贴在纸片背面。</li></ul></details>
        <details class="lamp-print-notes"><summary>备用下载</summary><p>完整文件页数按当前造型生成；内衬模板用于复描，定位参考只辅助对齐。</p><button id="lamp-download-html" class="lamp-text-button">下载当前完整打印文件（HTML）↓</button><button id="lamp-download-svg" class="lamp-text-button">下载当前页 SVG ↓</button><a href="/workshop/media/botanical-hexagon-lamp-a4.pdf" class="lamp-default-pdf" download>默认六棱竹影示例 · 固定尺寸 PDF ↓</a><p>固定 PDF 不随当前设置改变。当前设计请用上方打印版。</p></details>
      </div></div>
    </section>`;

  const $=id=>root.querySelector('#'+id),preview=createPaperLampPreview($('lamp-canvas'));
  function setLightMode(value){
    night=value;preview.setLight(night);root.querySelector('.lamp-stage').dataset.light=night?'night':'day';
    $('lamp-light').disabled=currentStep>=0;
    $('lamp-light').setAttribute('aria-pressed',String(night));$('lamp-light').setAttribute('aria-label',night?'切换到日光预览':'点亮纸灯，查看夜景');$('lamp-light').textContent=night?'日光':'点亮';
  }
  function save(){try{localStorage.setItem('wenzao.botanical-lamp.v1',JSON.stringify(params));}catch{}}
  const currentBody=()=>design.body||LAMP_BODIES.find(b=>b.id===(params.shape||LAMP_BODY_DEFAULT))||LAMP_BODIES[0];
  function sheetCount(){return $('lamp-sheet-type').value==='guide'?(design.guidePages||1):$('lamp-sheet-type').value==='liner'?design.linerPages.length:design.pages.length;}
  function currentSheet(){return ($('lamp-sheet-type').value==='guide'?lampGuideSheetSVG:$('lamp-sheet-type').value==='liner'?lampLinerSheetSVG:lampSheetSVG)(design,page);}
  function showSheet(){
    $('lamp-sheet-preview').innerHTML=currentSheet();$('lamp-sheet-number').textContent=`${page+1} / ${sheetCount()}`;
    $('lamp-sheet-prev').disabled=page===0;$('lamp-sheet-next').disabled=page===sheetCount()-1;
  }
  function showSheets(){ $('lamp-sheets').hidden=false;showSheet();$('lamp-sheets').scrollIntoView({behavior:'smooth',block:'start'}); }
  function stop(){cancelAnimationFrame(frame);frame=0;if($('lamp-play'))$('lamp-play').textContent='播放动作';}
  function stageIndex(){return currentStep===4?seam:currentStep===5?1:panel;}
  function panelFoldCount(index=panel){const selected=design.panels[index];return selected?.foldYs?.length??design.folds?.length??0;}
  function stepCopy(index){
    const body=currentBody(),legacy=body.id==='hexagon',selected=design.panels[panel]||design.panels[0],linerName=selected?.linerId||'当前内衬',foldCount=panelFoldCount(),foldText=foldCount?`F1–F${foldCount}`:'胶舌根部';
    const joint=design.seams[seam]||design.seams[0],place=body.placement==='suspend'?'这是悬挂灯身：另备独立吊点与成品悬挂 LED，纸壳不能承重。':'灯罩由桌面独立 LED 照明；定位参考只辅助对齐，不是底座。';
    if(index===0)return {summary:`确认当前 ${body.name} · ${design.pages.length} 页灯身纸样。`,description:`准备普通 A4 纸、尺子、裁切工具、胶和另备的透光纸。先量打印页上的 100 mm 校准线；可以先打印 ${design.pages.length} 页无镂空试折版。${place}勿用明火或高温光源。`};
    if(index===1)return {summary:`选择纸片 ${selected?.id||'1'}，按线裁切并保留接缝片。`,description:'实线裁外轮廓和图案镂空；灰色接缝片保留，编号按 J 接缝对应；橙色虚线只压折、不剪断。无镂空试折版可先核对尺寸与接口。'};
    if(index===2&&!legacy&&!foldCount)return {summary:`纸片 ${selected?.id} 没有横折线，只轻压胶舌根部。`,description:'这一造型的每片外壳是一整块平面。沿灰色胶舌根部虚线轻折，主体保持平整；按顺序连接后自然围成杯形。'};
    if(index===2)return {summary:`选择纸片 ${selected?.id||'1'}，沿 ${legacy?'F1 / F2':foldText} 轻压折线。`,description:legacy?'印刷面朝外，用尺沿 F1、F2 两条纵向折线轻压。每片形成三个平面，相邻面内角约 120°；胶舌根部也轻折，不要压成死折。':`用尺沿纸样标出的横向折线 ${foldText} 依次轻压，让纸片逐面形成灯身轮廓。接缝片根部也轻折，不要压成死折。`};
    if(index===3)return {summary:`选择 ${linerName}，对准对应纸片和折线。`,description:legacy?`把${linerName}复描到透光纸并裁下，顶部朝上。沿 F1 / F2 同位预折后贴在外壳背面，周边少量点胶；折线、胶舌和接收区留空。棕金点仅示意点胶位置。`:`把${linerName}模板复描到透光纸并裁下，顶部对齐对应纸片背面。沿同位横向折线预折后再贴；周边少量点胶，折线、接缝片和接收区留空。棕金点仅示意点胶位置，不是额外零件。`};
    if(index===4)return legacy?{summary:`先 J1，再 J2 闭合六棱灯。`,description:'J1：A 右侧胶舌粘到 B 左侧接收区背面，顶底对齐。J2：B 右侧胶舌粘回 A 左侧背面，从上下开口按压胶缝。编号与纸样一致。'}:{summary:`按顺序连接接缝，当前 ${joint?.id||'J01'}。`,description:`将 ${joint?.from||'当前纸片'} 的 ${joint?.id||'J01'} 接缝片，粘到 ${joint?.to||'下一片'} 的接收边背面，边缘对齐。沿灯身周向逐条完成 ${design.seams.length} 个接缝；最后一条从开口处按压闭合。`};
    return {summary:`对齐灯身两端，确认接缝稳定后检查点亮效果。`,description:`检查各接缝已粘牢，灯身轮廓顺直；确认摆放或悬挂方式符合当前造型。${place}预览光影只是视觉近似。`};
  }
  function renderSelectors(){
    $('lamp-panel-select').innerHTML=design.panels.map((p,i)=>`<option value="${i}">${currentStep===3?p.linerId:p.id}${p.flatHeight?` · ${p.flatWidth.toFixed(1)} × ${p.flatHeight.toFixed(1)} mm`:''}</option>`).join('');
    $('lamp-panel-select').value=String(Math.min(panel,Math.max(0,design.panels.length-1)));
    $('lamp-seam-select').innerHTML=design.seams.map((s,i)=>`<option value="${i}">${s.id} · ${s.from} → ${s.to}</option>`).join('');
    $('lamp-seam-select').value=String(Math.min(seam,Math.max(0,design.seams.length-1)));
  }
  function updateStepCopy(){if(currentStep<0)return;const copy=stepCopy(currentStep);$('lamp-step-summary').textContent=copy.summary;$('lamp-step-description').textContent=copy.description;}
  function updatePose(){
    if(currentStep<0){preview.setStage('beauty');return;}
    const step=steps[currentStep],flatOnly=currentStep===2&&currentBody().id!=='hexagon'&&!panelFoldCount();preview.setStage(flatOnly?'flat':step.mode,stageIndex(),progress);
    if($('lamp-motion').hidden===false){$('lamp-progress').value=Math.round(progress*1000);$('lamp-progress-value').textContent=`${Math.round(progress*100)}%`;}
    const selected=design.panels[panel],joint=design.seams[seam];
    const stageLabel=currentStep===2?`${selected?.id||'纸片'} · ${panelFoldCount()?`折线 ${Math.min(panelFoldCount(),Math.max(1,Math.floor(progress*panelFoldCount())+1))} / ${panelFoldCount()}`:'预折'}`:currentStep===3?`${selected?.linerId||'内衬'} · 对准纸片 ${selected?.id||''}`:currentStep===4?`${joint?.id||'接缝'} · ${joint?.from||''} → ${joint?.to||''}`:currentStep===5?`${design.seams.length} 个接缝 · 检查闭合`:step.short;
    $('lamp-stage-instruction').textContent=stageLabel;
  }
  function closeLesson(){
    const wasLesson=currentStep>=0;stop();currentStep=-1;root.querySelector('.lamp-inspector').classList.remove('is-assembling');
    $('lamp-library').hidden=true;
    const isAi=studioMode==='ai';
    $('lamp-design-controls').hidden=isAi;$('lamp-ai-controls').hidden=!isAi;$('lamp-lesson').hidden=true;$('lamp-stage-instruction').hidden=true;
    $('lamp-edition').hidden=isAi;
    $('lamp-edition').textContent=`${String(LAMP_BODIES.findIndex(b=>b.id===params.shape)+1).padStart(2,'0')} / ${LAMP_BODIES.length}`;
    updatePose();setLightMode(wasLesson?previewNight:night);preview.view();onModeChange(false);
    if(isAi)applyAiStageView();
  }
  function selectStep(index,scroll=false){
    index=Math.max(0,Math.min(steps.length-1,index));stop();if(currentStep<0)previewNight=night;currentStep=index;progress=0;
    $('lamp-library').hidden=true;
    $('lamp-2d-overlay').hidden=true;$('lamp-canvas').hidden=false;$('lamp-stage-view-toggle').hidden=true;$('lamp-stage-mode').hidden=false;
    setLightMode(index===5);panel=0;seam=0;
    $('lamp-design-controls').hidden=true;$('lamp-ai-controls').hidden=true;$('lamp-lesson').hidden=false;$('lamp-stage-instruction').hidden=false;
    root.querySelector('.lamp-inspector').classList.add('is-assembling');$('lamp-edition').textContent=`0${index+1} / 06`;
    const copy=stepCopy(index);$('lamp-step-title').textContent=steps[index].title;$('lamp-step-summary').textContent=copy.summary;$('lamp-step-description').textContent=copy.description;$('lamp-step-more').open=false;
    const selectable=[1,2,3].includes(index),animated=[2,3,4,5].includes(index)&&!(index===2&&currentBody().id!=='hexagon'&&!panelFoldCount());
    $('lamp-panel-field').hidden=!selectable;$('lamp-panel-label').textContent=index===3?'当前内衬':'当前外壳';
    $('lamp-prepare-print').hidden=index!==0;$('lamp-lesson-sheets').hidden=index===0;$('lamp-seam-field').hidden=index!==4;$('lamp-motion').hidden=!animated||!preview.available;$('lamp-step-navigation').hidden=animated&&preview.available;
    $('lamp-step-prev-static').disabled=index===0;$('lamp-step-next-static').textContent=index===5?'完成':'下一步 →';
    $('lamp-step-prev').disabled=index===0;$('lamp-step-next').setAttribute('aria-label',index===5?'完成':'下一步');
    root.querySelectorAll('[data-lamp-step]').forEach(b=>b.setAttribute('aria-current',Number(b.dataset.lampStep)===index?'step':'false'));
    renderSelectors();
    updatePose();preview.view();onModeChange(true);if(scroll)root.querySelector('.lamp-stage').scrollIntoView({behavior:'smooth',block:'start'});
  }
  function syncInputs(){
    const body=currentBody();$('lamp-height').min=body.minHeight;$('lamp-height').max=body.maxHeight;$('lamp-height').value=params.height;$('lamp-height-value').textContent=params.height+' mm';$('lamp-fullness').min=body.minWidth;$('lamp-fullness').max=body.maxWidth;$('lamp-fullness').value=Math.round(params.fullness*100);$('lamp-fullness-value').textContent=`${Math.round(params.fullness*100)} mm`;
    $('lamp-motif-scale').value=Math.round(Number(params.motifScale??1)*100);$('lamp-motif-scale-value').textContent=`${Math.round(Number(params.motifScale??1)*100)}%`;
    $('lamp-variation-value').textContent=`第 ${Number(params.variation??0)+1} 版`;
    for(const type of ['form','pattern','color'])root.querySelectorAll(`[data-lamp-${type}]`).forEach(b=>b.setAttribute('aria-pressed',String(b.dataset['lamp'+type[0].toUpperCase()+type.slice(1)]===params[type])));
  }
  function render(){
    stop();page=0;panel=Math.min(panel,Math.max(0,design.panels.length-1));seam=Math.min(seam,Math.max(0,design.seams.length-1));renderSelectors();preview.update(design);preview.setConnections(connections);
    if(!preview.available&&!design.isAgentSSOT){
      $('lamp-stage-mode').textContent='2D 纸样视图';
      $('lamp-stage-name').hidden=true;
      $('lamp-stage-tag').hidden=true;
      $('lamp-stage-foot').hidden=true;
      $('lamp-canvas').innerHTML=`<div class="lamp-2d-stage-fallback"><div class="lamp-2d-stage-note">2D 摊开纸样 · ${design.body?.name||currentBody().name} · ${design.form.name}</div>${lampSheetSVG(design,0)}</div>`;
    }
    const body=currentBody();$('lamp-name').textContent=design.form.name;$('lamp-body-current').textContent=body.name;$('lamp-stage-name').textContent=body.en;$('lamp-stage-dimensions').textContent=`${design.height} × ${Math.round(design.width)} mm · ${body.sides} 面${body.fringe?` · 纸穗 +${body.fringe} mm`:''}`;
    $('lamp-edition').textContent=currentStep<0?`${String(LAMP_BODIES.findIndex(b=>b.id===body.id)+1).padStart(2,'0')} / ${LAMP_BODIES.length}`:`0${currentStep+1} / 06`;
    syncInputs();$('lamp-making-summary').textContent=`${body.name} · ${design.panels.length} 片外壳 · 完整 ${design.printPageCount} 页`;
    $('lamp-placement-note').textContent=body.placement==='suspend'?'悬挂造型需另备独立吊点和成品悬挂 LED；纸壳不能承重。':`成品电池 LED 独立放在桌面。${design.guidePages?'定位参考只辅助对齐，不是底座。':''}`;
    $('lamp-print-facts').innerHTML=`<p>当前：${body.name} · ${design.height} × ${Math.round(design.width)} mm · ${design.sides} 面</p><p>完整纸样 ${design.printPageCount} 页</p>${design.bridgeCount?`<p>图案保留 ${design.bridgeCount} 处连接</p>`:''}`;
    $('lamp-download').innerHTML=`打印完整纸样 · ${design.printPageCount} 页 <span>↗</span>`;$('lamp-prepare-full').textContent=`打印完整纸样 · ${design.printPageCount} 页 ↗`;
    root.querySelectorAll('[data-library-body]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.libraryBody===body.id)));
    root.querySelectorAll('[data-library-form]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.libraryForm===params.form)));
    showSheet();updatePose();setLightMode(currentStep===5?true:currentStep<0?night:false);save();
  }
  function applyParams(patch){
    try{const candidateParams=normalizeLamp({...params,...patch}),candidateDesign=createLampDesign(candidateParams);if(patch.shape&&patch.shape!==params.shape){panel=0;seam=0;progress=0;}params=candidateParams;design=candidateDesign;render();return true;}
    catch(error){syncInputs();toast(error?.message||'这组参数暂时无法生成，请试试其他设置。');return false;}
  }
  function openPrint(mode='full',includeExtras=true){
    const html=lampPrintDocument(design,{mode,includeExtras}),blob=new Blob([html],{type:'text/html;charset=utf-8'}),url=URL.createObjectURL(blob),win=window.open(url,'_blank');
    if(!win){URL.revokeObjectURL(url);download(`${design.form.name}-${mode==='trial'?`无镂空试折${design.pages.length}页`:`纸样${includeExtras?design.printPageCount:design.pages.length}页`}-A4.html`,'text/html;charset=utf-8',html);toast('浏览器拦截了新窗口，已下载打印版 HTML。');return;}
    win.opener=null;
    setTimeout(()=>URL.revokeObjectURL(url),60000);
  }
  for(const type of ['form','pattern','color'])root.querySelectorAll(`[data-lamp-${type}]`).forEach(b=>b.addEventListener('click',()=>applyParams({[type]:b.dataset['lamp'+type[0].toUpperCase()+type.slice(1)]})));
  $('lamp-motif-scale').addEventListener('input',()=>applyParams({motifScale:Number($('lamp-motif-scale').value)/100}));
  $('lamp-new-variation').addEventListener('click',()=>applyParams({variation:(Number(params.variation??0)+1)%1000}));
  $('lamp-height').addEventListener('input',()=>applyParams({height:Number($('lamp-height').value)}));
  $('lamp-fullness').addEventListener('input',()=>applyParams({fullness:Number($('lamp-fullness').value)/100}));
  $('lamp-change-body').addEventListener('click',()=>openLibrary('bodies'));
  $('lamp-light').addEventListener('click',()=>setLightMode(!night));
  $('lamp-connections').addEventListener('click',()=>{connections=!connections;preview.setConnections(connections);$('lamp-connections').setAttribute('aria-pressed',String(connections));});
  $('lamp-view-reset').addEventListener('click',preview.view);
  $('lamp-print-current').addEventListener('click',()=>{showSheets();openPrint('full');});$('lamp-download').addEventListener('click',()=>openPrint('full'));$('lamp-lesson-sheets').addEventListener('click',showSheets);
  $('lamp-prepare-full').addEventListener('click',()=>openPrint('full'));
  $('lamp-hide-sheets').addEventListener('click',()=>{$('lamp-sheets').hidden=true;root.querySelector('.lamp-stage').scrollIntoView({behavior:'smooth',block:'start'});});
  let aiController=null;
  function selectLibraryTab(tab){
    root.querySelectorAll('[data-lib-tab]').forEach(b=>{
      const on=b.dataset.libTab===tab;
      b.classList.toggle('is-active',on);
      b.setAttribute('aria-selected',String(on));
    });
    $('lamp-lib-panel-works').hidden=tab!=='works';
    $('lamp-lib-panel-bodies').hidden=tab!=='bodies';
    $('lamp-lib-panel-patterns').hidden=tab!=='patterns';
  }
  root.querySelectorAll('[data-lib-tab]').forEach(b=>b.addEventListener('click',()=>selectLibraryTab(b.dataset.libTab)));
  function renderLibraryWorks(works=[],activeId=''){
    $('lamp-lib-works-count').textContent=String(works.length);
    const grid=$('lamp-lib-works-grid');
    if(!works.length){
      grid.innerHTML=`<div class="ai-gallery-empty"><p>此浏览器还没有保存的 AI 纸灯作品。</p><p>返回设计台切到「✦ 按想法画一盏」，写一句话试试看！</p></div>`;
      return;
    }
    grid.innerHTML=works.map(w=>{
      const isCur=activeId&&activeId===w.id;
      const badge=w.full_ready?'<span class="ai-g-badge is-ok">可打印</span>':'<span class="ai-g-badge is-warn">待修补</span>';
      const thumbHtml=w.preview_svg?`<div class="ai-g-thumb">${w.preview_svg}</div>`:`<div class="ai-g-thumb is-empty">暂无预览</div>`;
      return `<article class="ai-g-card${isCur?' is-current':''}">
        <button type="button" class="ai-g-open" data-open-work="${w.id}">
          ${thumbHtml}
          <div class="ai-g-meta">
            <strong>${(w.title||'未命名纸灯').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}</strong>
            <div class="ai-g-sub">${badge}<span>v${w.version||1}</span></div>
          </div>
        </button>
        <div class="ai-g-ops">
          <button type="button" data-rename-work="${w.id}">改名</button>
          <button type="button" data-del-work="${w.id}" class="is-danger">删除</button>
        </div>
      </article>`;
    }).join('');
    grid.querySelectorAll('[data-open-work]').forEach(btn=>{
      btn.addEventListener('click',async()=>{
        closeLibrary();
        if(studioMode!=='ai')setStudioMode('ai');
        await aiController?.openWork(btn.dataset.openWork);
      });
    });
    grid.querySelectorAll('[data-rename-work]').forEach(btn=>{
      btn.addEventListener('click',async()=>{
        await aiController?.renameWork(btn.dataset.renameWork);
      });
    });
    grid.querySelectorAll('[data-del-work]').forEach(btn=>{
      btn.addEventListener('click',async()=>{
        await aiController?.deleteWork(btn.dataset.delWork);
      });
    });
  }
  function openLibrary(defaultTab='bodies'){
    if(currentStep>=0)closeLesson();
    $('lamp-sheets').hidden=true;
    root.querySelector('.lamp-atelier').hidden=true;
    $('lamp-library').hidden=false;
    selectLibraryTab(defaultTab);
    onModeChange('library');
    aiController?.fetchWorks();
    root.scrollIntoView({behavior:'smooth',block:'start'});
  }
  function closeLibrary(){
    $('lamp-library').hidden=true;
    root.querySelector('.lamp-atelier').hidden=false;
    onModeChange(false);
    if(studioMode==='ai')applyAiStageView();
    else if(preview.available)preview.setActive(true);
  }
  $('lamp-open-library').addEventListener('click',()=>openLibrary('bodies'));
  $('lamp-close-library').addEventListener('click',closeLibrary);
  root.querySelectorAll('[data-library-form]').forEach(b=>b.addEventListener('click',()=>{
    const formObj=LAMP_FORMS.find(f=>f.id===b.dataset.libraryForm);
    if(studioMode==='ai'&&lastAiDesign){
      if(!window.confirm(`套用经典纹样「${formObj?.name||b.dataset.libraryForm}」会切回现成样式模式，无法叠加在当前 AI 图案上。你的 AI 作品仍保存在「我的作品」中不会丢失，是否继续？`))return;
      setStudioMode('manual');
    }
    if(applyParams({form:b.dataset.libraryForm}))closeLibrary();
  }));
  root.querySelectorAll('[data-library-body]').forEach(b=>b.addEventListener('click',()=>{
    const body=LAMP_BODIES.find(item=>item.id===b.dataset.libraryBody);if(!body)return;
    if(studioMode==='ai'){
      aiController?.setBodyShape(body.id);
      closeLibrary();
      toast(`已选灯身「${body.name}」`);
      return;
    }
    if(applyParams({shape:body.id,height:body.defaultHeight,fullness:body.defaultWidth/100}))closeLibrary();
  }));
  $('lamp-show-assembly').addEventListener('click',()=>selectStep(0,true));root.querySelectorAll('[data-lamp-step]').forEach(b=>b.addEventListener('click',()=>selectStep(Number(b.dataset.lampStep))));
  $('lamp-step-prev').addEventListener('click',()=>selectStep(Math.max(0,currentStep-1)));$('lamp-step-prev-static').addEventListener('click',()=>selectStep(Math.max(0,currentStep-1)));
  $('lamp-step-next').addEventListener('click',()=>currentStep===5?closeLesson():selectStep(Math.min(5,currentStep+1)));$('lamp-step-next-static').addEventListener('click',()=>currentStep===5?closeLesson():selectStep(Math.min(5,currentStep+1)));
  $('lamp-beauty').addEventListener('click',closeLesson);
  $('lamp-panel-select').addEventListener('change',()=>{panel=Number($('lamp-panel-select').value);progress=0;stop();updatePose();updateStepCopy();preview.view();});
  $('lamp-seam-select').addEventListener('change',()=>{seam=Number($('lamp-seam-select').value);progress=0;stop();updatePose();updateStepCopy();preview.view();});
  $('lamp-progress').addEventListener('input',()=>{stop();progress=Number($('lamp-progress').value)/1000;updatePose();});
  $('lamp-play').addEventListener('click',()=>{if(frame){stop();return;}progress=0;const start=performance.now();$('lamp-play').textContent='暂停';function tick(now){progress=Math.min(1,(now-start)/3000);updatePose();if(progress<1)frame=requestAnimationFrame(tick);else stop();}frame=requestAnimationFrame(tick);});
  $('lamp-sheet-prev').addEventListener('click',()=>{page=Math.max(0,page-1);showSheet();});$('lamp-sheet-next').addEventListener('click',()=>{page=Math.min(sheetCount()-1,page+1);showSheet();});$('lamp-sheet-type').addEventListener('change',()=>{page=0;showSheet();});
  function download(name,type,data){const url=URL.createObjectURL(new Blob([data],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);}
  $('lamp-download-svg').addEventListener('click',()=>download(`纹造-${design.form.name}-第${page+1}页.svg`,'image/svg+xml',currentSheet()));
  $('lamp-download-html').addEventListener('click',()=>download(`纹造-${design.body?.name||currentBody().name}-${design.height}mm-完整${design.printPageCount}页纸样.html`,'text/html;charset=utf-8',lampPrintDocument(design)));
  if(!preview.available){
    $('lamp-stage-mode').textContent='2D 纸样视图';
    $('lamp-stage-name').hidden=true;
    $('lamp-stage-tag').hidden=true;
    $('lamp-stage-foot').hidden=true;
    $('lamp-canvas').innerHTML='<p class="lamp-webgl-error">当前浏览器不支持 3D，已切换为 2D 纸样模式，仍可完整设计、检查并打印。</p>';
  }
  let studioMode='manual',savedManualParams={...params},lastAiDesign=null,lastAiSvg='',lastAiTitle='',aiStageView='3d',aiSelectedEl=null,aiActionHandler=null,aiSelectChangeHandler=null,aiEditableList=[],aiGeneratingText='';
  let pendingNudge={id:'',dx:0,dy:0,scale:1};
  async function applyPendingNudge(){
    if(!pendingNudge.id)return;
    const {id,dx,dy,scale}=pendingNudge;
    pendingNudge={id:'',dx:0,dy:0,scale:1};
    if((dx!==0||dy!==0)&&aiActionHandler)await aiActionHandler('move_batch',{id,dx,dy});
    if(scale!==1&&aiActionHandler)await aiActionHandler('scale_batch',{id,scale});
  }
  function resetPendingNudge(){
    pendingNudge={id:'',dx:0,dy:0,scale:1};
    applyOptimisticHitTransform();
  }
  function applyOptimisticHitTransform(){
    const overlay=$('lamp-2d-overlay');
    if(!overlay||!aiSelectedEl)return;
    const grp=overlay.querySelector(`.wz-el-group[data-el-id="${CSS.escape(aiSelectedEl.id)}"]`)||overlay.querySelector(`.wz-el-hit[data-el-id="${CSS.escape(aiSelectedEl.id)}"]`);
    if(!grp)return;
    const hasPending=pendingNudge.id===aiSelectedEl.id&&(pendingNudge.dx!==0||pendingNudge.dy!==0||pendingNudge.scale!==1);
    const {dx,dy,scale}=hasPending?pendingNudge:{dx:0,dy:0,scale:1};
    const bx=Number(grp.dataset.cx||(Number(grp.getAttribute('x')||0)+Number(grp.getAttribute('width')||0)/2));
    const by=Number(grp.dataset.cy||(Number(grp.getAttribute('y')||0)+Number(grp.getAttribute('height')||0)/2));
    grp.setAttribute('transform',hasPending?`translate(${dx.toFixed(1)} ${dy.toFixed(1)}) translate(${bx.toFixed(1)} ${by.toFixed(1)}) scale(${scale.toFixed(3)}) translate(${(-bx).toFixed(1)} ${(-by).toFixed(1)})`:'');
    const badge=overlay.querySelector('.lamp-2d-delta');
    const applyBtn=overlay.querySelector('[data-el-op="apply"]');
    const resetBtn=overlay.querySelector('[data-el-op="reset"]');
    if(badge){
      const parts=[];
      if(dx||dy)parts.push(`${dx>=0?'+':''}${dx}, ${dy>=0?'+':''}${dy} mm`);
      if(scale!==1)parts.push(`×${scale.toFixed(2)}`);
      badge.textContent=parts.join(' · ');
      badge.hidden=!parts.length;
    }
    if(applyBtn)applyBtn.hidden=!hasPending;
    if(resetBtn)resetBtn.hidden=!hasPending;
  }
  function queueFastNudge(op){
    if(!aiSelectedEl)return;
    if(op==='apply'){applyPendingNudge();return;}
    if(op==='reset'){resetPendingNudge();return;}
    const isMove=['up','down','left','right'].includes(op);
    const isScale=['smaller','larger'].includes(op);
    if(!isMove&&!isScale){
      resetPendingNudge();
      aiActionHandler?.(op,aiSelectedEl);
      return;
    }
    if(pendingNudge.id&&pendingNudge.id!==aiSelectedEl.id){
      pendingNudge={id:aiSelectedEl.id,dx:0,dy:0,scale:1};
    }
    pendingNudge.id=aiSelectedEl.id;
    if(op==='up')pendingNudge.dy-=4;
    if(op==='down')pendingNudge.dy+=4;
    if(op==='left')pendingNudge.dx-=4;
    if(op==='right')pendingNudge.dx+=4;
    if(op==='smaller')pendingNudge.scale=Math.max(0.55,Number((pendingNudge.scale*0.92).toFixed(3)));
    if(op==='larger')pendingNudge.scale=Math.min(1.65,Number((pendingNudge.scale*1.08).toFixed(3)));
    applyOptimisticHitTransform();
  }
  function setAiSelection(el){
    if(pendingNudge.id&&(pendingNudge.dx!==0||pendingNudge.dy!==0||pendingNudge.scale!==1)){
      pendingNudge={id:'',dx:0,dy:0,scale:1};
    }
    aiSelectedEl=el||null;
    aiSelectChangeHandler?.(aiSelectedEl);
    renderAi2DOverlay();
  }
  function renderAiBlankOrGenerating(){
    const overlay=$('lamp-2d-overlay');
    const isGen=Boolean(aiGeneratingText);
    const bodyLabel=LAMP_BODIES.find(b=>b.id===(aiController?.getBodyShape?.()||'hexagon'))?.name||'六棱经典';
    overlay.innerHTML=`<div class="lamp-ai-placeholder${isGen?' is-generating':''}">
      <svg class="lamp-ai-silhouette" viewBox="0 0 220 260" aria-hidden="true">
        <defs>
          <radialGradient id="wzBlankGlow" cx="50%" cy="52%" r="48%">
            <stop offset="0%" stop-color="#f8d288" stop-opacity="${isGen?'0.55':'0.22'}"/>
            <stop offset="100%" stop-color="#f8d288" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <ellipse cx="110" cy="136" rx="82" ry="92" fill="url(#wzBlankGlow)"/>
        <polygon points="62,48 110,34 158,48 158,214 110,228 62,214" fill="rgba(247,242,232,0.06)" stroke="rgba(245,235,216,0.45)" stroke-width="1.4" stroke-dasharray="${isGen?'4 3':'none'}"/>
        <line x1="110" y1="34" x2="110" y2="228" stroke="rgba(245,235,216,0.22)" stroke-width="1"/>
        <ellipse cx="110" cy="236" rx="54" ry="8" fill="rgba(0,0,0,0.25)"/>
      </svg>
      <p class="lamp-ai-ph-title">${isGen?aiGeneratingText:'新纸灯画布已就绪'}</p>
      <p class="lamp-ai-ph-sub">${isGen?'正在构图并核对可裁切结构，完成后这里会直接亮灯':`当前灯身：${bodyLabel} · 在右侧写下想法，这里会呈现亮灯效果`}</p>
    </div>`;
  }
  function renderLit25DFallback(){
    const overlay=$('lamp-2d-overlay');
    const d=lastAiDesign;
    const h=Number(d?.height||200),w=Number(d?.flatWidth||150),fw=w/3;
    const holes=d?.panels?.[0]?.holes||[];
    // Project 3 front faces of the hexagonal lamp into a warm lit 2.5D perspective SVG using the EXACT same SSOT holes
    const faceMap=(x,y)=>{
      if(x<fw){
        const u=x/fw,v=y/h;
        return [58+u*44, 42+u*10+v*170];
      }
      if(x<fw*2){
        const u=(x-fw)/fw,v=y/h;
        return [102+u*76, 52+v*170];
      }
      const u=Math.min(1,(x-fw*2)/fw),v=y/h;
      return [178+u*44, 52-u*10+v*170];
    };
    const holesPath=holes.map(poly=>poly.map(ring=>ring.map((pt,idx)=>{
      const [px,py]=faceMap(pt[0],pt[1]);
      return `${idx===0?'M':'L'}${px.toFixed(1)} ${py.toFixed(1)}`;
    }).join(' ')+'Z').join(' ')).join(' ');
    const title=(d?.form?.name||lastAiTitle||'我的纸灯').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    overlay.innerHTML=`<div class="lamp-25d-wrap">
      <svg class="lamp-25d-svg" viewBox="0 0 280 270" aria-label="${title} 亮灯效果示意">
        <defs>
          <radialGradient id="wzLampHalo" cx="50%" cy="54%" r="52%">
            <stop offset="0%" stop-color="#ffd584" stop-opacity="0.58"/>
            <stop offset="55%" stop-color="#e39a42" stop-opacity="0.18"/>
            <stop offset="100%" stop-color="#29292b" stop-opacity="0"/>
          </radialGradient>
          <linearGradient id="wzFaceL" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="#c9b89b"/><stop offset="100%" stop-color="#dfd1b8"/>
          </linearGradient>
          <linearGradient id="wzFaceC" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#efe3cd"/><stop offset="55%" stop-color="#f6ebd6"/><stop offset="100%" stop-color="#e4d4b7"/>
          </linearGradient>
          <linearGradient id="wzFaceR" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="#dfd1b8"/><stop offset="100%" stop-color="#bfa988"/>
          </linearGradient>
          <radialGradient id="wzCutLight" cx="50%" cy="54%" r="55%">
            <stop offset="0%" stop-color="#fff8d6"/><stop offset="65%" stop-color="#f7be5e"/><stop offset="100%" stop-color="#d4802a"/>
          </radialGradient>
        </defs>
        <ellipse cx="140" cy="142" rx="124" ry="118" fill="url(#wzLampHalo)"/>
        <ellipse cx="140" cy="236" rx="78" ry="14" fill="rgba(0,0,0,0.34)"/>
        <polygon points="58,42 102,52 178,52 222,42 178,34 102,34" fill="#6d563c" opacity="0.65"/>
        <polygon points="58,42 102,52 102,222 58,212" fill="url(#wzFaceL)" stroke="#8c7a60" stroke-width="0.6"/>
        <polygon points="102,52 178,52 178,222 102,222" fill="url(#wzFaceC)" stroke="#8c7a60" stroke-width="0.6"/>
        <polygon points="178,52 222,42 222,212 178,222" fill="url(#wzFaceR)" stroke="#8c7a60" stroke-width="0.6"/>
        ${holesPath?`<path d="${holesPath}" fill="url(#wzCutLight)" fill-rule="evenodd" stroke="rgba(120,76,30,0.45)" stroke-width="0.45"/>`:''}
      </svg>
      <div class="lamp-2d-dock">当前浏览器不支持交互 3D，已用同一版图案呈现亮灯示意</div>
    </div>`;
  }
  function renderAi2DOverlay(){
    const overlay=$('lamp-2d-overlay');
    if(!lastAiSvg){overlay.innerHTML='';return;}
    const dock=aiSelectedEl?`<div class="lamp-2d-dock is-active">
      <button type="button" data-el-op="up" title="上移">↑</button>
      <button type="button" data-el-op="down" title="下移">↓</button>
      <button type="button" data-el-op="left" title="左移">←</button>
      <button type="button" data-el-op="right" title="右移">→</button>
      <button type="button" data-el-op="smaller">缩小</button>
      <button type="button" data-el-op="larger">放大</button>
      <span class="lamp-2d-delta" hidden></span>
      <button type="button" data-el-op="apply" class="is-accent" hidden>✓ 应用</button>
      <button type="button" data-el-op="reset" hidden>重置</button>
      <button type="button" data-el-op="delete" class="is-danger">删掉</button>
      <button type="button" data-el-op="close" class="lamp-2d-close" title="取消选中">✕</button>
    </div>`:`<div class="lamp-2d-dock">点一下要修改的图案</div>`;
    overlay.innerHTML=`<div class="lamp-2d-clean">
      <div class="lamp-2d-svg-hitarea">${lastAiSvg}</div>
      ${dock}
    </div>`;
    if(aiSelectedEl){
      const hit=overlay.querySelector(`.wz-el-hit[data-el-id="${CSS.escape(aiSelectedEl.id)}"]`);
      if(hit)hit.classList.add('is-selected');
    }
    overlay.querySelectorAll('.wz-el-hit').forEach(node=>{
      node.addEventListener('click',e=>{
        e.stopPropagation();
        setAiSelection({id:node.dataset.elId,label:node.dataset.elLabel||node.dataset.elId});
      });
    });
    const svgArea=overlay.querySelector('.lamp-2d-svg-hitarea');
    if(svgArea)svgArea.addEventListener('click',()=>{if(aiSelectedEl)setAiSelection(null);});
    overlay.querySelectorAll('[data-el-op]').forEach(btn=>{
      btn.addEventListener('click',()=>{
        const op=btn.dataset.elOp;
        if(op==='close'){setAiSelection(null);return;}
        queueFastNudge(op);
      });
    });
  }
  function applyAiStageView(){
    const isAi=studioMode==='ai';
    const hasAiVisual=Boolean(lastAiDesign||lastAiSvg);
    const toggle=$('lamp-stage-view-toggle');
    const litBtn=toggle.querySelector('[data-stage-view="3d"]');
    if(litBtn)litBtn.textContent=preview.available?'3D 亮灯':'亮灯示意';
    toggle.hidden=!(isAi&&hasAiVisual);
    $('lamp-stage-mode').hidden=!toggle.hidden;
    if(!isAi)return;
    if(!hasAiVisual){
      $('lamp-canvas').hidden=true;
      $('lamp-2d-overlay').hidden=false;
      $('lamp-stage-foot').hidden=true;
      $('lamp-stage-mode').textContent=aiGeneratingText?'绘制中':'新画布';
      renderAiBlankOrGenerating();
      return;
    }
    const wantLit=aiStageView!=='2d';
    toggle.querySelectorAll('[data-stage-view]').forEach(b=>b.classList.toggle('is-active',b.dataset.stageView===(wantLit?'3d':'2d')));
    if(wantLit&&preview.available){
      $('lamp-canvas').hidden=false;
      $('lamp-2d-overlay').hidden=true;
      $('lamp-stage-foot').hidden=false;
      $('lamp-stage-mode').textContent='3D 预览';
      preview.setActive(true);
    }else if(wantLit&&!preview.available){
      $('lamp-canvas').hidden=true;
      $('lamp-2d-overlay').hidden=false;
      $('lamp-stage-foot').hidden=true;
      $('lamp-stage-mode').textContent='亮灯示意';
      renderLit25DFallback();
    }else{
      $('lamp-canvas').hidden=true;
      $('lamp-2d-overlay').hidden=false;
      $('lamp-stage-foot').hidden=true;
      $('lamp-stage-mode').textContent='2D 微调';
      renderAi2DOverlay();
    }
  }
  $('lamp-stage-view-toggle').querySelectorAll('[data-stage-view]').forEach(btn=>{
    btn.addEventListener('click',()=>{
      aiStageView=btn.dataset.stageView;
      applyAiStageView();
    });
  });
  function setStudioMode(mode){
    studioMode=mode;
    const isAi=mode==='ai';
    $('lamp-mode-manual').classList.toggle('is-active',!isAi);
    $('lamp-mode-manual').setAttribute('aria-selected',String(!isAi));
    $('lamp-mode-ai').classList.toggle('is-active',isAi);
    $('lamp-mode-ai').setAttribute('aria-selected',String(isAi));
    $('lamp-edition').hidden=isAi;
    if(isAi&&currentStep>=0)closeLesson();
    $('lamp-design-controls').hidden=isAi;
    $('lamp-ai-controls').hidden=!isAi;
    if(isAi){
      if(!design.isAgentSSOT)savedManualParams={...params};
      if(lastAiDesign){
        design=lastAiDesign;
        render();
        $('lamp-edition').hidden=true;
        $('lamp-name').textContent=lastAiDesign.form.name;
      }else{
        $('lamp-name').textContent=lastAiTitle||'我的新纸灯';
      }
      applyAiStageView();
    }else{
      $('lamp-2d-overlay').hidden=true;
      $('lamp-canvas').hidden=false;
      $('lamp-stage-view-toggle').hidden=true;
      $('lamp-stage-mode').hidden=false;
      $('lamp-stage-foot').hidden=!preview.available;
      params=normalizeLamp(savedManualParams);
      design=createLampDesign(params);
      render();
    }
  }
  $('lamp-mode-manual').addEventListener('click',()=>setStudioMode('manual'));
  $('lamp-mode-ai').addEventListener('click',()=>setStudioMode('ai'));
  aiController=mountAiPanel($('lamp-ai-controls'),{
    getColor:()=>params.color||'ivory',
    getHeight:()=>Number(params.height||200),
    getWidth:()=>Math.round(Number(params.fullness||1)*100),
    is3DAvailable:()=>Boolean(preview.available),
    setMainStage2D:(svgHtml,titleText,editableList=[])=>{
      lastAiSvg=svgHtml||'';
      lastAiTitle=titleText||'';
      aiEditableList=Array.isArray(editableList)?editableList:[];
      if(aiSelectedEl&&!aiEditableList.some(e=>e.id===aiSelectedEl.id))aiSelectedEl=null;
      if(studioMode==='ai'){
        if(titleText)$('lamp-name').textContent=titleText;
        applyAiStageView();
      }
    },
    onApplySSOTDesign:(ssotDesign)=>{
      lastAiDesign=ssotDesign;
      if(studioMode==='ai'){
        design=ssotDesign;
        render();
        $('lamp-edition').hidden=true;
        $('lamp-name').textContent=ssotDesign.form.name;
        applyAiStageView();
      }
    },
    onClearAiDesign:()=>{
      lastAiDesign=null;lastAiSvg='';lastAiTitle='';aiSelectedEl=null;aiEditableList=[];aiStageView='3d';
      if(studioMode==='ai'){
        $('lamp-name').textContent='我的新纸灯';
        applyAiStageView();
      }
    },
    onGeneratingState:(text)=>{
      aiGeneratingText=text||'';
      if(studioMode==='ai'&&!(lastAiDesign||lastAiSvg))applyAiStageView();
    },
    setStageView:(v)=>{
      aiStageView=v;
      if(studioMode==='ai')applyAiStageView();
    },
    onElementAction:(cb)=>{aiActionHandler=cb;},
    onSelectChange:(cb)=>{aiSelectChangeHandler=cb;},
    clearSelectedElement:()=>{setAiSelection(null);},
    onOpenLibrary:(tab='works')=>openLibrary(tab),
    onPrintCurrentDesign:(includeExtras=false)=>openPrint('full',includeExtras),
    onWorksUpdated:(works,activeId)=>renderLibraryWorks(works,activeId),
    onStartAssembly:()=>{
      if(!lastAiDesign)return;
      design=lastAiDesign;
      render();
      selectStep(0,true);
    },
    toast,
  });
  render();
  return {setActive(value){preview.setActive(value);if(!value)stop();},openAssembly(){selectStep(0,true);},openDesign(){closeLesson();},openLibrary,exportProject(){const legacy=design.body?.id==='hexagon';download(`纹造-${design.body?.name||currentBody().name}纸灯工程.json`,'application/json',JSON.stringify({format:'wenzao.botanical-lamp',version:legacy?2:3,structure:legacy?'hexagon':'faceted',params},null,2));},dispose(){stop();preview.dispose();}};
}
