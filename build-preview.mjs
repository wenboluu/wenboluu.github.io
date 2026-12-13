import {build} from 'esbuild';
import {readFile,writeFile,cp,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {packTable,unpackTable} from './tools/light-table.mjs';
const lighting={name:'lossless-ltc',setup(builder){
  builder.onLoad({filter:/vendor\/ltc\.js$/},async ({path})=>{
    const source=await readFile(path,'utf8');
    const raw=Buffer.from(source.match(/const LTC = '([^']+)'/)[1],'base64');
    const packed=packTable(raw);
    if(!Buffer.from(unpackTable(packed).buffer).equals(raw))throw Error('Lighting table mismatch');
    return {contents:source.replace(/const LTC = '[^']+';/,unpackTable.toString())
      .replace(/const bin = atob[\s\S]*?new Uint16Array\(u8.buffer\)/,`const half=unpackTable('${packed}')`)};
  });
}};
const out='preview';
await mkdir(out,{recursive:true});
const worker=(await build({entryPoints:['arm-worker.js'],bundle:true,minify:true,write:false})).outputFiles[0].text;
const pages=process.argv.includes('--pages');
const names=pages?{entryNames:'gallery-[name]-[hash]',chunkNames:'gallery-[name]-[hash]'}:{};
const options={...names,plugins:[lighting],bundle:true,minify:true,format:'esm',splitting:true,outdir:out,metafile:true,
  alias:{three:resolve('vendor/three.module.min.js')},target:'es2022'};
const result=await build({...options,entryPoints:['scene.js','variants/curve.js','variants/corner.js','variants/partitions.js']});
const links=new Set();
function preload(path,group=links){
  if(links.has(path)||group.has(path))return;
  group.add(path);
  for(const file of result.metafile.outputs[path].imports)if(file.kind==='import-statement')preload(file.path,group);
}
const entries=Object.keys(result.metafile.outputs);
const entry=entries.find(file=>result.metafile.outputs[file].entryPoint==='scene.js');
preload(entry);
const gallery=new Set();
for(const path of Object.keys(result.metafile.outputs)){
  if(/\/(?:gallery-)?(transition|curve)-/.test(path)) preload(path,gallery);
}
let html=await readFile('source.html','utf8');
const css=await Promise.all([...html.matchAll(/<link rel="stylesheet" href=".\/(.*?\.css)\?/g)].map(m=>readFile(m[1],'utf8')));
const style=(await build({stdin:{contents:css.join('\n'),loader:'css'},minify:true,write:false})).outputFiles[0].text;
// Small social glyphs share the first response instead of occupying four connections.
for(const icon of ['mail','school','github','linkedin']){
  const path='./assets/icons/'+icon+'.svg';
  const uri='data:image/svg+xml;base64,'+(await readFile(path)).toString('base64');
  html=html.replace('src="'+path+'"','src="'+uri+'"');
}
html=html.replace(/  <link rel="stylesheet".*\n/g,'').replace(/  <script type="importmap".*\n/,'')
 .replace(/      \/\/ Discover deep[\s\S]*?      if \(\['#research'/,"      if (['#research'")
 .replace('<link rel="preload" href="./assets/portrait-full.webp" as="image">','')
 .replaceAll('src="./assets/portrait-full.webp"', 'data-portrait="./assets/portrait-full.webp"')
 .replace(/\.\/scene\.js\?v=\d+/, './'+entry.slice(8))
 .replace('  <meta name="description"', '<script>if(!new URLSearchParams(location.search).has("static")){for(const p of '+JSON.stringify([...links].map(p=>p.slice(8)))+'){const l=document.createElement("link");l.rel="modulepreload";l.href=p;document.head.append(l)}}</script>  <meta name="description"')
 .replace('  <meta name="description"',`  <style>${style}</style>
  <script>
  if(!new URLSearchParams(location.search).has('static') && HTMLScriptElement.supports?.('importmap')){
    window.preloadGallery=()=>{
      for(const path of ${JSON.stringify([...gallery].map(path=>path.slice(8)))}){
        const link=document.createElement('link');
        link.rel='modulepreload';
        link.href=path;
        document.head.append(link);
      }
    };
    const query=new URLSearchParams(location.search);
    if(query.get('mesh')!=='offline'&&window.Worker){
      const launch=()=>{
      if(window.armStarted)return;
      window.armMeshStart=performance.now();
      const url=URL.createObjectURL(new Blob([${JSON.stringify(worker)}],{type:'text/javascript'}));
      const n=Math.max(1,Math.min(4,(navigator.hardwareConcurrency||4)-1));
      window.earlyArmWorkers=Array.from({length:n},(_,k)=>{
        const w=new Worker(url);
        w.early=[];
        w.onmessage=e=>w.early.push(e.data);
        w.onerror=e=>w.failed=e;
        const jobs=[3,1,2,5,4,0,6,7,-1].filter((_,i)=>i%n===k).map(index=>({index,name:index<0?'finger':'link'+index}));
        w.postMessage({jobs});
        return w;
      });
      URL.revokeObjectURL(url);
      };
      if(query.get('cold')==='1'||!window.caches){try{launch()}catch{}}
      else caches.open('wl-arm-mesh').then(c=>c.keys()).then(keys=>{if(!keys.length)launch()}).catch(()=>{});
    }
    window.earlyShark=fetch('./assets/models/blahaj.bin').then(r=>r.arrayBuffer());
    window.earlyShark.catch(()=>{});
    const loadCharms=()=>{
    for(const image of ['color.jpg','normal.jpg','teeth.png']){
      const i=new Image();i.crossOrigin='anonymous';i.src='./assets/models/blahaj-'+image;
    }
    };
    window.loadPortrait=()=>{
      if(document.querySelector(".reading-photo")?.getAttribute("src"))return;
      document.querySelectorAll('[data-portrait]').forEach(img=>img.src=img.dataset.portrait);
      loadCharms();
    };
    setTimeout(window.loadPortrait,130);
  }
  </script>
  <meta name="description"`)
 .replace(/<img class="reading-photo"[^>]+>/,img=>img+'<noscript><style>[data-portrait]{display:none!important}</style>'+img.replace('data-portrait','src')+'</noscript>')
 .replace('</body>',`<script>if(!window.loadPortrait)document.querySelectorAll('[data-portrait]').forEach(img=>img.src=img.dataset.portrait)</script>
</body>`);
await writeFile(out+'/index.html',html);
await writeFile(out+'/arm-worker.js',worker);
await cp('assets',out+'/assets',{recursive:true});
await cp('data',out+'/data',{recursive:true});
if(pages){
  // Copy only this build's module graph, never local experiments in preview/.
  for(const file of entries)await cp(file,file.slice(8));
  await writeFile('index.html',html);
}
console.log([...links]);
