import assert from 'node:assert/strict';
import * as THREE from './vendor/three.module.min.js';
import {softenGallery} from './gallery-daylight.js';
import {sampleHeroMotion} from './hero-motion.js';
const results=[];
for(const name of ['corner','curve','partitions']){
 const scene=new THREE.Scene(),research=new THREE.Group(),life=new THREE.Group();scene.add(research,life);
 const mat=new THREE.MeshStandardMaterial(),helpers={wall:(w,h,d,m)=>new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m||mat)};
 const {createVariant}=await import(`./variants/${name}.js`);const v=createVariant({THREE,scene,research,life,metal:mat,sunlit:m=>m,helpers});
 softenGallery({THREE,scene,variant:v,name,research,life,material:mat});
 scene.updateMatrixWorld(true);const nodes=[];scene.traverse(n=>nodes.push({node:n,matrix:n.matrixWorld.clone(),visible:n.visible}));
 const ray=new THREE.Raycaster();const walls=nodes.filter(n=>n.node.isMesh).map(n=>n.node);
 for(let i=0;i<2;i++){
  const st=v.stops[i],eye=new THREE.Vector3(...st.position),target=new THREE.Vector3(...st.target),group=i?life:research;
  assert(eye.y>0&&eye.z<14);assert(eye.distanceTo(target)>5);
  for(const x of [-3.85,0,3.85]){const t=new THREE.Vector3(x,0,0).applyMatrix4(group.matrixWorld),dir=t.clone().sub(eye),dist=dir.length();ray.set(eye,dir.normalize());const hits=ray.intersectObjects(walls,true);assert(!hits.length||hits[0].distance>dist-.08,`${name}: wall blocks exhibit ${i}`);}
  for(let k=0;k<=100;k++){const p=v.route?.(i,k/100);if(p)assert([...p.position,...p.target].every(Number.isFinite));}
 }
 scene.updateMatrixWorld(true);for(const n of nodes){assert(n.node.matrixWorld.equals(n.matrix));assert.equal(n.node.visible,n.visible);}
 results.push({mode:name,stops:2,nodes:nodes.length,persistent:true,sightLines:true});
}
let maxRoll=0;for(let i=0;i<9360;i++){const r=sampleHeroMotion(i/120);assert(r.o.every(Number.isFinite));maxRoll=Math.max(maxRoll,Math.abs(r.o[5]));}assert(maxRoll<.04);
console.log(JSON.stringify({ok:true,variants:results,heroMaxRollDeg:maxRoll*180/Math.PI}));
