import * as THREE from 'three';
import {printCache} from './print-cache.js';
import {byline} from './publication-byline.js';
import {researchWorks, createFigure} from './research-figures.js?v=8';

function element(parent, tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  parent.append(node);
  return node;
}

function link(parent, paper, className, text) {
  const node = element(parent, 'a', className, text);
  node.href = paper.url;
  node.target = '_blank';
  node.rel = 'noopener';
  return node;
}

function icon(parent, path) {
  parent.insertAdjacentHTML('beforeend',
    `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="${path}"/></svg>`);
}

function addWork(scroll, paper) {
  const {id,summary,alt}=paper;
  const article = element(scroll, 'article', 'publication-list-item');
  article.dataset.publication = id;
  const slot = link(article, paper, 'publication-list-figure');
  slot.tabIndex = -1;
  const image = element(slot, 'img');
  image.alt = alt;
  image.decoding = 'async';
  const info = element(article, 'div', 'publication-list-info');
  link(element(info, 'h3'), paper, '', paper.title);
  if(summary)element(info, 'p', 'research-summary', summary);
  const authors = element(info, 'p', 'publication-list-authors');
  byline(paper).forEach(({name,highlight,equal},index)=>{
    if(index)authors.append(', ');
    if(highlight)element(authors,'strong','',name);
    else authors.append(name);
    if(equal){
      const star=element(authors,'sup','', '*');
      star.title='Equal contribution';
      star.setAttribute('aria-label',star.title);
    }
  });
  const venue = element(info, 'p', 'publication-list-venue', paper.venue + ' ' + paper.year);
  const destination = link(venue, paper, '', 'Paper');
  destination.setAttribute('aria-label','Paper — ' + paper.title);
  icon(destination, 'M5 15L15 5M5 5H15V15');
  return {id, article, slot, image, paper};
}

// The three homogeneous columns are the projected horizontal and vertical
// pixel steps and the projected origin. Keeping w preserves perspective even
// when only one corner of the section is visible during a camera turn.
function projectSection(camera, basis, x, y) {
  const points = basis.map(point => {
    const v = new THREE.Vector4(point.x,point.y,point.z,1)
      .applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix);
    return new THREE.Vector4((v.x+v.w)*innerWidth/2-x*v.w,
                             (v.w-v.y)*innerHeight/2-y*v.w,0,v.w);
  });
  const [origin, dx, dy] = points;
  const scale = 1 / Math.max(.1, Math.abs(origin.w));
  dx.sub(origin).multiplyScalar(scale);
  dy.sub(origin).multiplyScalar(scale);
  origin.multiplyScalar(scale);
  return 'matrix3d(' + [...dx.toArray(),...dy.toArray(),0,0,1,0,...origin.toArray()].join(',') + ')';
}

export async function createPaperList({research, renderer, printMaterial, options}) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const root = element(document.body, 'section', 'publication-list research-selection');
  root.dataset.ui = '';
  root.inert = true;
  root.style.visibility = 'hidden';
  root.setAttribute('aria-labelledby','publication-list-heading');
  element(root,'h2','','Publications').id = 'publication-list-heading';
  const scroll = element(root,'div','publication-list-scroll');
  scroll.dataset.ui = scroll.dataset.scrollRegion = '';
  scroll.tabIndex = 0;
  scroll.setAttribute('role','region');
  scroll.setAttribute('aria-label','Publications');
  const params = new URLSearchParams(location.search);
  const {concept,nativeScroll} = options;
  const frames = researchWorks(undefined,concept).map(work => addWork(scroll,work));
  let visible = false, dirty = true, focused = null, hovered = null;
  let lastScroll = -Infinity, currentCamera, researchCamera, basis, origin;
  scroll.addEventListener('scroll', () => {
    dirty = true;
    lastScroll = performance.now();
  }, {passive:true});
  const observer = new ResizeObserver(() => {dirty = true;});
  observer.observe(scroll);

  // A tiny shared map selects the final shader variant for compileAsync.
  // The clipping meshes also drive raycasts before their images arrive.
  const blank = new THREE.DataTexture(new Uint8Array([246,245,242,255]),1,1);
  blank.colorSpace = THREE.SRGBColorSpace;
  blank.needsUpdate = true;
  frames.forEach((frame,index) => {
    const {article} = frame;
    if (nativeScroll) {
      frame.spot = element(frame.slot,'span','publication-light');
      frame.spot.setAttribute('aria-hidden','true');
    }
    const print = new THREE.Mesh(new THREE.PlaneGeometry(1,1),printMaterial({map:blank,roughness:.96}));
    print.name = 'publication-print-' + frame.id;
    print.receiveShadow = true;
    print.visible = false;
    research.add(print);
    research.userData.lampReceivers.push(print);
    frame.print=print;
    observer.observe(article);
    article.addEventListener('pointerenter', () => {hovered = index;});
    article.addEventListener('pointerleave', () => {if (hovered === index) hovered = null;});
    article.addEventListener('focusin', () => {focused = index;});
    article.addEventListener('focusout', event => {
      if (!article.contains(event.relatedTarget)) focused = null;
    });
  });
  root.dataset.gpuReady = 'true';

  let changed = false;
  // During native wheel/trackpad motion the browser already paints the source
  // pixels. Defer texture uploads until the last scroll event has settled.
  let deferred = 0;
  function refresh() {
    if (nativeScroll && visible && performance.now() - lastScroll < 100) {
      clearTimeout(deferred);
      deferred = setTimeout(refresh,105);
    } else {
      updateCache();
    }
  }
  const updateCache = printCache(frames,{
    prepare(frame) {
      const canvas = frame.composite || createFigure(frame.paper,frame.image);
      const map = new THREE.CanvasTexture(canvas);
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = Math.min(8,renderer.capabilities.getMaxAnisotropy());
      try {
        renderer.initTexture(map);
      } catch (error) {
        map.dispose();
        throw error;
      }
      frame.print.material.map = map;
      changed = true;
    },
    release(frame) {
      frame.print.material.map.dispose();
      frame.print.material.map = blank;
    },
  });

  function warmup() {
    for (const frame of frames) {
      const {image,paper} = frame;
      image.fetchPriority = frame.print.visible ? 'auto' : 'low';
      image.src = paper.src;
      image.decode().then(() => {
        // The captioned task comparison is shared by WebGL and the DOM.
        if (nativeScroll && frame.id === 'proprio') {
          const canvas = createFigure(paper,image);
          canvas.className = 'publication-print';
          canvas.setAttribute('aria-hidden','true');
          frame.spot.before(canvas);
          frame.composite = canvas;
        }
        frame.ready = true;
        refresh();
      }).catch(error => {
        // A broken asset cannot block the page or its publication links.
        image.hidden = true;
        console.warn('Could not load publication figure', paper.src, error);
      });
    }
  }

  const centers = research.userData.paperCenters = frames.map(() => 0);
  const targets = frames.map(({print,id}) => ({id,object:print,center:print.position}));
  research.userData.paperTargets = () => targets;
  research.userData.lampPinned = true;
  const detail = ['front','threequarter','side'].includes(params.get('detail'));
  research.userData.lampStartX = detail ? -3.72 : -3;
  const ray = new THREE.Raycaster(), pointer = new THREE.Vector2();
  const plane = new THREE.Plane(), beam = new THREE.Ray(), strike = new THREE.Vector3();
  function through(x,y) {
    pointer.set(x/innerWidth*2-1,1-y/innerHeight*2);
    ray.setFromCamera(pointer,researchCamera);
    return ray.ray;
  }

  function layout() {
    if (!researchCamera || detail) return;
    root.style.transform = 'none';
    origin = root.getBoundingClientRect();
    const clip = scroll.getBoundingClientRect();
    const rects = frames.map(({slot}) => slot.getBoundingClientRect());
    research.updateWorldMatrix(true,false);
    const normal = new THREE.Vector3(0,0,1).applyQuaternion(research.quaternion);
    const floor = new THREE.Plane(new THREE.Vector3(0,1,0),0);
    // Put the foot on the real floor, in the gap between the arrow and prints.
    const margin = rects[0].left;
    const footX = (margin + 51) / 2;
    const lastPrint = rects.at(-1).bottom + scroll.scrollTop;
    const footY = THREE.MathUtils.clamp(lastPrint+42,innerHeight*.82,innerHeight*.91);
    const foot = through(footX,footY).intersectPlane(floor,new THREE.Vector3());
    if (!foot) return;
    research.worldToLocal(foot);
    const scale = Math.min(.94, (margin-82) / (innerHeight*.326));
    research.userData.readingLamp = {x:foot.x,z:foot.z,scale:Math.max(.40,scale),hidden:innerWidth<=720};
    // A small setback gives the lamp grazing incidence. The last visible
    // illustration stays just above the floor in a shallow desktop window.
    const bottom = Math.min(clip.bottom,lastPrint,footY-24);
    const limit = through(footX,bottom).intersectPlane(floor,new THREE.Vector3());
    const depth = Math.max(foot.z - .78,limit ? research.worldToLocal(limit).z+.06 : -Infinity);
    plane.setFromNormalAndCoplanarPoint(normal,research.localToWorld(new THREE.Vector3(0,0,depth)));
    const world = (x,y) => through(x,y).intersectPlane(plane,new THREE.Vector3());
    const local = (x,y) => research.worldToLocal(world(x,y));
    basis = [[0,0],[1,0],[0,1]].map(([x,y]) => world(origin.left+x,origin.top+y));
    frames.forEach(({print}, index) => {
      const rect = rects[index];
      frames[index].rect = rect;
      const top = Math.max(rect.top,clip.top), bottom = Math.min(rect.bottom,clip.bottom);
      print.visible = bottom > top;
      frames[index].wanted = !nativeScroll || print.visible;
      if (!print.visible) {
        print.geometry.setDrawRange(0,0);
        return;
      }
      const center = local(rect.left+rect.width/2,(top+bottom)/2);
      print.position.copy(center);
      centers[index] = center.x;
      const {position,uv} = print.geometry.attributes;
      [[rect.left,top],[rect.right,top],[rect.left,bottom],[rect.right,bottom]].forEach(([x,y],i) => {
        const p = local(x,y).sub(center);
        position.setXYZ(i,p.x,p.y,p.z);
        uv.setXY(i,i%2,1-(y-rect.top)/rect.height);
      });
      position.needsUpdate = uv.needsUpdate = true;
      print.geometry.setDrawRange(0,6);
      print.geometry.computeBoundingSphere();
      print.updateWorldMatrix(true,false);
    });
    refresh();
    dirty = false;
  }

  function project() {
    if (!basis || !currentCamera) return;
    root.style.transform = visible ? 'none' : projectSection(currentCamera,basis,origin.left,origin.top);
  }

  // Follow the actual lamp aim. Only the light moves within the cached
  // rectangles. Text, image, shadow and clipping all scroll together.
  function light() {
    if (!nativeScroll || !visible || !basis || !researchCamera) return;
    const {lampPosition,lampDirection,lampPower} = research.userData.lampUniforms;
    beam.set(lampPosition.value,lampDirection.value);
    const incidence = -plane.normal.dot(beam.direction);
    const hit = lampPower.value > 0 && incidence > 0 && beam.intersectPlane(plane,strike);
    const distance = hit ? strike.distanceTo(beam.origin) : 0;
    const strength = hit ? Math.min(.3,lampPower.value * incidence * .36 / (1 + .35 * distance**2)) : 0;
    if (hit) strike.project(researchCamera);
    const x = (1 + strike.x) * innerWidth / 2, y = (1 - strike.y) * innerHeight / 2;
    const radius = distance * .65 / basis[0].distanceTo(basis[1]);
    for (const {print,spot,rect} of frames) {
      if (!print.visible || strength < .005 || x + radius < rect.left || x - radius > rect.right ||
          y + radius < rect.top || y - radius > rect.bottom) {
        if (spot.style.opacity) spot.style.opacity = '';
        continue;
      }
      spot.style.transform = `translate(${x-rect.left-radius}px,${y-rect.top-radius}px) scale(${2*radius/rect.width},${2*radius/rect.height})`;
      spot.style.opacity = strength.toFixed(3);
    }
  }

  return {
    mode:'list', links:[], scrollElement:scroll, light, warmup,
    resize() {researchCamera = null; dirty = true;},
    select(id) {
      const row = scroll.querySelector('[data-publication="' + CSS.escape(id) + '"]');
      row?.scrollIntoView({block:'nearest',behavior:reduced.matches?'auto':'smooth'});
    },
    setVisible(value) {
      if(value===visible)return;
      visible = value;
      root.inert = !value;
      if (nativeScroll) {
        root.toggleAttribute('data-native',visible);
        if (!visible) refresh();
        // Keep the clipped meshes raycastable while the DOM owns the pixels.
        for (const {print} of frames) print.material.visible = !visible;
      }
      if (!visible) hovered = focused = null;
    },
    afterCamera(camera, state = {}) {
      currentCamera = camera;
      researchCamera = state.researchCamera || (visible ? camera : researchCamera);
      if (dirty) layout();
      const inTransit = state.playing || !Number.isInteger(state.station);
      root.style.visibility = !detail && (visible || inTransit) && basis ? 'visible' : 'hidden';
      project();
    },
    update() {
      const uploaded = changed;
      changed = false;
      if (!dirty || !researchCamera || detail) return uploaded;
      layout();
      project();
      return true;
    },
    get focusIndex() {
      const index = hovered ?? focused;
      return visible && frames[index]?.print.visible ? index : null;
    },
    get moving() {return visible && (changed || dirty || performance.now()-lastScroll<100);},
  };
}
