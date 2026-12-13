import test from 'node:test';
import assert from 'node:assert/strict';
import * as K from '../kinematics.js';
import {sampleHeroMotion,sampleHeroPosture,duet} from '../hero-motion.js';
const distance=(a,b)=>Math.hypot(...a.map((v,k)=>v-b[k]));

test('lamp leads each exchange, the arm replies without changing depth then returns to rest',()=>{
 for(const kind of [0,1]){
   assert.ok(duet(.4,kind).reach>.4);
   assert.ok(duet(.4,kind).offset.every(v=>v===0));
   assert.ok(Math.abs(duet(1.14,kind).offset[1])>.04);
   for(let t=0;t<2.75;t+=.01){
     const cue=duet(t,kind);
     assert.equal(sampleHeroMotion(t,{exchange:cue}).o[2],-.8);
     assert.ok(cue.offset.every(Number.isFinite));
   }
   assert.ok(duet(2.7,kind).offset.every(v=>v===0));
 }
});

test('idle joint motion keeps the complete tool pose fixed and the card clear',()=>{
 const goal=K.goalFrame([0,0,-.8,0,0]);
 const home=K.solveIK(K.REST_GUESS,K.goalFrame([0,0,0,0,0]),{rest:K.REST_GUESS,iterations:400,nullGain:.02});
 let q=K.solveIK(home,goal,{rest:home,iterations:200});
 q=K.solveIK(q,goal,{iterations:100,nullGain:0,damping:.001});
 const rest=[...q],origin=K.forward(rest);let peakJoint=0,peakElbow=0;
 for(let i=0;i<8640;i++){
  const old=q,offset=sampleHeroPosture(i/120);
  q=K.stepNullSpace(q,goal,{preferred:rest.map((v,k)=>v+offset[k]),dt:1/120});
  const fk=K.forward(q),error=K.poseError(fk,goal);
  assert.ok(error.pos<3e-5,`tool translation ${error.pos}`);
  assert.ok(error.rot<3e-5,`tool rotation ${error.rot}`);
  q.forEach((v,k)=>{
   assert.ok(v>=K.JOINTS[k].limit[0]&&v<=K.JOINTS[k].limit[1]);
   assert.ok(Math.abs(v-old[k])<=.13/120*1.05+1e-8);
   peakJoint=Math.max(peakJoint,Math.abs(v-rest[k]));
  });
  peakElbow=Math.max(peakElbow,distance(fk.frames[3].p,origin.frames[3].p));
  if(i%120===0){
   // Card plus hanging-charms envelope against the upper arm and forearm.
   const F=fk.frames;
   const ends=[K.apply3(F[2].R,[0,K.JOINTS[3].offset[1],0]).map((v,k)=>v+F[2].p[k]),K.apply3(F[4].R,[0,K.JOINTS[5].offset[1],0]).map((v,k)=>v+F[4].p[k])];
   const segments=[[F[1].p,ends[0],.13],[F[3].p,ends[1],.11]];
   for(let x=-K.CARD.w/2;x<=K.CARD.w/2;x+=.08)for(let y=-K.CARD.h/2-.45;y<=K.CARD.h/2;y+=.08){
    const p=K.cardToWorld(fk,[x,y,0]);
    for(const[a,b,r]of segments){
     const ab=b.map((v,k)=>v-a[k]),ap=p.map((v,k)=>v-a[k]);
     const t=Math.max(0,Math.min(1,ab.reduce((sum,v,k)=>sum+v*ap[k],0)/ab.reduce((sum,v)=>sum+v*v,0)));
     assert.ok(distance(p,a.map((v,k)=>v+t*ab[k]))>r+.04,'card approaches a rigid link');
    }
   }
  }
 }
 assert.ok(peakJoint>.12,'posture movement is too small to read');
 assert.ok(peakElbow>.035,'elbow should visibly reshape the arch');
});

test('idle photograph is stationary while hover and greeting still respond',()=>{
 for(let t=0;t<72;t+=.1)assert.deepEqual(sampleHeroMotion(t).o,[0,0,-.8,0,0,0]);
 const hovered=sampleHeroMotion(1,{hover:1,u:.7,v:.2}).o;
 assert.equal(hovered[2],-.8);
 assert.ok(hovered[0]>.02&&Math.abs(hovered[3])>.02);
 for(let gesture=0;gesture<3;gesture++)for(let t=0;t<4;t+=.05){
   assert.equal(sampleHeroMotion(t,{gesture,greetingAge:t,hover:1}).o[2],-.8);
 }
 assert.ok(sampleHeroMotion(1,{greetingAge:1.5}).o[1]>.02);
 for(let t=0;t<72;t+=.01){
  const a=sampleHeroPosture(t),b=sampleHeroPosture(t+.01);
  assert.ok(a.every(Number.isFinite));
  assert.ok(a.every((v,k)=>Math.abs(v-b[k])<.005));
 }
});
