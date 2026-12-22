import {projects} from './projects.js';

const routeId=location.pathname.match(/^\/projects\/([a-z0-9-]+)\/?$/)?.[1];
const bodyId=document.body.dataset.projectId;
const id=(bodyId&&bodyId!=='__PROJECT_ID__'?bodyId:undefined)||routeId||new URLSearchParams(location.search).get('project');
const project=projects.find(item=>item.id===id);
if(!project){
  document.title='项目暂不可用';
  document.querySelector('main').innerHTML='<section class="missing"><p class="eyebrow">PROJECT NOT FOUND</p><h1>这个项目暂时不可用。</h1><p>请检查项目地址，或稍后再试。</p></section>';
}else{
  const detail=project.intro||{};
  const setText=(selector,value)=>{const node=document.querySelector(selector);if(node)node.textContent=value||'';};
  document.title=`${project.title} — 项目介绍`;
  document.querySelector('meta[name="description"]').content=detail.lead||project.description;
  setText('#project-index',String(projects.indexOf(project)+1).padStart(3,'0'));
  setText('#project-year',project.year);setText('#art-year',project.year);
  setText('#project-subtitle',project.subtitle);setText('#project-category',`${project.category} / ${project.status}`);
  setText('#project-title',project.tagline);setText('#project-lead',detail.lead||project.description);
  setText('#project-overview',detail.overview||project.description);setText('#project-status',detail.status||project.note);
  setText('#art-caption',project.title);setText('#footer-title',`${project.title} · ${project.subtitle}`);
  setText('#footer-year',project.year);setText('#next-copy',project.nextCopy||`进入${project.title}，查看实际交互与当前功能。`);
  setText('.next-step h2',project.nextTitle||'继续，亲自试一试。');
  const art=document.querySelector('#project-art');art.src=project.heroCover||project.cover;art.alt=project.heroAlt||project.coverAlt||project.title;
  const launch=document.querySelector('#launch-project');launch.href=project.href;document.querySelector('#bottom-launch').href=project.href;
  for(const link of [launch,document.querySelector('#bottom-launch')]){link.rel='noreferrer';link.referrerPolicy='no-referrer';link.replaceChildren(document.createTextNode(`${project.launchLabel||'进入项目'} `));const arrow=document.createElement('span');arrow.textContent='↗';link.append(arrow);}
  const planLink=document.querySelector('#read-plan');planLink.hidden=!project.notes;if(project.notes)planLink.href=project.notes;
  if(project.notesLabel)planLink.firstChild.textContent=`${project.notesLabel} `;
  const tags=document.querySelector('#project-tags');for(const tag of project.tags||[]){const item=document.createElement('span');item.textContent=tag;tags.append(item);}
  const sections=document.querySelector('#project-sections');
  for(const [index,section] of (detail.sections||[]).entries()){
    const article=document.createElement('section');article.className='detail-section';if(index===3)article.id='validation';
    const aside=document.createElement('div');aside.className='detail-section-meta';
    const eyebrow=document.createElement('p');eyebrow.className='eyebrow';eyebrow.textContent=section.eyebrow||`0${index+1} / PROJECT`;aside.append(eyebrow);
    const body=document.createElement('div');body.className='detail-section-body';
    const heading=document.createElement('h2');heading.textContent=section.title||'';body.append(heading);
    const paragraph=document.createElement('p');paragraph.textContent=section.body||'';body.append(paragraph);
    if(section.items?.length){const list=document.createElement('ul');for(const text of section.items){const item=document.createElement('li');item.textContent=text;list.append(item);}body.append(list);}
    article.append(aside,body);sections.append(article);
  }
}
