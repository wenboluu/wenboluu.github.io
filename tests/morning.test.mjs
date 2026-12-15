import {test} from 'node:test';
import assert from 'node:assert/strict';
import {duration,opening} from '../opening-morning.js';
import {BASE,JOINTS,REST_GUESS,cardToWorld,forward,goalFrame,solveIK} from '../kinematics.js';
import {HERO_REST_DZ} from '../hero-motion.js';

const ready=solveIK(REST_GUESS,goalFrame([0,0,0,0,0]),{rest:REST_GUESS,iterations:400,nullGain:.02});
const rest=solveIK(ready,goalFrame([0,0,HERO_REST_DZ,0,0]),{rest:ready,iterations:200});
const ctx={rest,base:BASE,home:[.70,0,.38],start:[2.35,0,.75]};

test('morning lift stays in joint limits, clears the pendants and settles at idle',()=>{
  let previous=opening(0,ctx);
  let hops=0;
  for(let i=1;i<120*duration;i++){
    const pose=opening(i/120,ctx);
    const {joints,lamp}=pose;
    joints.forEach((q,k)=>{
      const {limit,vmax}=JOINTS[k];
      assert.ok(q>=limit[0] && q<=limit[1]);
      assert.ok(Math.abs(q-previous.joints[k])*120<=vmax);
    });
    const fk=forward(joints);
    for(const x of [-.20,.17]) assert.ok(cardToWorld(fk,[x,-.46,0])[1]>.50);
    const last=previous.lamp;
    if(!last.hopHeight && lamp.hopHeight)hops++;
    if(!last.hopHeight && !lamp.hopHeight)assert.ok(Math.hypot(lamp.x-last.x,lamp.z-last.z)<1e-7);
    assert.ok(Math.hypot(lamp.x-BASE[0],lamp.z-BASE[2])>.35);
    previous=pose;
  }
  assert.equal(hops,3);
  assert.deepEqual(previous.joints,rest);
  assert.deepEqual([previous.lamp.x,previous.lamp.hopHeight,previous.lamp.z],ctx.home);
  assert.equal(opening(duration,ctx),null);
});

import {armRelease} from '../opening-morning.js';
import {wakePosture} from '../hero-motion.js';
import {stepNullSpace,poseError} from '../kinematics.js';

test('shoulder stretches and relaxes across the lamp handoff without pulling the portrait',()=>{
  const goal=goalFrame([0,0,HERO_REST_DZ,0,0]);
  const idle=solveIK(rest,goal,{nullGain:0,damping:.001});
  const origin=forward(idle),card=cardToWorld(origin,[0,0,0]);
  for(const fps of [30,60,120]){
    let q=idle,peak=0,drift=0,elbow=0,change=0;
    for(let i=0;i<=2*fps;i++){
      const age=i/fps,prev=q;
      const offset=wakePosture(age);
      q=solveIK(prev,goal,{rest:ready,iterations:4,nullGain:0,dt:1/fps});
      q=stepNullSpace(q,goal,{preferred:idle.map((v,k)=>v+offset[k]),dt:1/fps});
      const fk=forward(q);
      const delta=Math.max(...q.map((v,k)=>Math.abs(v-prev[k])));
      peak=Math.max(peak,delta);
      drift=Math.max(drift,Math.hypot(...cardToWorld(fk,[0,0,0]).map((v,k)=>v-card[k])));
      elbow=Math.max(elbow,Math.hypot(...fk.frames[3].p.map((v,k)=>v-origin.frames[3].p[k])));
      if(Math.abs(age+armRelease-duration)<1/fps)change=Math.max(change,delta);
      assert.ok(poseError(fk,goal).rot<3e-5);
    }
    console.log({fps,peakDeg:peak*180/Math.PI,handoffDeg:change*180/Math.PI,elbow,drift});
    assert.ok(peak<.14/fps && drift<.00003 && elbow>.012);
    assert.ok(Math.abs(q[2]-idle[2])<.065);
  }
});

test('lamp taps twice, looks up, acknowledges the lift and only then leaves',()=>{
  const pose=t=>opening(t,ctx);
  const lamp=t=>pose(t).lamp;
  for(const fps of [30,60,120]){
    let strikes=0, touching=false;
    for(let i=fps;i<3.25*fps;i++){
      const p=lamp(i/fps);
      assert.equal(p.x,lamp(1).x);
      assert.equal(p.hopHeight,0);
      if(p.lean>.18 && !touching)strikes++;
      touching=p.lean>.18;
    }
    assert.equal(strikes,2);
  }
  assert.ok(lamp(1.39).lean<0);
  assert.ok(lamp(1.95).aim[1]>1);
  assert.deepEqual(pose(1.95).joints,pose(0).joints);
  assert.ok(Math.abs(pose(2.6).joints[1]-pose(0).joints[1])>.05);
  assert.ok(lamp(2.82).aim[1]<lamp(2.6).aim[1]-.6);
  assert.ok(lamp(3.08).aim[1]>1.3);
  assert.ok(lamp(3.45).hopHeight>0);
});
