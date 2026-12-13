// Natural Earth I, in the same 2400 x 1250 frame as the baked height field.
export const WIDTH=6.4, DEPTH=WIDTH*1250/2400;
export function terrainPoint([longitude,latitude]){
  const rad=Math.PI/180, lat=latitude*rad, p=lat*lat, q=p*p;
  const k=407.0612094640926*WIDTH/2400;
  const x=longitude*rad*(.8707-.131979*p+q*(-.013791+q*(.003971*p-.001529*q)));
  const y=lat*(1.007226+p*(.015085+q*(-.044475+.028874*p-.005916*q)));
  return {x:x*k,z:-y*k};
}

export function groupPins(stories){
  const pins=[];
  for(const [index,story] of stories.entries()){
    const {x,z}=terrainPoint(story.coordinate);
    // The side of a pin head, seen in perspective, is taller than its footprint.
    const near=pins.find(pin=>Math.hypot(pin.x-x,(pin.z-z)*.65)<.108);
    if(near)near.indices.push(index);
    else pins.push({x,z,indices:[index]});
  }
  return pins;
}

// Shift a level lens to keep verticals parallel. Solve the inclination
// from the visible front latitude instead of scaling the terrain flat.
export function layout(width,height,focal,curved=false){
  if(!curved){
    const horizon=.322,wallFloor=.644,center=.787;
    // On phones the controls move below the terrain. In short landscape
    // windows back the camera up just enough to preserve its front edge.
    const compact=width<=720;
    const front=compact?Math.min(.921,1-47/height):.956;
    const coverage=compact?Math.min(.672,Math.max(.465,height/650)):.672;
    const near=focal*WIDTH/(width*coverage),offset=center-horizon,q=focal/height;
    const tilt=Math.asin(Math.min(.96,(front-center)*near/(DEPTH*.5*Math.hypot(offset,q))))-Math.atan2(offset,q);
    const cos=Math.cos(tilt),sin=Math.sin(tilt),radius=.5*DEPTH;
    const boardY=radius*sin+.39;
    const y=boardY+.169*cos, z=.169*sin;
    const depth=near+radius*cos;
    const eye=[0,y+depth*offset*height/focal,depth+z];
    const screenDepth=eye[1]*focal/(height*(wallFloor-horizon));
    return {s:0,c:1,eye,depth,screenDepth,boardX:.1,boardY,tilt,horizon,wallFloor,center,near};
  }
  const pitch=Math.min(.33,Math.max(.15,.37*height/width));
  const s=Math.sin(pitch), c=Math.cos(pitch), offset=.306*height/focal;
  const depth=Math.max(focal*WIDTH/(width*.493)+DEPTH*.5*c, DEPTH*.5*(s+offset*c)*focal/(height*.126)+DEPTH*.5*c);
  const eye=[0,.16+depth*(s+offset*c),depth*(c-offset*s)];
  const boardX=.39;
  const screenDepth=eye[1]/(s+.165*height/focal*c);
  return {s,c,eye,depth,boardX,screenDepth,boardY:0,tilt:0};
}

// Fraction of the wall illuminated by the entire photograph, centred in
// the gate. A portrait still uses the full available height.
export function projectionFit(w,h,aspect){
  const ratio=w/h/aspect;
  return [Math.min(1,ratio),Math.min(1,1/ratio)];
}

// The photograph and its wall label share a centre. Measurements are in
// CSS pixels so the projected image and DOM type align at any pixel ratio.
export function wallLabel(viewWidth,gateWidth,gateHeight,imageWidth,imageHeight){
  if(imageWidth>=imageHeight||gateHeight<225)return null;
  const photoWidth=gateHeight*imageWidth/imageHeight;
  const gap=Math.max(32,Math.min(76,viewWidth*.05,gateHeight*.17));
  const width=Math.max(202,Math.min(306,viewWidth*.21,gateHeight*.68));
  if(photoWidth+gap+width>gateWidth-4)return null;
  const shift=-(width+gap)/2;
  return {shift,left:viewWidth/2+shift+photoWidth/2+gap,width};
}

export function frameCrop(story,w,h,aspect){
  const panel=story.photo?null:story.panel;
  const span=Number.isInteger(panel)?h/4:h, origin=Number.isInteger(panel)?span*panel:0;
  const [u,v]=story.focus??[.5,Number.isInteger(panel) ? .27 : .5];
  const cw=Math.min(w-6,(span-6)*aspect),ch=cw/aspect;
  const start=(len,size,focus)=>Math.max(3,Math.min(len-size-3,len*focus-size/2));
  return [start(w,cw,u),origin+start(span,ch,v),cw,ch];
}

// Image coordinates run down from the top. WebGL texture coordinates run up.
export function frameUV(story,w,h,aspect){
  const [x,y,width,height]=frameCrop(story,w,h,aspect);
  return [x/w,1-(y+height)/h,width/w,height/h];
}
