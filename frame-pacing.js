// A slightly early display callback should not cost an entire extra refresh.
// Keep time against the next deadline rather than the last callback. Start a
// fresh cadence after interaction, a sleeping tab or a real missed frame.
const period=1000/30;
// Share the display timestamp with the camera, projected text and lamp.
// Avoid teleporting after a late frame or returning from a background tab.
export function travelClock(){
  let previous,elapsed;
  return {
    start(){previous=undefined;elapsed=0;},
    tick(frame){
      if(previous!==undefined)elapsed+=Math.min(25,Math.max(0,frame-previous));
      previous=frame;
      return elapsed;
    }
  };
}
export function idleClock(){
  let due=0;
  return (now,throttle)=>{
    if(!throttle){due=0;return true;}
    if(now<due-3)return false;
    due=(now-due<period/2?due:now)+period;
    return true;
  };
}

// Steady poses can refresh the floor mirror and the shadow maps on alternate
// frames. Force both on arrival and keep shadows current at low frame rates.
export function shadowDue(age,idle,travel,reflect,arriving){
  const interval=idle?120:travel?65:48;
  return arriving||(age>interval&&(!reflect||age>interval*1.5));
}
