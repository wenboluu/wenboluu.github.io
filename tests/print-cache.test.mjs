import test from 'node:test';
import assert from 'node:assert/strict';
import {printCache} from '../print-cache.js';

function setup() {
  const jobs=[],active=new Set(),frames=Array.from({length:7},(_,id)=>({id}));
  const refresh=printCache(frames,{
    schedule:fn=>jobs.push(fn),
    prepare:frame=>{assert.ok(!active.has(frame.id));active.add(frame.id);},
    release:frame=>assert.ok(active.delete(frame.id)),
  });
  return {frames,refresh,jobs,active};
}

test('publication uploads are bounded by the clipping window and by one job per frame',()=>{
  const {frames,refresh,jobs,active}=setup();
  frames.forEach(frame=>{frame.wanted=frame.id<3;});
  refresh();
  assert.equal(jobs.length,0);
  for(const frame of frames){frame.ready=true;refresh();}
  for(let size=1;size<=3;size++){
    assert.equal(jobs.length,1);
    jobs.shift()();
    assert.equal(active.size,size);
  }
  assert.equal(jobs.length,0);
  frames.forEach(frame=>{frame.wanted=frame.id>=4;});
  refresh();
  assert.equal(active.size,0);
  while(jobs.length)jobs.shift()();
  assert.deepEqual([...active],[4,5,6]);
});

test('a fast scroll cancels stale uploads and returning rows recover their maps',()=>{
  const {frames,refresh,jobs,active}=setup();
  frames.forEach(frame=>{frame.ready=true;frame.wanted=frame.id<3;});
  refresh();
  jobs.shift()();
  frames.forEach(frame=>{frame.wanted=frame.id===6;});
  refresh();
  jobs.shift()();
  assert.deepEqual([...active],[6]);
  frames[0].wanted=true;
  refresh();
  jobs.shift()();
  assert.deepEqual([...active],[6,0]);
});

test('one failed texture cannot prevent the rest from loading',t=>{
  t.mock.method(console,'warn',()=>{});
  const frames=[0,1].map(id=>({id,ready:true,wanted:true}));
  const jobs=[];
  const refresh=printCache(frames,{
    schedule:fn=>jobs.push(fn),
    prepare:frame=>{if(frame.id===0)throw new Error('decode');},
  });
  refresh();
  while(jobs.length)jobs.shift()();
  assert.ok(!frames[0].cached);
  assert.ok(frames[1].cached);
});
