import test from 'node:test';
import assert from 'node:assert/strict';
import {createNavigation} from '../gallery-navigation.js';

function gallery(url='https://example.test/#research') {
  function el(dataset={}) {
    const attrs={}, handlers={};
    return {
      dataset, style:{}, attrs, classList:{toggle(){}}, offsetWidth:60, offsetLeft:0,
      getAttribute:key=>attrs[key], setAttribute:(key,v)=>attrs[key]=v, removeAttribute:key=>delete attrs[key],
      addEventListener:(key,fn)=>handlers[key]=fn,
      fire:(key,event={})=>handlers[key]({button:0,preventDefault(){},...event})
    };
  }
  const tabs=[el(),el(),el()],arrows=[el({step:'-1'}),el({step:'1'})],home=el(),scene=el(),win=el();
  const trips=[],scrolls=[],history=[];
  const scrollElement={contains:target=>target===scrollElement,scrollBy:v=>scrolls.push(v.top),clientHeight:480};
  Object.assign(globalThis,{
    document:{body:el(),querySelectorAll:key=>key.includes('header')?tabs:arrows,
      querySelector:()=>home,getElementById:()=>scene},
    addEventListener:win.addEventListener,
    location:new URL(url),
    history:{pushState:(_,__,url)=>{history.push(url.hash);globalThis.location=url;}},
  });
  const nav=createNavigation({travel:(...args)=>trips.push(args),papers:{scrollElement}});
  nav.render(nav.initial,false);
  return {nav,win,arrows,tabs,home,scrollElement,trips,scrolls,history};
}

test('bookmarks from the original homepage take priority over a preview position',()=>{
  for(const [hash,index] of [['home',0],['contact',0],['publications',1]]){
    const {nav}=gallery('https://example.test/?position=2#'+hash);
    assert.equal(nav.initial,index);
  }
});

test('vertical gestures never change stations, including after reaching the archive',()=>{
  const {win,scrollElement,trips,scrolls}=gallery();
  for(const target of [scrollElement,document.body]){
    win.fire('wheel',{target,deltaX:45,deltaY:640});
  }
  win.fire('wheel',{deltaX:320,deltaY:0,ctrlKey:true});
  assert.deepEqual(trips,[]);
  assert.deepEqual(scrolls,[640]);
});

test('intentional horizontal gesture changes rooms once, even with an inertial tail',()=>{
  const {nav,win,trips,arrows}=gallery('https://example.test/');
  assert.ok(arrows[0].hidden && !arrows[1].hidden);
  for (const deltaX of [25,25,28,100,110,40,10]) {
    win.fire('wheel',{deltaX,deltaY:3});
    if(trips.length) nav.render(1,false);
  }
  assert.deepEqual(trips,[[1,'edge']]);
  assert.equal(arrows[1].attrs['aria-label'],'Go to Life');
  assert.equal(arrows[0].attrs['aria-label'],'Go to About');
});

test('hash links, retargeting mid-trip and browser history agree with the navigation',()=>{
  const {nav,tabs,home,arrows,win,trips,history}=gallery('https://example.test/?position=1#life');
  assert.equal(nav.initial,2);
  assert.ok(!arrows[0].hidden && arrows[1].hidden);
  tabs[1].fire('click',{metaKey:true});
  home.fire('click');
  nav.render(.65,true);
  tabs[1].fire('click');
  nav.render(1,false);
  assert.equal(tabs[1].attrs['aria-current'],'page');
  assert.equal(location.search,'');
  location.hash='#about';
  win.fire('popstate');
  win.fire('hashchange');
  assert.deepEqual(trips,[[0,'nav'],[1,'nav'],[0,'nav']]);
  assert.deepEqual(history,['#about','#research']);
});

test('keyboard autorepeat does not skip a room, and vertical keys still read the papers',()=>{
  const {nav,win,trips,scrolls}=gallery('https://example.test/#about');
  const press=(key,repeat=false)=>win.fire('keydown',{key,repeat,target:{closest:()=>null}});
  press('ArrowRight');
  nav.render(1,false);
  press('ArrowRight',true);
  press('PageDown');
  press('ArrowLeft');
  assert.deepEqual(trips,[[1,'edge'],[0,'edge']]);
  assert.deepEqual(scrolls,[480*.87]);
});
