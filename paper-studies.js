import * as THREE from 'three';
import {PUBLICATIONS} from './publications.js';
import {PAPER_STUDIES,STUDY_ORDER,paperStudyPoses} from './paper-study-layout.js?v=1';
import {springValue,wrapCaption} from './paper-layout.js?v=2';

export async function createPaperStudies({research,sunlit,metal,renderer,printMaterial,mode}){
 const data=STUDY_ORDER.map(id=>PUBLICATIONS.find(p=>p.id===id));
 const frames=[],links=[],inspect=new URLSearchParams(location.search).has('inspect');
 const reduced=matchMedia('(prefers-reduced-motion:reduce)');
 const root=new THREE.Group();root.name='paper-study-'+mode;research.add(root);
 const paper=()=>printMaterial({color:0xf9f7f1,roughness:.92});
 const clips=[new THREE.Plane(new THREE.Vector3(0,-1,0),0),new THREE.Plane(new THREE.Vector3(0,1,0),0)];
 const clipMode=mode==='column'||mode==='lift';if(clipMode)renderer.localClippingEnabled=true;
 function mesh(parent,geo,mat,p=[0,0,0]){
  const object=new THREE.Mesh(geo,mat);object.position.set(...p);object.castShadow=true;object.receiveShadow=true;parent.add(object);
  if(clipMode){mat.clippingPlanes=clips;mat.clipShadows=true;}
  return object;
 }
 function textTexture(p,{width=1536,height=1050,titleSize=78,titleLines=4,authorsY=720,venueY=910}={}){
  const c=document.createElement('canvas');c.width=width;c.height=height;const ct=c.getContext('2d');ct.clearRect(0,0,width,height);ct.textBaseline='top';ct.fillStyle='#23323a';ct.font=`500 ${titleSize}px Inter,sans-serif`;
  const lines=wrapCaption(p.title,t=>ct.measureText(t).width,width-24,titleLines);let y=8;
  for(const line of lines){ct.fillText(line,8,y);y+=titleSize*1.17;}
  ct.fillStyle='#687776';ct.font='400 45px Inter,sans-serif';
  const authors=wrapCaption(p.authors,t=>ct.measureText(t).width,width-24,2);
  authors.forEach((line,i)=>ct.fillText(line,8,authorsY+i*56));
  ct.fillStyle='#506763';ct.font='450 48px Inter,sans-serif';ct.fillText(p.venue+' · '+p.year,8,venueY);
  const texture=new THREE.CanvasTexture(c);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());renderer.initTexture(texture);return texture;
 }
 const textures=await Promise.all(data.map(p=>new THREE.TextureLoader().loadAsync('./data/publications/images/'+p.image)));
 for(let i=0;i<data.length;i++){
  const p=data[i],group=new THREE.Group();group.name='study-publication-'+p.id;root.add(group);
  const texture=textures[i];texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());renderer.initTexture(texture);
  const aspect=texture.image.width/texture.image.height;
  let areaW,areaH,imageX=0,imageY=0,captionW,captionH,captionX=0,captionY=0,textOptions;
  if(mode==='column'){
   areaW=2.75;areaH=1.43;imageX=-1.95;imageY=.02;captionW=3.32;captionH=1.48;captionX=1.34;textOptions={height:690,titleSize:78,titleLines:3,authorsY:417,venueY:590};
  }else if(mode==='lift'){
   areaW=4.12;areaH=2.73;imageX=-1.50;captionW=2.47;captionH=2.63;captionX=2.18;textOptions={height:1450,titleSize:108,titleLines:5,authorsY:1050,venueY:1320};
   // The thin print has only its real image aspect, no gallery mat.
  }else{
   const w=mode==='folio'?2.52:1.69,h=mode==='folio'?3.05:2.14;
   const sheet=mesh(group,new THREE.BoxGeometry(w,h,.009),paper());
   research.userData.lampReceivers.push(sheet);
   areaW=w-.16;areaH=mode==='folio'?1.89:1.30;imageY=mode==='folio'?.43:.30;
   captionW=w-.18;captionH=mode==='folio'?.91:.59;captionY=mode==='folio'?-1.00:-.71;
   textOptions={height:580,titleSize:76,titleLines:3,authorsY:355,venueY:495};
   if(mode==='folio'){
    const spine=mesh(group,new THREE.CylinderGeometry(.012,.012,h,12),metal,[-w/2,0,0]);spine.castShadow=false;
   }
  }
  const w=Math.min(areaW,areaH*aspect),h=w/aspect;
  if(mode==='column'||mode==='lift'){
   const backing=mesh(group,new THREE.BoxGeometry(w+.035,h+.035,.009),paper(),[imageX,imageY,0]);research.userData.lampReceivers.push(backing);
  }
  const image=mesh(group,new THREE.PlaneGeometry(w,h),printMaterial({map:texture,roughness:.92}),[imageX,imageY,.006]);
  const caption=mesh(group,new THREE.PlaneGeometry(captionW,captionH),new THREE.MeshBasicMaterial({map:textTexture(p,textOptions),transparent:true,alphaTest:.01,depthWrite:false,toneMapped:false}),[captionX,captionY,.007]);caption.castShadow=false;
  frames.push({publication:p,group,image,caption,velocity:Array(6).fill(0)});
  for(const object of [image,caption])links.push({object,url:p.url,enabled:()=>!moving&&(!clipMode||Math.abs(group.position.y-.5)<1.9)});
 }
 // Physical return lips conceal the continuous vertical track at both ends.
 // Pages travel behind these lips, rather than dissolving or scaling away.
 if(clipMode){
  const rollPaper=sunlit(new THREE.MeshStandardMaterial({color:0xf6f5ee,roughness:.86}));
  const width=mode==='column'?6.95:7.05;
  for(const y of [1.72,-1.28]){
   const roller=new THREE.Mesh(new THREE.CylinderGeometry(.067,.067,width,48),rollPaper);roller.rotation.z=Math.PI/2;roller.position.set(-.02,y,.116);root.add(roller);
   for(const x of [-width/2,width/2]){const cap=new THREE.Mesh(new THREE.SphereGeometry(.032,16,10),metal);cap.position.set(x,y,.116);root.add(cap);}
  }
 }
 if(mode==='desk'){
  const tray=mesh(root,new THREE.BoxGeometry(7.6,.09,4.65),sunlit(new THREE.MeshStandardMaterial({color:0xe8e7de,roughness:.72})),[0,-.91,0]);
  const rim=mesh(root,new THREE.BoxGeometry(7.63,.035,4.68),metal,[0,-.967,0]);
  for(const x of [-3.1,3.1])for(const z of [-1.7,1.7])mesh(root,new THREE.CylinderGeometry(.025,.025,.65,16),metal,[x,-1.28,z]);
  research.userData.lampFloorY=-.86;research.userData.lampStartX=-3.20;
 }
 research.userData.paperCenters=frames.map(item=>item.image.position.x);
 research.userData.paperDockCenters=Array(data.length).fill(mode==='column'?-1.95:mode==='lift'?-1.50:mode==='desk'?-.10:0);
 research.userData.paperTargets=()=>frames.map(item=>{item.group.updateWorldMatrix(true,true);return {id:item.publication.id,object:item.image,center:research.worldToLocal(item.image.getWorldPosition(new THREE.Vector3()))};});
 research.userData.lampDockDistance=mode==='lift'?2.55:mode==='column'?1.72:1.75;
 if(mode!=='desk')research.userData.lampStartX=mode==='folio'?-3.65:-4.0;
 let active=0,progress=0,targetProgress=0,progressVelocity=0,moving=false,last=null,focusUntil=0,visible=false,stepAt=-Infinity;
 const controls=document.createElement('div');controls.className='paper-study-controls';controls.dataset.ui='';controls.hidden=true;
 const comparison=document.createElement('nav');comparison.className='paper-study-modes';comparison.setAttribute('aria-label','Paper presentation studies');
 for(const[value,label]of PAPER_STUDIES){
  const link=document.createElement('a'),url=new URL(location.href);url.searchParams.set('papers',value);url.searchParams.set('position','1');url.searchParams.set('guide','lamp');url.searchParams.set('mode','curve');
  link.href=url.href;link.textContent=label;link.dataset.paperMode=value;if(value===mode)link.setAttribute('aria-current','page');comparison.append(link);
 }
 controls.append(comparison);
 const selector=document.createElement('nav');selector.className='paper-study-index';selector.setAttribute('aria-label','Choose a publication');
 for(let i=0;i<data.length;i++){
  const button=document.createElement('button');button.type='button';button.textContent=data[i].short;button.title=data[i].title;button.setAttribute('aria-label',data[i].short);button.dataset.paper=data[i].id;
  button.addEventListener('click',()=>select(data[i].id));selector.append(button);
 }
 controls.append(selector);
 const detail=document.createElement('div');detail.className='paper-desk-caption';controls.append(detail);
 const scroll=document.createElement('div');scroll.className='paper-study-scroll';scroll.dataset.ui='';scroll.dataset.paperScroll='';scroll.dataset.scrollRegion='';scroll.tabIndex=0;scroll.setAttribute('role','region');scroll.setAttribute('aria-label',mode==='column'?'Scroll publications vertically':'Browse publications with arrow keys or scrolling');
 const spacer=document.createElement('div');spacer.className='paper-study-spacer';scroll.append(spacer);controls.append(scroll);
 document.body.append(controls);document.body.dataset.paperStudy=mode;
 function mark(){
  for(const button of selector.children)button.setAttribute('aria-pressed',String(button.dataset.paper===data[active].id));
  detail.replaceChildren();if(mode==='desk'){
   const h=document.createElement('a');h.href=data[active].url;h.target='_blank';h.rel='noopener';h.textContent=data[active].title;
   const authors=document.createElement('p');authors.textContent=data[active].authors;
   const venue=document.createElement('p');venue.textContent=data[active].venue+' · '+data[active].year;detail.append(h,authors,venue);
  }
 }
 function select(id,fromScroll=false){
  const index=data.findIndex(p=>p.id===id);if(index<0)return;
  active=index;targetProgress=index;focusUntil=performance.now()+2400;moving=true;mark();
  if(mode==='column'&&!fromScroll){scroll.scrollTo({top:index*scroll.clientHeight*.57,behavior:reduced.matches?'instant':'smooth'});}
 }
 function step(direction){const now=performance.now();if(now-stepAt<650)return false;const next=Math.max(0,Math.min(data.length-1,active+direction));if(next===active)return false;stepAt=now;select(data[next].id);return true;}
 scroll.addEventListener('scroll',()=>{
  if(mode!=='column')return;
  targetProgress=THREE.MathUtils.clamp(scroll.scrollTop/(scroll.clientHeight*.57),0,data.length-1);
  const index=Math.round(targetProgress);if(index!==active){active=index;mark();}moving=true;focusUntil=performance.now()+1600;
 },{passive:true});
 let wheelLast=-Infinity,wheelConsumed=false;
 scroll.addEventListener('wheel',e=>{
  if(mode==='column')return;
  e.preventDefault();const now=performance.now();if(now-wheelLast>240)wheelConsumed=false;wheelLast=now;
  if(!wheelConsumed&&Math.abs(e.deltaY)>8)wheelConsumed=step(Math.sign(e.deltaY));
 },{passive:false});
 scroll.addEventListener('keydown',e=>{
  if(['ArrowDown','ArrowRight','PageDown',' '].includes(e.key)){e.preventDefault();if(mode==='column')scroll.scrollBy({top:scroll.clientHeight*.57,behavior:reduced.matches?'instant':'smooth'});else step(1);}
  if(['ArrowUp','ArrowLeft','PageUp'].includes(e.key)){e.preventDefault();if(mode==='column')scroll.scrollBy({top:-scroll.clientHeight*.57,behavior:reduced.matches?'instant':'smooth'});else step(-1);}
 });
 let touchY=null;scroll.addEventListener('touchstart',e=>{touchY=e.touches[0]?.clientY;},{passive:true});scroll.addEventListener('touchmove',e=>{if(mode==='column'||touchY===null)return;const delta=touchY-e.touches[0].clientY;if(Math.abs(delta)>36){step(Math.sign(delta));touchY=null;}},{passive:true});
 function updateClips(){research.updateWorldMatrix(true,false);const center=research.getWorldPosition(new THREE.Vector3());clips[0].constant=center.y+1.70;clips[1].constant=-(center.y-1.26);}
 function place(){const poses=paperStudyPoses(mode,data.length,progress);frames.forEach((item,i)=>{item.group.position.set(...poses[i].p);item.group.rotation.set(...poses[i].r);item.velocity.fill(0);});}
 place();mark();
 function resize(){spacer.style.height=mode==='column'?((data.length-1)*.57+1)*scroll.clientHeight+'px':'100%';updateClips();}
 function update(now){
  const dt=last===null?1/60:Math.min(.05,(now-last)/1000);last=now;
  updateClips();
  if(inspect){document.body.dataset.paperActive=data[active].id;document.body.dataset.paperMoving=String(moving);document.body.dataset.paperProgress=progress.toFixed(4);}
  if(!moving)return false;
  if(reduced.matches){progress=targetProgress;progressVelocity=0;}else [progress,progressVelocity]=springValue(progress,progressVelocity,targetProgress,dt,mode==='column'?19:10.5);
  const poses=paperStudyPoses(mode,data.length,THREE.MathUtils.clamp(progress,0,data.length-1));let energy=Math.abs(progress-targetProgress)+Math.abs(progressVelocity);
  frames.forEach((item,i)=>{
   const values=[...item.group.position.toArray(),item.group.rotation.x,item.group.rotation.y,item.group.rotation.z],targets=[...poses[i].p,...poses[i].r];
   for(let k=0;k<6;k++){
    if(mode!=='desk'||reduced.matches){values[k]=targets[k];item.velocity[k]=0;}else [values[k],item.velocity[k]]=springValue(values[k],item.velocity[k],targets[k],dt,11);
    energy+=Math.abs(values[k]-targets[k])+Math.abs(item.velocity[k]);
   }
   item.group.position.set(...values.slice(0,3));item.group.rotation.set(...values.slice(3));
  });
  if(energy<.0003){moving=false;progress=targetProgress;progressVelocity=0;place();}
  const centers=research.userData.paperCenters;for(let i=0;i<frames.length;i++)centers[i]=frames[i].group.position.x+frames[i].image.position.x;
  return true;
 }
 const hoverRay=new THREE.Raycaster(),hoverPointer=new THREE.Vector2();let hoverId=null,hoverAt=0;
 function hover(x,y,camera,enabled){
  if(mode!=='desk'||!enabled||x<0||moving)return;
  hoverPointer.set(x/innerWidth*2-1,1-y/innerHeight*2);hoverRay.setFromCamera(hoverPointer,camera);
  const hit=hoverRay.intersectObjects(frames.map(item=>item.image),false)[0];const item=hit&&frames.find(item=>item.image===hit.object),id=item?.publication.id||null;
  if(id!==hoverId){hoverId=id;hoverAt=performance.now();}
  if(id&&id!==data[active].id&&performance.now()-hoverAt>180)select(id);
 }
 return {links,mode,select,update,hover,resize,setVisible(value){controls.hidden=!value;if(value&&!visible){resize();}visible=value;},get active(){return data[active].id;},get moving(){return moving;},get focusIndex(){return performance.now()<focusUntil?active:null;},get camera(){return mode==='desk'?{position:[0,5.0,7.25],target:[0,-.40,.1]}:null;}};
}
