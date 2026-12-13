// World-space choreography for the portrait bay. The photograph remains
// rigidly grasped; the chains respond to the wrist's actual acceleration.
export const duration = 3.64;
// The wrist finishes settling before the lamp finishes its nod.
export const armRelease = 3.27;

// IK solution with the photograph lowered and tipped toward the floor,
// clear of both the pendant sweep and the lamp's path in the foreground.
const asleep = [-.5479,-.1716,-.1583,1.6405,.1192,1.1782,-2.4806];
const clamp = u => Math.max(0,Math.min(1,u));
const smooth = u => u*u*(3-2*u);
const lerp = (a,b,u) => a+(b-a)*u;

export function opening(t,{rest,base,home,start}) {
  if (t >= duration) return null;
  const ramp = (a,b) => smooth(clamp((t-a)/(b-a)));
  const beat = (a,peak,b) => ramp(a,peak)*(1-ramp(peak,b));

  // The knock travels from the shoulder to the wrist. The elbow opens
  // slightly ahead of the lift, then brakes while the wrist settles.
  const tap = 1.29;
  const knock = beat(tap,tap+.085,tap+.29);
  const rise = clamp((t-1.5)/1.46);
  const lift = rise**3*(10-15*rise+6*rise**2);
  const arc = 4*lift*(1-lift);
  const settle = beat(2.68,2.93,armRelease);
  const joints = asleep.map((q,i)=>lerp(q,rest[i],lift));
  joints[0] += .024*knock + .058*arc;
  joints[1] -= .018*knock + .048*arc;
  joints[3] += .032*knock - .016*arc - .022*settle;
  joints[5] += .060*arc + .029*settle;
  const led = .03+.97*ramp(tap,1.76)+.62*beat(1.44,1.72,2.21);

  let [x,,z] = start;
  let hopHeight=0, roll=0, compression=0;
  function hop(a,b,endX,endZ) {
    const u = clamp((t-a)/(b-a));
    const air = 4*u*(1-u);
    x = lerp(x,endX,u);
    z = lerp(z,endZ,u);
    hopHeight += 9.81*(b-a)**2/8*air;
    roll += .24*air*(1-2*u);
    compression += .18*beat(a-.125,a-.052,a+.065)
      + .205*beat(b-.03,b+.056,b+.185) - .064*air;
  }
  // Approach around the front of the base, turning in the second jump.
  hop(.045,.452,base[0]-.066,base[2]+.727);
  hop(.558,.874,base[0]-.57,base[2]+.325);
  hop(1.865,2.163,home[0],home[2]);

  const windup = beat(.93,1.132,1.26);
  const touch = beat(1.135,tap,1.427);
  const recoil = beat(tap,1.485,1.768);
  const watch = ramp(1.57,2.37)*(1-ramp(2.85,3.45));
  const nod = beat(2.838,3.013,3.243);
  const lean = -.095*windup+.194*touch-.117*recoil-.054*watch+.089*nod;
  compression += .09*windup+.068*touch+.152*recoil-.085*watch+.19*nod;
  const yaw = Math.PI*(1-ramp(.529,.899)+ramp(1.818,2.181));
  const glance = ramp(.27,.872);
  const follow = ramp(1.54,2.35);
  const aim = [
    lerp(lerp(.53,base[0]-.12,glance),-.04,follow),
    lerp(lerp(1.09,.49,glance),.64,follow)+.73*watch-.37*nod,
    lerp(lerp(-.29,base[2]+.208,glance),.07,follow)
  ];
  return {joints,led,lamp:{x,z,aim,lean,compression,yaw,hopHeight,roll,
    beam:1.47-.65*glance*(1-follow),power:.15+.16*touch}};
}
