import {buildAssemblyPlan} from './assembly-plans.js';

export function createAssemblyPlayer({host,stage,trigger,preview,onOpen,onClose}){
  let plan=null,index=0,progress=0,playing=false,continuous=false,segmentOnly=false,stopProgress=1,speed=1,open=false,active=false,frame=0,lastTime=0,hold=0,info=null,lastUI=0,lastUIIndex=-1;
  host.hidden=true;host.className='assembly-lesson';
  host.innerHTML=`<div class="assembly-heading"><div><p class="eyebrow">ONE FACET AT A TIME</p><h2>先折橙色胶舌，再沿同号边拼起来。</h2><p>从 A4 上裁切出的独立三角面片开始。橙色胶舌会绕当前接缝折起；再按同号边对位粘接。动画会展示折舌与拼片动作，真实纸张和胶接仍待试作。</p></div><button id="assembly-close" class="text-button">返回完整模型 ↑</button></div><div class="assembly-layout"><nav id="assembly-steps" class="assembly-steps" aria-label="逐片装配步骤"></nav><section class="assembly-instruction" aria-labelledby="assembly-step-title"><div class="assembly-step-meta"><span id="assembly-step-count"></span><span id="assembly-phase"></span></div><h3 id="assembly-step-title" aria-live="polite"></h3><p id="assembly-step-description"></p><div class="assembly-live-detail" id="assembly-live-detail"></div><label class="assembly-progress-label" for="assembly-progress"><span id="assembly-progress-label-text">装配进度</span><output id="assembly-progress-value">0%</output></label><input id="assembly-progress" class="assembly-progress" type="range" min="0" max="10000" step="1" value="0" aria-label="本步拼片进度"><div class="assembly-main-controls"><button id="assembly-prev">← 上一步</button><button id="assembly-play" class="button primary">播放本步</button><button id="assembly-next">下一步 →</button></div><div class="assembly-fine-controls"><button id="assembly-fold-prev">上一片</button><button id="assembly-fold-next">下一片</button><button id="assembly-replay">重播本步</button><button id="assembly-fit">重新取景</button></div><div class="assembly-options"><button id="assembly-continuous" aria-pressed="false">连续演示全部步骤</button><label>速度<select id="assembly-speed" aria-label="装配演示速度"><option value="0.5">0.5× 慢速</option><option value="1" selected>1× 标准</option><option value="1.5">1.5× 快速</option></select></label></div></section></div><details class="assembly-notice"><summary>关于这份逐片装配演示</summary><p id="assembly-notice-text"></p><p>画面从独立三角片开始；面片号、共享边号和装配树与 A4 纸样一致。画面不模拟纸张厚度、胶水、碰撞或实际接缝强度。</p></details>`;
  const overlay=document.createElement('div');overlay.className='assembly-overlay';overlay.hidden=true;overlay.innerHTML=`<div class="assembly-overlay-copy"><span id="assembly-overlay-count"></span><strong id="assembly-overlay-title"></strong><small id="assembly-overlay-detail"></small></div><div class="assembly-overlay-controls"><button id="assembly-overlay-prev" aria-label="上一个装配步骤">←</button><button id="assembly-overlay-play" aria-label="播放当前装配动作">▶</button><button id="assembly-overlay-next" aria-label="下一个装配步骤">→</button></div>`;stage.append(overlay);
  const $=id=>host.querySelector('#'+id)||overlay.querySelector('#'+id);
  const phaseNames={prepare:'辨认纸面',fold:'折胶舌与拼片',attach:'组件位置示意',inspect:'整体观察'};
  function updateUI(){
    if(!plan)return;const step=plan.steps[index],count=`${String(index+1).padStart(2,'0')} / ${String(plan.steps.length).padStart(2,'0')}`,
      currentPhase=step.action==='fold'&&info?.phase==='close'?'闭合接缝':phaseNames[step.action];
    $('assembly-step-count').textContent=`第 ${count} 步`;$('assembly-overlay-count').textContent=`第 ${count} 步`;$('assembly-phase').textContent=currentPhase;
    if($('assembly-step-title').textContent!==step.title)$('assembly-step-title').textContent=step.title;$('assembly-overlay-title').textContent=step.title;$('assembly-step-description').textContent=step.description;
    const placed=info?Math.min(info.faceCount,(info.completedHinges||0)+1):0,
      closed=info?Math.min(info.closureEdgeCount||0,(info.completedClosureEdges||0)+(progress<1?1:0)):0;
    const detail=step.action==='fold'&&info?.phase==='close'?`${info.partName} · 核对闭合边 ${closed} / ${info.closureEdgeCount}${info.edgeId?` · 当前边号 ${info.edgeId} · 胶舌折起 ${Math.round((info.tabProgress||0)*100)}%`:''}`:step.action==='fold'&&info?`${info.partName} · 已放置 ${placed} / ${info.faceCount} 片${info.faceId?` · 当前面片 ${info.faceId}`:''}${info.edgeId?` · 对接边号 ${info.edgeId} · 胶舌折起 ${Math.round((info.tabProgress||0)*100)}%`:''}`:step.action==='prepare'?'先按组件.面片编号找出基准片；开始后，动画按相同共享边号逐片对位。':step.action==='attach'?'组件保持形状，移动到完整造型中的相对位置。':'拖动模型，检查轮廓与各组件的位置。';
    $('assembly-live-detail').textContent=detail;$('assembly-overlay-detail').textContent=step.action==='fold'&&info?.phase==='close'?`${info?.partName||''} · 闭合边 ${closed} / ${info?.closureEdgeCount||0} · 胶舌 ${Math.round((info?.tabProgress||0)*100)}%`:step.action==='fold'?`${info?.partName||''} · 已放置 ${placed} / ${info?.faceCount||0} 片 · 胶舌 ${Math.round((info?.tabProgress||0)*100)}%`:`${Math.round(progress*100)}% · ${currentPhase}`;
    const motion=step.action==='fold'||step.action==='attach';$('assembly-progress').disabled=!motion;$('assembly-progress').setAttribute('aria-label',motion?'本步装配进度':'观察时间进度');$('assembly-progress-label-text').textContent=motion?'装配进度':'观察时间';$('assembly-replay').disabled=!motion;
    $('assembly-progress').value=Math.round(progress*10000);$('assembly-progress-value').textContent=`${Math.round(progress*100)}%`;
    $('assembly-play').textContent=playing?'暂停':step.action==='prepare'?'开始装配':step.action==='inspect'?'返回完整模型':step.action==='fold'?'折舌并拼片':'播放本步';$('assembly-overlay-play').textContent=playing?'Ⅱ':step.action==='inspect'?'✓':'▶';$('assembly-overlay-play').setAttribute('aria-label',playing?'暂停当前装配动作':step.action==='inspect'?'结束步骤并查看完整模型':step.action==='fold'?'播放当前纸片':'播放当前装配动作');
    for(const id of ['assembly-prev','assembly-overlay-prev'])$(id).disabled=index===0;
    for(const id of ['assembly-next','assembly-overlay-next'])$(id).disabled=index===plan.steps.length-1;
    $('assembly-fold-prev').textContent=step.action==='fold'&&info?.phase==='close'?'上一边':'上一片';$('assembly-fold-next').textContent=step.action==='fold'&&info?.phase==='close'?'下一边':'下一片';
    $('assembly-fold-prev').disabled=step.action!=='fold'||progress<=0;$('assembly-fold-next').disabled=step.action!=='fold'||progress>=1;
    $('assembly-continuous').setAttribute('aria-pressed',String(playing&&continuous));$('assembly-continuous').textContent=playing&&continuous?'暂停连续演示':'连续演示全部步骤';
    host.querySelectorAll('[data-assembly-step]').forEach(button=>{const selected=Number(button.dataset.assemblyStep)===index;button.setAttribute('aria-current',selected?'step':'false');button.classList.toggle('completed',Number(button.dataset.assemblyStep)<index);});
    trigger.setAttribute('aria-expanded',String(open));trigger.textContent=open?'收起拼片步骤':'逐步折舌 · 3D 拼装';
  }
  function apply(force=true){if(!open||!plan)return;info=preview.setAssembly(plan,index,progress);const now=performance.now();if(force||lastUIIndex!==index||progress>=1||now-lastUI>80){updateUI();lastUI=now;lastUIIndex=index;}}
  function pause(){playing=false;continuous=false;segmentOnly=false;stopProgress=1;lastTime=0;hold=0;cancelAnimationFrame(frame);frame=0;updateUI();}
  function selectStep(next,{play=false,all=false}={}){
    pause();index=Math.max(0,Math.min(plan.steps.length-1,next));progress=0;apply();
    const button=host.querySelector(`[data-assembly-step="${index}"]`);if(button)$('assembly-steps').scrollLeft=Math.max(0,button.offsetLeft-$('assembly-steps').clientWidth/3);
    if(play)start(all);
  }
  function tick(time){
    if(!playing||!open||!active||document.hidden){pause();return;}
    const elapsed=lastTime?Math.min((time-lastTime)/1000,.15):0;lastTime=time;const step=plan.steps[index];
    const duration=segmentOnly?Math.max(1,info?.globalTotal||1)*1.25:step.action==='fold'?Math.max(step.duration,Math.min(24,(info?.globalTotal||0)/10)):step.duration;
    if(progress<1){progress=Math.min(1,progress+elapsed*speed/duration);if(segmentOnly)progress=Math.min(progress,stopProgress);apply(false);}
    if(segmentOnly&&progress>=stopProgress-1e-8){pause();return;}
    if(progress>=1){if(!continuous||index===plan.steps.length-1){pause();return;}hold+=elapsed;if(hold>=.65){hold=0;index++;progress=0;apply();}}
    frame=requestAnimationFrame(tick);
  }
  function start(all=false){
    if(!open||!plan)return;if(playing){if(all&&!continuous){continuous=true;segmentOnly=false;stopProgress=1;updateUI();return;}pause();return;}
    if(plan.steps[index].action==='inspect'&&!all){toggle(false);return;}
    if(index===0&&!all){index=1;progress=0;apply();}
    if(progress>=1){if(all&&index<plan.steps.length-1){index++;progress=0;}else progress=0;apply();}
    continuous=all;segmentOnly=!all&&plan.steps[index].action==='fold';stopProgress=1;
    if(segmentOnly){const total=info?.globalTotal||0,cursor=info?.globalCursor??progress*total;if(total>0)stopProgress=Math.min(1,(Math.min(total,Math.floor(cursor+1e-6)+1))/total);else segmentOnly=false;}
    playing=true;lastTime=0;hold=0;updateUI();frame=requestAnimationFrame(tick);
  }
  function toggle(value=!open){
    if(!plan||!preview.available)return;pause();open=value;host.hidden=!open;overlay.hidden=!open;stage.classList.toggle('is-folding',open);stage.parentElement.classList.toggle('showing-steps',open);
    const renderLabel=stage.querySelector('.sculpture-render-label');if(renderLabel)renderLabel.textContent=open?'独立面片逐片对边示意 · 纸样待试作':'实时三维造型 · 装配待试制';
    if(open){onOpen?.();index=0;progress=0;apply();stage.scrollIntoView({behavior:'auto',block:'start'});}else{preview.setAssembly(null);onClose?.();}
    updateUI();
  }
  trigger.addEventListener('click',()=>toggle());$('assembly-close').addEventListener('click',()=>toggle(false));
  for(const id of ['assembly-prev','assembly-overlay-prev'])$(id).addEventListener('click',()=>selectStep(index-1,{play:true}));
  for(const id of ['assembly-next','assembly-overlay-next'])$(id).addEventListener('click',()=>selectStep(index+1,{play:true}));
  for(const id of ['assembly-play','assembly-overlay-play'])$(id).addEventListener('click',()=>start(false));
  $('assembly-continuous').addEventListener('click',()=>start(true));$('assembly-replay').addEventListener('click',()=>selectStep(index,{play:true}));
  $('assembly-progress').addEventListener('input',()=>{const nextProgress=Number($('assembly-progress').value)/10000;pause();progress=nextProgress;apply();});
  $('assembly-speed').addEventListener('change',()=>{speed=Number($('assembly-speed').value);});
  for(const [id,direction] of [['assembly-fold-prev',-1],['assembly-fold-next',1]])$(id).addEventListener('click',()=>{pause();const total=info?.globalTotal||1,cursor=info?.globalCursor??progress*total;progress=Math.max(0,Math.min(1,(direction>0?Math.floor(cursor+1e-6)+1:Math.ceil(cursor-1e-6)-1)/total));apply();});
  $('assembly-fit').addEventListener('click',()=>preview.view(plan.steps[index].action==='prepare'?'top':plan.steps[index].action==='fold'?'fold':plan.steps[index].camera));
  const visibility=()=>{if(document.hidden)pause();};document.addEventListener('visibilitychange',visibility);
  if(!preview.available)trigger.disabled=true;
  return {
    setModel(model){pause();plan=buildAssemblyPlan(model);index=0;progress=0;$('assembly-notice-text').textContent=plan.notice;$('assembly-steps').replaceChildren();
      for(const [i,step] of plan.steps.entries()){const button=document.createElement('button');button.dataset.assemblyStep=i;const number=document.createElement('span');number.textContent=String(i+1).padStart(2,'0');const title=document.createElement('strong');title.textContent=step.title;const kind=document.createElement('small');kind.textContent=phaseNames[step.action];button.append(number,title,kind);button.addEventListener('click',()=>selectStep(i,{play:false}));$('assembly-steps').append(button);}
      if(open)apply();updateUI();
    },
    setActive(value){active=value;if(!value)pause();},isOpen:()=>open,open:()=>toggle(true),close:()=>toggle(false),dispose(){pause();overlay.remove();document.removeEventListener('visibilitychange',visibility);},
  };
}
