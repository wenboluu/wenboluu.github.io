import * as THREE from 'three';
import {createNavigation} from './gallery-navigation.js?v=5';
import {travelClock} from './frame-pacing.js?v=2';
import {createLampGuide} from './lamp-guide.js?v=102';
import {companionRoute,crossingMs,dolly} from './lamp-journey.js?v=87';
import {createPhysicalIntro} from './intro.js?v=33';
import {softenGallery} from './gallery-daylight.js?v=26';
import {createPublicationCatalog} from './publication-catalog.js?v=3';
import {createExhibits} from './exhibits.js?v=102';
const ease=t=>t*t*t*(10+t*(-15+6*t));
const clamp=x=>Math.max(0,Math.min(1,x));
export async function createTransition({scene,camera,robot,card,metal,sunlit,renderer,roomMaterial,partners,lampReply,profile}){
 await document.fonts.ready;
 const intro=await createPhysicalIntro({THREE,scene,camera,domIntro:document.querySelector('.intro'),renderer});
 const {research,life,links:exhibitLinks,papers,lifeMap,resize:resizeExhibits}=await createExhibits({scene,sunlit,metal,renderer});
 const modes=['corner','curve','partitions'],params=new URLSearchParams(location.search),name=modes.includes(params.get('mode'))?params.get('mode'):'curve';
 const helpers={wall(w,h,d,mat){return new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat||sunlit(new THREE.MeshStandardMaterial({color:0xf2f2ed,roughness:.94})));}};
 const {createVariant}=await (name==='curve' ? import('./variants/curve.js?v=1') :
   name==='corner' ? import('./variants/corner.js?v=1') : import('./variants/partitions.js?v=1'));
 const variant=createVariant({THREE,scene,sunlit,metal,research,life,helpers});
 // Fit each exhibit once per viewport. Use the original arc as a guide and
 // interpolate endpoint corrections, including the Life camera's rise.
 // The map must stay outside the reading frustum, including after expansion.
 const lifeAnchor=life.position.clone();
 const capture=()=>({position:camera.position.clone(),quaternion:camera.quaternion.clone(),projection:camera.projectionMatrix.clone()});
 const researchCamera = new THREE.PerspectiveCamera();
 let home = capture(), stops;
 const lampEnabled = params.get('guide') !== 'off';
 if (lampEnabled) {
   // The exhibits occupy the same studio with the architecture removed at setup.
   for (const architecture of variant.reflectionObjects) architecture.removeFromParent();
   variant.reflectionObjects = [];
   document.querySelector('.mode-nav').hidden = true;
 } else {
   document.querySelector('.mode-nav').hidden = false;
   softenGallery({THREE,scene,variant,name,research,life,material:roomMaterial});
 }
 const transit=travelClock();
 let s=0,from=0,to=0,playing=false,dirty=true,duration=0,cursor='';
 let firstPan=true;
 const reduced=matchMedia('(prefers-reduced-motion:reduce)');
 const dusk=document.documentElement.dataset.theme==='dusk';
 const lamp = lampEnabled ? createLampGuide({research,sunlit,metal,reducedMotion:reduced,dusk,study:params.get('idle')||'curious',diagnostics:params.has('inspect')}) : null;
 const wake=dusk && params.get('wake')==='1' && !params.has('still');
 let openingDim=0;
 const companion=lamp && lifeMap.projector ? companionRoute({research,lifeMap,reduced,partners,eye:camera.position,wake}) : null;
 // The camera rises and steps back in Life. Match the lamp's apparent
 // height to the original one at the portrait, including between stops.
 const foot=new THREE.Vector3();
 function lampScale(x,z){
   foot.set(x,-research.position.y,z).applyMatrix4(research.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
   const nominal=.365*home.projection.elements[5]/(home.position.z-.38);
   return nominal*(1+.085*Math.min(1,s))*Math.max(.1,-foot.z)/camera.projectionMatrix.elements[5];
 }
 function tapLamp(){
   if(companion&&s===0){if(!lampReply?.())companion.react();}
   else if(companion&&s===2)lifeMap.step();
   else lamp?.react();
 }
 const catalog=papers.mode?null:createPublicationCatalog({onPreview:id=>{papers.select(id);lamp?.focus(1);},onLeave:()=>lamp?.focus(null)});
 const hoverPointer = {x: -1, y: -1};
 const studyNav=document.querySelector('.motion-studies');
 if(lamp && studyNav){
   const selectStudy=value=>{
     lamp.setStudy(value);
     for(const button of studyNav.querySelectorAll('[data-idle]'))button.setAttribute('aria-pressed',String(button.dataset.idle===value));
     const url=new URL(location.href);url.searchParams.set('idle',value);history.replaceState(null,'',url);
   };
   for(const button of studyNav.querySelectorAll('[data-idle]'))button.addEventListener('click',()=>selectStudy(button.dataset.idle));
   const selected=params.get('idle')||'curious';
   for(const button of studyNav.querySelectorAll('[data-idle]'))button.setAttribute('aria-pressed',String(button.dataset.idle===selected));
 }

 function assemblyStop(){
   const angles={front:0,threequarter:.8,side:1.45};
   const angle=angles[params.get('detail')];if(angle===undefined)return null;
   const pivot=new THREE.Vector3(-3.72,-research.position.y+.59,1.2);
   const position=pivot.clone().add(new THREE.Vector3(Math.sin(angle)*2.4,.08,Math.cos(angle)*2.4));
   research.localToWorld(position);research.localToWorld(pivot);
   const view=new THREE.PerspectiveCamera(34,innerWidth/innerHeight,.1,60);view.position.copy(position);view.lookAt(pivot);view.updateMatrixWorld();
   document.body.classList.add('assembly-detail');
   return {position,quaternion:view.quaternion.clone(),projection:view.projectionMatrix.clone()};
 }
 function applyCamera(view, pose) {
   view.position.copy(pose.position);
   view.quaternion.copy(pose.quaternion);
   view.projectionMatrix.copy(pose.projection);
   view.projectionMatrixInverse.copy(pose.projection).invert();
   view.updateMatrixWorld(true);
 }
 function fitStops() {
   const projection = home.projection.clone();
   projection.elements[8]=projection.elements[9]=0;
   const makeStop = ({position,target})=>{
     const lens=new THREE.PerspectiveCamera();
     lens.position.set(...position);
     lens.lookAt(...target);
     return {position:lens.position, target:new THREE.Vector3(...target), quaternion:lens.quaternion,projection};
   };
   research.updateWorldMatrix(true,false);
   // Arrange the *physical* stations before fitting the camera. Widen
   // the gap on ultrawide monitors, where more of the floor is in view.
   life.position.copy(lifeAnchor);
   if (lampEnabled && name==='curve') {
     const halfWidth=1/projection.elements[0];
     life.translateX(Math.max(1.8, (8.0*halfWidth-3.0)/(.88+.47*halfWidth)));
     if(companion)life.translateX(lifeMap.flat?10:6.6);
   }
   life.updateWorldMatrix(true,false);
   const asWorld = a=>research.localToWorld(new THREE.Vector3(...a)).toArray();
   const st = papers.camera ? {position:asWorld(papers.camera.position),target:asWorld(papers.camera.target)} : variant.stops[0];
   const researchStop = makeStop(st);
   if (innerWidth<=720) {
     const offset=new THREE.Vector3(...(papers.mode?[papers.mode==='desk'?0:-.35,-.45,0]:[-.40,-.93,0])).applyQuaternion(research.quaternion);
     researchStop.target.add(offset);
     if(papers.mode) researchStop.position.sub(researchStop.target).multiplyScalar(Math.max(1,.98*innerHeight/innerWidth)).add(researchStop.target);
     researchStop.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(researchStop.position,researchStop.target,camera.up));
   }
   home.target=new THREE.Vector3(0,0,-home.position.z).applyQuaternion(home.quaternion).add(home.position);
   const end=lifeMap.camera(home.projection);
   const filmStop=makeStop(end);
   if(end.lens)filmStop.projection=end.lens;
   stops = [home,researchStop,filmStop];
   const detail=assemblyStop();
   if(detail) stops[1]={...detail,target:researchStop.target};
   applyCamera(researchCamera,stops[1]);
 }
 function poseAt(value) {
   if(Number.isInteger(value)) return stops[value];
   const segment=Math.floor(value),u=value-segment;
   const A=stops[segment],B=stops[segment+1];
   const position=A.position.clone().lerp(B.position,u),quaternion=A.quaternion.clone().slerp(B.quaternion,u);
   if(variant.route&&!params.has('detail')) {
     const v=variant.route(segment,u),start=variant.route(segment,0),end=variant.route(segment,1);
     // At Research the route is level. Ease into the overhead view
     // with a tangent there, even on a direct About-to-Life journey.
     const amount=segment===1 ? u*u*(2-u) : u;
     const along=key=>new THREE.Vector3(...v[key]).addScaledVector(A[key].clone().sub(new THREE.Vector3(...start[key])),1-amount)
       .addScaledVector(B[key].clone().sub(new THREE.Vector3(...end[key])),amount);
     position.copy(along('position'));
     const aim=along('target');
     if (segment===0 && name==='curve' && lampEnabled) {
       // Take a shallow step back between the arm and the lamp. This
       // keeps the incoming type below the fixed navigation when viewed
       // obliquely. Both offsets have zero velocity at the stops.
       const arch = 16*u*u*(1-u)*(1-u);
       position.addScaledVector(position.clone().sub(aim).normalize(),1.06*arch);
       aim.y += .44*arch;
     }
     if(segment===1 && companion){
       const arch=16*u*u*(1-u)*(1-u);
       position.addScaledVector(position.clone().sub(aim).normalize(),1.78*arch);
       aim.y-=.59*arch;
     }
     quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(position,aim,camera.up));
   }
   const projection=A.projection.clone();
   for(const i of [0,5,8,9]) projection.elements[i]+=(B.projection.elements[i]-projection.elements[i])*u;
   return {position,quaternion,projection};
 }
 let lifeStarted=false, papersStarted=false;
 function preparePapers(){
   if(papersStarted)return;
   papersStarted=true;
   papers.warmup?.();
 }
 function prepareLife(){
   if(lifeStarted)return;
   lifeStarted=true;
   lifeMap.warmup?.();
 }
 function prepareWhenStill(){
   if(lifeStarted)return;
   if(playing||partners.opening||document.hidden){setTimeout(prepareWhenStill,350);return;}
   prepareLife();
 }
 function travel(target,via) {
   if(target!==0)preparePapers();
   if(target===2)prepareLife();
   lamp?.noticeLight(0,false);
   from=s;to=target;transit.start();
   const distance=Math.abs(to-from);
   const base=companion ? (Math.max(from,to)>1?crossingMs:1660) : via==='nav'?940:firstPan?1320:1120;
   duration=base*Math.min(1,Math.sqrt(distance))+(distance>1?(companion?1510:440)*(distance-1):0);
   firstPan=false;
   indicate(null);
   playing=!reduced.matches&&distance>.0001;
   if(!playing)s=to;
   dirty=true;
 }
 const nav=createNavigation({travel,papers,projection:!!lifeMap.projector});
 function mark(){
   const reading=s===1&&!playing;
   nav.render(s,playing||!Number.isInteger(s));
   intro.object.visible=playing||s!==0;
   lifeMap.setVisible(s===2&&!playing);
   catalog?.setVisible(!!lamp&&reading);
   papers.setVisible?.(reading);
   if(studyNav)studyNav.hidden=!lamp||!params.has('compare')||!reading;
 }
 document.querySelectorAll('[data-mode]').forEach(a=>a.setAttribute('aria-current',a.dataset.mode===name?'page':'false'));
 document.querySelector('#scene').addEventListener('keydown',e=>{
   if(e.key==='Enter'&&lamp&&s===1&&!playing){e.preventDefault();tapLamp();}
 });
 const links=exhibitLinks,objects=[...new Set(links.map(l=>l.object))],ray=new THREE.Raycaster(),point=new THREE.Vector2();
 function pick(x,y){if(playing)return;if(lamp?.hitTest(x,y,camera,!!companion||Math.abs(s-1)<.001))return {lamp:true};point.set(x/innerWidth*2-1,1-y/innerHeight*2);ray.setFromCamera(point,camera);for(const hit of ray.intersectObjects(objects,false)){if(hit.object.material?.clippingPlanes?.some(plane=>plane.distanceToPoint(hit.point)<0))continue;for(const link of links){if(link.object!==hit.object||link.enabled&&!link.enabled())continue;const r=link.uvRect;if(r&&(!hit.uv||hit.uv.x<r.x0||hit.uv.x>r.x1||hit.uv.y<r.y0||hit.uv.y>r.y1))continue;return link;}}}
 let hoveredLink=null,lampSettling=false,readingDirty=true,pickPending=false,lastFocus;
 function indicate(link){
   if(link!==hoveredLink){
     hoveredLink?.leave?.();
     link?.enter?.();
     hoveredLink=link;
   }
   cursor=link?'pointer':'';
 }
 addEventListener('pointermove',e=>{
   hoverPointer.x=e.clientX;hoverPointer.y=e.clientY;
   readingDirty=true;
   // A high-rate mouse can send several samples before a single paint.
   // Clicks still test the exact release location in the pointerup handler.
   pickPending=true;
 },{passive:true});
 document.documentElement.addEventListener('pointerleave',()=>{
   hoverPointer.x=hoverPointer.y=-1;
   readingDirty=true;
   indicate(null);
 });
 let down=null;
 addEventListener('pointerdown',e=>{down=[e.clientX,e.clientY];});
 addEventListener('pointercancel',()=>{down=null;});
 addEventListener('pointerup',e=>{
   const start=down;
   down=null;
   if(!start||Math.hypot(e.clientX-start[0],e.clientY-start[1])>6)return;
   if(e.target.closest('a,button,[data-ui]')&&!e.target.closest('[data-paper-scroll]'))return;
   const link=pick(e.clientX,e.clientY);
   if(link?.lamp)tapLamp();
   else if(link?.action)link.action();
   else if(link?.url)window.open(link.url,'_blank','noopener');
 });
 function update(now=performance.now()){
   if(pickPending){
     pickPending=false;
     if(hoverPointer.x>=0)indicate(pick(hoverPointer.x,hoverPointer.y));
   }
   if (playing) {
     const elapsed=transit.tick(now);
     profile?.sample(elapsed);
     const time = reduced.matches ? 1 : clamp(elapsed/duration);
     // Keep the six-step walk intact on a direct visit in either direction.
     if(companion&&Math.abs(to-from)===2){
       const forward=from===0?time:1-time,split=1510/duration;
       s=forward<split?dolly(forward/split):1+dolly((forward-split)/(1-split));
     }else{
       const segment=companion?dolly(time):ease(time);
       s=from+(to-from)*clamp(segment);
     }
     dirty = true;
     if (time === 1) { s=to; playing=false; }
   }
   const moved=dirty;
   if (moved) {
     dirty=false;
     applyCamera(camera,poseAt(s));
     mark();
     papers.afterCamera?.(camera,{station:s,playing,researchCamera});
   }
   // Do not raycast or animate an off-screen lamp at display cadence.
   const reading = s===1&&!playing;
   if(moved&&reading)companion?.leaveHome();
   let paperMoving=false, lampMoving=false, lifeMoving=false;
   if (moved || reading || papers.moving) {
     paperMoving=profile?profile.span('papers',()=>papers.update(now)):papers.update(now);
     const desk=research.userData.readingLamp;
     if(companion&&reading&&desk){
       desk.clearance??=desk.scale;
       desk.scale=Math.min(desk.clearance,lampScale(desk.x,desk.z));
     }
     if(moved||readingDirty||paperMoving||papers.moving||!companion||papers.focusIndex!==lastFocus){
       papers.hover?.(hoverPointer.x,hoverPointer.y,camera,reading);
       if(papers.mode) lamp?.focus(papers.focusIndex);
       lastFocus=papers.focusIndex;
       lamp?.hover(hoverPointer.x,hoverPointer.y,camera,reading);
       readingDirty=false;
     }
     if(!companion||reading)lampMoving=profile?profile.span('lamp',()=>lamp?.update(now)):lamp?.update(now);
     if(reading)papers.light?.();
   }
   if (moved || s===2 || lifeMap.moving) {
     lifeMap.depart?.(s);
     lifeMap.hover(hoverPointer.x,hoverPointer.y,camera,s===2&&!playing);
     lifeMoving=lifeMap.update(now);
   }
   if(companion&&!reading&&(s!==2||moved||lifeMoving||lampSettling)){
     const trip=companion.pose(now,s,Math.sign(to-from));
     openingDim=trip?.roomDim??0;
     if(trip&&s>0){
       const scale=lampScale(trip.x,trip.z);
       if(trip.projecting)trip.beam*=trip.scale/scale;
       if(trip.rise!==undefined)trip.hopHeight=trip.rise*scale;
       trip.scale=scale;
       if(params.has('inspect'))document.body.dataset.stepHeight=trip.hopHeight.toFixed(3);
     }
     lampMoving=profile?profile.span('lamp',()=>lamp.update(now,trip)):lamp.update(now,trip);
     lampSettling=lampMoving;
   }
   return moved||paperMoving||lampMoving||lifeMoving;
 }
 fitStops();
 s=nav.initial;
 update();
 return {
   setTwilight(level) {
     lamp?.setTwilight(level);
     lifeMap.setTwilight?.(level);
     lampSettling=true;
   },
   noticeLight(now,night){lamp?.noticeLight(now,night&&!playing);},
   refreshInk: intro.refreshInk,
   primeReading(){
     if(papers.mode!=='list')return;
     const before=intro.object.visible;
     try {
       renderer.setScissor(0,0,2,2);
       renderer.setScissorTest(true);
       intro.object.visible=true;
       renderer.render(scene,camera);
       renderer.render(scene,researchCamera);
     } finally {
       intro.object.visible=before;
       renderer.setScissorTest(false);
     }
   },
   warmup(){
     // Serve a deep link immediately. Keep relief uploads off the initial
     // portrait and paper frames, even on a warm local cache.
     if (s===2) {
       prepareLife();
       requestAnimationFrame(preparePapers);
     } else {
       // Leave the first animation frames clear of figure decoding and
       // texture uploads. Navigation can always preempt this short delay.
       if(partners.opening)setTimeout(preparePapers,420);
       else preparePapers();
       setTimeout(prepareWhenStill,s===1?350:2600);
     }
   },
   update,joints(){return null;},afterPose(){},
   inviteLamp(gesture){companion?.invite(gesture);},
   get companion(){return !!companion;},
   get projectionDim(){return openingDim || lifeMap.projectionDim || 0;},
   get receivers(){return research.userData.lampReceivers;},
   get shadeMatrix(){return lamp?.shadeMatrix;},
   invalidateCamera(){intro.resize(camera);home=capture();resizeExhibits();fitStops();nav.resize();dirty=true;},
   get idleMotion(){return Math.abs(s-1)<.001&&!playing&&!papers.moving&&!!lamp?.idleMotion;},
   get active(){return s>.0001||playing;},get playing(){return playing;},
   get station(){return s;},get cursor(){return cursor;},get pendantMode(){return 'free';},
   get resting(){return s===2&&!playing&&!dirty&&!pickPending&&!lifeMap.moving&&!lampSettling&&!!companion;},
   get reflectionObjects(){return [research,life,...(variant.reflectionObjects||[])];},
 };
}
