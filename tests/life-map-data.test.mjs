import {photoCrop,photoQueue} from '../life-photos.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {LIFE_STORIES,LIFE_PIN_GROUPS,mapPoint,clipMapRing,MAP_BOUNDS,layOutPrints} from '../life-stories.js';
test('the five photographs follow the travel sequence and have distinct map locations',()=>{
 assert.deepEqual(LIFE_STORIES.map(s=>s.id),['canyonlands','seattle-rainier','la-jolla','torres-del-paine','new-york-city']);
 assert.equal(LIFE_PIN_GROUPS.length,5);
 for(const story of LIFE_STORIES){
   const [x,z]=mapPoint(...story.coordinate);
   assert.ok(Math.abs(x)<=2.9&&Math.abs(z-.35)<=1.48);
   assert.ok(!story.sample&&story.note&&story.title);
   const photo=fs.readFileSync(new URL('../'+story.photo,import.meta.url));
   assert.equal(photo.includes('Exif\x00\x00'),false);
   assert.equal(photo.includes('http://ns.adobe.com/xap'),false);
 }
 assert.ok(mapPoint(-73,-50.5)[1]>mapPoint(-119,37)[1]);
});
test('all raised coastline polygons remain finite and inside the map bounds',()=>{
 const geography=JSON.parse(fs.readFileSync(new URL('../assets/maps/land-110m.geojson',import.meta.url)));
 let rings=0;
 for(const f of geography.features)for(const polygon of f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates)for(const ring of polygon){
  const clipped=clipMapRing(ring);if(clipped.length)rings++;
  for(const[lon,lat]of clipped){assert.ok(Number.isFinite(lon)&&Number.isFinite(lat));assert.ok(lon>=MAP_BOUNDS.west-1e-9&&lon<=MAP_BOUNDS.east+1e-9);assert.ok(lat>=MAP_BOUNDS.south-1e-9&&lat<=MAP_BOUNDS.north+1e-9);}
 }
 assert.ok(rings>10);
});

test('each photograph has a separate print anchored to its geographic tack',()=>{
  const {pins,prints}=layOutPrints();
  assert.equal(pins.length,LIFE_STORIES.length);
  assert.equal(prints.length,LIFE_STORIES.length);
  for(const {pin,stories,angle,ax,az,cx,cz} of prints){
    assert.equal(stories.length,1);
    assert.ok(Math.abs(cx+ax*Math.cos(angle)+az*Math.sin(angle)-pin.x)<1e-9);
    assert.ok(Math.abs(cz-ax*Math.sin(angle)+az*Math.cos(angle)-pin.z)<1e-9);
    const [x,z]=mapPoint(...stories[0].coordinate);
    assert.ok(Math.hypot(pin.x-x,pin.z-z+.35)<.03);
  }
});

test('crowded coordinates stay selectable in piles, even at the limits of the plate',()=>{
  const coordinates=[[-180,90],[180,90],[-180,-90],[180,-90],[0,0],[100,45],[140,-25]];
  const stories=coordinates.flatMap(coordinate=>Array.from({length:20},()=>({coordinate})));
  const {pins,prints}=layOutPrints(stories);
  assert.equal(pins.length,coordinates.length);
  assert.ok(prints.length<stories.length);
  assert.equal(new Set(prints.flatMap(p=>p.stories)).size,stories.length);
  for(const {angle,cx,cz} of prints){
    for(const u of [-.29,.29])for(const v of [-.41,.41]){
      assert.ok(Math.abs(cx+u*Math.cos(angle)+v*Math.sin(angle))<3.27);
      assert.ok(Math.abs(cz-u*Math.sin(angle)+v*Math.cos(angle))<1.78);
    }
  }
});

test('distant photographs do not stack above one another',()=>{
  const {prints}=layOutPrints([[-125,55],[-60,-35],[80,50],[135,-32]].map(coordinate=>({coordinate})));
  assert.equal(prints.length,4);
  for(const p of prints)assert.equal(p.layer,0);
});

test('shared portrait crop keeps a landscape focal point inside the frame without stretching',()=>{
  const story={photo:'./assets/life/photo.webp'};
  assert.deepEqual(photoCrop(story,2400,1200),[800,0,800,1200]);
  assert.deepEqual(photoCrop({...story,focus:[.75,.1]},2400,1200),[1400,0,800,1200]);
  assert.deepEqual(photoCrop({...story,focus:[1,1]},2400,1200),[1600,0,800,1200]);
  assert.deepEqual(photoCrop({...story,focus:[0,1]},600,1600),[0,700,600,900]);
  assert.deepEqual(photoCrop({...story,focus:[.75,.1]},600,300),[350,0,200,300]);
  for(let panel=0;panel<4;panel++)assert.deepEqual(photoCrop({panel},2048,768),[512*panel,0,512,768]);
});

test('local originals decode two at a time, sharing work and prioritizing the selected photo',async()=>{
  const started=[],release={};
  const request=photoQueue(path=>new Promise(resolve=>{
    started.push(path);release[path]=resolve;
  }));
  const pending=['a','b','c','d'].map(path=>request(path));
  assert.equal(request('d',true),pending[3]);
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(started,['a','b']);
  release.a('A');
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(started,['a','b','d']);
  release.b('B');
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(started,['a','b','d','c']);
  release.d('D');release.c('C');
  assert.deepEqual(await Promise.all(pending),['A','B','C','D']);
});
