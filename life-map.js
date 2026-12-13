import * as THREE from 'three';
import {LIFE_STORIES,layOutPrints} from './life-stories.js?v=11';
import {photoCrop,photoQueue} from './life-photos.js?v=1';
import {makeRelief,canvasTexture,contact,surface} from './life-relief.js?v=1';

const HALF_PI=Math.PI/2;
const clamp=t=>Math.max(0,Math.min(1,t));
const smooth=t=>t*t*(3-2*t);
const paperWidth=2.68,paperHeight=4.24;

function drawPhoto(c,story,image,x,y,w,h){
  if(!image){
    c.fillStyle='#e4e5de';c.fillRect(x,y,w,h);
    c.fillStyle='#5f6d69';c.font='400 32px Inter,sans-serif';c.textAlign='center';
    c.fillText('Photo unavailable',x+w/2,y+h/2,w*.8);c.textAlign='left';
    return;
  }
  c.imageSmoothingQuality='high';
  c.drawImage(image,...photoCrop(story,image.width,image.height),x,y,w,h);
}

function printedSheet(image,story){
  return canvasTexture(804,1272,c=>{
    const tint=c.createLinearGradient(0,0,760,1230);
    tint.addColorStop(0,'#fffefa');tint.addColorStop(1,'#faf6ec');
    c.fillStyle=tint;c.fillRect(0,0,804,1272);
    drawPhoto(c,story,image,36,36,732,1098);
    c.textBaseline='middle';c.fillStyle='#293b3c';c.font='italic 62px Georgia,serif';
    c.fillText(story.title,36,1191,485);
    if(story.sample){
      c.font='400 28px Inter,sans-serif';c.fillStyle='#5e6a68';
      c.fillText('Photo study',39,1243);
    }
    c.strokeStyle='#384849';c.lineWidth=4;c.lineCap='round';c.lineJoin='round';
    for(const dir of [-1,1]){
      c.save();c.translate(671+dir*55,1204);c.scale(dir,1);
      c.beginPath();c.moveTo(-23,0);c.lineTo(23,0);c.moveTo(6,-17);c.lineTo(23,0);c.lineTo(6,17);
      c.stroke();c.restore();
    }
  });
}

export async function createLifeMap({life,sunlit,metal,renderer}){
  const loader=new THREE.ImageLoader();
  const request=photoQueue(path=>loader.loadAsync(path));
  let selected=LIFE_STORIES[0];
  const [geography,atlas,initial]=await Promise.all([
    fetch('./assets/maps/land-110m.geojson').then(r=>r.json()),
    LIFE_STORIES.some(s=>!s.photo) ? request('./assets/life/americas-studies.jpg').catch(()=>null) : null,
    selected.photo ? request(selected.photo,true).catch(()=>null) : null
  ]);
  let repaint=false;
  const rig=new THREE.Group(),board=new THREE.Group(),stack=new THREE.Group();
  rig.name='floor-map-and-photographs';life.add(rig);rig.add(board,stack);
  board.name='world-relief';board.position.set(-1.674,0,.04);board.rotation.y=.105;
  stack.name='photograph-stack';stack.position.set(3.46,0,-.03);stack.rotation.y=-.05;
  makeRelief(board,geography,sunlit);

  let exitDistance=5;
  function camera(projection){
    rig.position.set(-.9,-life.position.y,2.6);
    rig.updateWorldMatrix(true,true);
    const width=innerWidth,height=innerHeight;
    const margin=Math.min(70,width*.085),header=Math.min(90,height*.17);
    const focal=.5*width*projection.elements[0];
    const pitch=19*Math.PI/180;
    const back=Math.sin(pitch),up=Math.cos(pitch);
    const distance=Math.max(focal*9.94/(width-2*margin),focal*4.7/(height-header-42))+.61;
    const offset=(header-42)*.5*distance/focal;
    const target=new THREE.Vector3(-.03,.125,-offset*.62);
    const position=target.clone().addScaledVector(new THREE.Vector3(0,up,back),distance);
    exitDistance=width*.5*distance/focal-stack.position.x+2.1;
    return {position:rig.localToWorld(position).toArray(),target:rig.localToWorld(target).toArray()};
  }

  const links=[],small=[],faces=new Map();
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const {pins,prints}=layOutPrints();
  const stock=new THREE.MeshBasicMaterial({color:0xfffcf3,toneMapped:false});

  const pinShade=canvasTexture(64,64,c=>{
    const gradient=c.createRadialGradient(32,32,4,32,32,32);
    gradient.addColorStop(0,'#2b1b11a0');gradient.addColorStop(1,'#2b1b1100');
    c.fillStyle=gradient;c.fillRect(0,0,64,64);
  });
  const pinOcclusion=new THREE.MeshBasicMaterial({map:pinShade,transparent:true,depthWrite:false,toneMapped:false});
  const tackMaterial=sunlit(new THREE.MeshStandardMaterial({color:0xbc6540,roughness:.3,metalness:.17}));
  let visible=false,hovered=null,focused=null,turn=null;
  let desired=selected;
  const addLink=(object,action,enabled=()=>true,uvRect)=>{
    links.push({object,kind:'life',action,enabled:()=>visible&&enabled(),uvRect});
  };
  function adjacent(stories,step=1){
    const index=stories.indexOf(desired);
    return stories[index<0?0:(index+step+stories.length)%stories.length];
  }
  const selectedInk=new THREE.MeshBasicMaterial({color:0xb34e31,toneMapped:false});
  const enamel=new THREE.MeshBasicMaterial({color:0xfff3d2,toneMapped:false});
  for(const print of prints){
    const group=new THREE.Group(),pin=print.pin;
    group.name='travel-postcard-'+print.stories[0].id;board.add(group);
    group.position.set(pin.x,.254+print.layer*.016,pin.z);group.rotation.y=print.angle;
    const mount=surface(group,new THREE.BoxGeometry(.58,.009,.82),stock,-print.ax,0,-print.az);
    const thumb=canvasTexture(192,288,c=>{c.fillStyle='#e4e5de';c.fillRect(0,0,192,288);});
    thumb.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
    const photo=surface(group,new THREE.PlaneGeometry(.49,.735),new THREE.MeshBasicMaterial({map:thumb,toneMapped:false}),-print.ax,.0055,-print.az-.012);
    photo.rotation.x=-HALF_PI;
    const underline=surface(group,new THREE.PlaneGeometry(.20,.019),selectedInk,-print.ax,.0055,-print.az+.383);
    underline.rotation.x=-HALF_PI;
    let shown,revision=0;
    function show(story,sheet){
      if(shown===story&&!sheet)return;
      shown=story;
      const version=++revision;
      const c=thumb.image.getContext('2d');
      const paint=image=>{
        if(revision!==version)return;
        drawPhoto(c,story,image,0,0,192,288);thumb.needsUpdate=true;repaint=true;
      };
      if(sheet){
        c.drawImage(sheet,36,36,732,1098,0,0,192,288);
        thumb.needsUpdate=true;
      }else if(!story.photo)paint(atlas);
      else{
        const preview=story.thumbnail
          ? request(story.thumbnail).catch(()=>request(story.photo))
          : request(story.photo);
        preview.then(paint,()=>paint(null));
      }
    }
    if(!print.stories[0].photo)show(print.stories[0]);
    const shade=contact(board,.58,.82,.238,.047,.55);
    shade.position.x=print.cx;shade.position.z=print.cz;shade.rotation.order='YXZ';shade.rotation.y=print.angle;
    const card={print,group,mount,shade,show,underline,amount:0};
    small.push(card);faces.set(mount,card);
    addLink(mount,()=>select(adjacent(print.stories)));
  }
  for(const pin of pins){
    const stories=pin.prints.flatMap(print=>print.stories);
    const y=Math.max(...small.filter(c=>c.print.pin===pin).map(c=>c.group.position.y))+.052;
    const stem=surface(board,new THREE.CylinderGeometry(.009,.009,y-.227,12),metal,pin.x,(y+.227)/2,pin.z);
    stem.name='map-pin-'+stories[0].id;
    pin.head=surface(board,new THREE.SphereGeometry(.044,24,16),tackMaterial.clone(),pin.x,y,pin.z);
    pin.collar=surface(board,new THREE.TorusGeometry(.058,.009,8,32),enamel,pin.x,y-.017,pin.z);
    pin.collar.rotation.x=-HALF_PI;
    surface(board,new THREE.PlaneGeometry(.16,.16),pinOcclusion,pin.x+.014,y-.038,pin.z+.02).rotation.x=-HALF_PI;
    addLink(pin.head,()=>select(adjacent(stories)));
    faces.set(pin.head,small.find(c=>c.print.pin===pin));
  }

  contact(stack,paperWidth,paperHeight,.002,.17,.35);
  for(const [i,angle] of [.103,-.039,.046].entries()){
    const sheet=new THREE.Group();stack.add(sheet);sheet.rotation.y=angle;
    const bottom=.006+.012*i;
    contact(sheet,paperWidth,paperHeight,bottom-.002,.042,.50);
    surface(sheet,new THREE.BoxGeometry(paperWidth,.01,paperHeight),stock,0,bottom+.005);
  }
  // Use two actual gridded prints. The departing print bends over its
  // short edge while being pulled free, exposing the next print underneath.
  function makeSheet(){
    const geometry=new THREE.PlaneGeometry(paperWidth,paperHeight,32,1);
    geometry.rotateX(-HALF_PI);
    const mat=new THREE.MeshBasicMaterial({toneMapped:false,side:THREE.DoubleSide,vertexColors:true});
    const colors=new THREE.BufferAttribute(new Float32Array(geometry.attributes.position.count*3).fill(1),3);
    geometry.setAttribute('color',colors);
    const mesh=surface(stack,geometry,mat,0,.052);
    const shadow=contact(stack,paperWidth,paperHeight,.048,.05,.58);
    const sheet={mesh,shadow,
      display(story,image){
        mat.map?.dispose();mat.map=printedSheet(image,story);mat.needsUpdate=true;
      },
      pose(t,below=false){
        const p=geometry.attributes.position,uv=geometry.attributes.uv;
        const lift=Math.sin(t*Math.PI);
        mesh.position.set(exitDistance*t,below ? .044 : .052+lift*.24,t*.32);
        mesh.rotation.y=-lift*.094;
        shadow.position.x=mesh.position.x+.08*lift;shadow.position.z=mesh.position.z+.07*lift;
        shadow.rotation.order='YXZ';shadow.rotation.y=mesh.rotation.y;
        shadow.visible=!below;shadow.material.opacity=.58-.39*lift;
        for(let i=0;i<p.count;i++){
          const u=uv.getX(i),angle=u*lift*1.18;
          const x=angle?Math.sin(angle)*paperWidth/(lift*1.18):u*paperWidth;
          const y=angle?(1-Math.cos(angle))*paperWidth/(lift*1.18):0;
          p.setX(i,x-paperWidth/2);p.setY(i,y);
          const tone=1-.32*(1-Math.cos(angle));colors.setXYZ(i,tone,tone,tone);
        }
        p.needsUpdate=true;colors.needsUpdate=true;
        geometry.computeBoundingSphere();geometry.computeBoundingBox();
      }
    };
    const active=()=>sheet===front&&!turn;
    addLink(mesh,()=>select(adjacent(LIFE_STORIES,-1)),active,{x0:.68,x1:.835,y0:0,y1:.11});
    addLink(mesh,()=>select(adjacent(LIFE_STORIES,1)),active);
    return sheet;
  }
  let front=makeSheet(),under=makeSheet();
  front.display(selected,selected.photo ? initial : atlas);front.pose(0);under.mesh.visible=false;under.shadow.visible=false;

  const controls=document.createElement('nav');
  controls.className='life-map-accessibility';controls.dataset.ui='';controls.hidden=true;
  controls.style.cssText='position:fixed;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap';
  controls.setAttribute('aria-label','Travel photographs');
  function button(label,onClick){
    const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=onClick;
    controls.append(b);return b;
  }
  button('Previous photograph',()=>select(adjacent(LIFE_STORIES,-1)));
  for(const story of LIFE_STORIES){
    const b=button(story.title,()=>select(story));b.dataset.story=story.id;
    b.addEventListener('focus',()=>{focused=small.find(c=>c.print.stories.includes(story));});
    b.addEventListener('blur',()=>{focused=null;});
  }
  button('Next photograph',()=>select(adjacent(LIFE_STORIES)));
  const status=document.createElement('span');status.setAttribute('aria-live','polite');
  controls.append(status);document.body.append(controls);

  function mark(){
    status.textContent=selected.title+(selected.sample?', photo study':'');
    for(const b of controls.querySelectorAll('[data-story]'))b.setAttribute('aria-pressed',String(b.dataset.story===selected.id));
    for(const pin of pins){
      const active=pin.prints.some(print=>print.stories.includes(selected));
      pin.head.material.color.set(active?0xc34121:0xb57555);
      pin.head.scale.set(active?1.26:1,active?1.06:.86,active?1.26:1);
      pin.collar.visible=active;
    }
    for(const card of small){
      card.underline.visible=card.print.stories.includes(selected);
      if(card.underline.visible)card.show(selected,front.mesh.material.map.image);
    }
  }
  mark();
  function select(story){
    desired=story;
    if(turn||desired===selected)return;
    function reveal(image){
      if(turn||desired!==story||selected===story)return;
      under.display(story,image);under.pose(0,true);under.mesh.visible=true;
      turn={start:performance.now(),story};
    }
    if(story.photo)request(story.photo,true).then(reveal,()=>reveal(null));
    else reveal(atlas);
  }
  function update(now){
    let dirty=repaint;repaint=false;
    if(turn){
      const t=reduced.matches?1:clamp((now-turn.start)/630);
      if(t<1)front.pose(smooth(t));
      else{
        selected=turn.story;turn=null;
        [front,under]=[under,front];
        front.pose(0);under.mesh.visible=false;under.shadow.visible=false;
        mark();if(desired!==selected)select(desired);
      }
      dirty=true;
    }
    for(const card of small){
      const target=card===(focused||hovered)?1:card.print.stories.includes(selected) ? .47 : 0;
      if(card.amount===target)continue;
      card.amount=reduced.matches||Math.abs(card.amount-target)<.003?target:THREE.MathUtils.lerp(card.amount,target,.22);
      const {print,group,shade,amount}=card;
      group.rotation.order='YXZ';group.rotation.x=Math.sign(print.az)*amount*.12;
      group.rotation.y=print.angle+Math.sign(print.ax)*amount*.046;
      shade.material.opacity=.55-.16*amount;shade.position.z=print.cz+.023*amount;
      dirty=true;
    }
    if(dirty)rig.updateWorldMatrix(true,true);
    return dirty;
  }
  const ray=new THREE.Raycaster(),pointer=new THREE.Vector2(),targets=[...faces.keys()];
  function hover(x,y,view,enabled){
    if(!enabled||x<0||y<0){hovered=null;return;}
    pointer.set(x/innerWidth*2-1,1-y/innerHeight*2);ray.setFromCamera(pointer,view);
    const hit=ray.intersectObjects(targets,false)[0];
    hovered=faces.get(hit?.object)||null;
  }
  let previewsStarted=false;
  function setVisible(on){
    visible=on;controls.hidden=!on;
    if(!on){hovered=null;focused=null;}
    if(on&&!previewsStarted){
      previewsStarted=true;
      for(const card of small){
        if(!card.print.stories.includes(selected))card.show(card.print.stories[0]);
      }
    }
  }
  return {camera,links,hover,update,setVisible,get moving(){return !!turn;}};
}
