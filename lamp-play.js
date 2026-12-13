// Coordinates in the portrait room. Feet travel only during ballistic arcs.
// A visit can be interrupted by navigation. The arm's part is an IK goal.
const clamp=t=>Math.min(1,Math.max(0,t));
const ramp=(t,a,b)=>{const u=clamp((t-a)/(b-a));return u*u*(3-2*u);};
const beat=(t,a,b,c,d)=>ramp(t,a,b)*(1-ramp(t,c,d));
export const encounters=['shark','badge-dodge','badge','shark-dodge'];
export const playDuration=5.4;

export function playAt(t,name,hitAt=Infinity){
  const badge=name.startsWith('badge'),dodge=name.endsWith('dodge');
  const side=badge?-1:1;
  const reach=beat(t,.14,.5,3.88,5.32);
  const wind=beat(t,1.20,1.51,1.58,1.9);
  const stretch=beat(t,1.5,1.78,1.87,2.06);
  const hit=t>=hitAt;
  const recoil=beat(t-hitAt,0,.112,.154,.38);
  const turn=beat(t,.48,1.11,hit?3.71:2.34,hit?4.35:2.96);
  const look=hit?0:beat(t,2.83,3.27,3.68,4.05);
  const nod=hit?beat(t,2.77,3.06,3.13,3.56):beat(t,3.25,3.44,3.49,3.75);
  const glance=beat(t,.05,.35,hit?3.53:2.26,hit?4.12:2.93);
  const lock=beat(t,.48,1.11,Math.min(2.22,hitAt),Math.min(2.62,hitAt+.32));
  const pull=dodge?beat(t,1.01,1.43,1.94,2.53):0;
  const answer=beat(t,2.06,2.43,2.51,3.02);
  let x=.70,z=.38,hopHeight=0,roll=0,load=0;
  function leap(start,span,toX,toZ,height,tilt){
    const u=clamp((t-start)/span),y=4*u*(1-u);
    const fraction=.84*u+.16*ramp(u,0,1);
    x+=(toX-x)*fraction;z+=(toZ-z)*fraction;
    hopHeight+=height*y;
    roll+=tilt*y*(1-2*u);
    load+=.24*beat(t,start-.214,start-.079,start-.055,start+.058)
      +.29*beat(t,start+span-.04,start+span+.068,start+span+.097,start+span+.32);
  }
  // Two quick bounds, a coiled pause and a short, aimed jump.
  leap(.25,.39,badge?.06:.85,badge?.22:-.02,.175,.29);
  leap(.805,.41,badge?-.477:.655,badge?-.43:-.50,.174,.25);
  leap(1.59,.39,badge?-.342:.505,badge?-.433:-.503,badge?.166:.094,.04);
  // Follow a hit from the foreground. After a miss, hop behind the
  // portrait, then look over one shoulder before rejoining the arm.
  if(hit){
    leap(2.41,.355,badge?-.537:.704,badge?-.082:-.22,.137,-.17);
    leap(3.92,.463,badge?.011:.993,badge?.319:.035,.219,.30);
  }else{
    // Leave room for the entire foot on the flat part of the cyclorama.
    leap(2.52,.46,badge?-.635:.865,-.67,.192,-.28);
    leap(4.02,.437,badge?.09:.894,badge?-.60:-.32,.217,.31);
  }
  leap(4.61,.434,.70,.38,.20,.29);
  return {name,badge,x,z,hopHeight,roll,reach,glance,look,turn,lock,recoil,
    nod:hit?0:nod,
    contact:t>1.22&&t<2.42,
    lean:.04*reach+.083*stretch-.087*wind+.067*nod-.123*recoil,
    compression:load+.058*wind-.104*stretch-.073*look+.126*nod+.06*answer+.104*recoil,
    offset:[-.075*side*pull,.080*pull-.022*answer,0,-.044*side*pull,.037*answer,-.074*side*pull]};
}

// Points on the rolled lip, in the actual moving shade's coordinate system.
// Transform to the charm frame including its chain sway and torsion. A miss
// cannot push the pendant. Limit a single contact to one strike per approach.
export function createLipProbe(){
  const points=Array.from({length:24},(_,i)=>{
    const a=i*Math.PI/12;return [.238*Math.cos(a),.238*Math.sin(a),.22];
  });
  let last=null;
  return function probe(matrix,pendant,drop,badge,dt){
    const sim=pendant.sim,end=sim.end,anchor=sim.p[0];
    const dx=end[0]-anchor[0],dy=end[1]-anchor[1],dz=end[2]-anchor[2];
    const len=Math.hypot(dx,dy,dz)||1;
    const ux=dx/len,uy=dy/len,uz=dz/len;
    const a=sim.twist+pendant.spin.angle,c=Math.cos(a),s=Math.sin(a);
    let gap=Infinity;
    for(const [x,y,z] of points){
      const qx=matrix[0]*x+matrix[4]*y+matrix[8]*z+matrix[12]-end[0];
      const qy=matrix[1]*x+matrix[5]*y+matrix[9]*z+matrix[13]-end[1];
      const qz=matrix[2]*x+matrix[6]*y+matrix[10]*z+matrix[14]-end[2];
      // Inverse shortest rotation from vertical to the chain tangent.
      const inv=(ux*qx+uz*qz)/Math.max(.001,1-uy);
      const X=qx-ux*(inv-qy),Z=qz-uz*(inv-qy);
      const px=c*X-s*Z,py=-(ux*qx+uy*qy+uz*qz)+drop,pz=s*X+c*Z;
      const distance=badge
        ? Math.max(Math.hypot(px,py)-.111,Math.abs(pz)-.015)
        : Math.hypot(px-Math.max(-.13,Math.min(.147,px)),py+.024,pz)-.058;
      gap=Math.min(gap,distance);
    }
    const lip=[matrix[12]+.22*matrix[8],matrix[13]+.22*matrix[9],matrix[14]+.22*matrix[10]];
    const approach=last?Math.hypot(...lip.map((v,k)=>v-last[k]))/Math.max(.001,dt):0;
    last=lip;
    if(gap>.004)return false;
    const kick=Math.min(1.13,.72+approach*.53)*(badge?1:-1);
    // The constraint solver converts a tangential velocity into swing.
    const prev=sim.prev.at(-1);
    prev[0]-=kick/120;prev[2]-=.34*Math.abs(kick)/120;
    sim.twistV+=kick*2.25;
    return true;
  };
}
