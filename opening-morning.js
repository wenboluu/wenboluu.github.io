// World-space choreography for the portrait bay. The photograph remains
// rigidly grasped; the chains respond to the wrist's actual acceleration.
export const duration = 4.12;
// The wrist finishes settling during the lamp's final landing.
export const armRelease = 3.64;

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
  const first = 1.23, second = 1.56;
  const impact = t0 => beat(t0,t0+.07,t0+.22);
  const knock = .42*impact(first) + .76*impact(second);
  const rise = clamp((t-1.95)/1.40);
  const lift = rise**3*(10-15*rise+6*rise**2);
  const arc = 4*lift*(1-lift);
  const settle = beat(3.05,3.32,armRelease);
  const joints = asleep.map((q,i)=>lerp(q,rest[i],lift));
  joints[0] += .024*knock + .058*arc;
  joints[1] -= .018*knock + .048*arc;
  joints[3] += .032*knock - .016*arc - .022*settle;
  joints[5] += .060*arc + .029*settle;
  const led = .03+.97*ramp(second,2.08)+.62*beat(1.78,2.07,2.54);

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
  // Align the shade rim with the near drum of J2, not the base centre.
  hop(.558,.874,base[0]-.60,base[2]+.24);
  hop(3.28,3.62,home[0],home[2]);

  // Two short contacts with a quick rebound between them. Let the head
  // lead the upward look, then hold the feet until the answering nod ends.
  const windup = beat(.94,1.09,first);
  const strike = at => ramp(at-.135,at)*(1-ramp(at+.042,at+.145));
  const touch = strike(first)+strike(second);
  const recoil = beat(first+.042,1.39,second)+beat(second+.042,1.74,1.94);
  const watch = ramp(1.66,1.97)*(1-ramp(2.98,3.31));
  const nod = beat(2.63,2.82,3.08);
  const rebound = beat(2.86,3.07,3.22);
  const lean = -.095*windup+.19*touch-.116*recoil-.078*watch+.066*nod-.025*rebound;
  compression += .09*windup+.068*touch+.12*recoil-.093*watch+.21*nod-.024*rebound;
  const turn = ramp(3.17,3.61);
  const yaw = Math.PI*(1-ramp(.529,.899)+turn);
  const glance = ramp(.27,.872);
  const look = ramp(1.66,1.96);
  const aim = [
    lerp(lerp(.53,base[0]-.12,glance),-.04,turn),
    lerp(lerp(1.09,.52,glance)+.63*look+.29*ramp(2.02,2.60)-.78*nod+.08*rebound,.64,turn),
    lerp(lerp(-.29,base[2]+.25,glance),.07,turn)
  ];
  return {joints,led,lamp:{x,z,aim,lean,compression,yaw,hopHeight,roll,
    beam:1.47-.65*glance*(1-turn),power:.15+.16*touch}};
}
