import test from 'node:test';
import assert from 'node:assert/strict';
import {PAPER_STUDIES,STUDY_ORDER,paperStudyPoses} from '../paper-study-layout.js';
import {PUBLICATIONS} from '../publications.js';

test('four distinct studies keep all real works available without scale tricks',()=>{
 assert.equal(new Set(STUDY_ORDER).size,PUBLICATIONS.length);
 assert.ok(STUDY_ORDER.every(id=>PUBLICATIONS.some(p=>p.id===id)));
 const signatures=new Set();
 for(const[mode]of PAPER_STUDIES){
  signatures.add(JSON.stringify(paperStudyPoses(mode,STUDY_ORDER.length,1)));
  for(let t=0;t<=6;t+=.05){
   const poses=paperStudyPoses(mode,7,t);assert.equal(poses.length,7);
   for(const pose of poses){assert.ok([...pose.p,...pose.r].every(Number.isFinite));assert.equal(pose.scale,1);}
  }
 }
 assert.equal(signatures.size,4);
});

test('accordion leaves meet on the same physical hinge throughout a fold',()=>{
 const width=2.52;
 for(let progress=0;progress<=6;progress+=.025){
  const poses=paperStudyPoses('folio',7,progress);
  for(let i=1;i<poses.length;i++){
   const a=poses[i-1],b=poses[i];
   const right=[a.p[0]+Math.cos(a.r[1])*width/2,a.p[2]-Math.sin(a.r[1])*width/2];
   const left=[b.p[0]-Math.cos(b.r[1])*width/2,b.p[2]+Math.sin(b.r[1])*width/2];
   assert.ok(Math.hypot(right[0]-left[0],right[1]-left[1])<1e-10);
  }
 }
});

test('vertical studies preserve their page order and the desk leaves clear its surface',()=>{
 for(const mode of ['column','lift'])for(let t=0;t<6;t+=.1){
  const poses=paperStudyPoses(mode,7,t);
  for(let i=1;i<poses.length;i++)assert.ok(poses[i-1].p[1]>poses[i].p[1]);
 }
 for(let selected=0;selected<7;selected++){
  const poses=paperStudyPoses('desk',7,selected);
  for(const p of poses){
   const minY=p.p[1]-Math.abs(Math.cos(p.r[0]))*2.14/2-.009;
   assert.ok(minY>-.865,'a page enters the desktop');
  }
 }
});
