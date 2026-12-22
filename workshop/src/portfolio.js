import {projects} from './projects.js';
const grid=document.getElementById('project-grid');
const search=document.getElementById('project-search');
const filters=document.getElementById('category-filters');
let selected='全部项目';
const categories=['全部项目',...new Set(projects.map(project=>project.category))];
const element=(tag,className,text)=>{const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=text;return node;};
const introPath=project=>project.introPath||`/projects/${project.id}/`;
function projectCard(project,featured){
  const article=element('article',`project-card${featured?' featured':''}`);
  const cover=element('a','project-cover');cover.href=introPath(project);cover.setAttribute('aria-label',`了解${project.title}项目`);
  const image=element('img');image.src=project.cover;image.alt=project.coverAlt;image.width=560;image.height=350;image.loading='lazy';
  cover.append(image,element('span','cover-label',`${project.year} / ${project.category}`));
  const body=element('div','project-body');const meta=element('div','project-meta');meta.append(element('span','project-subtitle',project.subtitle));
  const status=element('span','project-status',project.status);status.prepend(element('span','status-dot'));meta.append(status);
  const title=element('h3');const titleLink=element('a','',project.title);titleLink.href=introPath(project);title.append(titleLink);
  const tags=element('ul','project-tags');for(const tag of project.tags)tags.append(element('li','',tag));
  const actions=element('div','project-actions');const visit=element('a','project-visit','了解项目');visit.href=introPath(project);visit.append(element('span','','↗'));actions.append(visit);
  body.append(meta,title,element('p','project-tagline',project.tagline),element('p','project-description',project.description),tags,actions,element('p','project-note',project.note));
  article.append(cover,body);return article;
}
function render(){
  const query=search.value.trim().toLocaleLowerCase();
  const visible=projects.filter(project=>(selected==='全部项目'||project.category===selected)&&[project.id,project.title,project.subtitle,project.tagline,project.description,project.category,project.status,project.year,project.note,...project.tags].join(' ').toLocaleLowerCase().includes(query));
  grid.replaceChildren();let usedFeatured=false;
  for(const project of visible){const featured=project.featured&&!usedFeatured;if(featured)usedFeatured=true;grid.append(projectCard(project,featured));}
  document.getElementById('empty-state').hidden=visible.length>0;
  document.getElementById('project-results').textContent=`显示 ${visible.length} 个项目`;
  for(const button of filters.querySelectorAll('button')){const active=button.dataset.category===selected;button.classList.toggle('selected',active);button.setAttribute('aria-pressed',String(active));}
}
for(const category of categories){
  const count=category==='全部项目'?projects.length:projects.filter(project=>project.category===category).length;
  const button=element('button','category-button',category);button.type='button';button.dataset.category=category;button.append(element('span','',String(count).padStart(2,'0')));button.addEventListener('click',()=>{selected=category;render();});filters.append(button);
}
search.addEventListener('input',render);
document.getElementById('clear-search').addEventListener('click',()=>{search.value='';selected='全部项目';render();search.focus();});
const featured=projects.find(project=>project.featured)||projects[0];
if(featured){
  const hero=document.querySelector('.hero-art');
  const image=hero.querySelector('img');image.src=featured.heroCover||featured.cover;image.alt=featured.heroAlt||featured.coverAlt;
  hero.querySelector('figcaption b').textContent=featured.title;
  hero.querySelector('.art-year').textContent=featured.year;
  hero.querySelector('.art-index>span:first-child').textContent=`EXPLORATION / ${String(projects.indexOf(featured)+1).padStart(3,'0')}`;
}
render();
