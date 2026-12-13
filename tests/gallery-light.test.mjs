import test from 'node:test';
import assert from 'node:assert/strict';
import {lightClock,galleryLight} from '../gallery-light.js';

test('lighting reversals start at the current exposure and never overshoot',()=>{
  const clock=lightClock(0);
  clock.to(1,0);
  const mid=clock.sample(825);
  assert.equal(mid,.5);
  clock.to(0,825);
  assert.equal(clock.sample(825),mid);
  const darker=clock.sample(1140);
  assert.ok(darker>0 && darker<mid);
  clock.to(1,1140);
  for(let t=1140,last=darker;t<3200;t+=5) {
    const now=clock.sample(t);
    assert.ok(now>=last&&now<=1);
    last=now;
  }
  assert.equal(clock.active,false);
  clock.to(0,3300,true);
  assert.equal(clock.sample(3300),0);
  assert.equal(clock.active,false);
});

test('a reduced motion switch updates every room even when persistence is blocked',()=>{
  const attrs=new Map(),events={};
  const root={dataset:{},setAttribute:k=>attrs.set(k,true),removeAttribute:k=>attrs.delete(k),hasAttribute:k=>attrs.has(k)};
  const button={setAttribute:(k,v)=>attrs.set(k,v),addEventListener:(k,v)=>events[k]=v};
  globalThis.document={documentElement:root,querySelector:s=>s.startsWith('#')?button:{}};
  globalThis.location=new URL('http://localhost/#life');
  globalThis.window=globalThis;
  globalThis.localStorage={setItem(){throw Error('blocked')}};
  const room=[],guide=[],motion=[];
  const light=galleryLight({reduced:{matches:true},studio:{setTwilight:t=>room.push(t)},
    transition:{setTwilight:t=>guide.push(t),noticeLight:(t,on)=>motion.push(on),refreshInk(){}},interrupt(){}});
  for(const i of [1,0]){
    events.click();
    assert.ok(light.active);
    light.step(performance.now());
    assert.equal(light.active,false);
    assert.equal(root.dataset.theme,i?'dusk':'day');
    assert.equal(attrs.get('aria-pressed'),String(!!i));
  }
  assert.deepEqual(room,[1,0]);
  assert.deepEqual(room,guide);
  assert.deepEqual(motion,[false,false]);
});

test('system changes animate until overridden and matching the OS restores automatic lighting',()=>{
  const events={}, attrs=new Set();
  const root={dataset:{followSystem:'true'},setAttribute:k=>attrs.add(k),removeAttribute:k=>attrs.delete(k),hasAttribute:k=>attrs.has(k)};
  const button={setAttribute(){},addEventListener:(k,v)=>events[k]=v};
  const system={matches:true,addEventListener:(k,v)=>events[k]=v};
  globalThis.window={matchMedia:()=>system};
  globalThis.document={documentElement:root,querySelector:s=>s.startsWith('#')?button:{}};
  globalThis.location=new URL('http://localhost/');
  const light=galleryLight({reduced:{matches:false},studio:{setTwilight(){}},
    transition:{setTwilight(){},noticeLight(){},refreshInk(){}},interrupt(){}});
  const finish=()=>light.step(performance.now()+2000);
  assert.ok(light.active);
  finish();
  assert.equal(root.dataset.theme,'dusk');
  events.click();finish();
  system.matches=false;events.change();
  system.matches=true;events.change();
  assert.equal(light.active,false);
  events.click();finish();
  system.matches=false;events.change();finish();
  assert.equal(root.dataset.theme,'day');
});
