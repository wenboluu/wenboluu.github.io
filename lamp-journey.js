const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>t*t*(3-2*t);

export const crossingMs=3420;
// The image is carried by the wall. Keep only a short scattering volume
// near the lens once the shutter opens, especially against a night sky.
export function projectorBeam(output,picture){
  const settled=ease(clamp(picture));
  return {
    reach:1-.66*settled,
    bloom:(.34-.16*settled)*output,
    spread:.155-.045*settled,
  };
}
// Accelerate and brake gently, with a constant dolly speed through the
// gallery. The inverse lets a reversal resume at the current footfall.
const brake=.21;
export function dolly(t){
  if(t<=0||t>=1)return clamp(t);
  if(t>1-brake)return 1-dolly(1-t);
  return (t<brake?t*t/(2*brake):t-.5*brake)/(1-brake);
}
function elapsed(u){
  if(u>.5)return 1-elapsed(1-u);
  const d=clamp(u)*(1-brake);
  return d<brake*.5 ? Math.sqrt(2*brake*d) : d+brake*.5;
}

// [toe off, touch down, landing position, rise in lamp units].
// The base stays put between each landing and the next push.
const steps=[
  [.055,.160,.088,.29],
  [.202,.324,.275,.42],
  [.364,.492,.478,.48],
  [.531,.662,.699,.50],
  [.704,.820,.888,.40],
  [.865,.956,1,.25],
];
export function gallerySteps(u){
  const t=elapsed(u);
  let progress=0,compression=0,tilt=0,y=0;
  for(const [start,stop,to,rise] of steps){
    const v=clamp((t-start)/(stop-start));
    const arc=4*v*(1-v);
    progress+=(to-progress)*(.83*v+.17*ease(v));
    y+=arc*rise;
    tilt+=.36*arc*(1-2*v);
    const load=Math.sin(Math.PI*clamp((t-start+.043)/.058))**2;
    const settle=Math.sin(Math.PI*clamp((t-stop+.009)/.05))**2;
    compression+=.155*load+.155*settle-.079*arc;
    if(t<stop)break;
  }
  return {progress,y,compression,tilt,t};
}

export function stride(u){
  const t=elapsed(u),last=t>=.50;
  const v=clamp((t-(last ? .53 : .09))/.38);
  const compression=(Math.sin(Math.PI*clamp(t/.105))**2
    +1.12*Math.sin(Math.PI*clamp((t-.454)/.093))**2
    +Math.sin(Math.PI*clamp((t-.9)/.10))**2)*.235;
  const y=4*v*(1-v);
  // Brief planted pause at mid-stride. Preserve the fast push through the arc.
  const progress=(last ? .5 : 0)+.5*(v*.78+ease(v)*.22);
  return {progress,y,compression,tilt:y*(1-2*v)*.47,t};
}

export function watch(seconds,greetTime,reduced){
  if(reduced)return {lean:0,compression:0,look:0,hop:0};
  const t=(seconds+.45)%16;
  const pause=(start,end,rise,fall)=>ease(clamp((t-start)/rise))*ease(clamp((end-t)/fall));
  const gesture=pause(0,2.85,.52,.84),snoop=pause(3.46,6.36,.78,.84);
  const check=pause(7.05,10.1,.65,.87),stretch=pause(11.16,14.87,.92,1.03);
  const beat=Math.sin(Math.PI*clamp((t-1.08)/.66))**2;
  const nod=Math.sin(Math.PI*clamp((t-8.06)/.72))**2;
  const peep=pause(11.53,12.85,.35,.5)-.65*pause(12.87,14.06,.39,.59);
  const duck=Math.sin(Math.PI*clamp(greetTime/.22))**2;
  const hop=clamp((greetTime-.20)/.36);
  const land=Math.sin(Math.PI*clamp((greetTime-.54)/.28))**2;
  return {
    lean:gesture*.14-.085*beat+snoop*.21-check*.105+.10*peep,
    compression:-gesture*.13+.18*beat+.26*duck+.19*land+snoop*.29+.19*nod-.09*check-.16*stretch,
    look:gesture-.45*beat-1.03*snoop+.54*check-.45*nod+.7*stretch,
    turn:.20*gesture-.39*snoop+.61*check+.58*peep,
    hop:.17*4*hop*(1-hop),
  };
}

// An optional blue-hour opening. Use the portrait clock so shader compilation
// and time spent in background tabs cannot consume the performance.
function noticeDusk(pose, seconds, windowTarget) {
  const ramp=(start,length)=>ease(clamp((seconds-start)/length));
  const darkness=ramp(.04,.46)*(1-ramp(1.06,.74));
  const lift=ramp(.33,.45)*(1-ramp(1.23,.74));
  const duck=ramp(.16,.18)*(1-ramp(.34,.24));
  const settle=ramp(1.35,.31)*(1-ramp(1.66,.36));
  const light=ramp(1.01,.24);
  const warmth=light*(1-ramp(1.28,.74));
  pose.aim.lerp(windowTarget,lift);
  pose.aim.y-=.24*duck;
  pose.compression+=.14*duck-.065*lift+.055*settle;
  pose.lean-=.11*lift;
  pose.output=light+.16*warmth;
  pose.haloGain=pose.output;
  pose.bloom=.095*light+.13*warmth;
  pose.power=pose.power*light+.65*warmth;
  pose.roomDim=darkness;
}

export function companionRoute({research,lifeMap,reduced,partners={},eye,wake=false}){
  const projector=lifeMap.projector;
  const V=projector.foot.constructor;
  const local=p=>research.worldToLocal(p);
  const home=local(new V(.70,0,.38));
  const homeYaw=Math.PI-research.rotation.y;
  let lastHome=null;
  let greeted=-Infinity, invited=-Infinity, act=0;
  function invite(gesture,now=performance.now()){invited=now;act=gesture;}
  function react(now=performance.now()){if(now-greeted>860)greeted=now;}
  function pose(now,s,sign){
    const paper=research.userData.readingLamp;
    if(!paper)return null;
    const atHome=s===0,atEnd=s===2;
    if(!atHome||reduced.matches||partners.play||partners.tracking||Number.isFinite(invited)||Number.isFinite(greeted))wake=false;
    const pulse=projector.pulse;
    const offset=watch(partners.time??now*.001,(now-greeted)*.001,reduced.matches);
    const film=local(projector.foot.clone());
    const target=local(projector.target.clone());
    const scale=.365;
    if(atHome){
      const {lean,compression,look,hop,turn=0}=offset;
      const age=Number.isFinite(invited)?(now-invited)/1000:4;
      const beat=(start,duration)=>Math.sin(Math.PI*clamp((age-start)/duration))**2;
      const response=reduced.matches?0:ease(clamp(age/.45))*ease(clamp((3.45-age)/.76));
      const bob=act===1 ? beat(1.06,1.16) : beat(.73,.62)-.4*beat(1.57,.7);
      const reach=act===2 ? beat(.81,1.83) : beat(.24,1.2);
      // A delayed double take, an answering bow or a closer look at the shark.
      const pin=local(partners.charm?new V(...partners.charm):new V(.16,.76,-.43));
      const exchange=partners.exchange;
      const {reach:stretch=0,yieldBack:duck=0,echo=0}=partners.play?{}:exchange||{};
      const attention=reduced.matches?0:Math.max(response,exchange?clamp(stretch+duck+echo):partners.tracking?1:0);
      const aim=local(new V(-.04,.64+look*.56,.07+turn)).lerp(pin,attention);
      aim.y+=response*(.18*reach-.35*bob)+.25*stretch-.28*duck;
      const rest={x:home.x,z:home.z,yaw:homeYaw+turn*(1-attention)+.26*response*bob+.33*duck,scale,
        lean:lean*(1-attention)+.16*reach*response+.205*stretch-.12*duck+.08*echo,
        compression:compression*(1-attention)+(.22*bob-.10*reach)*response-.15*stretch+.27*duck+.13*echo,hopHeight:hop,
        roll:0,aim,beam:1.47+1.72*attention,power:.15+.30*attention};
      const play=partners.play;
      if(play&&!reduced.matches){
        const pos=local(new V(play.x,0,play.z));
        const yaw=play.badge?-Math.PI*play.turn:0;
        const audience=local(eye?eye.clone():new V(.33,1,5.4));
        const subject=pin.clone();
        subject.y-=play.badge?.115:.13;
        // Lead with the look, then let the feet catch up. Keep the head
        // aligned through the tap so it doesn't chase the swinging charm.
        const fixed=local(new V(play.badge?.7:-.7,.72,play.badge?-.417:-.49));
        subject.lerp(fixed,play.lock);
        subject.y-=play.recoil*.135;
        const gaze=local(new V(.17,.66,.045)).lerp(subject,play.glance);
        gaze.lerp(audience,play.look);
        gaze.y-=.59*play.nod;
        aim.lerp(gaze,play.reach);
        Object.assign(rest,{x:pos.x,z:pos.z,hopHeight:play.hopHeight,roll:play.roll,
          yaw:rest.yaw*(1-play.reach)+(homeYaw+yaw+.56*play.look)*play.reach,
          lean:rest.lean*(1-play.reach)+play.lean,compression:rest.compression*(1-play.reach)+play.compression,
          beam:1.33+.70*play.look,power:.055+.08*play.look,glance:play.look});
      }
      if(wake && partners.time<2.02)noticeDusk(rest,partners.time,local(new V(-.46,1.75,-.23)));
      if(partners.opening&&!reduced.matches){
        const entry=partners.opening, w=partners.weight;
        const foot=local(new V(entry.x,0,entry.z));
        rest.x+=(foot.x-rest.x)*w;
        rest.z+=(foot.z-rest.z)*w;
        const yaw=(entry.yaw??Math.PI)-research.rotation.y-rest.yaw;
        rest.yaw+=Math.atan2(Math.sin(yaw),Math.cos(yaw))*w;
        if(entry.aim)rest.aim.lerp(local(new V(...entry.aim)),w);
        for(const key of ['lean','compression','roll','hopHeight','power','beam']){
          if(entry[key]!=null)rest[key]+=(entry[key]-rest[key])*w;
        }
      }
      lastHome=rest;
      return rest;
    }
    if(atEnd){
      const {nod=0,output=1,picture=0}=projector;
      const {reach,bloom,spread}=projectorBeam(output,picture);
      const aim=target.clone();
      aim.y+=nod*film.distanceTo(target);
      return {x:film.x,z:film.z,scale:projector.scale,yaw:-.42-.21*nod,aim,
        compression:.24*pulse,lean:.14*pulse,roll:0,hopHeight:0,
        beam:reach*film.distanceTo(target)/projector.scale,power:1.55*output,bloom,spread,projecting:true,output};
    }
    const second=s>=1;
    const u=second?s-1:s;
    const {progress:p,y,compression,tilt,t}=second?gallerySteps(u):stride(u);
    const departure=!second&&lastHome;
    const a=second?paper:departure||home,b=second?film:paper;
    const k=second?paper.scale:scale, size=k+p*((second?projector.scale:paper.scale)-k);
    const arc=Math.sin(p*Math.PI);
    const x=a.x+(b.x-a.x)*p+(second ? .45 : 0)*arc;
    const z=a.z+(b.z-a.z)*p+arc*(second?-.94:.25);
    const hopHeight=second?size*y:(.26+size*.38)*y;
    const move=sign<0?-1:1;
    const yaw=move<0?Math.PI:0;
    const dockYaw=second ? -.42 : homeYaw;
    const turn=dockYaw-yaw;
    const atOuterStop=ease(clamp(1-(second?1-t:t)/.245));
    const atReadingStop=ease(clamp(1-(second?t:1-t)/.196));
    const articulated=yaw*(1-atReadingStop)+Math.atan2(Math.sin(turn),Math.cos(turn))*atOuterStop;
    const aim=new V(x+move*2,home.y+1.25*size+hopHeight+.24,z+move*(second ? .8 : -.2));
    if(second)aim.lerp(target,ease(clamp((u-.57)/.34)));
    else aim.lerp(local(new V(-.04,.64+offset.look*.56,.07)),ease(clamp((.21-u)/.18)));
    const gate=second?ease(clamp((u-.80)/.18)):0;
    const output=1-gate*(1-(projector.output??0));
    const {reach,bloom,spread}=projectorBeam(output,projector.picture??0);
    const pose={x,z,scale:size,aim,yaw:articulated,compression,lean:.08*y,rise:second?y:undefined,bloom:.095*(1-gate)+bloom*gate,spread:.38+(spread-.38)*gate,projecting:gate>.2,output,
      roll:tilt,hopHeight,beam:1.65+gate*(reach*film.distanceTo(target)/size-1.65),power:.32*output};
    if(departure&&atOuterStop>0){
      const k=atOuterStop;
      pose.yaw+=Math.atan2(Math.sin(departure.yaw-pose.yaw),Math.cos(departure.yaw-pose.yaw))*k;
      for(const field of ['compression','lean','hopHeight','roll'])pose[field]+=(departure[field]-pose[field])*k;
      pose.aim.lerp(departure.aim,k);
    }
    if(second)lastHome=null;
    return pose;
  }
  return {pose,react,invite,leaveHome(){lastHome=null;}};
}
