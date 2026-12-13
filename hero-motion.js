// Task-space motion only: every gesture is reached by the existing rigid-joint IK.
// Slow breaths have small amplitudes. A longer pause surrounds each deliberate
// inspection, so the arm feels attentive without perpetually waving the photo.
export const HERO_REST_DZ = -0.8;
export const GREETING_DURATION = 3.65;

const smooth5 = x => { x=Math.max(0,Math.min(1,x));return x*x*x*(10+x*(-15+6*x)); };
export function sampleHeroPosture(t) {
  const phase=((t%21)+21)%21;
  const keys=[[0,0],[.28,0],[3.1,1.14],[3.52,1.14],[7.88,-.7],[8.25,-.7],
    [10.65,.3],[11.03,.3],[14.12,-1],[14.51,-1],[18.28,.56],[20.05,0],[21,0]];
  let scalar=0;
  for(let i=1;i<keys.length;i++)if(phase<=keys[i][0]){
    const [a,u]=keys[i-1],[b,v]=keys[i];scalar=u+(v-u)*smooth5((phase-a)/(b-a));break;
  }
  return [ .25, 0, -.62, 0, .34, 0, .14 ].map(v=>v*scalar);
}

// A short shoulder stretch while the lamp settles. Ease the preferred
// posture, never the photograph. The constrained solver keeps the grip fixed.
export function wakePosture(age, stretch=true) {
  const idle=sampleHeroPosture(Math.max(0,age-1.35));
  if(!stretch || age>=1.65)return idle;
  const reach=smooth5(age/.52)*(1-smooth5((age-.68)/.97));
  return idle.map((v,k)=>v+reach*[.073,0,-.175,0,.096,0,.04][k]);
}

export const HERO_GESTURES=['swing-charms','little-bow','look-at-lamp'];
// All three gestures keep the pinch point at its original depth.
// The pendants react to these accelerations through their own chains.
const gestures=[
 [[0,[0,0,0,0,0,0]],[.5,[-.105,.045,0,.025,0,-.048]],[1.14,[.105,.08,0,-.06,-.02,.059]],[1.77,[-.04,.036,0,.018,0,-.036]],[2.48,[.019,.011,0,0,0,.014]],[3.38,[0,0,0,0,0,0]]],
 [[0,[0,0,0,0,0,0]],[.43,[.012,.067,0,0,-.025,0]],[1.16,[-.038,-.082,0,-.05,.135,-.055]],[1.62,[-.038,-.082,0,-.05,.135,-.055]],[2.41,[0,.032,0,0,-.04,.025]],[3.5,[0,0,0,0,0,0]]],
 [[0,[0,0,0,0,0,0]],[.44,[-.044,.018,0,-.035,0,-.02]],[1.32,[.07,.04,0,.18,.064,.08]],[1.96,[.07,.04,0,.18,.064,.08]],[2.58,[-.012,.072,0,-.03,0,-.016]],[3.65,[0,0,0,0,0,0]]],
];
export function sampleHeroGesture(age,kind=0){
  if(age<0||age>=GREETING_DURATION)return [0,0,0,0,0,0];
  const keys=gestures[((kind%gestures.length)+gestures.length)%gestures.length];
  for(let i=1;i<keys.length;i++)if(age<=keys[i][0]){
    const [a,u]=keys[i-1],[b,v]=keys[i],f=smooth5((age-a)/(b-a));return u.map((value,k)=>value+(v[k]-value)*f);
  }
  return [0,0,0,0,0,0];
}

// A glance leads the movement of the wrist. One cue pulls the shark up
// out of reach, the next echoes the lamp's nod with the whole gripper.
export function duet(age,kind) {
  const beat=(a,b,c,d)=>smooth5((age-a)/(b-a))*smooth5((d-age)/(d-c));
  const chase=kind===0;
  const reach=chase?beat(0,.61,.87,1.23):beat(.04,.43,.76,1.43);
  const yieldBack=chase?beat(.86,1.22,1.49,2.19):beat(.48,.81,.92,1.34);
  const echo=chase?beat(1.52,1.95,2.14,2.69):beat(1.18,1.47,1.58,2.09);
  const pull=chase?beat(.64,.94,1.29,1.91)-.36*beat(1.64,1.98,2,2.44)
    :beat(.68,1.13,1.25,1.76)+.49*beat(1.57,1.95,2,2.46);
  return {reach,yieldBack,echo,offset:chase
    ? [-.054*pull,.061*pull,0,-.048*pull,0,.048*pull]
    : [.016*pull,-.05*pull,0,.08*pull,.10*pull,-.027*pull]};
}

export function sampleHeroMotion(t, {hover = 0, u = 0, v = 0, greetingAge = Infinity, gesture = 0, active = true, still = false, homeYaw = 0.2, exchange=null} = {}) {
  if (still) return {o: [0, 0, HERO_REST_DZ, 0, 0, 0], breath: 0, light: 0};
  const breath = Math.sin(2 * Math.PI * t / 7.8);
  const idle = active ? 1 : 0.28;
  const h = active ? hover : 0;
  // The idle silhouette now comes from genuine joint redundancy. Keep the
  // photograph's task-space pose still; hover and greeting remain deliberate.
  const o = [0, 0, HERO_REST_DZ, 0, 0, 0];
  o[0] += h*u*.09;
  o[1] += h*(.015+v*.065);
  o[3] = h*(u*.19-homeYaw*.33);
  o[4] = -h*v*.08;

  const performing=active&&greetingAge>=0&&greetingAge<GREETING_DURATION;
  const acting=performing?sampleHeroGesture(greetingAge,gesture):[0,0,0,0,0,0];
  for(let k=0;k<o.length;k++)o[k]+=acting[k];
  if(active&&exchange&&!performing)for(let k=0;k<o.length;k++)o[k]+=exchange.offset[k];
  return {o, breath: breath * idle, light: performing?.16:0};
}
