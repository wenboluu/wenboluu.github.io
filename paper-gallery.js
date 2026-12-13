import * as THREE from 'three';
import {PUBLICATIONS} from './publications.js';
import {paperMount,wrapCaption,springValue} from './paper-layout.js?v=2';

export async function createPaperGallery({research,sunlit,metal,renderer,printMaterial}) {
  const frames=[],links=[],inspect=new URLSearchParams(location.search).has('inspect');
  const backingMaterial=printMaterial({color:0xf4f0e7,roughness:.91});
  function mesh(group,geometry,material,position=[0,0,0]){
    const object=new THREE.Mesh(geometry,material);object.position.set(...position);object.castShadow=true;object.receiveShadow=true;group.add(object);return object;
  }
  function titleTexture(p){
    const canvas=document.createElement('canvas');canvas.width=1536;canvas.height=420;
    const ct=canvas.getContext('2d');ct.clearRect(0,0,1536,420);ct.fillStyle='#28333a';ct.textBaseline='top';ct.font='500 64px Inter,sans-serif';
    const lines=wrapCaption(p.title,text=>ct.measureText(text).width,1450,3);
    let y=12;for(const line of lines){ct.fillText(line,30,y);y+=75;}
    ct.font='400 40px Inter,sans-serif';ct.fillStyle='#65706f';
    let authors=p.authors;while(ct.measureText(authors).width>1410)authors=authors.slice(0,-2);
    if(authors!==p.authors)authors=authors.replace(/[ ,]+$/,'')+'…';
    ct.fillText(authors,30,292);
    ct.font='450 40px Inter,sans-serif';ct.fillStyle='#465956';ct.fillText(p.venue+' · '+p.year,30,365);
    const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());renderer.initTexture(texture);return texture;
  }
  const textures=await Promise.all(PUBLICATIONS.map(p=>new THREE.TextureLoader().loadAsync('./data/publications/images/'+p.image)));
  PUBLICATIONS.forEach((p,i)=>{
    const group=new THREE.Group();group.name='publication-frame-'+p.id;research.add(group);
    const texture=textures[i],ratio=texture.image.width/texture.image.height,mount=paperMount(ratio);
    mesh(group,new THREE.BoxGeometry(mount.width,mount.height,.055),metal);
    const backing=mesh(group,new THREE.BoxGeometry(mount.width-.065,mount.height-.065,.015),backingMaterial,[0,0,.034]);
    research.userData.lampReceivers.push(backing);
    texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());renderer.initTexture(texture);
    const w=Math.min(2.82,mount.imageHeight*ratio),h=w/ratio;
    const image=mesh(group,new THREE.PlaneGeometry(w,h),printMaterial({map:texture,roughness:.92}),[0,mount.imageY,.046]);
    const caption=mesh(group,new THREE.PlaneGeometry(2.90,mount.captionHeight),new THREE.MeshBasicMaterial({map:titleTexture(p),transparent:true,alphaTest:.01,toneMapped:false,depthWrite:false}),[0,mount.captionY,.047]);caption.castShadow=false;
    const item={publication:p,group,caption,image,mount,velocity:[0,0,0,0,0]};frames.push(item);
    for(const object of [image,caption])links.push({object,url:p.url,enabled:()=>!travelling&&(p.id===active||p.id===secondary)});
  });
  let active='toma',secondary='hilberta',started=-Infinity,travelling=false,last=null;
  const reduced=matchMedia('(prefers-reduced-motion:reduce)');
  function target(item,now=Infinity){
    if(item.publication.id===active){
      // Clear the stack toward the visitor, then glide into the reading slot.
      const clear=now-started<220;
      return {p:new THREE.Vector3(clear?item.departX:-.40,clear?.46:.32,clear?.96:.52),scale:1,yaw:0};
    }
    const bottom=-.46;
    if(item.publication.id===secondary)return {p:new THREE.Vector3(-2.63,bottom+item.mount.height*.66/2,-.29),scale:.66,yaw:.10};
    const i=PUBLICATIONS.indexOf(item.publication);
    return {p:new THREE.Vector3(-2.68+i*.032,bottom+.025+i*.012+item.mount.height*.66/2,-.47-i*.068),scale:.66,yaw:.10};
  }
  function place(){for(const item of frames){const t=target(item);item.group.position.copy(t.p);item.group.scale.setScalar(t.scale);item.group.rotation.y=t.yaw;item.velocity.fill(0);}}
  place();
  research.userData.paperCenters=[-2.63,-.40];
  function lampTargets(){
    return [secondary,active].map(id=>{
      const frame=frames.find(f=>f.publication.id===id);
      frame.group.updateWorldMatrix(true,true);
      return {id,object:frame.image,center:research.worldToLocal(frame.image.getWorldPosition(new THREE.Vector3()))};
    });
  }
  research.userData.paperTargets=lampTargets;
  function select(id){
    if(id===active||!frames.some(f=>f.publication.id===id))return;
    secondary=active;active=id;started=performance.now();travelling=!reduced.matches;
    const next=frames.find(f=>f.publication.id===id);next.departX=next.group.position.x;
    if(!travelling)place();
  }
  function update(now){
    if(inspect){document.body.dataset.paperActive=active;document.body.dataset.paperMoving=String(travelling);}
    if(!travelling){last=now;return false;}
    const dt=last===null?1/60:Math.min(.05,(now-last)/1000);last=now;let energy=0;
    for(const item of frames){
      const goal=target(item,now),current=[...item.group.position.toArray(),item.group.scale.x,item.group.rotation.y],targets=[...goal.p.toArray(),goal.scale,goal.yaw];
      for(let k=0;k<5;k++){
        const [p,v]=springValue(current[k],item.velocity[k],targets[k],dt,k===2?18:13);
        current[k]=p;item.velocity[k]=v;energy+=Math.abs(v)+Math.abs(p-targets[k]);
      }
      item.group.position.set(...current.slice(0,3));item.group.scale.setScalar(current[3]);item.group.rotation.y=current[4];
    }
    if(now-started>300&&energy<.0008){travelling=false;place();}
    return true;
  }
  return {links,select,update,resize(){travelling=false;place();},get active(){return active;},get moving(){return travelling;}};
}
