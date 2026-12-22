import {defineConfig} from 'vite';
import {mkdir,rm,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {projects} from './src/projects.js';

function projectIntros(){
  const escapeHtml=value=>String(value).replace(/[&<>\"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',"'":'&#39;'}[char]));
  return {
    name:'project-intro-pages',
    configureServer(server){
      server.middlewares.use((req,_res,next)=>{
        let pathname='';
        try{pathname=new URL(req.url||'/', 'http://localhost').pathname;}catch{}
        const match=/^\/projects\/([a-z0-9-]+)\/?$/.exec(pathname);
        if(match&&projects.some(project=>project.id===match[1]))req.url='/project-template.html';
        next();
      });
    },
    async writeBundle(outputOptions,bundle){
      const templateAsset=bundle['project-template.html'];
      if(!templateAsset||templateAsset.type!=='asset')throw new Error('Project intro template was not emitted.');
      const template=String(templateAsset.source);
      const outDir=path.resolve(outputOptions.dir||'dist');
      for(const project of projects){
        if(!/^[a-z0-9-]+$/.test(project.id))throw new Error(`Unsafe project id: ${project.id}`);
        const html=template
          .replace('data-project-id="__PROJECT_ID__"',`data-project-id="${project.id}"`)
          .replace('__PROJECT_TITLE__',escapeHtml(project.title))
          .replace('__PROJECT_DESCRIPTION__',escapeHtml(project.intro?.lead||project.description||project.title));
        const target=path.join(outDir,'projects',project.id,'index.html');
        await mkdir(path.dirname(target),{recursive:true});
        await writeFile(target,html);
      }
      await rm(path.join(outDir,'project-template.html'),{force:true});
    },
  };
}

export default defineConfig({
  plugins:[projectIntros()],
  server:{
    proxy:{
      '/workshop/api':{
        target:process.env.WENZAO_API_TARGET||'http://127.0.0.1:8767',
        changeOrigin:true,
        rewrite:p=>p.replace(/^\/workshop/,''),
      },
      '/api':{
        target:process.env.WENZAO_API_TARGET||'http://127.0.0.1:8767',
        changeOrigin:true,
      },
    },
  },
  build:{
    rolldownOptions:{
      input:{
        portfolio:fileURLToPath(new URL('./index.html',import.meta.url)),
        workshop:fileURLToPath(new URL('./workshop/index.html',import.meta.url)),
        'project-template':fileURLToPath(new URL('./project-template.html',import.meta.url)),
      },
    },
  },
});
