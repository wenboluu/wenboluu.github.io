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
