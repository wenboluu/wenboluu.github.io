import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {performance} from 'node:perf_hooks';
import {createLampCharacter, sampleCharacterClip, sampleLampIdle, STUDIES} from '../lamp-character.js';
import * as THREE from '../vendor/three.module.min.js';
import {companionRoute} from '../lamp-journey.js';
import {strikeLamp} from '../film-gate.js';
import {encounters,playAt,playDuration,createLipProbe} from '../lamp-play.js';
import {ChainPendant,springStep} from '../physics.js';
import {cardToWorld,targetFrame} from '../kinematics.js';
const source = (await fs.readFile(new URL('../lamp-guide.js', import.meta.url), 'utf8'))
  .replace("from 'three'", `from '${new URL('../vendor/three.module.min.js', import.meta.url).href}'`)
  .replace("from './lamp-character.js?v=3'", `from '${new URL('../lamp-character.js', import.meta.url).href}'`);
const {createLampGuide, sampleLampHop, planLampStep, planLampDock, sampleLampGlow} = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));

globalThis.document = {body: {dataset: {}}, createElement: () => ({getContext: () => ({createRadialGradient: () => ({addColorStop() {}}), fillRect() {}})})};
globalThis.innerWidth = 1180;
globalThis.innerHeight = 775;

function rig(study='curious',dusk=false) {
  const scene = new THREE.Scene(), research = new THREE.Group();
  // Use the actual curved-gallery coordinate system, not a frontal substitute.
  research.position.set(4 + 20 * Math.sin(.34), 1.65, 20 - 20 * Math.cos(.34));
  research.rotation.y = -.34;
  scene.add(research);
  const camera = new THREE.PerspectiveCamera(43, innerWidth / innerHeight, .1, 60);
  camera.position.set(4 + 11.6 * Math.sin(.34), 1.65, 20 - 11.6 * Math.cos(.34));
  camera.lookAt(research.position);
  camera.updateMatrixWorld();
  const reduced={matches:false};
  const guide = createLampGuide({research, sunlit: m => m, metal: new THREE.MeshStandardMaterial(), reducedMotion: reduced, study,dusk});
  let now = performance.now();
  const body = scene.getObjectByName('jumping-lamp');
  const shell = scene.getObjectByName('lamp-bell-shade');
  const upper = scene.getObjectByName('lamp-upper-link');
  const head = scene.getObjectByName('silver-conical-lamp-head');
  function point(local) {
    const world = research.localToWorld(new THREE.Vector3(...local));
    const p = world.project(camera);
    return [(p.x + 1) * innerWidth / 2, (1 - p.y) * innerHeight / 2];
  }
  function hover(x, y) { guide.hover(x, y, camera, true); }
  function tick(count = 1, inspect = () => {}) {
    for (let i = 0; i < count; i++) {
      const changed=guide.update(now += 1000 / 120);
      scene.updateMatrixWorld(true);
      inspect(changed);
    }
  }
  return {scene, research, camera, guide, body, shell, upper, head, point, hover, tick, reduced, react: () => guide.react(now)};
}

function assertClear(r) {
  // The rod's swept capsule must stay outside the shade's full interior,
  // including its mouth: a rod inside the opening is visibly wrong even if
  // it happens not to intersect a particular surface triangle.
  for (let i = 0; i <= 32; i++) {
    const p = r.upper.localToWorld(new THREE.Vector3(0, i / 32 - .5, 0));
    r.shell.worldToLocal(p);
    if (p.z < -.21 - .045 || p.z > .22 + .045) continue;
    const z = Math.max(-.21, Math.min(.22, p.z));
    const profile = [[-.21,.07],[-.175,.078],[-.12,.079],[-.075,.088],[-.02,.116],[.045,.16],[.115,.204],[.18,.233],[.22,.238]];
    let radius = .238;
    for (let j = 1; j < profile.length; j++) if (z <= profile[j][0]) {
      const [a,ra] = profile[j-1], [b,rb] = profile[j];
      radius = ra + (rb-ra)*(z-a)/(b-a); break;
    }
    assert.ok(Math.hypot(p.x,p.y) > radius + .045, `rod enters shade: ${JSON.stringify(p)}`);
  }
  r.scene.traverse(o => assert.ok(o.matrixWorld.elements.every(Number.isFinite)));
}

function viewerFacing(r) {
  const axis=new THREE.Vector3(0,0,1).transformDirection(r.shell.matrixWorld);
  const light=r.shell.children.find(o=>o.isSpotLight);
  const eye=r.camera.position.clone().sub(light.getWorldPosition(new THREE.Vector3())).normalize();
  return axis.dot(eye);
}

test('pointer attention allows natural gaze while the base remains planted', () => {
  const r = rig(); const initialX = r.body.position.x;
  for (const xy of [[20,100],[1160,750],[100,730],[1100,120],[590,90]]) {
    r.hover(...xy); r.tick(140, () => assertClear(r));
    r.tick(180, () => assertClear(r));
    assert.equal(r.body.position.x, initialX);
    assert.equal(r.body.position.y, 0);
  }
});

test('vertical reading lamp takes a break and immediately resumes when a paper is focused',()=>{
  const r=rig();
  const data=r.research.userData;
  data.lampPinned=true;
  data.readingLamp={x:-3,z:1.2,scale:.8};
  data.paperTargets=()=>[.9,0,-.9].map(y=>({object:{visible:true},center:new THREE.Vector3(-1.8,y,.1)}));
  r.hover(-1,-1);
  let glance=false;
  r.tick(910,()=>{if(document.body.dataset.lampCharacter==='idle')glance=true;});
  assert.ok(glance);
  r.guide.focus(2);
  r.hover(-1,-1);
  r.tick(1);
  assert.equal(document.body.dataset.lampCharacter,'suspended');
  assert.equal(document.body.dataset.lampPaper,'2');
  assert.equal(document.body.dataset.lampMotion,'rest');
});

test('paper travel chains landing into the next takeoff and turns before reversing', () => {
  const r = rig();
  r.hover(...r.point([2.72,.25,.05]));
  let flights = 0, lastPhase = '', firstX = r.body.position.x, movedDuringTurn = false;
  let lastX = firstX;
  r.tick(650, () => {
    const phase = document.body.dataset.lampMotion;
    if (phase === 'flight' && lastPhase !== 'flight') flights++;
    assertClear(r); lastPhase = phase;
  });
  assert.ok(flights >= 3); assert.ok(r.body.position.x > firstX + 3);
  r.hover(...r.point([-2.72,.25,.05]));
  let sawTurn = false;
  r.tick(650, () => {
    const phase = document.body.dataset.lampMotion;
    if (phase === 'turn') {if(sawTurn && r.body.position.x !== lastX) movedDuringTurn = true; sawTurn = true;}
    lastX = r.body.position.x; assertClear(r);
  });
  assert.ok(sawTurn); assert.equal(movedDuringTurn, false);
});

test('leaving a paper completes the current flight then stops, without more hops', () => {
  const r = rig(); r.hover(...r.point([2.72,.25,.05]));
  r.tick(45);
  r.hover(1100,740);
  r.tick(300, () => assertClear(r));
  const parkedX = r.body.position.x;
  r.tick(400, () => assert.equal(r.body.position.x, parkedX));
});

test('continuous hops share the compressed landing pose and shorten the grounded interval', () => {
  const first = sampleLampHop(100,1,{continuing:true});
  const next = sampleLampHop(0,1,{continued:true,continuing:true});
  assert.equal(first.compression,next.compression);
  assert.equal(first.lean,next.lean); assert.ok(Math.abs(first.roll-next.roll)<1e-8);
  const continuing = sampleLampHop(100,1,{continued:true,continuing:true});
  const isolated = sampleLampHop(100,1);
  assert.ok(continuing.duration < isolated.duration - .20);
  assert.ok(planLampStep(4).timeScale < planLampStep(.6).timeScale);
  for(const options of [{},{continuing:true},{continued:true,continuing:true}]) {
    let prev = sampleLampHop(0,1,options);
    for(let t=.001;t<=prev.duration+.001;t+=.001) {
      const p=sampleLampHop(t,1,options);
      assert.ok(p.x >= prev.x - 1e-8 && p.y >= 0);
      assert.ok(Math.abs(p.compression-prev.compression)<.025);
      prev=p;
    }
  }
});

test('upper rod clears the shade across the complete permitted yaw/pitch range', () => {
  const r = rig(); r.hover(1100,700); r.tick(250);
  const turret = r.head.parent;
  for(let yaw=-Math.PI; yaw<=Math.PI; yaw+=Math.PI/12) {
    for(let pitch=-.8; pitch<=.65; pitch+=.1) {
      for(const tilt of [0]) {
        turret.rotation.y=yaw;
        r.head.rotation.set(pitch,0,tilt);
        r.scene.updateMatrixWorld(true);
        assertAssembly(r);
      }
    }
  }
});


function assertAssembly(r) {
  assertClear(r);
  const part=name=>r.scene.getObjectByName(name);
  const bodyInverse=r.body.matrixWorld.clone().invert();
  const vertices=(object,transform=bodyInverse)=>{
    const a=object.geometry.attributes.position;
    return Array.from({length:a.count},(_,i)=>new THREE.Vector3().fromBufferAttribute(a,i).applyMatrix4(object.matrixWorld).applyMatrix4(transform));
  };
  // Covers and links occupy separate axial layers; no rod can cut through a face.
  const coverInset=Math.abs(part('lamp-elbow-cover-1').position.z)-part('lamp-elbow-cover-1').geometry.parameters.height/2;
  for(const name of ['lamp-lower-link','lamp-upper-link']) {
    const zs=vertices(part(name)).map(p=>p.z);
    assert.ok(Math.max(...zs)<coverInset && Math.min(...zs)>-coverInset, name+' intersects cover layer');
  }
  for(const joint of ['shoulder','elbow']) {
    const centre=part(`lamp-${joint}-joint`).position;
    for(const sign of [-1,1]) {
      const cover=part(`lamp-${joint}-cover-${sign}`);
      const ys=vertices(cover).map(p=>p.y);
      assert.ok(Math.min(...ys)>.095, joint+' cover enters base deck');
      const hub=part(`lamp-${joint}-hub`).geometry.parameters;
      assert.ok(Math.abs(Math.abs(cover.position.z)-(hub.height+cover.geometry.parameters.height)/2)<1e-6);
    }
  }
  // Two distinct link planes prevent the arms cutting into each other on a crouch.
  const lower=part('lamp-lower-link');
  assert.ok(Math.abs(r.upper.position.z-lower.position.z)>lower.geometry.parameters.radiusBottom+r.upper.geometry.parameters.radiusBottom+.002);
  assert.equal(r.head.rotation.z,0);
  const pin=part('lamp-head-pitch-pin');
  const pinAxis=new THREE.Vector3(0,1,0).transformDirection(pin.matrixWorld);
  const caps=[part('lamp-neck-cap--1'),part('lamp-neck-cap-1')];
  const capAxis=caps[1].getWorldPosition(new THREE.Vector3()).sub(caps[0].getWorldPosition(new THREE.Vector3())).normalize();
  assert.ok(Math.abs(pinAxis.dot(capAxis))>1-1e-8,'shade pin no longer coaxial with fork');
  const pinCentre=pin.getWorldPosition(new THREE.Vector3());
  const capMid=caps[0].getWorldPosition(new THREE.Vector3()).add(caps[1].getWorldPosition(new THREE.Vector3())).multiplyScalar(.5);
  assert.ok(pinCentre.distanceTo(capMid)<1e-8);
  // Check the stationary neck and both hubs against the full shade volume,
  // not just the upper rod. The shade-mounted lug is the intended attachment.
  const shellInverse=r.shell.matrixWorld.clone().invert();
  const profile=[[-.21,.07],[-.175,.078],[-.12,.079],[-.075,.088],[-.02,.116],[.045,.16],[.115,.204],[.18,.233],[.22,.238]];
  r.scene.traverse(o=>{
    if(!o.isMesh || !(o.name.startsWith('lamp-neck-') || o.name.includes('-cover-') || o.name==='lamp-wrist-socket'))return;
    for(const point of vertices(o,shellInverse)) {
      if(point.z<-.21 || point.z>.22)continue;
      let radius=.238;
      for(let i=1;i<profile.length;i++)if(point.z<=profile[i][0]){
        const [a,ra]=profile[i-1],[b,rb]=profile[i];radius=ra+(rb-ra)*(point.z-a)/(b-a);break;
      }
      assert.ok(Math.hypot(point.x,point.y)>radius+.001,o.name+' enters shade volume');
    }
  });
  const turret=r.head.parent, inverse=turret.matrixWorld.clone().invert();
  assert.ok(vertices(part('shade-underside-mount'),inverse).every(p=>Math.abs(p.x)<.0225),'lug clips neck cheeks');
  const base=part('lamp-base');
  const floorVertices=vertices(base,new THREE.Matrix4());
  assert.ok(Math.min(...floorVertices.map(p=>p.y))>=-1e-5,'base cuts through floor');
  const shoulder=part('lamp-shoulder-joint').position;
  const elbow=part('lamp-elbow-joint').position;
  const wrist=part('lamp-wrist-socket').position.clone();wrist.z-=r.upper.userData.socketPlane;
  assert.ok(Math.abs(shoulder.distanceTo(elbow)-.59)<1e-7);
  assert.ok(Math.abs(elbow.distanceTo(wrist)-.65)<1e-7);
}

test('blue hour keeps the projector on its mark and softens only the mist',()=>{
  const day=rig(),dusk=rig('curious',true);
  const now=performance.now();
  const projector={foot:new THREE.Vector3(14,0,8),target:new THREE.Vector3(20,2.5,7),
    scale:1.06,...strikeLamp(2000)};
  const beams=[day,dusk].map(r=>{
    r.research.userData.readingLamp={x:-2.56,z:2.5,scale:.66};
    const route=companionRoute({research:r.research,lifeMap:{projector},reduced:r.reduced});
    r.guide.update(now,route.pose(now,2,1));
    return r.scene.getObjectByName('lamp-air-beam').material.uniforms;
  });
  assert.equal(beams[0].uLength.value,beams[1].uLength.value);
  assert.ok(beams[1].uBloom.value>0&&beams[1].uBloom.value<beams[0].uBloom.value);
});

test('a change of daylight prompts a single upward glance before the warm beam returns',()=>{
  const r=rig(), start=performance.now();
  const beam=r.scene.getObjectByName('lamp-air-beam').material.uniforms;
  const pose={x:-2,z:1.2,scale:.65,yaw:0,aim:new THREE.Vector3(1,-1,1),
    compression:0,roll:0,lean:0,hopHeight:0,power:.15,beam:1.47};
  const samples=[];
  r.guide.noticeLight(start,true);
  for(let i=0;i<=150;i++){
    r.guide.setTwilight(Math.min(1,i/99));
    r.guide.update(start+i*1000/60,pose);
    r.scene.updateMatrixWorld(true);
    assertAssembly(r);
    samples.push({pitch:r.head.rotation.x,bloom:beam.uBloom.value});
  }
  assert.ok(samples[55].pitch<samples[18].pitch-.5);
  assert.equal(samples[55].bloom,0);
  assert.ok(samples[80].bloom>samples[145].bloom);
  assert.equal(samples[145].bloom,samples[150].bloom);
  assert.ok(samples[145].bloom>0);
});

test('blue-hour opening looks up before lighting, then yields to normal motion',()=>{
  const r=rig('curious',true);
  r.research.userData.readingLamp={x:-2.56,z:2.5,scale:.66};
  const projector={foot:new THREE.Vector3(14,0,8),target:new THREE.Vector3(20,2.5,7),scale:1,pulse:0};
  const partners={time:0};
  const context={research:r.research,lifeMap:{projector},reduced:r.reduced,partners};
  const route=companionRoute({...context,wake:true}),normal=companionRoute(context);
  const samples=[];
  let now=performance.now();
  for(let frame=0;frame<=66;frame++){
    partners.time=frame/30;
    now+=1000/30;
    const pose=route.pose(now,0,1);
    samples.push(pose);
    r.guide.update(now,pose);
    r.scene.updateMatrixWorld(true);
    assertAssembly(r);
    if(frame>=61)assert.deepEqual(pose,normal.pose(now,0,1));
  }
  assert.equal(samples[15].roomDim,1);
  assert.ok(samples[25].aim.y>samples[10].aim.y+.6);
  assert.equal(samples[30].power,0);
  assert.ok(samples[39].power>.6);
  partners.time=.3;
  r.reduced.matches=true;
  assert.deepEqual(route.pose(now,0,1),normal.pose(now,0,1));
});

test('portrait replies and projector ignition keep the feet planted and the shade clear',()=>{
  const r=rig();
  r.research.userData.readingLamp={x:-2.56,z:2.5,scale:.66};
  const projector={foot:new THREE.Vector3(14,0,8),target:new THREE.Vector3(20,2.5,7),
    pin:new THREE.Vector3(16,.31,9),scale:1.06,pulse:0};
  const route=companionRoute({research:r.research,lifeMap:{projector},reduced:r.reduced});
  let now=performance.now();
  r.guide.hover(-1,-1,r.camera,false);
  for(const act of [0,1,2,3]){
    route.invite(act,now);
    const film=act===3;
    const base=film?projector.foot:new THREE.Vector3(.70,0,.38);
    for(let i=0;i<=120;i++){
      now+=film?1000/60:1000/30;
      Object.assign(projector,strikeLamp(i*1000/60));
      r.guide.update(now,route.pose(now,film?2:0,1));
      r.scene.updateMatrixWorld(true);
      assertAssembly(r);
      assert.ok(r.body.getWorldPosition(new THREE.Vector3()).distanceTo(base)<1e-6);
    }
  }
});

test('the same lamp clears the floor and neck on both camera journeys in each direction',()=>{
  const r=rig();
  r.research.userData.readingLamp={x:-2.56,z:2.5,scale:.66};
  const projector={foot:new THREE.Vector3(14,0,8),target:new THREE.Vector3(20,2.5,7),scale:1.06,pulse:0};
  const route=companionRoute({research:r.research,lifeMap:{projector},reduced:r.reduced});
  let now=performance.now();
  r.guide.hover(-1,-1,r.camera,false);
  for(const direction of [1,-1]){
    for(let i=0;i<=240;i++){
      const value=direction===1?i/120:2-i/120;
      const pose=route.pose(now,value,direction);
      r.guide.update(now+=1000/120,pose);
      r.scene.updateMatrixWorld(true);
      assertAssembly(r);
      if(value===0||value===2){
        const foot=r.body.getWorldPosition(new THREE.Vector3());
        assert.ok(foot.distanceTo(value===0?new THREE.Vector3(.70,0,.38):projector.foot)<1e-6);
      }
    }
  }
});

function visit(name,hz){
  const r=rig(),partners={},eye=new THREE.Vector3(.33,1,5.4);
  r.research.userData.readingLamp={x:-2.56,z:2.5,scale:.66};
  const projector={foot:new THREE.Vector3(),target:new THREE.Vector3(),scale:1,pulse:0};
  const route=companionRoute({research:r.research,lifeMap:{projector},reduced:r.reduced,partners,eye});
  const offset=Array(6).fill(0),velocity=offset.slice(),badge=name.startsWith('badge');
  const anchor=()=>cardToWorld({tcp:targetFrame([.28+offset[0],1.86+offset[1],-.5],.2+offset[3],offset[4],offset[5])},[badge?-.2:.17,-.43,0]);
  const sim=new ChainPendant(anchor(),badge?.13:.21,{links:badge?6:10});
  const probe=createLipProbe(),lightAxis=new THREE.Vector3(),foot=new THREE.Vector3();
  let hit=null,now=performance.now(),swing=0,look=0;
  for(let n=0;n<=playDuration*hz;n++){
    const t=n/hz,play=playAt(t,name,hit??Infinity);
    Object.assign(partners,{play,exchange:play,time:t,charm:sim.end});
    const pose=route.pose(now,0,1);
    r.guide.update(now+=1000/hz,pose);
    r.scene.updateMatrixWorld(true);
    if(n%6===0)assertAssembly(r);
    if(play.contact&&hit===null&&probe(r.guide.shadeMatrix.elements,{sim,spin:{angle:0}},(badge?.15:.14)*.82/1.07,badge,1/hz))hit=t;
    for(let i=0;i<120/hz;i++){
      springStep(offset,velocity,play.offset,1/120,30,11);
      sim.step(anchor(),1/120);
    }
    swing=Math.max(swing,Math.abs(sim.end[0]-sim.p[0][0]));
    r.body.getWorldPosition(foot);
    lightAxis.set(0,0,1).transformDirection(r.shell.matrixWorld);
    const footRadius=.285*r.body.scale.x;
    assert.ok(foot.z-footRadius>=-.8,'base must stay in front of the cove');
    if(foot.z<-.645&&lightAxis.dot(eye.clone().sub(r.shell.getWorldPosition(new THREE.Vector3())).normalize())>.985)look+=1/hz;
  }
  assert.ok(foot.distanceTo(new THREE.Vector3(.70,0,.38))<1e-6);
  return {hit,swing,look};
}
test('lamp taps and dodge attempts are decided by actual shade contact, with a brief rear glance',()=>{
  for(const name of encounters)for(const hz of [30,60]){
    const {hit,swing,look}=visit(name,hz);
    if(name.endsWith('dodge')){
      assert.ok(look>.22&&look<1.12,'only a short glance from behind');
      assert.equal(hit,null);
      assert.ok(swing<.045);
    }else{
      assert.equal(look,0);
      assert.ok(hit>1.59&&hit<1.98);
      assert.ok(swing>.045&&swing<.11);
    }
  }
});

for(const study of Object.keys(STUDIES)) {
  test(study+': complete assembly survives idle, greetings, travel, reverse and interruption',()=>{
    const r=rig(study); r.hover(1100,700);r.tick(600,()=>assertAssembly(r));
    r.react();r.tick(550,()=>assertAssembly(r));
    r.hover(...r.point([2.72,.25,.05]));r.tick(650,()=>assertAssembly(r));
    r.hover(...r.point([-2.72,.25,.05]));r.tick(80,()=>assertAssembly(r));
    r.hover(1100,700);r.tick(600,()=>assertAssembly(r));
  });
  test(study+': base stays planted, meaningful poses hold, tiny cursor noise does not retrigger',()=>{
    const r=rig(study);r.hover(1100,700);
    let sawIdle=false;
    for(let i=0;i<3000;i++){r.tick();if(document.body.dataset.lampCharacter==='idle')sawIdle=true;if(sawIdle&&document.body.dataset.lampCharacter==='hold')break;}
    assert.ok(sawIdle);r.tick(90);
    const x=r.body.position.x;let redraws=0;
    r.tick(180,changed=>{if(changed)redraws++;assert.equal(r.body.position.x,x);assert.equal(r.body.position.y,0);});
    assert.ok(redraws<10,`${redraws} redraws during hold`);
    const director=createLampCharacter(study);let p;
    for(let i=0;i<144;i++)p=director.update(i/120,{enabled:true,pointerActive:true,u:.4,v:.2});
    const focus=p.focusU;
    for(let i=144;i<216;i++)p=director.update(i/120,{enabled:true,pointerActive:true,u:.4+(i%2)*.001,v:.2});
    assert.equal(p.focusU,focus);
  });
}

test('three studies have distinct authored timing and head leads the support',()=>{
  assert.ok(sampleCharacterClip('quiet','observe',100).duration>sampleCharacterClip('curious','observe',100).duration);
  assert.ok(sampleCharacterClip('companion','observe',100).duration<sampleCharacterClip('curious','observe',100).duration);
  for(const study of Object.keys(STUDIES)) {
    const first=sampleCharacterClip(study,'observe',.15);
    assert.equal(first.lean,0);
    assert.deepEqual(sampleCharacterClip(study,'observe',100),sampleCharacterClip(study,'observe',-1));
    let prev=sampleCharacterClip(study,'observe',0);
    for(let t=.005;t<4.5;t+=.005) {
      const next=sampleCharacterClip(study,'observe',t);
      for(const k of ['yaw','pitch','compression','lean','baseYaw']) assert.ok(Math.abs(next[k]-prev[k])<.04);
      prev=next;
    }
  }
});

test('lamp picking greets once, respects reduced motion, and keeps directional glow',()=>{
  const r=rig();r.hover(1100,700);r.tick(300);
  const target=r.shell.localToWorld(new THREE.Vector3(0,0,.06)).project(r.camera);
  assert.equal(r.guide.hitTest((target.x+1)*innerWidth/2,(1-target.y)*innerHeight/2,r.camera),true);
  assert.equal(r.guide.hitTest(innerWidth/2,50,r.camera),false);
  r.react();r.tick(20);assert.equal(document.body.dataset.lampReaction,'greeting');
  r.react();r.tick(500);assert.equal(document.body.dataset.lampReaction,'idle');
  const halo=r.scene.getObjectByName('lamp-audience-halo');assert.equal(halo.visible,true);assert.ok(halo.material.opacity<=.23);
  r.reduced.matches=true;r.tick(6);const pose=r.body.matrixWorld.clone();let redraws=0;
  r.tick(500,changed=>{if(changed)redraws++;assert.deepEqual(r.body.matrixWorld.elements,pose.elements);});
  assert.equal(redraws,0);
  r.hover(...r.point([2.72,.25,.05]));r.tick(3);assert.ok(halo.material.opacity<.15);
});

test('study switches blend from the current pose without snapping',()=>{
 const d=createLampCharacter('curious');let prev;
 for(let i=0;i<400;i++)prev=d.update(i/120,{enabled:true,pointerActive:true,u:.4,v:.3});
 d.setStudy('quiet');const next=d.update(400/120,{enabled:true,pointerActive:true,u:.4,v:.3});
 assert.ok(Math.abs(next.lean-prev.lean)<.003);assert.ok(Math.abs(next.compression-prev.compression)<.003);
});


test('paper approach chooses the near lighting side without crossing past the paper',()=>{
  assert.equal(planLampDock(0,.74).side,'right');assert.ok(Math.abs(planLampDock(0,.74).x+.74)<1e-9);
  assert.deepEqual(planLampDock(2,-.74),{side:'left',x:.7400000000000002});
  assert.deepEqual(planLampDock(1,.74),{side:'right',x:.74});
  const r=rig();r.hover(...r.point([2.72,.25,.05]));r.tick(700);
  assert.equal(document.body.dataset.lampLightSide,'left');
  r.hover(...r.point([-2.72,.25,.05]));
  let minimumX=Infinity;r.tick(700,()=>{minimumX=Math.min(minimumX,r.body.position.x);assertAssembly(r);});
  assert.equal(document.body.dataset.lampLightSide,'right');
  assert.ok(Math.abs(r.body.position.x+.74)<1e-6);
  assert.ok(minimumX>=-.740001,'return path crossed to the far side');
  const lightAxis=new THREE.Vector3(0,0,1).transformDirection(r.shell.matrixWorld);
  const researchRotation=r.research.getWorldQuaternion(new THREE.Quaternion()).invert();
  lightAxis.applyQuaternion(researchRotation);assert.ok(lightAxis.x<0,'right-side lamp should light toward the left');
});

test('shade is opaque from inside, including the narrow annulus around the bulb',()=>{
 const r=rig();r.tick(10);
 const meshes=[];r.shell.traverse(o=>{if(o.isMesh)meshes.push(o);});
 let oldOpeningLeaks=0;
 // Offset angles away from exact triangulation seams to avoid ambiguous edge-only ray hits.
 for(const radius of [.063,.065,.067,.069,.071,.075,.12,.2])for(let a=.017;a<Math.PI*2;a+=Math.PI/12){
   const origin=r.shell.localToWorld(new THREE.Vector3(Math.cos(a)*radius,Math.sin(a)*radius,.25));
   const ray=new THREE.Raycaster(origin,new THREE.Vector3(0,0,-1).transformDirection(r.shell.matrixWorld),0,2);
   assert.ok(ray.intersectObjects(meshes,false).length>0,`background leaks at r=${radius}, a=${a}`);
   const original=meshes.filter(o=>!['lamp-shade-rear-closure','lamp-bulb-stem','lamp-bulb-socket'].includes(o.name));
   if(ray.intersectObjects(original,false).length===0)oldOpeningLeaks++;
 }
 assert.ok(oldOpeningLeaks>0,'test must detect the previous uncapped opening');
});

for(const study of Object.keys(STUDIES))test(study+': unattended lamp scans, bows and tucks, then notices new input',()=>{
 const r=rig(study);r.hover(-1,-1);
 const x=r.body.position.x;let minimumFacing=1,minHeight=Infinity,maxHeight=-Infinity;let idleFrames=0;
 r.tick(1800,()=>{
   assert.equal(r.body.position.x,x);assert.equal(r.body.position.y,0);assertAssembly(r);
   if(document.body.dataset.lampCharacter==='idle'){
     idleFrames++;
     const axis=new THREE.Vector3(0,0,1).transformDirection(r.shell.matrixWorld);
     const eye=r.camera.position.clone().sub(r.shell.getWorldPosition(new THREE.Vector3())).normalize();
     minimumFacing=Math.min(minimumFacing,axis.dot(eye));
     const wrist=r.scene.getObjectByName('lamp-wrist-socket').position.y;
     minHeight=Math.min(minHeight,wrist);maxHeight=Math.max(maxHeight,wrist);
   }
 });
 assert.ok(idleFrames>100);assert.ok(minimumFacing<.25,'idle still stares at the audience');
 assert.ok(maxHeight-minHeight>.20,'idle silhouette does not bend and stretch enough');
 r.hover(1100,700);r.tick(160,()=>assertAssembly(r));
});


for(const study of Object.keys(STUDIES))test(study+': brief eye contact gives way to side gaze, with the warm glow retained',()=>{
  const r=rig(study);r.hover(590,700);
  const halo=r.scene.getObjectByName('lamp-audience-halo');
  let longest=0,run=0,contact=0,sideways=0,peakGlow=0;
  const inspect=()=>{
    const facing=viewerFacing(r);
    if(facing>Math.cos(.30)){run++;contact++;}else run=0;
    longest=Math.max(longest,run);
    if(facing<Math.cos(.55))sideways++;
    peakGlow=Math.max(peakGlow,halo.material.opacity);
  };
  r.tick(5400,inspect);
  assert.ok(contact>10,'brief eye contact should remain possible');
  assert.ok(longest/120<3.0,`unbroken eye contact lasted ${longest/120}s`);
  assert.ok(sideways>5400*.55,`only ${sideways/5400} of idle spent looking aside`);
  assert.ok(peakGlow>.05,'the lamp glow was effectively switched off');
  assert.equal(halo.visible,true);
  // A click can invite a fresh glance; it still ends rather than locking on.
  run=0;longest=0;contact=0;
  r.react();r.tick(650,inspect);
  assert.ok(contact>5,'click greeting should acknowledge the viewer');
  assert.ok(longest/120<3.0,`greeting stare lasted ${longest/120}s`);
});

test('continuous pointer movement does not keep extending eye contact',()=>{
  const d=createLampCharacter('curious');let p;
  for(let i=0;i<800;i++){
    p=d.update(i/120,{enabled:true,pointerActive:true,u:.2+(i%2)*.03,v:.1});
    if(i>360)assert.ok(p.yaw>.60,'active pointer kept the lamp facing forward');
  }
});


test('mouth scatter stays soft in profile and disappears behind the shade',()=>{
  const front=sampleLampGlow(1),profile=sampleLampGlow(.2),back=sampleLampGlow(-.4);
  assert.ok(profile.halo>.06,'profile view lost the warm source halo');
  assert.ok(front.halo<.23&&front.core<.30,'viewer-facing source became a glare disk');
  assert.ok(profile.core<front.core*.2,'profile exposes a bright frontal core');
  assert.deepEqual(back,{halo:0,core:0});
  let previous=sampleLampGlow(-1);
  for(let cosine=-.999;cosine<=1;cosine+=.001){
    const current=sampleLampGlow(cosine);
    assert.ok(Math.abs(current.halo-previous.halo)<.002);
    assert.ok(Math.abs(current.core-previous.core)<.002);
    previous=current;
  }
  const r=rig();r.tick(10);
  for(const name of ['lamp-audience-halo','lamp-mouth-glow']){
    const material=r.scene.getObjectByName(name).material;
    assert.equal(material.depthTest,true);
    assert.equal(material.depthWrite,false);
  }
  let lightCount=0;r.scene.traverse(o=>{if(o.isLight)lightCount++;});
  assert.equal(lightCount,1,'source scatter should not require another scene light');
});


test('surface glow follows the real beam hit and never hangs in empty space',()=>{
  const r=rig();
  const receiver=new THREE.Mesh(new THREE.BoxGeometry(2.28,1.64,.014),new THREE.MeshStandardMaterial());
  receiver.position.set(-2.72,.25,.034);r.research.add(receiver);
  r.research.userData.lampReceivers=[receiver];
  r.hover(...r.point([-2.72,.25,.05]));r.tick(400);
  const scatter=r.scene.getObjectByName('lamp-surface-scatter');
  assert.equal(scatter.visible,true);assert.ok(scatter.material.opacity>.02);
  assert.ok(Math.abs(scatter.position.z-.076)<.00001);
  assert.ok(Math.abs(scatter.position.x+2.72)<1.14&&Math.abs(scatter.position.y-.25)<.82);
  const axis=new THREE.Vector3(0,0,1).transformDirection(r.shell.matrixWorld);
  const lamp=r.shell.children.find(o=>o.isSpotLight).getWorldPosition(new THREE.Vector3());
  const toSpot=scatter.getWorldPosition(new THREE.Vector3()).sub(lamp).normalize();
  assert.ok(axis.dot(toSpot)>.999,'glow detached from the beam');
  r.research.userData.lampReceivers=[];r.tick(1);
  assert.equal(scatter.visible,false);assert.equal(scatter.material.opacity,0);
});


test('air beam shares the lamp axis, stops before a print, and is not pickable',()=>{
  const r=rig();
  const receiver=new THREE.Mesh(new THREE.BoxGeometry(2.28,1.64,.014),new THREE.MeshStandardMaterial());
  receiver.position.set(-2.72,.25,.034);r.research.add(receiver);
  r.research.userData.lampReceivers=[receiver];
  r.hover(...r.point([-2.72,.25,.05]));r.tick(400);
  const beam=r.scene.getObjectByName('lamp-air-beam');
  const axis=new THREE.Vector3(0,0,1).transformDirection(beam.matrixWorld);
  const lampAxis=new THREE.Vector3(0,0,1).transformDirection(r.shell.matrixWorld);
  assert.ok(axis.dot(lampAxis)>1-1e-10);
  const length=beam.material.uniforms.uLength.value;
  assert.ok(length>0&&length<=1.8);
  const origin=beam.getWorldPosition(new THREE.Vector3());
  const end=beam.localToWorld(new THREE.Vector3(0,0,length));
  const planePoint=r.research.localToWorld(new THREE.Vector3(0,0,.041));
  const planeNormal=new THREE.Vector3(0,0,1).transformDirection(r.research.matrixWorld);
  assert.ok(end.clone().sub(planePoint).dot(planeNormal)>0,'beam passes through the receiving print');
  assert.ok(end.y>=.035,'beam axis passes below the floor');
  assert.equal(beam.castShadow,false);assert.equal(beam.material.depthWrite,false);
  assert.equal(beam.material.depthTest,true);
  assert.equal(new THREE.Raycaster(origin.clone().addScaledVector(axis,-1),axis).intersectObject(beam).length,0);
  // The planar reflection pass must not create another fog volume below ground.
  beam.onBeforeRender(null,r.scene,r.camera);
  assert.ok(beam.material.uniforms.uDensity.value>0);
  beam.matrixWorld.premultiply(new THREE.Matrix4().makeScale(1,-1,1));
  beam.onBeforeRender(null,r.scene,r.camera);
  assert.equal(beam.material.uniforms.uDensity.value,0);
});
