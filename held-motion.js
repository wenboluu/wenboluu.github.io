import {solveIK, goalFrame, forward, mul3, transpose3, rotFromAxisAngle, JOINTS} from './kinematics.js';

const clamp = v => Math.max(0, Math.min(1, v));
const phase = (p, a, b) => clamp((p - a) / (b - a));
const ease = t => t * t * t * (t * (t * 6 - 15) + 10);
const blend = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// Keep the actual grasp throughout. J3 absorbs most of the base rotation,
// leaving the wrist enough travel to keep the portrait turned toward us.
export function buildHeldMotion(rest) {
  const home = solveIK(rest, goalFrame([0, 0, -.8, 0, 0]), {rest, iterations: 200});
  const facing = forward(home).tcp.R;
  const poses = [];
  const steps = 480;
  for (let i = 0; i <= steps; i++) {
    const t = ease(phase(i / steps, .04, .72));
    const q = [...home];
    q[0] -= 1.90 * t;
    q[2] += 1.20 * t;
    q[3] += .20 * t;
    if (t > 0) {
      const desired = mul3(rotFromAxisAngle([0, 1, 0], -.35 * t), facing);
      const wrist = mul3(transpose3(forward(q).frames[3].R), desired);
      q[4] = Math.atan2(wrist[7], -wrist[1]);
      q[5] = Math.acos(Math.max(-1, Math.min(1, wrist[4])));
      q[6] = Math.atan2(wrist[5], wrist[3]);
    }
    poses.push(q.map((v, j) => Math.max(JOINTS[j].limit[0], Math.min(JOINTS[j].limit[1], v))));
  }
  const at = p => {
    const n = clamp(p) * steps, a = Math.floor(n), b = Math.min(steps, a + 1);
    return blend(poses[a], poses[b], n - a);
  };
  return {at};
}
