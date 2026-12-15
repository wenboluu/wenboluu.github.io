import * as THREE from 'three';
import {LIFE_STORIES} from './life-stories.js?v=11';
import {photoQueue} from './life-photos.js';
import {contact,plate,surface} from './life-relief.js?v=7';
import {WIDTH,DEPTH,frameCrop,groupPins,layout,projectionFit,wallLabel} from './projection-layout.js?v=87';
import {strikeLamp,changeSlide,filmModes,holdMs} from './film-gate.js?v=74';

const V=THREE.Vector3;
const atlas='./assets/life/projection-studies.jpg';
const reduced=matchMedia('(prefers-reduced-motion:reduce)');
const metal=(color,metalness=.26,roughness=.39)=>new THREE.MeshStandardMaterial({color,metalness,roughness});

// The relief plate encodes ivory land on a blue ocean. Use its chroma for
// the sub-pixel coastline and keep the height grid for real parallax.
function floatRelief(board,base,geometry,texture,roomDim,twilight){
  const shared=`
    varying vec2 st;
    uniform sampler2D relief;
    uniform float roomDim,twilight;
    float land(vec3 rgb){return smoothstep(-.044,.056,rgb.r-rgb.b);}
    float g(vec2 at){return land(texture2D(relief,at).rgb);}
    float coast(vec2 d){
      return .25*(g(st+d)+g(st-d)+g(st+vec2(-d.x,d.y))+g(st+vec2(d.x,-d.y)));
    }
    float falloff(){
      vec2 edge=.5-abs(st-.5);
      return smoothstep(0.,.08,edge.x)*smoothstep(0.,.12,edge.y);
    }
  `;
  const layer=(geo,body,level,order,parent=board)=>{
    const m=new THREE.ShaderMaterial({
      uniforms:{relief:{value:texture},roomDim,twilight},transparent:true,depthWrite:false,
      vertexShader:`varying vec2 st; varying float altitude;
        void main(){st=uv;altitude=position.y;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:shared+'varying float altitude;\nvoid main(){\n'+body+`
        gl_FragColor.rgb*=mix(vec3(1.),vec3(.35,.38,.44),twilight);
        #include <colorspace_fragment>
      }`,
    });
    const mesh=surface(parent,geo,m,0,level);
    mesh.renderOrder=order;
    return mesh;
  };
  // Ground receives a broad, low-contrast pool of light. No rectangular
  // mesh, trim or rim is visible outside the coast and fading graticule.
  const plane=new THREE.PlaneGeometry(WIDTH,DEPTH).rotateX(-Math.PI/2);
  const pool=layer(plane,`
    float sky=exp(-dot(st-.5,st-.5)*7.);
    float d=texture2D(relief,st,5.5).r;
    gl_FragColor=vec4(vec3(.05,.29,.4),(.15*sky+.15*d)*falloff());
  `,.011,-2,base);
  pool.position.z=-.27;
  // A second, thin optical slice beneath the mountains gives the floating
  // edge some thickness, particularly around islands and the south coast.
  layer(plane,`
    float edge=g(st);
    float light=coast(vec2(.004,.006));
    gl_FragColor=vec4(vec3(.022,.405,.505),(.34*edge+.15*light)*smoothstep(.008,.058,st.y));
  `,.127,-1);
  layer(geometry,`
    vec3 tex=texture2D(relief,st).rgb;
    float mass=land(tex),value=dot(tex,vec3(.22,.68,.1));
    vec2 delta=vec2(.0013,.0022);
    float edge=coast(delta);
    float rim=abs(edge-mass);
    vec2 p=st*vec2(72.,38.);
    vec2 cell=abs(fract(p+.5)-.5)/max(fwidth(p),vec2(.001));
    float point=1.-smoothstep(.45,1.35,length(cell));
    float grid=1.-smoothstep(.05,.85,min(cell.x,cell.y));
    float contours=altitude*86.;
    float ink=1.-smoothstep(.0,1.05,abs(fract(contours+.5)-.5)/max(fwidth(contours),.025));
    vec3 rock=mix(vec3(.021,.115,.215),vec3(.48,.85,.91),smoothstep(.09,.99,value));
    rock*=.79+.19*smoothstep(.012,.115,altitude);
    rock+=vec3(.21,.29,.32)*ink*smoothstep(.025,.106,altitude);
    rock+=vec3(.34,.64,.65)*rim;
    vec3 sea=vec3(.04,.47,.62);
    float water=falloff()*(.052+point*.34+.043*grid+.21*rim+.08*edge);
    gl_FragColor=vec4(mix(sea,rock,mass)*(1.-.09*roomDim),mix(water,.93,mass)*smoothstep(.004,.048,st.y));
  `,.169,0);
}

function terrain(texture,flat,roomDim,twilight){
  const w=240,h=125;
  const geometry=new THREE.PlaneGeometry(WIDTH,DEPTH,w-1,h-1).rotateX(-Math.PI/2);
  const attr=geometry.attributes.position;
  const board=new THREE.Group();
  const base=new THREE.Group();
  base.add(board);
  if(flat)floatRelief(board,base,geometry,texture,roomDim,twilight);
  else{
    contact(base,WIDTH+.13,DEPTH+.13,.006,.19,.27,.12);
    contact(base,WIDTH+.16,DEPTH+.16,.008,.048,.41,.1);
    surface(board,plate(WIDTH+.16,DEPTH+.16,.095,.067,.018),metal(0xaeb3b2,.61),0,.032);
    surface(board,plate(WIDTH+.19,DEPTH+.19,.093,.051,.014),metal(0xf5f3eb),0,.096);
    surface(board,plate(WIDTH+.023,DEPTH+.023,.016,.012),metal(0x9c9585),0,.155);
    surface(board,geometry,new THREE.MeshBasicMaterial({map:texture,toneMapped:false}),0,.169);
  }
  const pins=groupPins(LIFE_STORIES).map(({x,z,indices})=>{
    const y=.169;
    const pin=new THREE.Group();board.add(pin);pin.position.set(x,y,z);
    const gold=metal(0xb78a49,.63,.3);
    surface(pin,new THREE.CylinderGeometry(.009,.006,.19,12),gold,0,.07);
    surface(pin,new THREE.CylinderGeometry(.023,.019,.016,24),gold,0,.142);
    const head=surface(pin,new THREE.SphereGeometry(.053,20,12),metal(0xcb9f62,.32,.21),0,.18);
    const hit=surface(board,new THREE.CapsuleGeometry(.085,.19,4,12),new THREE.MeshBasicMaterial({visible:false}),x,y+.115,z);
    surface(pin,new THREE.CircleGeometry(.055,20),new THREE.MeshBasicMaterial({color:0x5a4230,transparent:true,opacity:.23,depthWrite:false}),.014,.006,.008).rotation.x=-Math.PI/2;
    const ring=surface(pin,new THREE.RingGeometry(.108,.122,44),new THREE.MeshBasicMaterial({
      color:0xfe673d,transparent:true,opacity:.88,depthWrite:false,side:THREE.DoubleSide}),0,.023);
    ring.rotation.x=-Math.PI/2;ring.renderOrder=2;ring.visible=false;
    return {pin,y,head,hit,ring,indices,lift:0};
  });
  function incline({boardX,boardY,tilt}){
    base.position.x=boardX;
    board.position.y=boardY;
    board.rotation.x=tilt;
  }
  function raise(bytes){
    if(bytes.length!==4*w*h)throw new Error('Unexpected relief grid dimensions');
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const j=4*y*w+2*x;
      const a=bytes[j],b=bytes[j+1],c=bytes[j+2*w],d=bytes[j+2*w+1];
      attr.setY(y*w+x,.188*(.5*Math.max(a,b,c,d)+.125*(a+b+c+d))/255);
    }
    geometry.computeBoundingSphere();
    attr.needsUpdate=true;
    for(const item of pins){
      const {pin,hit,lift}=item;
      const {x,z}=pin.position;
      // Intersect the same triangles as PlaneGeometry so the foot rests
      // on the actual relief, including on the slope of a ridge.
      const u=(x/WIDTH+.5)*(w-1),v=(z/DEPTH+.5)*(h-1);
      const i=Math.floor(u),j=Math.floor(v),id=j*w+i;
      const a=u-i,b=v-j;
      const y=.169+(a+b<=1
        ? (1-a-b)*attr.getY(id)+a*attr.getY(id+1)+b*attr.getY(id+w)
        : (a+b-1)*attr.getY(id+w+1)+(1-a)*attr.getY(id+w)+(1-b)*attr.getY(id+1));
      pin.position.y=y+lift;
      hit.position.y=y+.115;
      item.y=y;
    }
  }
  return {board:base,pins,incline,raise};
}

// Both surfaces exist throughout travel. On the level wall the image,
// reflected light and the small ignition glints share the film gate.
function projectionSurface(rig,flat,roomDim,twilight){
  // Limit the film to two frames. The unexposed area around the image
  // stays transparent so the wall and reflection share the same aperture.
  const canvas=document.createElement('canvas');
  const ctx=canvas.getContext('2d');
  const texture=new THREE.CanvasTexture(canvas);
  const cells=[new THREE.Vector4(0,.5,1,.5),new THREE.Vector4(0,0,1,.5)];
  const halfSize=[new THREE.Vector2(.5,.5),new THREE.Vector2(.5,.5)];
  const offsets=new THREE.Vector2();
  const painted=[null,null];
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.generateMipmaps=false;texture.minFilter=THREE.LinearFilter;
  const uniforms={picture:{value:texture},cells:{value:cells},halfSize:{value:halfSize},aspect:{value:1},aperture:{value:1},advance:{value:0},
    offsets:{value:offsets},roomDim,twilight,exposure:{value:0},flare:{value:0},slip:{value:0}};
  const vertexShader=`
    varying vec2 st;
    void main(){
      st=uv;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`;
  const sample=`
    uniform sampler2D picture;
    uniform vec4 cells[2];
    uniform vec2 offsets;
    uniform float aperture,advance,exposure,flare,slip,roomDim,twilight;
    varying vec2 st;
    vec4 slide(vec2 at){
      float band=smoothstep(.48,.49,at.y)-smoothstep(.56,.57,at.y);
      at.x+=slip*(.22+band);
      float y=at.y+advance+slip*.72;
      float upper=step(1.,y);
      // Shift the film in the lens, keeping the lamp fixed between slides.
      at.x-=mix(offsets.y,offsets.x,upper);
      vec4 crop=mix(cells[1],cells[0],upper);
      vec4 film=texture2D(picture,crop.xy+crop.zw*clamp(vec2(at.x,y-upper),0.,1.));
      float gate=smoothstep(0.,.008,min(fract(y),1.-fract(y)));
      float iris=smoothstep(.0,.25,aperture*1.36-length((at-vec2(.50,.47))*vec2(1.77,1.)));
      return vec4(film.rgb,film.a*gate*iris);
    }
    float gauss(float v,float size){return exp(-v*v/(size*size));}
  `;
  const plaster=`
    uniform vec2 halfSize[2];
    uniform float aspect;
    void main(){
      float x=st.x,y=st.y;
      float d=x-.19+y*.24;
      float sky=gauss(d,.38)+.23*gauss(d-.38,.25);
      vec3 white=mix(vec3(.67,.713,.773),vec3(1.,.986,.957),sky);
      vec3 col=white*(.962+.04*gauss(y-1.2,.48)-.058*gauss(y,.102));
      col*=1.-.046*gauss(d-.18,.046)-.036*gauss(d-.38,.064);
      // The left-hand window stays bright. Change the plaster's ambient
      // fill before adding the film, its edge spill and ignition glints.
      col*=1.-roomDim*mix(.175,.092,min(1.,sky));
      col*=pow(mix(vec3(.016,.024,.039),vec3(.043,.063,.097),min(1.,sky)),vec3(twilight));
      float spill=mix(1.,.16,twilight);
      vec2 uv=vec2(x,(y-.125)/.875);
      vec2 edge=.5-abs(uv-.5);
      float inside=smoothstep(-.003,.003,edge.x)*smoothstep(-.006,.006,edge.y);
      float upper=step(1.,clamp(uv.y,0.,.99999)+advance);
      float cx=.5+mix(offsets.y,offsets.x,upper);
      float pupil=length((uv-vec2(cx,.5))*vec2(1.77,1.));
      float iris=smoothstep(-.08,.08,1.23*aperture-pupil-.09);
      float radiance=gauss(pupil,.55);
      col+=vec3(.38,.29,.16)*radiance*flare*spill;
      if(exposure>0.){
        // Outside the image, the plaster belongs to the nearest visible
        // frame. Do not pick up the adjacent slide at the film seam.
        vec2 halfFrame=mix(halfSize[1],halfSize[0],upper);
        vec2 center=vec2(cx,.5+upper-advance);
        vec2 delta=(abs(uv-center)-halfFrame)*vec2(aspect,1.);
        float edgeDist=max(delta.x,delta.y);
        // Interpolate broad pools of reflected colour. Sampling directly
        // along the edge would stretch individual windows into streaks.
        if(edgeDist>-.009&&edgeDist<.29){
          vec2 tap=halfFrame*.57,uvMix=smoothstep(-halfFrame,halfFrame,uv-center);
          vec2 across=vec2(tap.x,-tap.y);
          vec3 low=mix(slide(center-tap).rgb,slide(center+across).rgb,uvMix.x);
          vec3 high=mix(slide(center-across).rgb,slide(center+tap).rgb,uvMix.x);
          vec3 bounce=mix(low,high,uvMix.y);
          col+=(.03+.15*bounce)*gauss(length(max(delta,0.)),.096)*exposure*iris*spill;
        }
        if(inside>0.&&edgeDist<.002){
          vec4 photo=slide(uv);
          vec3 scene=photo.rgb*(.95+.06*radiance)+.002*white;
          float edgeLight=1.-smoothstep(-.006,.002,edgeDist);
          col=mix(col,scene,photo.a*inside*edgeLight*exposure*iris);
        }
      }
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }`;
  const curve=`
    void main(){
      float x=st.x,y=st.y;
      float a=abs(x-.5)*2.;
      float skylight=gauss(x-.15,.26);
      vec3 white=mix(vec3(.72,.77,.82),vec3(1.,.988,.952),skylight);
      white*=1.-roomDim*mix(.175,.092,skylight);
      white*=pow(mix(vec3(.016,.024,.039),vec3(.043,.063,.097),skylight),vec3(twilight));
      vec3 col=white*(.92+.08*gauss(y-.56,.37)-.085*gauss(a-1.,.044));
      // Rolled plaster sides catch light along their inside edges.
      col*=1.-.085*gauss(a-1.045,.041)+.11*gauss(a-1.12,.064);
      float u=(y-.046)/.925;
      if(y>.971){
        float h=y-.971;
        col=white*(.88+.11*smoothstep(0.,.21,h)-.17*gauss(h,.024));
        col+=vec3(.25,.24,.21)*gauss(h-.018,.005);
        col+=vec3(.09,.085,.08)*gauss(h-.027,.052);
      }else if(y<.046){
        col=white*(.62+.26*smoothstep(.003,.04,y));
        col*=1.-.25*gauss(y-.041,.0035);
        col+=vec3(.34,.30,.23)*gauss(y-.013,.005);
      }else if(a<1.){
        vec4 photo=slide(vec2(x,u));
        // Retain contrast in the landscape while admitting a little
        // indirect daylight and a grazing highlight near each edge.
        float side=pow(a,5.);
        vec3 image=photo.rgb*(1.-.105*side)+vec3(.016,.018,.019)*(.45+side);
        float inside=smoothstep(0.,.016,min(1.-a,min(u,1.-u)));
        col=mix(col,image,inside*exposure*photo.a);
        col+=vec3(.36,.28,.16)*gauss(a,.55)*flare;
      }
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }`;
  const wall=new THREE.ShaderMaterial({uniforms,vertexShader,transparent:true,depthWrite:false,
    fragmentShader:sample+(flat?plaster:curve)});
  const floor=new THREE.ShaderMaterial({
    uniforms,vertexShader,transparent:true,depthWrite:false,
    fragmentShader:sample+`
      vec4 reflection(vec2 uv){
        vec4 film=slide(uv);
        return vec4(film.rgb*film.a,film.a);
      }
      void main(){
        float x=st.x,t=st.y;
        float edge=smoothstep(0.,.102,min(x,1.-x));
        float b=.007+.12*t;
        vec2 p=vec2(x,.04+.67*t);
        vec4 wash=reflection(p)*.20;
        for(int i=1;i<=4;i++){
          vec2 d=vec2(float(i)*.30,1.6*sin(float(i)*2.4))*b;
          wash+=.10*(reflection(p+d)+reflection(p-d));
        }
        float ao=.067*gauss(t,.027)+.055*gauss(t,.165);
        float reflectivity=.27*edge*exp(-4.*t)*exposure*smoothstep(.0,.04,t);
        reflectivity*=mix(1.,.54,twilight);
        ao*=mix(1.,.12,twilight);
        float opacity=ao+reflectivity*wash.a;
        gl_FragColor=vec4((vec3(.17,.2,.23)*ao+wash.rgb*reflectivity)/max(.0001,opacity),opacity);
        #include <colorspace_fragment>
      }`});
  const columns=80;
  const arc=surface(rig,new THREE.PlaneGeometry(1,1,columns,1),wall);
  arc.renderOrder=-5;
  const sheen=surface(rig,new THREE.PlaneGeometry(1,1,columns,1),floor);
  sheen.renderOrder=-3;
  const aim=new V();
  let aspect,gateWidth,px,py;
  function fit({s,c,eye,screenDepth,wallFloor},focal){
    const w=innerWidth/focal,h=innerHeight/focal;
    const half=(flat?Math.min(.409*w,.784*h):.403*w)*screenDepth;
    const wallH=(flat?wallFloor-.127:.507)*h*screenDepth;
    aspect=half*2/(wallH*(flat?.875:.925));
    gateWidth=2*half*focal/screenDepth;
    uniforms.aspect.value=aspect;
    px=Math.min(2520,Math.round(gateWidth*Math.min(devicePixelRatio,2)));
    py=2*Math.round(px/aspect);
    painted.fill(null);
    const bottom=eye[2]-screenDepth*(c-s*.147*h);
    const extent=flat?(w*screenDepth*.526/half):1.39;
    for(let i=0;i<=columns;i++){
      const u=(i/columns-.5)*extent+.5;
      const r=2*u-1;
      const z=bottom+(flat?0:screenDepth*.085*r*r);
      const x=half*r*(flat?1:1-.066*r*r);
      for(let row=0;row<2;row++){
        const k=i+row*(columns+1);
        const a=arc.geometry.attributes,f=sheen.geometry.attributes;
        a.position.setXYZ(k,x,row?0:wallH*1.55,z);
        a.uv.setXY(k,u,row?0:1.55);
        f.position.setXYZ(k,x,.005,z+(row?screenDepth*.54:0));
        f.uv.setXY(k,u,row?1:0);
      }
    }
    for(const {geometry:g} of [arc,sheen]){
      g.attributes.position.needsUpdate=g.attributes.uv.needsUpdate=true;
      g.computeBoundingSphere();
    }
    aim.set(0,wallH*.55,bottom);
  }
  function label(frame){
    if(!flat||!frame?.story.photo)return null;
    return wallLabel(innerWidth,gateWidth,gateWidth/aspect,frame.img.width,frame.img.height);
  }
  function paint(frame,row){
    if(painted[row]===frame.index)return;
    painted[row]=frame.index;
    offsets.setComponent(row,(label(frame)?.shift||0)/gateWidth);
    halfSize[row].set(.5,.5);
    if(canvas.width!==px||canvas.height!==py){
      texture.dispose();
      canvas.width=px;canvas.height=py;
    }
    const h=canvas.height/2;
    ctx.imageSmoothingQuality='high';
    ctx.clearRect(0,row*h,canvas.width,h);
    const {img,story}=frame;
    if(story.photo){
      const [wFit,hFit]=projectionFit(img.width,img.height,aspect);
      halfSize[row].set(.5*wFit,.5*hFit);
      const w=Math.round(canvas.width*wFit),height=Math.round(h*hFit);
      ctx.drawImage(img,Math.round((canvas.width-w)/2),row*h+Math.round((h-height)/2),w,height);
    }else{
      ctx.drawImage(img,...frameCrop(story,img.width,img.height,aspect),0,row*h,canvas.width,h);
    }
    texture.needsUpdate=true;
  }
  return {aim,fit,paint,uniforms,label,texture};
}

function makeControls(step,toggle){
  const nav=document.createElement('div');
  nav.className='projection-controls';nav.hidden=true;nav.dataset.ui='';
  nav.setAttribute('role','group');nav.setAttribute('aria-label','Travel photographs');
  nav.innerHTML='<button type="button" aria-label="Previous photograph"></button><button type="button" class="playback"></button><button type="button" aria-label="Next photograph"></button><span aria-atomic="true"></span>';
  nav.children[0].onclick=()=>step(-1);
  nav.children[1].onclick=toggle;
  nav.children[2].onclick=()=>step(1);
  document.body.appendChild(nav);
  return nav;
}

export async function createProjection({life,renderer,screening=true}){
  const params=new URLSearchParams(location.search);
  const flat=params.get('wall')!=='curve';
  const roomDim={value:0};
  const twilight={value:Number(document.documentElement.dataset.theme==='dusk')};
  const mode=filmModes.includes(params.get('film'))?params.get('film'):'shutter';
  const debug=params.has('inspect');
  // Build the rig and precompile its shaders independently of the files.
  // Pin hit targets remain stable for the lifetime of the raycaster.
  const texture=new THREE.Texture();
  texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=8;
  const rig=new THREE.Group();life.add(rig);
  const {board,pins,incline,raise}=terrain(texture,flat,roomDim,twilight);
  board.visible=false;
  rig.add(board);
  const wall=projectionSurface(rig,flat,roomDim,twilight);
  const projector={foot:new V(),target:new V(),scale:1,pulse:0,nod:0,output:0};
  // Keep the current reel in memory even when the HTTP cache is empty.
  const decoded=new Map();
  const load=photoQueue(async path=>{
    let timeout;
    try{
      const img=await Promise.race([
        new THREE.ImageLoader().loadAsync(path),
        new Promise((_,reject)=>{timeout=setTimeout(()=>reject(new Error('Photo timeout')),12000);})
      ]);
      await img.decode?.();
      decoded.set(path,img);
      if(decoded.size>5)decoded.delete(decoded.keys().next().value);
      return img;
    }finally{clearTimeout(timeout);}
  });
  let changed=false;
  async function relief(){
    try{
      const response=await fetch('./assets/maps/studio-relief.bin');
      if(!response.ok)throw new Error('Relief grid: '+response.status);
      raise(new Uint8Array(await response.arrayBuffer()));
      changed=true;
    }catch(error){
      // A flat map still locates the pins when only the elevations fail.
      console.warn('Could not load elevation data',error);
    }
  }
  async function mapImage(){
    try{
      texture.image=await new THREE.ImageLoader().loadAsync('./assets/maps/studio-relief.jpg');
      texture.needsUpdate=true;
      renderer.initTexture(texture);
      board.visible=true;
      changed=true;
    }catch(error){
      console.warn('Could not load world map',error);
    }
  }
  const frame=async (index,priority=true)=>{
    const story=LIFE_STORIES[index];
    const path=story.screen||story.photo||atlas;
    return {index,story,img:decoded.get(path)??await load(path,priority)};
  };
  // A direct link opens on a particular photograph for close viewing.
  // Ordinary gallery visits still start the sequence at Canyonlands.
  const photo=params.get('photo');
  const requested=LIFE_STORIES.findIndex(story=>story.id===photo);
  const start=Math.max(0,requested);
  let current={index:start},wanted=start,incoming=null,started=0,stepSign=1,visible=false;
  let hovering=null,pinMoving=false,previous=0,highlight=null;
  let opening=false,autoplay=!reduced.matches&&requested<0,timer=0,request=0,queuedDir=1,leaving=null;
  const controls=makeControls(step,()=>{autoplay=!autoplay;syncControls();schedule();});
  controls.classList.toggle('wall-caption',flat);
  async function warmup(){
    relief();
    mapImage();
    for(let i=0;i<LIFE_STORIES.length&&!current.img;i++){
      try{
        const first=await frame((start+i)%LIFE_STORIES.length);
        if(current.img)return;
        current=first;
        prepareReel();
        if(wanted===start)wanted=first.index;
        repaint();
        // Upload the full-size projection once while it is off camera.
        // Leaving this until the first visible sliver stalls camera travel.
        if(!visible)renderer.initTexture(wall.texture);
        changed=true;
      }catch(error){
        console.warn('Could not load opening photograph',error);
      }
    }
    if(!current.img){
      opening=false;
      controls.lastChild.textContent='Photographs unavailable';
    }
  }
  function prepareReel(){
    if(!visible||!current.img||document.hidden)return;
    const count=LIFE_STORIES.length;
    const offsets=globalThis.navigator?.connection?.saveData?[1]:[1,-1,2,-2];
    for(const offset of offsets){
      // Failed speculative loads are retried on selection.
      frame((current.index+offset+count)%count,false).catch(()=>{});
    }
  }
  function syncControls(){
    const button=controls.children[1];
    button.setAttribute('aria-label',autoplay?'Pause slideshow':'Play slideshow');
    button.classList.toggle('paused',!autoplay);
    controls.lastChild.setAttribute('aria-live',autoplay?'off':'polite');
  }
  function schedule(){
    clearTimeout(timer);
    if(visible&&!document.hidden&&autoplay&&!opening&&!incoming&&wanted===current.index&&LIFE_STORIES.length>1){
      timer=setTimeout(()=>select((current.index+1)%LIFE_STORIES.length,1,LIFE_STORIES.length-2),holdMs);
    }
  }
  syncControls();
  document.addEventListener('visibilitychange',()=>{prepareReel();schedule();});
  reduced.addEventListener('change',()=>{
    autoplay=!reduced.matches&&requested<0;syncControls();schedule();
  });
  function captionLayout(){
    const frame=current.index===highlight?current:incoming;
    const story=LIFE_STORIES[highlight];
    const layout=story?wall.label(frame):null;
    const caption=controls.lastChild;
    if(frame?.img&&frame.story.photo)caption.style.setProperty('--photo-ratio',frame.img.width/frame.img.height);
    if(layout){
      caption.style.setProperty('--label-x',layout.left+'px');
      caption.style.setProperty('--label-width',layout.width+'px');
    }
    // Leave live text untouched on resize unless the composition changes.
    if(caption.dataset.story===story?.id&&caption.hasAttribute('data-side')===!!layout)return;
    caption.dataset.story=story?.id||'';
    caption.toggleAttribute('data-side',!!layout);
    if(layout&&story.subject){
      const place=document.createElement('b'),title=document.createElement('strong');
      place.textContent=story.location;
      title.textContent=story.subject;
      caption.replaceChildren(place,title);
    }else caption.textContent=story?.title||'';
    if(story?.note){
      const note=document.createElement('small');
      note.textContent=story.note;
      caption.appendChild(note);
    }
  }
  const pinLight=[new THREE.Color(0),new THREE.Color(0x852007)];
  const nightPin=[new THREE.Color(0x57320a),new THREE.Color(0xf55725)];
  function tintPin(head,active){
    const i=Number(active);
    head.material.emissive.lerpColors(pinLight[i],nightPin[i],twilight.value);
  }
  function present(index){
    if(index===highlight)return;
    highlight=index;
    captionLayout();
    for(const {indices,head,ring} of pins){
      const active=indices.includes(index);
      ring.visible=flat&&active;
      head.material.color.setHex(active?0xe84924:0xba8a46);
      tintPin(head,active);
      head.scale.setScalar(active?1.4:1);
    }
    if(debug)document.body.dataset.slide=LIFE_STORIES[index]?.id??'blank';
  }
  function cue(effect){
    const u=wall.uniforms;
    roomDim.value=screening?effect.roomDim:0;
    u.exposure.value=effect.picture;
    u.flare.value=effect.flare;
    u.slip.value=effect.slip;
    u.aperture.value=effect.iris??1;
    if(effect.advance!=null)u.advance.value=stepSign>0?effect.advance:1-effect.advance;
    projector.nod=effect.nod;
    projector.pulse=effect.pulse;
    projector.output=effect.output;
    projector.picture=effect.picture;
    if(debug){
      document.body.dataset.filmPhase=effect.phase;
      document.body.dataset.filmPower=effect.output.toFixed(3);
      document.body.dataset.roomDim=roomDim.value.toFixed(3);
    }
  }
  function step(dir=1){
    select((wanted+dir+LIFE_STORIES.length)%LIFE_STORIES.length,dir);
  }
  function repaint(){
    if(!current.img)return;
    wall.paint(current,stepSign>0?1:0);
    wall.uniforms.advance.value=stepSign>0?0:1;
    if(incoming)wall.paint(incoming,stepSign>0?0:1);
  }
  async function select(index,dir,skip=0){
    if(!visible)return;
    clearTimeout(timer);
    wanted=index;queuedDir=dir;
    if(incoming)return;
    const id=++request;
    if(current.img&&index===current.index){
      if(opening&&highlight===-1)started=performance.now()-1490;
      schedule();return;
    }
    try{
      const next=await frame(index);
      if(id!==request||!visible)return;
      if(!current.img||(opening&&highlight===-1)){
        opening=true;
        // A pin chosen before the first exposure becomes the first slide.
        current=next;repaint();started=performance.now()-1490;return;
      }
      opening=false;
      incoming=next;stepSign=dir;
      repaint();started=performance.now();
    }catch(error){
      if(id!==request||!visible)return;
      if(skip>0&&autoplay)return select((index+1)%LIFE_STORIES.length,1,skip-1);
      wanted=current.index;schedule();
      console.warn('Could not load photograph',error);
    }
  }
  const links=pins.map(item=>({
    object:item.hit,enabled:()=>visible&&board.visible,
    enter(){hovering=item;pinMoving=true;},
    leave(){hovering=null;pinMoving=true;},
    action(){
      const {indices}=item;
      select(indices[(indices.indexOf(wanted)+1)%indices.length],1);
    }
  }));
  function camera(projection){
    rig.position.set(0,-life.position.y,flat?7:5.2);
    const focal=flat?innerWidth*1.02:innerWidth*.5*projection.elements[0];
    const pose=layout(innerWidth,innerHeight,focal,!flat);
    const {s,c,eye,depth}=pose;
    incline(pose);
    wall.fit(pose,focal);
    repaint();
    captionLayout();
    const world=p=>rig.localToWorld(p);
    projector.scale=.10*innerHeight*depth/focal;
    const footZ=flat?eye[2]-eye[1]*focal/((.88-pose.horizon)*innerHeight):.27;
    const footX=flat?-.358*innerWidth*(eye[2]-footZ)/focal:-4.12;
    projector.foot.copy(world(new V(footX,0,footZ)));
    projector.target.copy(world(wall.aim.clone()));
    const position=world(new V(...eye));
    const target=world(new V(0,eye[1]-depth*s,eye[2]-depth*c));
    const lens=projection.clone();
    if(flat){
      lens.elements[0]=2*focal/innerWidth;
      lens.elements[5]=2*focal/innerHeight;
      lens.elements[8]=0;
      lens.elements[9]=2*pose.horizon-1;
    }
    return {position:position.toArray(),target:target.toArray(),lens};
  }
  return {
    camera,links,projector,step,flat,warmup,
    setTwilight(t){
      twilight.value=t;
      for(const {head,indices} of pins)tintPin(head,indices.includes(highlight));
    },
    get projectionDim(){return roomDim.value;},
    setVisible(value){
      if(visible===value)return;
      visible=value;controls.hidden=!value;
      if(!visible){
        clearTimeout(timer);request++;
        if(hovering){hovering=null;pinMoving=true;}
        leaving={output:projector.output,picture:wall.uniforms.exposure.value,roomDim:roomDim.value};
        if(incoming&&highlight===incoming.index)current=incoming;
        incoming=null;wanted=current.index;opening=false;
        return;
      }
      opening=true;started=null;leaving=null;
      prepareReel();
      present(-1);repaint();cue(strikeLamp(0,reduced.matches));
    },
    get moving(){return changed||(opening&&!!current.img)||!!incoming||pinMoving;},
    hover(){},
    update(now){
      const refresh=changed||pinMoving;
      changed=false;
      if(pinMoving){
        pinMoving=false;
        const rate=reduced.matches?1:1-Math.exp(-Math.min(35,now-previous)/50);
        for(const item of pins){
          const lift=hovering===item ? .057 : 0;
          item.lift+=rate*(lift-item.lift);
          if(Math.abs(lift-item.lift)>.0001)pinMoving=true;
          else item.lift=lift;
          item.pin.position.y=item.y+item.lift;
        }
        previous=now;
      }
      if(opening){
        if(!current.img||!document.body.classList.contains('studio-ready'))return refresh;
        started??=now;
        const effect=strikeLamp(now-started,reduced.matches);
        cue(effect);
        if(effect.active)present(current.index);
        if(effect.done){opening=false;schedule();}
        return true;
      }
      if(!incoming)return refresh;
      const effect=changeSlide(now-started,mode,reduced.matches);
      cue(effect);
      if(effect.active)present(incoming.index);
      if(effect.done){
        current=incoming;incoming=null;
        prepareReel();
        if(wanted!==current.index)select(wanted,queuedDir);
        else schedule();
      }
      return true;
    },
    depart(s){
      if(!leaving)return;
      // Close the shutter while the lamp is still planted, before it
      // takes off. The screen stays unlit on the approach from Research.
      const k=THREE.MathUtils.smoothstep(s,1.967,2);
      const light=THREE.MathUtils.smoothstep(s,1.86,2);
      cue({...strikeLamp(0),output:leaving.output*k,picture:leaving.picture*k,roomDim:leaving.roomDim*light});
      if(k===0)present(-1);
      if(light===0)leaving=null;
    }
  };
}
