export const PAPER_STUDIES=[['column','竖向展列'],['lift','升降海报'],['folio','横向折页'],['desk','桌面散页']];
export const STUDY_ORDER=['hilberta','toma','proprio','directwam','intra','raptb','slip'];
export function paperStudyPoses(mode,count,progress){
 const active=Math.max(0,Math.min(count-1,Math.round(progress)));
 if(mode==='folio'){
  const width=2.52,centers=[],angles=[];let x=0,z=0;
  for(let i=0;i<count;i++){
   const angle=.96*Math.tanh((i-progress)*1.9);angles.push(angle);
   centers.push([x+Math.cos(angle)*width/2,z-Math.sin(angle)*width/2]);
   x+=Math.cos(angle)*width;z-=Math.sin(angle)*width;
  }
  const a=Math.min(count-1,Math.floor(progress)),b=Math.min(count-1,a+1),f=progress-a;
  const cx=centers[a][0]*(1-f)+centers[b][0]*f,cz=centers[a][1]*(1-f)+centers[b][1]*f;
  return centers.map(([x,z],i)=>({p:[x-cx,.27,z-cz+.25],r:[0,angles[i],0],scale:1}));
 }
 return Array.from({length:count},(_,i)=>{
  if(mode==='column')return {p:[0,.88+(progress-i)*1.94,.18],r:[0,0,0],scale:1};
  if(mode==='lift')return {p:[0,.28+(progress-i)*3.65,.22],r:[0,0,0],scale:1};
  const row=i<4?0:1,j=row?i-4:i,x=row?[-2.35,0,2.35][j]:[-2.85,-.95,.95,2.85][j];
  return {p:[i===active?-.10:x,i===active?.32:-.825,i===active?2.4:row?1.02:-1.10],r:[i===active?-.68:-Math.PI/2,0,i===active?0:[-.055,.04,-.035,.06,-.04,.045,-.03][i]],scale:1};
 });
}
