// Each story has a unique id, title and coordinate [longitude, latitude].
// For a real photograph set photo to a local URL, e.g. './assets/life/trip.webp'.
// Optional thumbnail is a smaller copy with the same framing. Without it,
// the photo is downsampled when its print is first needed on the map.
// Optional focus: [x,y], normalized from top left, defaults to [.5,.5].
// Optional panel (0–3) and sample:true are reserved for legacy atlas studies.
// Nearby coordinates automatically share a tack even when group is omitted.
export const LIFE_STORIES=[
  {
    id:'canyonlands',title:'Canyonlands National Park, Utah',
    note:'The most spectacular landscape I’ve ever seen.',
    photo:'./assets/life/canyonlands.jpg',coordinate:[-109.9,38.33],focus:[.61,.45],
  },
  {
    id:'seattle-rainier',title:'Mount Rainier from Seattle',
    subject:'Mount Rainier',location:'Seattle, Washington',
    note:'I love Seattle’s quiet beauty. Someday I hope to climb Rainier.',
    photo:'./assets/life/seattle-rainier.jpg',screen:'./assets/life/seattle-rainier-screen.jpg',coordinate:[-122.33,47.61],
  },
  {
    id:'la-jolla',title:'La Jolla, San Diego',
    subject:'La Jolla',location:'San Diego, California',
    note:'Sunshine, sea lions, and the last stop on our road trip across America.',
    photo:'./assets/life/la-jolla.jpg',coordinate:[-117.27,32.85],
  },
  {
    id:'torres-del-paine',title:'Torres del Paine, Chile',
    subject:'Torres del Paine',location:'Patagonia, Chile',
    note:'The most beautiful blue I’ve ever seen. Someday I want to come back with the love of my life.',
    photo:'./assets/life/torres-del-paine.jpg',coordinate:[-72.98,-51.04],
  },
  {
    id:'new-york-city',title:'New York City',
    note:'My second home. Whenever I think of New York, I can almost smell that cool, clean night air.',
    photo:'./assets/life/new-york-city.jpg',screen:'./assets/life/new-york-city-screen.jpg',coordinate:[-74.01,40.71],focus:[.59,.5],
  },
];

export const MAP_BOUNDS={west:-180,east:180,south:-85,north:85};
export function mapPoint(longitude,latitude){
  return [longitude/180*3.0,-latitude/90*1.48+.35];
}

export const LIFE_PIN_GROUPS=[...new Set(LIFE_STORIES.map(story=>story.group||story.id))].map(id=>{
  const stories=LIFE_STORIES.filter(story=>(story.group||story.id)===id);
  return {id,stories,coordinate:[0,1].map(axis=>stories.reduce((sum,story)=>sum+story.coordinate[axis],0)/stories.length)};
});

// Clip real coastline rings at the polar limits of the full world board.
export function clipMapRing(ring){
  let polygon=ring.map(point=>point.slice(0,2));
  if(polygon.length>1&&polygon[0].every((v,k)=>v===polygon.at(-1)[k]))polygon.pop();
  for(const[axis,bound,sign]of [[0,MAP_BOUNDS.west,1],[0,MAP_BOUNDS.east,-1],[1,MAP_BOUNDS.south,1],[1,MAP_BOUNDS.north,-1]]){
    const output=[];
    for(let i=0;i<polygon.length;i++){
      const a=polygon[i],b=polygon[(i+1)%polygon.length],insideA=sign*(a[axis]-bound)>=0,insideB=sign*(b[axis]-bound)>=0;
      if(insideA)output.push(a);
      if(insideA!==insideB){const t=(bound-a[axis])/(b[axis]-a[axis]);output.push(a.map((v,k)=>v+(b[k]-v)*t));}
    }
    polygon=output;if(polygon.length<3)return [];
  }
  return [...polygon,polygon[0]];
}

// Print positions use the same plate coordinates as the geographic relief.
// Close pinheads share one tack. Try free quadrants around a tack first,
// then keep overflow images in the nearest pile and cycle them on click.
export function layOutPrints(stories=LIFE_STORIES){
  const pins=[],prints=[];
  for(const story of stories){
    const [x,mapZ]=mapPoint(...story.coordinate),z=mapZ-.35;
    let pin=pins.find(p=>Math.hypot(p.x-x,p.z-z)<.107);
    if(!pin){
      pin={x,z,prints:[]};
      pins.push(pin);
    }
    const options=[[-1,-1,-.135],[-1,1,.115],[1,1,.07],[1,-1,-.08]];
    let best;
    for(const [sx,sz,angle] of options){
      const ax=-sx*.245,az=-sz*.344;
      const cx=pin.x-ax*Math.cos(angle)-az*Math.sin(angle);
      const cz=pin.z+ax*Math.sin(angle)-az*Math.cos(angle);
      if(Math.abs(cx)>2.89||Math.abs(cz)>1.31)continue;
      // Keep paired prints together, leave a breathing gap to the rim,
      // and prefer placing the free edge west of a lone coordinate.
      const preference=(pin.prints.length===1&&sx>0 ? .12 : 0)
        + Math.max(0,Math.abs(cz)-1)*.32 + (sx>0 ? .06 : 0);
      let overlap=0;
      for(const p of prints){
        overlap+=Math.max(0,.62-Math.abs(cx-p.cx))*Math.max(0,.87-Math.abs(cz-p.cz));
      }
      if(overlap>.185)continue;
      const score=overlap+preference;
      if(!best||score<best.score)best={ax,az,cx,cz,angle,score};
    }
    if(!best){
      if(!pin.prints.length)pins.pop();
      const distance=p=>Math.hypot(p.pin.x-x,p.pin.z-z);
      const nearest=prints.reduce((a,b)=>distance(a)<distance(b)?a:b);
      nearest.stories.push(story);
    }else{
      // A new place on a different continent must rest on the map,
      // independently of the number of photographs added before it.
      const occupied=new Set(prints.filter(p=>Math.abs(p.cx-best.cx)<.72&&Math.abs(p.cz-best.cz)<.93).map(p=>p.layer));
      let layer=0;
      while(occupied.has(layer))layer++;
      const print={...best,pin,layer,stories:[story]};
      pin.prints.push(print);prints.push(print);
    }
  }
  return {pins,prints};
}
