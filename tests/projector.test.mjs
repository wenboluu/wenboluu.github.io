import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {LIFE_STORIES} from '../life-stories.js';
import {terrainPoint,groupPins,WIDTH,DEPTH,frameCrop,frameUV,layout,projectionFit,wallLabel} from '../projection-layout.js';
import {stride,watch,gallerySteps,dolly,crossingMs,projectorBeam} from '../lamp-journey.js';
import {strikeLamp,changeSlide,filmModes} from '../film-gate.js';

test('the projected stories align with the terrain and share nearby pins',()=>{
  const grid=readFileSync(new URL('../assets/maps/studio-relief.bin',import.meta.url));
  assert.equal(grid.length,480*250);
  assert.deepEqual(groupPins(LIFE_STORIES).map(pin=>pin.indices),[[0],[1],[2],[3],[4]]);
  assert.deepEqual(groupPins([{coordinate:[-122.33,47.61]},{coordinate:[-121.76,46.85]}]).map(p=>p.indices),[[0,1]]);
  const expected=[[568.39,349.68],[527.79,283.83],[511.95,389.07],[806.91,990],[779.01,332.65]];
  for(const [i,story] of LIFE_STORIES.entries()){
    const {x,z}=terrainPoint(story.coordinate);
    assert.ok(Math.abs((x/WIDTH+.5)*2400-expected[i][0])<.01);
    assert.ok(Math.abs((z/DEPTH+.5)*1250-expected[i][1])<.01);
  }
  const simulated=Array.from({length:200},(_,i)=>({coordinate:[(i*113)%360-180,(i*47)%180-90]}));
  const pins=groupPins(simulated);
  assert.ok(pins.every(p=>Math.abs(p.x)<WIDTH/2&&Math.abs(p.z)<DEPTH/2));
  assert.equal(new Set(pins.flatMap(p=>p.indices)).size,200);
});

test('portrait labels centre with the full print and fall back below it on narrow walls',()=>{
  for(const [w,h] of [[690,775],[1024,768],[1440,900],[1920,1080],[2560,1080]]){
    const gate=Math.min(.818*w,1.568*h),height=(.644-.127)*.875*h;
    for(const [x,y] of [[4000,5904],[360,558],[812,968]]){
      const {shift,left,width}=wallLabel(w,gate,height,x,y);
      const half=height*x/y/2;
      assert.ok(shift-half>=-gate/2);
      assert.ok(left-w/2-shift-half>=31.99);
      assert.ok(Math.abs((w/2+shift-half)+(left+width)-w)<.001);
    }
    assert.equal(wallLabel(w,gate,height,540,360),null);
    assert.equal(wallLabel(w,gate,height,600,600),null);
  }
  assert.equal(wallLabel(390,319,370,812,968),null);
});

test('the whole vertical or horizontal composition fits the wall without stretching',()=>{
  for(const aspect of [1.2,2.1,3,3.5,4.8]){
    for(const [w,h] of [[540,360],[4000,5904],[360,558],[812,968],[4371,2628]]){
      const [x,y]=projectionFit(w,h,aspect);
      assert.equal(Math.max(x,y),1);
      assert.ok(Math.abs(x*aspect/y-w/h)<1e-9);
    }
  }
});

test('panorama crops preserve aspect and never include another frame',()=>{
  for(const aspect of [2.1,3,3.5,4.8]){
    for(let panel=0;panel<4;panel++){
      const [x,y,w,h]=frameCrop({panel},1086,1448,aspect);
      const [u,v,du,dv]=frameUV({panel},1086,1448,aspect);
      assert.ok(Math.abs(u*1086-x)<1e-6&&Math.abs((1-v-dv)*1448-y)<1e-6);
      assert.ok(Math.abs(du*1086-w)<1e-6&&Math.abs(dv*1448-h)<1e-6);
      assert.ok(x>0&&x+w<1086&&y>panel*362&&y+h<(panel+1)*362);
      assert.ok(Math.abs(w/h-aspect)<1e-9);
    }
    const [x,y,w,h]=frameCrop({photo:'test.webp',focus:[1,0]},3200,1800,aspect);
    assert.equal(x+w,3197);assert.equal(y,3);assert.ok(h<1800);
  }
});

test('film surface stays behind the floor tray at common desktop ratios',()=>{
  for(const [w,h] of [[1024,768],[1280,720],[1440,900],[1920,1080],[2560,1080]]){
    const f=w*.945;
    const {depth,boardX,c,s,screenDepth}=layout(w,h,f,true);
    assert.ok(screenDepth>depth+c*DEPTH*.5);
    const near=depth-c*DEPTH*.5;
    assert.ok(.5+(WIDTH/2+boardX+.11)*f/(w*near)<.96);
    const nearWidth=WIDTH*f/(w*near);
    const bottom=.5+(.306*h*depth+s*DEPTH*.5*f)/(near*h);
    const top=.5+(.306*h*depth-s*DEPTH*.5*f)/((depth+c*DEPTH*.5)*h);
    assert.ok(nearWidth<=.50&&nearWidth>.43);
    assert.ok(top>.70&&bottom<.95&&bottom-top<.225);
  }
});

test('level lens keeps the tilted relief above the floor and clear of the projection',()=>{
  for(const [w,h] of [[1087,1004],[1024,768],[1280,720],[1440,900],[1920,1080],[2560,1080]]){
    const f=w*1.02;
    const {tilt,near,horizon,center,depth,wallFloor,screenDepth,eye,boardY}=layout(w,h,f);
    const rise=Math.sin(tilt)*DEPTH*.5;
    assert.ok(tilt>.2&&boardY>rise&&screenDepth>depth+DEPTH*.5);
    const bottom=horizon+((center-horizon)*depth+rise*f/h)/near;
    const top=horizon+((center-horizon)*depth-rise*f/h)/(2*depth-near);
    assert.ok(Math.abs(horizon+eye[1]*f/h/screenDepth-wallFloor)<1e-6);
    assert.ok(boardY-rise>.35,'the relief must float clear of the ground');
    assert.ok(top>wallFloor+.01&&bottom<.96&&bottom-top>.28);
    assert.ok(WIDTH*f/w/near<=.69&&WIDTH*f/w/near>.65);
  }
});

test('ignition starts on bare plaster and pulses exactly twice before showing a pin',()=>{
  let strikes=0,lit=false;
  for(let i=0;i<1500;i+=5){
    const cue=strikeLamp(i);
    if(!lit&&cue.flare>.38)strikes++;
    lit=cue.flare>.38;
    assert.equal(cue.picture,0);
    assert.equal(cue.active,false);
  }
  assert.equal(strikes,2);
  assert.ok(strikeLamp(280).nod>0&&strikeLamp(610).nod<0);
  assert.deepEqual(strikeLamp(0,true),strikeLamp(1850));
  assert.equal(strikeLamp(1850).picture,1);
});

test('the room dims once during ignition, then holds through every shutter movement',()=>{
  assert.equal(strikeLamp(950).roomDim,0);
  let previous=0;
  for(let ms=950;ms<=1800;ms+=5){
    const {roomDim}=strikeLamp(ms);
    assert.ok(roomDim>=previous&&roomDim-previous<.01);
    previous=roomDim;
  }
  assert.equal(previous,1);
  assert.equal(strikeLamp(0,true).roomDim,1);
  for(const mode of filmModes){
    for(let ms=0;ms<=750;ms+=5)assert.equal(changeSlide(ms,mode).roomDim,1);
  }
});

test('the projector settles near its lens for the entire exposure, including reduced motion',()=>{
  const cue=effect=>projectorBeam(effect.output,effect.picture);
  const hold=cue(strikeLamp(2000)), ignition=cue(strikeLamp(1280));
  assert.ok(hold.reach<.4&&hold.reach>0&&hold.bloom>0&&hold.bloom<ignition.bloom);
  assert.ok(ignition.reach>2*hold.reach);
  assert.deepEqual(hold,cue(strikeLamp(0,true)));
  assert.deepEqual(hold,cue(changeSlide(420)));
  assert.equal(cue(changeSlide(190)).reach,1);
  assert.equal(projectorBeam(0,0).bloom,0);
});

test('every film change holds the head steady, advances once and respects reduced motion',()=>{
  for(const mode of filmModes){
    let previous=0;
    for(let ms=0;ms<=760;ms+=5){
      const cue=changeSlide(ms,mode);
      assert.equal(cue.nod,0);assert.equal(cue.pulse,0);
      assert.ok(cue.advance>=previous&&cue.advance<=1&&cue.picture>=0&&cue.picture<=1);
      previous=cue.advance;
    }
    assert.equal(previous,1);
    assert.deepEqual(changeSlide(0,mode,true),changeSlide(760,mode));
  }
  assert.equal(changeSlide(190,'shutter').picture,0);
  assert.equal(changeSlide(310,'iris').iris,0);
  assert.ok(Math.abs(changeSlide(368,'transport').advance-.5)<.01);
});

test('the six gallery steps have planted pauses, short arcs and a soft final hop',()=>{
  for(const reverse of [false,true]){
    let previous=reverse?1:0,air=false,count=0,planted=0;
    for(let ms=0;ms<=crossingMs;ms+=5){
      const u=dolly(reverse?1-ms/crossingMs:ms/crossingMs);
      const {y,progress}=gallerySteps(u);
      assert.ok(y>=0&&y<=.501);
      assert.ok(Math.abs(progress-previous)<.004);
      if(y>0&&!air){count++;assert.ok(planted>=95);planted=0;}
      if(!y){if(!air)assert.equal(progress,previous);planted+=5;}
      previous=progress;air=y>0;
    }
    assert.equal(count,6);
    assert.equal(previous,reverse?0:1);
  }
});

test('both rooms share one display clock with continuous camera velocity',()=>{
  let last=0;
  for(let i=0;i<=1000;i++){
    const t=i/1000,s=dolly(t);
    assert.ok(s>=last&&s-last<=.00127);
    assert.ok(Math.abs(stride(s).t-t)<1e-7);
    assert.ok(Math.abs(gallerySteps(s).t-t)<1e-7);
    assert.ok(Math.abs(s+dolly(1-t)-1)<1e-7);
    last=s;
  }
});

test('two hops have a planted compression between them, entry and exit stay grounded',()=>{
  assert.equal(stride(0).progress,0);
  assert.equal(stride(1).progress,1);
  assert.equal(stride(.5).y,0);
  assert.ok(stride(.5).compression>.2);
  for(const u of [.15,.85])assert.ok(stride(u).y>.9);
  let prev=-1;
  for(let n=0;n<=200;n++){
    const {progress,y}=stride(n/200);
    assert.ok(y>=0&&y<=1&&progress>=prev);prev=progress;
  }
  assert.equal(watch(1,.38,true).hop,0);
  assert.ok(watch(1,.38,false).hop>.16);
  assert.equal(watch(1,12,false).hop,0);
});
