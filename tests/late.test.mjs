import test from 'node:test';
import assert from 'node:assert/strict';
import {opening, duration} from '../opening-late.js';
import {solveIK, REST_GUESS, goalFrame, JOINTS, BASE, cardToWorld, forward} from '../kinematics.js';
import {HERO_REST_DZ} from '../hero-motion.js';

test('late arrival keeps the portrait in the room and lands the lamp clear of the pedestal', () => {
  const neutral = solveIK(REST_GUESS,goalFrame([0,0,0,0,0]),{rest:REST_GUESS,iterations:400,nullGain:.02});
  const rest = solveIK(neutral,goalFrame([0,0,HERO_REST_DZ,0,0]),{rest:neutral,iterations:200});
  const ctx = {rest, home:[.70,0,.38], start:[2.55,0,.75]};
  let last, landings=0;
  for (let frame=0; frame<duration*120; frame++) {
    const pose = opening(frame/120,ctx);
    const {joints,lamp} = pose;
    joints.forEach((angle,i) => {
      const {limit:[lo,hi],vmax} = JOINTS[i];
      assert.ok(angle>=lo && angle<=hi);
      if(last) assert.ok(Math.abs(angle-last.joints[i])*120<=vmax);
    });
    const fk = forward(joints);
    for(const x of [-.41,.41]) for(const y of [-.46,.46]) {
      const [,height,z] = cardToWorld(fk,[x,y,0]);
      assert.ok(height>.45 && z>-1.4);
    }
    assert.ok(Math.hypot(lamp.x-BASE[0],lamp.z-BASE[2])>.42);
    if (last && lamp.hopHeight===0) {
      if(last.lamp.hopHeight>0) landings++;
      else assert.ok(Math.hypot(lamp.x-last.lamp.x,lamp.z-last.lamp.z)<1e-10);
    }
    last = pose;
  }
  assert.equal(landings,3);
  assert.deepEqual(last.joints,rest);
  assert.equal(opening(duration,ctx),null);
});
