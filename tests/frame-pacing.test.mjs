import test from 'node:test';
import assert from 'node:assert/strict';
import {idleClock,shadowDue,travelClock} from '../frame-pacing.js';
test('a late first frame, background tab or reversal never skips a landing',()=>{
  const clock=travelClock();
  clock.start();
  assert.equal(clock.tick(145),0);
  assert.equal(clock.tick(161),16);
  assert.equal(clock.tick(211),41);
  assert.equal(clock.tick(5800),66);
  assert.equal(clock.tick(5817),83);
  clock.start();
  assert.equal(clock.tick(5850),0);
});

test('a slightly early callback does not turn two display ticks into three',()=>{
  for(const rate of [60,120]){
    const draw=idleClock();
    const frames=[];
    for(let i=0;i<rate*5;i++){
      const ms=500+i*1000/rate+1.2*Math.sin(i*.75);
      if(draw(ms,true))frames.push(i);
    }
    assert.equal(frames.length,150);
    frames.forEach((tick,i)=>assert.equal(tick,i*rate/30));
    assert.ok(draw(5501,true));
    assert.ok(draw(5502,false));
    assert.ok(draw(5503,false));
    assert.ok(draw(9000,true));
    assert.equal(draw(9016,true),false);
  }
});

test('reflection and shadow updates share the budget without starving either',()=>{
  let shadow=0,mirror=0;
  for(let i=1;i<=100;i++){
    const now=1000*i/30,reflect=now-mirror>122;
    if(reflect)mirror=now;
    if(shadowDue(now-shadow,true,false,reflect,false)){
      assert.ok(!reflect);
      assert.ok(now-shadow<=180);
      shadow=now;
    }
    assert.ok(now-shadow<=180);
  }
  assert.ok(shadowDue(0,true,false,true,true));
  assert.ok(shadowDue(200,true,false,true,false));
});
