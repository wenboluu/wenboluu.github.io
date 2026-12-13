import test from 'node:test';
import assert from 'node:assert/strict';
import {paperMount,wrapCaption,springValue} from '../paper-layout.js';
import {PUBLICATIONS} from '../publications.js';
import {SHAPES,D} from '../robot-shapes.js';
import * as K from '../kinematics.js';
import {HERO_GESTURES,GREETING_DURATION,sampleHeroGesture,sampleHeroMotion} from '../hero-motion.js';

test('every paper caption and figure fits its opaque physical mount',()=>{
  for(const ratio of [.7,1.4,2.8,5.0]){
    const mount=paperMount(ratio);
    assert.ok(mount.imageY+mount.imageHeight/2<mount.height/2-.04);
    assert.ok(mount.captionY-mount.captionHeight/2>-mount.height/2+.02);
    assert.ok(mount.captionY+mount.captionHeight/2<mount.imageY-mount.imageHeight/2-.03);
  }
  for(const paper of PUBLICATIONS){
    // A conservative 64 px font-width estimate, including very long titles.
    const measure=text=>[...text].reduce((sum,c)=>sum+(/[MW]/.test(c)?58:/[ il.,]/.test(c)?17:35),0);
    const lines=wrapCaption(paper.title,measure,1450,3);
    assert.ok(lines.length<=3);assert.ok(lines.every(line=>measure(line)<=1450));
  }
});

test('rapid paper retargeting retains velocity and settles at the final target',()=>{
  let p=-2.7,v=0;
  for(let i=0;i<120;i++){
    const target=i<18?-.4:i<27?-2.7:-.4;
    assert.deepEqual(springValue(p,v,target,0),[p,v]);
    const oldP=p;[p,v]=springValue(p,v,target,1/120);
    assert.ok(Number.isFinite(p)&&Number.isFinite(v));
    assert.ok(Math.abs(p-oldP)<.10);assert.ok(Math.abs(v)<20);
  }
  for(let i=0;i<360;i++)[p,v]=springValue(p,v,-.4,1/120);
  assert.ok(Math.abs(p+.4)<1e-6&&Math.abs(v)<1e-6);
});

test('flattened knuckle necks do not swell through the exposed end faces',()=>{
  for(const[index,d]of [[2,D.J2],[4,D.J4],[6,D.J6]]){
    for(const sign of [-1,1])for(const x of [-.05,0,.05])for(const y of [.03,.06,.09]){
      assert.ok(SHAPES[index].sdf([x,y,sign*(d.w+.012)])>0,`link ${index} protrudes through cap`);
    }
  }
});

test('three finite arm performances use rigid joints, stay reachable and end at rest',()=>{
 const home=K.solveIK(K.REST_GUESS,K.goalFrame([0,0,0,0,0]),{rest:K.REST_GUESS,iterations:400,nullGain:.02});
 const rest=K.solveIK(home,K.goalFrame([0,0,-.8,0,0]),{rest:home,iterations:200});
 const signatures=[];
 for(let gesture=0;gesture<HERO_GESTURES.length;gesture++){
  signatures.push(sampleHeroGesture(1.6,gesture));
  for(const hover of [0,1]){
  let q=K.solveIK(rest,K.goalFrame(sampleHeroMotion(0,{hover}).o),{rest:home,iterations:300,nullGain:.01});
  for(let i=0;i<=GREETING_DURATION*120;i++){
   const age=i/120,o=sampleHeroMotion(age,{gesture,greetingAge:age,hover}).o;
   const goal=K.goalFrame(o);goal.R=K.mul3(K.rotFromAxisAngle([0,0,1],o[5]),goal.R);
   q=K.solveIK(q,goal,{rest:home,dt:1/120,iterations:6,nullGain:.01});
   const error=K.poseError(K.forward(q),goal);
   assert.ok(error.pos<.02&&error.rot<.02,`${HERO_GESTURES[gesture]} unreachable at ${age}: ${JSON.stringify(error)}`);
   q.forEach((v,k)=>assert.ok(v>=K.JOINTS[k].limit[0]&&v<=K.JOINTS[k].limit[1]));
  }
  }
  assert.deepEqual(sampleHeroGesture(GREETING_DURATION,gesture),[0,0,0,0,0,0]);
 }
 assert.equal(new Set(signatures.map(JSON.stringify)).size,HERO_GESTURES.length);
});
