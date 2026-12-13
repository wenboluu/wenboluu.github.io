// The beam, lamp joints, wall and highlighted pin share one optical cue.
export const holdMs=6100;
export const filmModes=['shutter','iris','transport'];
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>t*t*(3-2*t);
const ramp=(t,a,b)=>ease(clamp((t-a)/(b-a)));
const beat=(t,a,b,c,d)=>ramp(t,a,b)*(1-ramp(t,c,d));
export function strikeLamp(ms,reduced=false){
  const t=reduced?2:Math.max(0,ms*.001);
  const up=beat(t,.02,.27,.32,.60);
  const dip=beat(t,.28,.59,.66,.96);
  const rebound=beat(t,.70,.95,1.02,1.22);
  const strike=.54*beat(t,.955,1.01,1.045,1.13)+.76*beat(t,1.21,1.28,1.32,1.40);
  const warm=ramp(t,1.45,1.59),picture=ramp(t,1.50,1.77);
  return {
    nod:.28*up-.59*dip+.084*rebound,
    // Lower the fill once, spanning both ignition pulses and the exposure.
    // The shutter can then move independently without flashing the room.
    roomDim:ramp(t,.97,1.80),
    pulse:-.32*up+1.02*dip-.31*rebound,
    output:.042+.958*warm+strike,
    flare:strike+.26*warm*(1-picture),
    slip:.008*beat(t,1.48,1.54,1.57,1.66)-.003*beat(t,1.59,1.65,1.66,1.75),
    picture,active:picture>.38,done:t>=1.8,
    phase:t<.95?'align':t<1.45?'strike':t<1.8?'expose':'hold',
  };
}

export function changeSlide(ms,mode='shutter',reduced=false){
  const length=mode==='iris'?680:mode==='transport'?735:420;
  const t=reduced?1:clamp(ms/length);
  const gate=mode==='transport'?1:
    1-beat(t,.06,.425,.48,.94);
  return {
    done:t>=1,active:t>=.46,phase:t>=1?'hold':'change',
    advance:mode==='transport'?ramp(t,.07,.93):Number(t>=.46),
    picture:mode==='shutter'?gate:1,iris:mode==='iris'?gate:1,
    flare:mode==='shutter'?.15*beat(t,.32,.455,.48,.62):0,
    output:.24+.76*gate,slip:mode==='shutter'?.004*beat(t,.46,.5,.52,.72):0,
    nod:0,pulse:0,roomDim:1,
  };
}
