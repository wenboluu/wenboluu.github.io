// Original character studies, with observed reference beats documented in
// research/lamp-motion-study.md. All angles are radians; no head-roll joint.
const clamp = (x,a=0,b=1) => Math.max(a,Math.min(b,x));
const ease = x => {x=clamp(x);return x*x*x*(10+x*(-15+6*x));};
export const STUDIES = {
  curious: {label:'Curious', latency:.10, lookTime:.25, cooldown:1.1, rest:9.0, lean:.025, compression:.02},
  quiet: {label:'Quiet', latency:.28, lookTime:.65, cooldown:2.2, rest:13.0, lean:-.035, compression:.075},
  companion: {label:'Companion', latency:.055, lookTime:.19, cooldown:.8, rest:10.5, lean:.01, compression:0},
};
const zero = () => ({yaw:0,pitch:0,lean:0,compression:0,baseYaw:0,glow:0});
// Shape-preserving cubic Hermite interpolation. A held pose has zero tangent;
// motion through a key can continue without stopping at every authored value.
function curve(t, keys) {
  if(t<=keys[0][0]) return keys[0][1];
  const slope = i => (keys[i+1][1]-keys[i][1])/(keys[i+1][0]-keys[i][0]);
  const tangent = i => {
    if(i===0 || i===keys.length-1) return 0;
    const a=slope(i-1), b=slope(i);
    if(a*b<=0) return 0;
    const ha=keys[i][0]-keys[i-1][0], hb=keys[i+1][0]-keys[i][0];
    return (3*(ha+hb))/((2*hb+ha)/a+(hb+2*ha)/b);
  };
  for(let i=0;i<keys.length-1;i++) if(t<=keys[i+1][0]) {
    const [a,v]=keys[i], [b,w]=keys[i+1], h=b-a, u=(t-a)/h;
    return (2*u**3-3*u*u+1)*v+(u**3-2*u*u+u)*h*tangent(i)
      +(-2*u**3+3*u*u)*w+(u**3-u*u)*h*tangent(i+1);
  }
  return keys.at(-1)[1];
}
const clips = {
  curious:{duration:3.2,
    yaw:[[0,0],[.12,-.025],[.36,.22],[.75,.22],[.94,.075],[1.55,.075],[2.1,-.025],[3.2,0]],
    pitch:[[0,0],[.12,.035],[.4,-.16],[.86,-.16],[1.1,.025],[1.7,.025],[3.2,0]],
    lean:[[0,0],[.20,0],[.62,.15],[1.6,.15],[2.25,.015],[3.2,0]],
    compression:[[0,0],[.18,0],[.34,.04],[.75,-.08],[1.4,-.08],[2.2,.025],[3.2,0]],
    baseYaw:[[0,0],[.25,0],[.72,.14],[1.45,.14],[2,-.018],[3.2,0]]},
  quiet:{duration:4.2,
    yaw:[[0,0],[.35,0],[.7,-.10],[1.5,.09],[2.4,.09],[4.2,0]],
    pitch:[[0,0],[.25,0],[.8,-.12],[1.2,-.12],[1.6,.03],[2.8,.03],[4.2,0]],
    lean:[[0,0],[.22,0],[.6,-.075],[1.4,.07],[2.5,.07],[4.2,0]],
    compression:[[0,0],[.2,0],[.6,.10],[1,.10],[1.8,.015],[2.5,.015],[4.2,0]],
    baseYaw:[[0,0],[.5,0],[1.1,-.055],[2.7,-.055],[4.2,0]]},
  companion:{duration:2.1,
    yaw:[[0,0],[.18,.075],[.42,.06],[.65,-.035],[1.4,0],[2.1,0]],
    pitch:[[0,0],[.24,-.06],[.45,.08],[.8,-.035],[1.8,0],[2.1,0]],
    lean:[[0,0],[.15,0],[.4,.09],[.6,.09],[.9,-.018],[1.8,0],[2.1,0]],
    compression:[[0,0],[.13,0],[.25,.065],[.5,-.045],[.78,.055],[1.8,0],[2.1,0]],
    baseYaw:[[0,0],[.17,0],[.45,.18],[1,-.035],[2.1,0]]},
};
// Independent idle vignettes. These are large, readable changes of attention
// and silhouette, not a small offset layered onto constant eye contact.
const idleClips = [
  {duration:6.2,
   yaw:[[0,0],[.55,.95],[1.05,.95],[1.65,1.65],[2.3,1.65],[2.95,-.85],[3.5,-.85],[4.35,.35],[4.8,.35],[6.2,0]],
   pitch:[[0,0],[.6,.10],[1.6,.48],[2.2,.48],[3,-.25],[3.8,-.25],[4.8,.06],[6.2,0]],
   lean:[[0,0],[.3,0],[.9,.07],[1.7,.16],[2.2,.16],[3,-.075],[3.6,-.075],[5,.03],[6.2,0]],
   compression:[[0,0],[.4,0],[1,.10],[1.8,.29],[2.25,.29],[3.2,-.055],[3.65,-.055],[4.7,.035],[6.2,0]],
   baseYaw:[[0,0],[.35,0],[1.4,.18],[2.3,.18],[3.25,-.14],[3.8,-.14],[6.2,0]]},
  {duration:6.5,
   yaw:[[0,0],[.55,.45],[1.15,1.30],[1.9,1.30],[2.7,-1.05],[3.4,-1.05],[4.3,.3],[5,.3],[6.5,0]],
   pitch:[[0,0],[.65,.18],[1.4,.43],[1.9,.43],[2.8,-.32],[3.4,-.32],[4.7,.08],[6.5,0]],
   lean:[[0,0],[.3,0],[1,-.11],[1.8,-.11],[2.8,.16],[3.5,.16],[4.9,-.025],[6.5,0]],
   compression:[[0,0],[.35,0],[1.25,.32],[1.9,.32],[3,-.065],[3.5,-.065],[4.8,.05],[6.5,0]],
   baseYaw:[[0,0],[.45,0],[1.4,-.14],[1.9,-.14],[3.2,.22],[3.8,.22],[6.5,0]]},
  {duration:5.8,
   yaw:[[0,0],[.45,.70],[.85,-.65],[1.25,.55],[1.65,-.30],[2.3,1.30],[3.25,1.30],[4.2,-.45],[4.6,-.45],[5.8,0]],
   pitch:[[0,0],[.7,.12],[1.65,.12],[2.5,-.18],[3.3,-.18],[4.3,.14],[5.8,0]],
   lean:[[0,0],[.3,0],[1,-.045],[1.6,-.045],[2.65,.12],[3.3,.12],[4.5,-.02],[5.8,0]],
   compression:[[0,0],[.4,0],[1.25,.17],[1.7,.17],[2.7,-.04],[3.3,-.04],[4.6,.035],[5.8,0]],
   baseYaw:[[0,0],[.6,0],[1.4,-.08],[1.8,-.08],[2.9,.16],[3.4,.16],[5.8,0]]},
];
export function sampleLampIdle(study,age,side=1,variant=0) {
  const clip=idleClips[variant%idleClips.length];
  const tempo=study==='quiet'?1.2:study==='companion'?.85:1;
  const amplitude=study==='quiet'?.82:1;
  const duration=clip.duration*tempo, p=zero();
  if(age<0 || age>=duration)return {...p,duration};
  for(const key of ['yaw','pitch','lean','compression','baseYaw'])p[key]=curve(age/tempo,clip[key])*amplitude;
  for(const key of ['yaw','lean','baseYaw'])p[key]*=side;
  return {...p,duration};
}

export function sampleCharacterClip(study, kind, age, side=1, variant=0) {
  if(kind==='idle')return sampleLampIdle(study,age,side,variant);
  if(kind==='hold')return {...zero(),duration:0};
  const clip=clips[study] || clips.curious, result=zero();
  if(age<0 || age>=clip.duration) return {...result,duration:clip.duration};
  const idle=kind==='idle', greet=kind==='greet';
  const amplitude=idle?.62:greet?1.25:1;
  for(const key of ['yaw','pitch','lean','compression','baseYaw']) result[key]=curve(age,clip[key])*amplitude;
  for(const key of ['yaw','lean','baseYaw']) result[key]*=side;
  if(greet) {
    // A second click changes the question's direction and pitch emphasis,
    // rather than replaying a nod train at a different speed.
    result.pitch += curve(age,[[0,0],[.3,-.04],[.85,variant%2?.07:-.04],[1.4,0],[clip.duration,0]]);
    result.glow=curve(age,[[0,0],[.35,.65],[.75,.65],[1.4,.08],[clip.duration,0]]);
  }
  return {...result,duration:clip.duration};
}

export function createLampCharacter(initialStudy='curious') {
  let study=STUDIES[initialStudy]?initialStudy:'curious';
  let kind='hold', clipAt=-Infinity, side=1, sequence=0, clipVariant=0, clickVariant=0;
  let lastTime=null, entered=false, nextIdleAt=Infinity, lastAction=-Infinity, contactAt=-Infinity;
  let focusFrom=[0,0], focusTo=[0,0], focusAt=-Infinity, focus=[0,0];
  let raw=[0,0], rawChangedAt=-Infinity, wasPointerActive=false, wasRecent=false, pendingClick=false;
  let weight=0, carry=zero(), carryAt=-Infinity, previous={...zero(),focusU:0,focusV:0};
  let pendingStudy=null;
  const duration=()=>sampleCharacterClip(study,kind,Infinity,side,clipVariant).duration;
  function start(nextKind,time,nextSide) {
    carry={...previous};carryAt=time;
    const config=STUDIES[study];carry.lean-=config.lean*weight;carry.compression-=config.compression*weight;
    kind=nextKind;clipAt=time;side=nextSide;lastAction=time;
    clipVariant=nextKind==='idle'?sequence%3:clickVariant;
    sequence++;
    const rest=nextKind==='idle'?3.6+[0,1.3,2.1,.7][sequence%4]:nextKind==='greet'?1.2:.65;
    nextIdleAt=time+duration()+rest;
  }
  return {
    get study(){return study;},
    setStudy(value){if(STUDIES[value]&&value!==study)pendingStudy=value;},
    greet(){pendingClick=true;},
    update(time,{enabled,pointerActive=false,u=0,v=0,reduced=false}={}) {
      const dt=lastTime===null?0:clamp(time-lastTime,0,.05);lastTime=time;
      if(pendingStudy){
        carry={...previous};carryAt=time;study=pendingStudy;pendingStudy=null;
        carry.lean-=STUDIES[study].lean*weight;carry.compression-=STUDIES[study].compression*weight;
        kind='hold';clipAt=-Infinity;nextIdleAt=time+1.2;
      }
      if(enabled&&!entered)nextIdleAt=time+1.2;
      entered=enabled;
      const targetWeight=enabled?1:0;
      weight+=(targetWeight-weight)*(1-Math.exp(-dt*16));
      if(Math.abs(weight-targetWeight)<.00005)weight=targetWeight;
      const cfg=STUDIES[study];
      if(pointerActive&&(!wasPointerActive||Math.hypot(u-raw[0],v-raw[1])>.002)){
        raw=[u,v];rawChangedAt=time;
      }
      wasPointerActive=pointerActive;
      const recent=pointerActive&&time-rawChangedAt<2.0;
      // Attention is a short glance, rather than a permanent gaze lock.
      // Continuous mouse motion can hold interest without extending eye contact.
      if(enabled&&recent&&!wasRecent)contactAt=time;
      const desired=recent?[u,v]:[0,0];
      const delta=Math.hypot(desired[0]-focusTo[0],desired[1]-focusTo[1]);
      const quietReady=study!=='quiet'||time-rawChangedAt>.16;
      if(enabled&&!reduced&&pendingClick){
        pendingClick=false;clickVariant++;contactAt=time;
        focusFrom=[...focus];focusTo=[u,v];focusAt=time;
        start('greet',time,clickVariant%2?1:-1);
      }else if(enabled&&!reduced&&recent&&quietReady&&kind!=='greet'
        &&((delta>.16&&time-lastAction>cfg.cooldown)||((kind==='idle'||!wasRecent)&&delta>.03))){
        focusFrom=[...focus];focusTo=[...desired];focusAt=time;
        start('observe',time,desired[0]<0?-1:1);
      }else if(enabled&&!reduced&&!recent&&time>=nextIdleAt){
        focusFrom=[...focus];focusTo=[0,0];focusAt=time;
        start('idle',time,sequence%2?1:-1);
      }
      if(!recent&&wasRecent&&kind!=='greet'){
        focusFrom=[...focus];focusTo=[0,0];focusAt=time;
      }
      wasRecent=recent;
      const look=ease((time-focusAt-cfg.latency)/cfg.lookTime);
      focus=focusFrom.map((x,i)=>x+(focusTo[i]-x)*look);
      const age=time-clipAt, clipDuration=duration();
      let p=sampleCharacterClip(study,kind,age,side,clipVariant);
      const carryWeight=1-ease((time-carryAt)/.35);
      for(const key of Object.keys(zero()))p[key]+=carry[key]*carryWeight;
      // Rest looking off to one side. Idle vignettes keep their full authored
      // scans, blending back to this resting direction at either end.
      const restBlend=kind==='idle'
        ? 1-ease(age/.7)*(1-ease((age-(clipDuration-.9))/.9))
        : ease((time-contactAt-1.0)/.8);
      p.yaw+=.78*side*restBlend*(1-carryWeight);
      const finished=kind==='hold'||age>=clipDuration;
      if(finished)kind='hold';
      for(const key of Object.keys(zero()))p[key]*=weight;
      p.lean+=cfg.lean*weight;p.compression+=cfg.compression*weight;
      if(reduced){p=zero();focus=[0,0];pendingClick=false;weight=0;kind='hold';}
      const engaged=kind==='greet'||(recent&&kind!=='idle');
      const beats=kind==='idle'?[.5,1.8,clipDuration*.58]:{curious:[.18,.65,1.7],quiet:[.4,1.5,2.8],companion:[.15,.5,.8]}[study];
      const beat=finished?'hold':age<beats[0]?'notice':age<beats[1]?'reach':age<beats[2]?'consider':'settle';
      const result={...p,focusU:focus[0],focusV:focus[1],study,beat,engaged,
        phase:!enabled?'suspended':finished?'hold':kind};
      result.changed=Object.keys(zero()).some(k=>Math.abs(result[k]-previous[k])>.00003)
        ||Math.abs(result.focusU-previous.focusU)>.00003||Math.abs(result.focusV-previous.focusV)>.00003;
      previous={...result};return result;
    },
  };
}
