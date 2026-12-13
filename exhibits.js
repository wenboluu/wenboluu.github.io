import * as THREE from 'three';
import {galleryOptions} from './gallery-options.js';
import {createPaperList} from './paper-list.js?v=100';
import {createProjection} from './life-projection.js?v=102';

async function createPapers(options,context) {
  if (options.papers === 'list') return createPaperList({...context,options});
  if (options.papers === 'stack') {
    const {createPaperGallery}=await import('./paper-gallery.js?v=6');
    return createPaperGallery(context);
  }
  const {createPaperStudies}=await import('./paper-studies.js?v=3');
  return createPaperStudies({...context,mode:options.papers});
}

function createStackHeading(research,renderer) {
  const canvas=document.createElement('canvas');
  canvas.width=1400;
  canvas.height=Math.round(canvas.width*.28/3.1);
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#151b22';
  ctx.textBaseline='top';
  ctx.font='450 80px Inter,sans-serif';
  ctx.fillText('Research',24,22);
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  renderer.initTexture(map);
  const material=new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false});
  const heading=new THREE.Mesh(new THREE.PlaneGeometry(3.1,.28),material);
  heading.castShadow=true;
  heading.receiveShadow=true;
  research.add(heading);
  return heading;
}

function createPrintMaterial(sunlit, lampUniforms, isList) {
  return surface => sunlit(new THREE.MeshStandardMaterial(surface), shader => {
  Object.assign(shader.uniforms, lampUniforms);
  if (isList) {
    // Retain fine strokes in diagrams at reading distance. Keep derivative-
    // based mip selection during the turn so oblique prints stay stable.
    const map=THREE.ShaderChunk.map_fragment.replace('texture2D( map, vMapUv )','texture2D( map, vMapUv, -0.55 )');
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',map);
  }
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vExhibitNormal;').replace('#include <project_vertex>','#include <project_vertex>\nvExhibitNormal=normalize((modelMatrix*vec4(normal,0.0)).xyz);');
  shader.fragmentShader = shader.fragmentShader
   .replace('#include <common>', `#include <common>
    varying vec3 vExhibitNormal;
    uniform vec3 lampPosition;
    uniform vec3 lampDirection;
    uniform vec3 lampNormal;
    uniform float lampPower;`)
   .replace('#include <opaque_fragment>', `
    float exhibitIrradiance=max(max(outgoingLight.r/max(diffuseColor.r,.02),outgoingLight.g/max(diffuseColor.g,.02)),outgoingLight.b/max(diffuseColor.b,.02));
    outgoingLight *= min(1.0,1.10/max(exhibitIrradiance,.001));
    ${isList ? 'outgoingLight = 0.7 * outgoingLight + 0.90 * diffuseColor.rgb;' : ''}
    // Keep matte paper exposure bounded while retaining the local lamp beam.
    // Its cone and inverse-square response follow the actual spotlight pose.
    vec3 lampDelta = vStudioWorld - lampPosition;
    float lampDistance = max(length(lampDelta), .01);
    vec3 lampRay = lampDelta / lampDistance;
    float lampAngle = acos(clamp(dot(lampRay, lampDirection), -1.0, 1.0));
    // Broad, continuous shoulder rather than a small, flat spotlight disk.
    float lampCone = exp(-pow(lampAngle / .34, 2.0));
    float lampIncidence = max(dot(normalize(vExhibitNormal), -lampRay), 0.0);
    float lampEnergy = lampPower * lampCone * lampIncidence / (1.0 + .35 * lampDistance * lampDistance);
    outgoingLight += diffuseColor.rgb * vec3(1.0, .86, .69) * lampEnergy;
    #include <opaque_fragment>`);
 });
}

export async function createExhibits({scene,sunlit,metal,renderer}){
 const options=galleryOptions(location.search);
 const research=new THREE.Group(),life=new THREE.Group(),links=[];scene.add(research,life);
 research.name='research-exhibition';life.name='life-exhibition';
 research.userData.lampReceivers=[];
 const lampUniforms = {
  lampPosition: {value: new THREE.Vector3()},
  lampDirection: {value: new THREE.Vector3(0, 0, -1)},
  lampNormal: {value: new THREE.Vector3(0, 0, 1)},
  lampPower: {value: 0},
 };
 research.userData.lampUniforms = lampUniforms;
 const printMaterial = createPrintMaterial(sunlit, lampUniforms, options.papers === 'list');
 const papers=await createPapers(options,{research,sunlit,metal,renderer,printMaterial});
 const heading=options.papers==='stack' ? createStackHeading(research,renderer) : null;
 const factory=options.project ? createProjection : (await import('./life-map.js?v=14')).createLifeMap;
 const lifeMap=await factory({life,sunlit,metal,renderer,screening:options.screening});
 links.push(...papers.links,...lifeMap.links);

 function resize(){
   if (heading) {
     const compact=innerWidth<=720;
     heading.position.set(compact?-.70:-2.55,compact?2.25:1.83,.05);
   }
   papers.resize();
 }
 resize();
 return {research,life,links,papers,lifeMap,resize};
}
