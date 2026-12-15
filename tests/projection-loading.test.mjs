import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../vendor/three.module.min.js';

// Use the real geometry, texture allocation and shutter logic. Only the
// browser's DOM and network are stubbed, including image load order.
const local = path => new URL('../'+path,import.meta.url).href;
function source(file,extra={}) {
  const text=fs.readFileSync(new URL(local(file)),'utf8')
    .replace(/from '([^']+)'/g,(_,id)=>"from '"+(extra[id]||local(id==='three'?'vendor/three.module.min.js':id))+"'");
  return 'data:text/javascript;base64,'+Buffer.from(text).toString('base64');
}
const element=()=>({
  classList:{toggle(){},contains(){return true;}},dataset:{},style:{setProperty(){}},
  setAttribute(){},hasAttribute(){return false;},toggleAttribute(){},appendChild(){},replaceChildren(){},
  getContext(){return {clearRect(){},drawImage(){}};},
});
globalThis.document={
  hidden:true,documentElement:element(),body:element(),addEventListener(){},
  createElement:()=>({...element(),children:[element(),element(),element()],lastChild:element()})
};
globalThis.location=new URL('https://example.test/?inspect&photo=seattle-rainier#life');
globalThis.matchMedia=()=>({matches:true,addEventListener(){}});
globalThis.innerWidth=1280;
globalThis.innerHeight=800;
globalThis.devicePixelRatio=2;
const projection=source('life-projection.js',{'./life-relief.js?v=7':source('life-relief.js')});
const {createProjection}=await import(projection);

test('a direct link can open before assets arrive, even with the map and first photo missing',async t=>{
  const calls=[];
  t.mock.method(console,'warn',()=>{});
  t.mock.method(THREE.ImageLoader.prototype,'loadAsync',async url=>{
    calls.push(url);
    if(url.endsWith('la-jolla.jpg'))return {width:360,height:558};
    throw new Error('Missing asset');
  });
  t.mock.method(globalThis,'fetch',async ()=>({ok:false,status:404}));
  const projection=await createProjection({life:new THREE.Group(),renderer:{initTexture(){}}});
  projection.camera(new THREE.Matrix4());
  projection.setVisible(true);
  assert.deepEqual(calls,[]);
  assert.equal(document.body.dataset.slide,'blank');
  await projection.warmup();
  projection.update(25);
  assert.deepEqual(calls.map(url=>url.split('/').pop()),['studio-relief.jpg','seattle-rainier-screen.jpg','la-jolla.jpg']);
  assert.equal(document.body.dataset.slide,'la-jolla');
  assert.ok(projection.links.every(link=>!link.enabled()));
  assert.equal(projection.moving,false);
});

test('Life warms only on entry and rapid pin selections reuse decoded frames',async t=>{
  document.hidden=false;
  t.after(()=>{document.hidden=true;});
  const calls=[];
  t.mock.method(THREE.ImageLoader.prototype,'loadAsync',async url=>{
    if(url.includes('/life/'))calls.push(url);
    return {width:800,height:600,async decode(){}};
  });
  t.mock.method(globalThis,'fetch',async ()=>({ok:false,status:404}));
  t.mock.method(console,'warn',()=>{});
  const stage=await createProjection({life:new THREE.Group(),renderer:{initTexture(){}}});
  stage.camera(new THREE.Matrix4());
  await stage.warmup();
  assert.equal(calls.length,1);
  stage.setVisible(true);
  stage.update(0);
  const flush=()=>new Promise(resolve=>setImmediate(resolve));
  await flush();
  assert.equal(new Set(calls).size,5);
  for(const i of [2,4,0,3])stage.links[i].action();
  await flush();
  stage.update(100);
  assert.equal(document.body.dataset.slide,'torres-del-paine');
  stage.step();
  await flush();
  stage.update(200);
  assert.equal(document.body.dataset.slide,'new-york-city');
  assert.equal(calls.length,5);
  stage.setVisible(false);
});

test('autoplay skips a failed frame instead of replaying the same request forever',async t=>{
  t.mock.method(globalThis,'matchMedia',()=>({matches:false,addEventListener(){}}));
  const module=await import(projection+'#autoplay');
  const old=globalThis.location;
  globalThis.location=new URL('https://example.test/?inspect#life');
  t.after(()=>{globalThis.location=old;});
  t.mock.method(THREE.ImageLoader.prototype,'loadAsync',async url=>{
    if(url.includes('seattle'))throw new Error('missing photo');
    return {width:800,height:600};
  });
  t.mock.method(globalThis,'fetch',async ()=>({ok:false,status:404}));
  t.mock.method(console,'warn',()=>{});
  const stage=await module.createProjection({life:new THREE.Group(),renderer:{initTexture(){}}});
  stage.camera(new THREE.Matrix4());
  await stage.warmup();
  document.hidden=false;
  t.after(()=>{document.hidden=true;});
  let advance;
  t.mock.method(globalThis,'setTimeout',(fn,ms)=>{if(ms===6100)advance=fn;});
  stage.setVisible(true);
  stage.update(0);
  stage.update(2000);
  assert.equal(document.body.dataset.slide,'canyonlands');
  await advance();
  stage.update(performance.now()+500);
  assert.equal(document.body.dataset.slide,'la-jolla');
  stage.setVisible(false);
});
