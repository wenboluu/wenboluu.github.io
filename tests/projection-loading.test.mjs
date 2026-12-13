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
  documentElement:element(),body:element(),addEventListener(){},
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
  assert.deepEqual(calls.map(url=>url.split('/').pop()),['studio-relief.jpg','seattle-rainier.jpg','la-jolla.jpg']);
  assert.equal(document.body.dataset.slide,'la-jolla');
  assert.ok(projection.links.every(link=>!link.enabled()));
  assert.equal(projection.moving,false);
});
