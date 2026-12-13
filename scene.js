import * as THREE from 'three';
import {idleClock,shadowDue} from './frame-pacing.js?v=2';
import {createStudio} from './studio.js?v=104';
import {galleryLight} from './gallery-light.js?v=2';
import {buildRobot, prefetchArm} from './robot.js?v=104';
import {buildCharms, buildChainLinks} from './charms.js?v=2';
import {ChainPendant, HoverSpin, separate, springStep, clamp} from './physics.js?v=3';
import {solveIK, stepNullSpace, forward, poseError, goalFrame, mul3, rotFromAxisAngle, REST_GUESS, BASE, CARD, GRASP, GRASP_A, HOME} from './kinematics.js?v=2';
import * as morning from './opening-morning.js';
import {playAt,encounters,playDuration,createLipProbe} from './lamp-play.js?v=3';
import {sampleHeroMotion, sampleHeroPosture, wakePosture, duet, HERO_GESTURES, HERO_REST_DZ as REST_DZ, GREETING_DURATION} from './hero-motion.js?v=84';

const host = document.querySelector('#scene');
const hero = document.querySelector('.hero');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const params = new URLSearchParams(location.search);
const coarse = matchMedia('(pointer:coarse)').matches;
let paused = reduced.matches;

const CHARM_SCALE = CARD.w / 1.07;        // charms were designed for a 1.07-wide card
const CHARMS = [                          // anchor x on the bottom rail, chain length
  {x: -0.2, chain: 0.13},                 // NYU
  {x: 0.17, chain: 0.21},                 // BLÅHAJ, a little lower, nose toward the coin's side
];

export async function start() {
  performance.mark("js-ready");
  const renderer = new THREE.WebGLRenderer({antialias: true, powerPreference: 'high-performance'});
  prefetchArm();          // arm meshing runs in workers while the rest is set up
  const entrance = params.get('opening') || 'B';
  const preview = !paused && !params.has('still') && !params.has('position')
    && !['#research','#life','#publications'].includes(location.hash)
    && params.get('guide')!=='off' && innerWidth>720;
  const clipPromise = !preview ? null : entrance==='B' ? morning
    : entrance==='C' ? import('./opening-late.js') : null;
  const portraitImage=document.querySelector('.reading-photo');
  const portrait=new THREE.Texture(portraitImage);
  if(!portraitImage.getAttribute('src'))window.loadPortrait();
  const portraitPromise=portraitImage.decode().then(()=>{portrait.needsUpdate=true;});
  const pending=[portraitPromise];
  // Keep the asset request parallel with meshing; start() handles failures below.
  portraitPromise.catch(() => {});
  const profile=params.get('profile')==='1'?(await import('./frame-profile.js?v=6')).createProfile(renderer):null;
  // Keep native text and full-resolution source images. Bound the cost
  // of the multisampled 3D surface separately, including on Retina.
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // High-key studio curve: linear (colour-faithful) up to 0.8, then a short
  // exponential shoulder that reaches white at ~1.7, so the window-lit left
  // of the room can bloom to paper white the way a bright photograph does.
  THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(
    'vec3 CustomToneMapping( vec3 color ) { return color; }',
    `vec3 CustomToneMapping( vec3 color ) {
      color *= toneMappingExposure;
      float peak = max(max(color.r, color.g), color.b);
      const float k = 0.8;
      if (peak <= k) return color;
      float mapped = k + (1.0 - k) * (1.0 - exp(-(peak - k) / (1.0 - k) * 1.15));
      vec3 c = color * (mapped / peak);
      return mix(c, vec3(mapped), smoothstep(0.0, 1.0, (peak - k) * 0.6));
    }`);
  renderer.toneMapping = THREE.CustomToneMapping;
  renderer.toneMappingExposure = 0.55;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.domElement.className = 'studio-canvas';
  renderer.domElement.setAttribute('aria-hidden', 'true');
  hero.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xf1f1ef);
  const camera = new THREE.PerspectiveCamera();
  performance.mark("gl-ready");
  const studio = createStudio(renderer, scene);
  performance.mark("studio-ready");
  const {sunlit} = studio;

  // Matte, pale satin silver for every shell, knuckle, cap and the frame.
  // Softer satin: less metalness and more roughness, so the arm mirrors less
  // of the darker room and its highlight/shadow contrast stays gentle.
  // Metal look kept (high metalness, environment reflections), but the hot
  // direct-light highlights from the sun and window are damped on the arm so
  // they don't pull the eye away from the photo; very bright reflections are
  // softly compressed too.
  const metal = sunlit(new THREE.MeshPhysicalMaterial({color: new THREE.Color().setRGB(.93, .935, .945, THREE.LinearSRGBColorSpace),
    metalness: .76, roughness: .44, envMapIntensity: 1.25}), shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.directSpecular *= .3;
        vec3 is = reflectedLight.indirectSpecular; float pk = max(max(is.r, is.g), is.b);
        reflectedLight.indirectSpecular = is * (pk > .55 ? (.55 + (pk - .55) * .35) / pk : 1.);`);
    });
  metal.customProgramCacheKey = () => 'studio-sun-arm-metal';
  const seam = sunlit(new THREE.MeshStandardMaterial({color: new THREE.Color().setRGB(.42, .44, .46, THREE.LinearSRGBColorSpace), metalness: .8, roughness: .6}));
  // Saturated cyan, kept below the tone curve's knee so it stays coloured.
  const led = new THREE.MeshStandardMaterial({color: 0x1aa9bf, emissive: 0x00b8d4, emissiveIntensity: .7, roughness: .35, metalness: 0});
  const pad = sunlit(new THREE.MeshStandardMaterial({color: 0x3a3f44, roughness: .85}));

  const [robot, charms] = await Promise.all([
    buildRobot({metal, seam, led, pad}), buildCharms({metal, sunlit,pending})
  ]);
  scene.add(robot.root);

  // ---- the held photo card (rigidly pinched; see GRASP in kinematics.js) ----
  const card = new THREE.Group();
  {
    const A = GRASP_A;   // columns: gripper axes in card coords → card→gripper = Aᵀ
    const m = new THREE.Matrix4().set(A[0], A[3], A[6], 0, A[1], A[4], A[7], 0, A[2], A[5], A[8], 0, 0, 0, 0, 1);
    card.quaternion.setFromRotationMatrix(m);
    card.position.set(...GRASP.pinch).applyMatrix4(m).negate();
    robot.tcp.add(card);
  }
  const rounded = (w, h, r) => {
    const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
    return s;
  };
  // A thin clear acrylic panel carrying the portrait cut-out (no backing,
  // no frame). Its edge is lit by a fine cyan band, the same light as the
  // arm's rings, so it breathes and brightens with them.
  const S = CHARM_SCALE, T = CARD.depth;
  const panelShape = rounded(CARD.w, CARD.h, 0.04);
  const panelGeo = new THREE.ExtrudeGeometry(panelShape, {depth: T, bevelEnabled: true, bevelThickness: .002, bevelSize: .002, bevelSegments: 2, curveSegments: 16});
  panelGeo.translate(0, 0, -T / 2);
  const acrylic = sunlit(new THREE.MeshPhysicalMaterial({color: 0xf4f8fb, transparent: true, opacity: .16, roughness: .06, metalness: 0,
    clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: 1.3, depthWrite: false}));
  const panel = new THREE.Mesh(panelGeo, acrylic); panel.renderOrder = 1; card.add(panel);
  const edgePath = new THREE.CatmullRomCurve3(rounded(CARD.w - .004, CARD.h - .004, 0.038).getPoints(40).map(p => new THREE.Vector3(p.x, p.y, 0)), true);
  const edge = new THREE.Mesh(new THREE.TubeGeometry(edgePath, 240, 0.0042, 8, true), led);
  card.add(edge);
  const texturesReady=Promise.all(pending);
  // Crop the full-resolution image in UV space, retaining the existing framing.
  portrait.repeat.set(0.70, 0.7825);
  portrait.offset.set(0.15, 1 - 0.7825);
  portrait.colorSpace = THREE.SRGBColorSpace;
  portrait.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const pw = CARD.w - 0.05, ph = CARD.h - 0.05;
  const photoGeo = new THREE.PlaneGeometry(pw, ph);
  const photo = new THREE.Mesh(photoGeo, new THREE.MeshBasicMaterial({map: portrait, transparent: true, toneMapped: false, alphaTest: .02}));
  photo.position.z = T / 2 + 0.0012; photo.renderOrder = 2;
  // the printed image (not the clear acrylic) casts the shadow
  photo.castShadow = true;
  photo.customDepthMaterial = new THREE.MeshDepthMaterial({depthPacking: THREE.RGBADepthPacking, map: portrait, alphaTest: .5});
  card.add(photo);
  const ANCHOR_Y = -CARD.h / 2 + 0.03;          // grommets just inside the bottom edge
  for (const c of CHARMS) {
    const m = new THREE.Mesh(new THREE.TorusGeometry(0.013, 0.0035, 8, 32), metal);
    m.position.set(c.x, ANCHOR_Y, 0); m.castShadow = true; card.add(m);
  }

  // ---- charms on chains ----
  const pendants = charms.map((group, i) => {
    // A rotation-invariant picking volume keeps a thin, turning badge hovered.
    const hitSphere = new THREE.Box3().setFromObject(group).getBoundingSphere(new THREE.Sphere());
    group.scale.setScalar(S);
    scene.add(group);
    const n = Math.max(3, Math.round(CHARMS[i].chain / 0.021));
    const links = buildChainLinks(metal, n, 1.15);
    links.forEach(l => scene.add(l));
    return {group, links, hitSphere, spin: new HoverSpin(), sim: new ChainPendant([0, 0, 0], CHARMS[i].chain, {links: n, radius: group.userData.radius * S})};
  });
  const drops = pendants.map(p => p.group.userData.drop * S);

  // ---- kinematic state ----
  let q = solveIK(REST_GUESS, goalFrame([0, 0, 0, 0, 0]), {rest: REST_GUESS, iterations: 400, nullGain: 0.02});
  const rest = [...q];
  q = solveIK(q, goalFrame([0, 0, REST_DZ, 0, 0]), {rest, iterations: 200});
  // Refine the held pose once, without bias toward a second elbow solution.
  q=solveIK(q,goalFrame([0,0,REST_DZ,0,0]),{nullGain:0,damping:.001});
  const idleRest = [...q];
  let offset = [0, 0, REST_DZ, 0, 0, 0], offVel = [0, 0, 0, 0, 0, 0];   // dx, dy, dz, yaw, pitch, roll
  let jointSpeed = 0;                                       // smoothed, rad/s
  let transition = null;
  let opening=null, context, elapsed=0, cue=null;
  function sampleEntrance(t){
    return opening?.opening(t,context);
  }
  let waking=false;
  const stretch=params.get('stretch')!=='off';

  const anchor = new THREE.Vector3(), down = new THREE.Vector3(0, -1, 0), tmp = new THREE.Vector3();
  function anchorAt(i) { anchor.set(CHARMS[i].x, ANCHOR_Y, 0); card.localToWorld(anchor); return anchor.toArray(); }
  function applyPose(dt, time=simTime) {
    const prev = q;
    const nullIdle=!!dt&&!transition?.active&&hover<.12&&simTime-greetAt>GREETING_DURATION&&!params.has('still');
    const directed=cue && !(waking && time>=morning.armRelease);
    const narrativeJoints = directed ? cue.joints : transition?.joints();
    if (narrativeJoints) q = narrativeJoints;
    else {
      const goal = goalFrame(offset);
      // A tiny roll comes from rigid joint motion, never rotating the photo
      // independently of its gripping fingers. Keep the original workspace bounds.
      goal.R = mul3(rotFromAxisAngle([0, 0, 1], clamp(offset[5], -0.13, 0.13)), goal.R);
      // Continue from the actual joint configuration, even on the first idle step.
      q = solveIK(q, goal, {rest, iterations:dt?4:60, nullGain:nullIdle?0:.08, dt});
    }
    if(nullIdle&&!narrativeJoints) {
      const posture=waking ? wakePosture(time-morning.armRelease,stretch) : sampleHeroPosture(time);
      const target=goalFrame(offset);
      target.R=mul3(rotFromAxisAngle([0,0,1],clamp(offset[5],-.13,.13)),target.R);
      q=stepNullSpace(q,target,{preferred:idleRest.map((v,k)=>v+posture[k]),dt});
      if(params.has('inspect')) {
        const error=poseError(forward(q),target);
        document.body.dataset.heroTcpError=error.pos.toExponential(3);
        document.body.dataset.heroRotationError=error.rot.toExponential(3);
        document.body.dataset.heroJoints=JSON.stringify(q.map(v=>+v.toFixed(5)));
      }
    }
    if (dt) {
      const sp = Math.hypot(...q.map((v, k) => v - prev[k])) / dt;
      jointSpeed += (sp - jointSpeed) * Math.min(1, dt * 6);
    }
    robot.set(q);
    robot.root.updateMatrixWorld(true);
    transition?.afterPose();
  }
  applyPose(null,0);
  pendants.forEach((p, i) => p.sim.reset(anchorAt(i)));
  if (params.has('still')) {
    for (let k = 0; k < 2400; k++) { pendants.forEach((p, i) => p.sim.step(anchorAt(i), 1 / 120)); separate(pendants.map(p => p.sim), drops); }
  }

  function drawPendants() {
    pendants.forEach((p, i) => {
      p.group.visible = card.visible;
      p.links.forEach(link => { link.visible = card.visible; });
      if (transition?.pendantMode === 'rigid') {
        const a=new THREE.Vector3(...anchorAt(i));
        const end=card.localToWorld(new THREE.Vector3(CHARMS[i].x,ANCHOR_Y-CHARMS[i].chain,0));
        p.sim.p=Array.from({length:p.sim.n},(_,j)=>a.clone().lerp(end,j/(p.sim.n-1)).toArray());
        p.sim.prev=p.sim.p.map(point=>[...point]);
        p.sim.twist=0;p.sim.twistV=0;
        p.group.position.copy(end);card.getWorldQuaternion(p.group.quaternion);p.group.rotateY(p.spin.angle);
        p.links.forEach((link,j)=>{
          link.position.copy(a).lerp(end,(j+.5)/p.links.length);
          link.quaternion.setFromUnitVectors(down,end.clone().sub(a).normalize());
          if(j%2)link.rotateY(Math.PI/2);
        });
        return;
      }
      const s = p.sim, a = new THREE.Vector3(...anchorAt(i)), end = new THREE.Vector3(...s.end);
      p.group.position.copy(end);
      p.group.quaternion.setFromUnitVectors(down, end.clone().sub(a).normalize());
      p.group.rotateY(s.twist + p.spin.angle);
      p.links.forEach((l, j) => {
        const pa = s.p[j], pb = s.p[j + 1];
        l.position.set((pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2, (pa[2] + pb[2]) / 2);
        tmp.set(pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]).normalize();
        l.quaternion.setFromUnitVectors(down, tmp);
        if (j % 2) l.rotateY(Math.PI / 2);
        // The top link stays fixed; twist accumulates toward the charm.
        l.rotateY(p.spin.angle * j / (p.links.length - 1));
      });
    });
  }

  // ---- framing: off-axis perspective so the sculpture sits in its column ----
  const COMPOSE = {x0: -1.21, x1: 1.87, y0: -0.1, y1: 2.55, eyeY: 1.0, dist: 5.4};
  let needsRender = 3;
  let viewportKey;
  function resize() {
    const W = hero.clientWidth, H = hero.clientHeight, r = host.getBoundingClientRect(), hr = hero.getBoundingClientRect();
    // Match a Retina pixel grid, including thin silver edges. At 1x use a
    // modest supersample. Keep an upper bound for very large monitors.
    const dpr=Math.min(Math.max(1.4,devicePixelRatio||1),2,Math.sqrt(6300000/Math.max(1,W*H)));
    const key=[W,H,dpr,r.left,r.top,r.width,r.height].join(',');
    if (key===viewportKey) return;
    viewportKey=key;
    renderer.setDrawingBufferSize(W,H,dpr);
    renderer.domElement.style.width = W + 'px'; renderer.domElement.style.height = H + 'px';
    // Narrow tablets keep the close crop. Phones fit the arm in a separate row.
    const C = innerWidth > 720 && innerWidth <= 900 ? {...COMPOSE, x0: -0.62, x1: 1.2, y0: 0.45, y1: 2.5} : COMPOSE;
    const k = Math.min(r.width / (C.x1 - C.x0), r.height / (C.y1 - C.y0));
    const cx = (C.x0 + C.x1) / 2, cyW = (C.y0 + C.y1) / 2;
    const hx = r.left - hr.left + r.width / 2, hy = r.top - hr.top + r.height / 2;
    camera.position.set(cx, C.eyeY, C.dist);
    camera.lookAt(cx, C.eyeY, 0);
    const F = k * C.dist, u0 = hx, v0 = hy - k * (C.eyeY - cyW), n = 0.5, f = 60;
    camera.near = n; camera.far = f;
    camera.projectionMatrix.makePerspective(-u0 * n / F, (W - u0) * n / F, v0 * n / F, -(H - v0) * n / F, n, f);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.updateMatrixWorld();
    studio.resize(W, H, renderer.getPixelRatio());
    transition?.invalidateCamera();
    transition?.update();
    needsRender = 3;
  }
  new ResizeObserver(resize).observe(hero);
  resize();

  // ---- behaviour: idle breathing, hover attention, click greeting ----
  const cardBox = new THREE.Box3(), ndc = new THREE.Vector3();
  function cardRect() {
    cardBox.setFromObject(card);
    const cr = renderer.domElement.getBoundingClientRect();
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const x of [cardBox.min.x, cardBox.max.x]) for (const y of [cardBox.min.y, cardBox.max.y]) for (const z of [cardBox.min.z, cardBox.max.z]) {
      ndc.set(x, y, z).project(camera);
      const sx = cr.left + (ndc.x + 1) / 2 * cr.width, sy = cr.top + (1 - ndc.y) / 2 * cr.height;
      x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
    }
    return {x0, x1, y0, y1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2};
  }
  const pointer = {x: -1e4, y: -1e4, inside: false};
  let changedPointer=true,armUnderPointer=false,previousPick=0;
  let hover = 0, greetAt = -1e9, hoveredCharm = -1, gesture=-1;
  const charmRay = new THREE.Raycaster(), pointerNDC = new THREE.Vector2();
  const pickSphere = new THREE.Sphere(), pickPoint = new THREE.Vector3();
  function pickCharm() {
    if (transition?.active) return -1;
    if (paused || coarse || !pointer.inside) return -1;
    const r = renderer.domElement.getBoundingClientRect();
    pointerNDC.set((pointer.x - r.left) / r.width * 2 - 1, 1 - (pointer.y - r.top) / r.height * 2);
    charmRay.setFromCamera(pointerNDC, camera);
    let picked = -1, nearest = Infinity;
    pendants.forEach((p, i) => {
      p.group.updateWorldMatrix(true, false);
      pickSphere.copy(p.hitSphere).applyMatrix4(p.group.matrixWorld);
      if (!charmRay.ray.intersectSphere(pickSphere, pickPoint)) return;
      const distance = charmRay.ray.origin.distanceToSquared(pickPoint);
      if (distance < nearest) { nearest = distance; picked = i; }
    });
    return picked;
  }
  addEventListener('pointermove', e => { pointer.x = e.clientX; pointer.y = e.clientY; pointer.inside = true;changedPointer=true; }, {passive: true});
  document.documentElement.addEventListener('pointerleave', () => { pointer.inside = false;changedPointer=true; });
  function overCard(x, y, m = 12) { const r = cardRect(); return x > r.x0 - m && x < r.x1 + m && y > r.y0 - m && y < r.y1 + m; }
  function overArm(x,y){
    const r=renderer.domElement.getBoundingClientRect();
    pointerNDC.set((x-r.left)/r.width*2-1,1-(y-r.top)/r.height*2);charmRay.setFromCamera(pointerNDC,camera);
    return charmRay.intersectObjects(robot.pickables,false).length>0;
  }
  let simTime=0,nextExchange=2.4,exchangeAt=-10,sequence=0,visit=0;
  let playAtTime=-10,playName='',probe=null,hitAt=Infinity;
  const partners={time:0,exchange:null,charm:null,play:null};
  function quietMoment(){
    exchangeAt=-10;partners.exchange=null;nextExchange=simTime+5.5;
  }
  function lampReply(){
    if(paused||transition?.active||simTime-greetAt<GREETING_DURATION)return;
    if(simTime-playAtTime<playDuration)return true;
    playAtTime=simTime;
    hitAt=Infinity;
    playName=encounters[visit++%encounters.length];
    probe=createLipProbe();
    exchangeAt=-10;
    nextExchange=simTime+8.35;
    if(inspect)document.body.dataset.contact='none';
    return true;
  }
  function greet() {
    if (paused || transition?.active || simTime-greetAt<GREETING_DURATION) return;
    gesture=(gesture+1)%HERO_GESTURES.length;
    greetAt=simTime;
    quietMoment();
    needsRender=3;
    transition?.inviteLamp(gesture);
    document.body.dataset.heroGesture=HERO_GESTURES[gesture];
  }
  addEventListener('pointerdown', e => {
    if (e.button === 0 && !transition?.active && !e.target.closest('a,button') && hoveredCharm < 0 && (overCard(e.clientX, e.clientY)||overArm(e.clientX,e.clientY))) greet();
  });
  host.addEventListener('keydown', e => {
    if (!transition?.active && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); greet(); }
  });

  // Offsets [dx, dy, dz, dyaw, dpitch] the arm should hold at time t.
  function behaviour(t, dt) {
    const active = !transition?.active;
    // Hover turns the card in place. Its depth stays fixed.
    let target = 0, u = 0, v = 0;
    if (active && pointer.inside && !coarse && pointer.x>innerWidth*.40) {
      const r = cardRect();
      const dx = Math.max(r.x0 - pointer.x, 0, pointer.x - r.x1), dy = Math.max(r.y0 - pointer.y, 0, pointer.y - r.y1);
      target = 1 - THREE.MathUtils.smoothstep(Math.hypot(dx, dy), 0, 105);
      u = clamp((pointer.x - r.cx) / 195, -1, 1); v = clamp((r.cy - pointer.y) / 195, -1, 1);
    }
    // Keep the presentation depth steady while inspecting a charm.
    if (active && hoveredCharm >= 0) target = hover;
    hover += (target - hover) * (1 - Math.exp(-7.4 * dt));
    if (!active) greetAt = -1e9;
    if(params.has('inspect')){
      const age=t-greetAt;
      document.body.dataset.heroPhase=age>=GREETING_DURATION?'rest':age<.6?'anticipate':age<3?'perform':'recover';
    }
    return sampleHeroMotion(t, {hover, u, v, greetingAge: t - greetAt, gesture, active, still: params.has('still'), homeYaw: HOME.yaw, exchange:partners.exchange});
  }

  opening = await clipPromise;
  if (opening && !paused && !['#research','#life','#publications'].includes(location.hash)) {
    const z=.75;
    const edge = new THREE.Vector3(1,0,0).unproject(camera);
    const x = camera.position.x + (edge.x-camera.position.x)*(camera.position.z-z)/(camera.position.z-edge.z);
    context = {rest:idleRest,base:BASE,home:[.70,0,.38],eye:camera.position.toArray(),start:[Math.max(x+.34,2.32),0,z]};
    cue=sampleEntrance(0);
    partners.opening=cue?.lamp;
    partners.weight=1;
    nextExchange=opening.duration+2.4;
    led.emissiveIntensity=.575*(cue?.led??1);
  }
  // Render a complete, physically lit portrait before loading the other bays.
  // A dark spotlight keeps the shader layout identical when the lamp enters.
  const gl=renderer.getContext();
  const staged=cue && entrance==='B' && params.get('staged')!=='0';
  const portraitObjects=()=>[robot.root,...(card.parent===scene?[card]:[]),...pendants.flatMap(p=>[p.group,...p.links])];
  if(!staged)window.preloadGallery?.();
  if(staged){
    applyPose(null,0);
    pendants.forEach((p,i)=>p.sim.reset(anchorAt(i)));
    drawPendants();
    const spot=new THREE.SpotLight(0xffdfb7,0,5.5,.47,.92,2);
    spot.castShadow=true;
    spot.shadow.mapSize.set(256,256);
    spot.position.set(...context.start);
    scene.add(spot);
    studio.setReflectionWeight(1);
    performance.mark("model-ready");
    // Prewarm both shader variants while full-resolution textures decode.
    renderer.compile(scene,camera);
    studio.compileMirror(camera);
    gl.flush();
    window.preloadGallery?.();
    await texturesReady;
    performance.mark("compiled");
    studio.reflect(camera,portraitObjects());
    performance.mark("mirror");
    renderer.shadowMap.needsUpdate=true;
    renderer.render(scene,camera);
    performance.mark('submitted');
    document.body.dataset.station='0';
    host.classList.add('ready');
    document.body.classList.add('studio-ready');
    const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
    gl.flush();
    await new Promise(resolve=>{
      const deadline=performance.now()+250;
      function painted(){
        if(fence&&performance.now()<deadline&&gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED){
          setTimeout(painted,4);
          return;
        }
        if(fence)gl.deleteSync(fence);
        performance.mark('portrait-ready');
        resolve();
      }
      requestAnimationFrame(painted);
    });
    spot.removeFromParent();
    spot.dispose();
  }
  await texturesReady;
  const {createTransition}=await import('./transition.js?v=104');
  if(reduced.matches || ['#research','#life','#publications'].includes(location.hash)){
    cue=null;
    partners.opening=null;
  }
  transition = await createTransition({scene, camera, robot, card, metal, sunlit, rest, renderer, roomMaterial:studio.room.material,partners,lampReply,profile});
  if(!transition.companion||transition.active)cue=null;
  waking=!!cue && opening===morning;
  applyPose(null,0);
  pendants.forEach((p,i) => p.sim.reset(anchorAt(i)));
  const reflectionObjects = () => {
    const objects=[...portraitObjects(),...transition.reflectionObjects];
    return objects.filter((object,index)=>{if(objects.indexOf(object)!==index)return false;for(let parent=object.parent;parent;parent=parent.parent)if(objects.includes(parent))return false;return true;});
  };
  reduced.addEventListener('change', () => {
    paused = reduced.matches;
    transition.update();
    if (paused) {
      cue=null; waking=false; partners.opening=null;
      offset = [0,0,REST_DZ,0,0,0]; offVel.fill(0); hover = 0;
      applyPose(null,0);
      pendants.forEach((p,i) => p.sim.reset(anchorAt(i)));
      drawPendants();
    }
    needsRender = 3;
  });

  drawPendants();
  if(params.has('inspect')){
    const invalid=[];
    scene.traverse(object=>{
      const positions=object.geometry?.attributes?.position?.array;
      if(positions && !positions.every(Number.isFinite))invalid.push({name:object.name||object.parent?.name||object.type,type:object.geometry.type});
    });
    document.body.dataset.invalidGeometry=JSON.stringify(invalid);
  }
  // Compile every shader up front, in parallel where the GPU driver allows
  // (KHR_parallel_shader_compile), instead of stalling the first frame.
  if(!staged)try { await renderer.compileAsync(scene, camera); } catch (e) {}
  // Prime the actual multisampled framebuffer pipeline for the first turn.
  // compileAsync links the shaders but some drivers wait until the first draw.
  if (transition.station===0) transition.primeReading();
  // Render the assembled pose, shadows and floor reflection before revealing it.
  // A separate HTML portrait must never morph/jump into the held photo.
  studio.setReflectionWeight(transition.station<.65 ? 1 : 0);
  // The lamp is offstage, and the folded pose is unchanged.
  if(transition.station<.65 && !(staged && cue))studio.reflect(camera,reflectionObjects());
  renderer.shadowMap.needsUpdate = true;
  renderer.render(scene, camera);
  host.classList.add('ready'); host.setAttribute('aria-busy', 'false');
  document.body.classList.add('studio-ready');
  // Don't queue additional full-scene draws or paper uploads behind the
  // first expensive GPU submission. The DOM and navigation stay responsive.
  const initialFrame=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
  gl.flush();

  // ---- loop ----
  const STEP=1/120,inspect=params.has('inspect');
  if(inspect)Object.assign(document.body.dataset,{physicsSteps:0,renderedFrames:0,reflectionFrames:0,shadowFrames:0});
  let last=performance.now(),acc=0,lastLighting=-Infinity,onScreen=true;
  // The assembled frame already contains fresh shadows and reflections.
  // Avoid paying for both again while high-resolution prints are arriving.
  let lastShadow=last,lastReflection=last,skyPending=false;
  let travelStart=0,travelFrames=0;
  let chainBusy=false,tracking=false,previousStation=transition.station;
  const frameDue=idleClock();
  const lighting=galleryLight({reduced,studio,transition,interrupt(){
    quietMoment();
    needsRender=3;
  }});
  function wake(){last=performance.now();acc=0;needsRender=2;}
  addEventListener('visibilitychange',wake);
  new IntersectionObserver(([e])=>{onScreen=e.isIntersecting;if(onScreen)wake();}).observe(hero);

  function loop(now) {
    requestAnimationFrame(loop);
    if(document.hidden||!onScreen)return;
    const changingLight=lighting.active;
    if(changingLight)needsRender=2;
    const travel=transition.playing;
    const home=!transition.active;
    if(!cue&&transition.resting&&!changedPointer&&!needsRender)return;
    // Gate simulation as well as rendering. A pointer movement or a camera
    // trip exits immediately. Steady poses never pay for full-rate IK.
    const greeting=simTime-greetAt<GREETING_DURATION;
    const idle=!cue&&(!waking||simTime>=morning.armRelease+1.65)&&home&&!greeting&&(!tracking||partners.exchange)&&!(partners.play?.hopHeight||partners.play?.contact);
    if(!frameDue(now,!changingLight&&!travel&&!changedPointer&&!greeting&&(idle||transition.idleMotion)))return;
    profile?.begin(now);
    if(changingLight)lighting.step(now);
    const delta=Math.max(0,Math.min((now-last)/1000,.06));last=now;
    if(cue){
      // Finish the arm trajectory even when navigation takes the lamp away.
      // This prevents snapping the wrist from the folded pose to the idle IK.
      elapsed+=delta;
      cue=!paused ? sampleEntrance(elapsed) : null;
      if(!home)partners.interrupted=true;
      partners.opening=partners.interrupted?null:cue?.lamp;
      partners.weight=1-THREE.MathUtils.smoothstep(elapsed,opening.duration-.32,opening.duration);
      needsRender=2;
      if(!cue) quietMoment();
    }
    if(inspect)document.body.dataset.opening=cue?elapsed.toFixed(3):'done';
    if(home&&!paused&&!params.has('still')&&transition.companion){
      partners.time=simTime;
      if(!greeting&&hoveredCharm<0&&hover<.08&&simTime>=nextExchange&&simTime-playAtTime>=playDuration){
        // Short replies leave some stillness between longer visits.
        if(sequence++%3!==2)lampReply();
        else{
          exchangeAt=simTime;
          nextExchange=simTime+5.8;
        }
      }
      if(hoveredCharm>=0||hover>.15)quietMoment();
      partners.play=simTime-playAtTime<playDuration?playAt(simTime-playAtTime,playName,hitAt):null;
      partners.exchange=partners.play||(simTime-exchangeAt<2.7?duet(simTime-exchangeAt,Math.floor(sequence/3)%2):null);
      const focus=partners.play?Number(!partners.play.badge):hoveredCharm>=0?hoveredCharm:1;
      partners.tracking=hoveredCharm>=0;
      partners.charm=hoveredCharm>=0||partners.exchange||greeting?pendants[focus].sim.end:null;
      if(inspect){
        document.body.dataset.exchange=partners.play?.name??(partners.exchange?'reply':'rest');
        document.body.dataset.lampAside=partners.play?.look>.94?'viewer':partners.play?.contact?'jump':'idle';
      }
    }else if(partners.exchange||partners.charm){
      quietMoment();partners.charm=null;partners.play=null;partners.tracking=false;
      playAtTime=-10;probe=null;
    }
    const changed=profile?profile.span('update',()=>transition.update(now)):transition.update(now);
    if(home&&partners.play?.contact&&probe){
      const i=partners.play.badge?0:1;
      if(probe(transition.shadeMatrix.elements,pendants[i],drops[i],i===0,delta)){
        chainBusy=true;
        hitAt=simTime-playAtTime;
        probe=null;
        if(inspect)document.body.dataset.contact=i===0?'badge':'shark';
      }
    }
    const station=transition.station;
    const arriving=station!==previousStation&&!transition.playing;
    previousStation=station;
    if(changed||arriving)needsRender=2;
    if(inspect){
      if(travel&&!travelStart){travelStart=now;travelFrames=0;}
      if(travelStart&&!transition.playing){
        document.body.dataset.travelDuration=String(Math.round(now-travelStart));
        document.body.dataset.travelFrames=String(travelFrames);
        travelStart=0;
      }
    }
    const checkPointer=home&&(changedPointer||now-previousPick>180);
    if(!home)hoveredCharm=-1;
    if(checkPointer||home&&chainBusy)hoveredCharm=pickCharm();
    if(checkPointer){
      armUnderPointer=pointer.inside&&pointer.x>innerWidth*.42&&overArm(pointer.x,pointer.y);
      previousPick=now;
    }
    if(changedPointer||checkPointer||travel||arriving){
      const pointing=home&&pointer.inside&&(hoveredCharm>=0||armUnderPointer||overCard(pointer.x,pointer.y));
      host.style.cursor=transition.cursor||(pointing?'pointer':'');
      renderer.domElement.style.cursor=transition.cursor||'';
    }
    changedPointer=false;
    let moving=false;
    if((station<.68||cue)&&!paused){
      simTime+=delta;
      const beh=behaviour(simTime,delta);
      tracking=offVel.some(v=>Math.abs(v)>.0001)||offset.some((v,k)=>Math.abs(v-beh.o[k])>.000025);
      const restingPose=!cue&&!tracking&&!greeting;
      const spinEdge=pendants.some((p,i)=>p.spin.hovered!==(i===hoveredCharm));
      // The null-space move has a fixed tool point. Solve once per visible
      // frame and leave sleeping chains alone until an anchor moves.
      if(restingPose&&home&&hover<.12){
        const old=q;
        applyPose(delta);
        moving=q.some((angle,i)=>Math.abs(old[i]-angle)>1e-6);
      }
      if(!restingPose||chainBusy||spinEdge){
        acc+=delta;
        while(acc>=STEP){
          acc-=STEP;
          if(inspect)document.body.dataset.physicsSteps=String(+(document.body.dataset.physicsSteps||0)+1);
          if(!restingPose){
            // Do not accumulate an invisible hover offset while the clip owns the wrist.
            const time=simTime-acc;
            if(!cue || (waking && time>=morning.armRelease))springStep(offset,offVel,beh.o,STEP,30,11);
            if(cue)cue.joints=sampleEntrance(Math.max(0,elapsed-acc))?.joints;
            applyPose(STEP,time);
          }
          pendants.forEach((p,i)=>{
            p.sim.step(anchorAt(i),STEP);
            p.spin.step(i===hoveredCharm,STEP);
          });
          separate(pendants.map(p=>p.sim),drops);
        }
        chainBusy=pendants.some(p=>p.spin.moving||p.sim.energy()>1.8e-5);
        moving=moving||chainBusy||jointSpeed>.0006||offVel.some(v=>Math.abs(v)>.0006);
      }else acc=0;
      led.emissiveIntensity=.35+.45*(.5+.5*beh.breath)+Math.min(1.1,jointSpeed*1.4)+beh.light;
      if(cue)led.emissiveIntensity*=cue.led??1;
      if(idle&&now-lastLighting>220){lastLighting=now;moving=true;}
    }else{acc=0;jointSpeed=0;chainBusy=false;}
    if(!moving&&!needsRender)return;
    needsRender=Math.max(0,needsRender-1);
    const portrait=station<.68;
    if(portrait)drawPendants();
    // The studio mirror is visible under the arm only. The far end of
    // the room uses the curved screen's floor wash and contact shadows.
    const weight=1-THREE.MathUtils.smoothstep(station,.19,.55);
    studio.setReflectionWeight(weight);
    studio.setProjectionDim(transition.projectionDim);
    const reflect=weight>0&&(arriving||now-lastReflection>(idle&&!changingLight?122:46));
    if(reflect){
      if(profile)profile.span('reflect',()=>studio.reflect(camera,reflectionObjects()));
      else studio.reflect(camera,reflectionObjects());
      lastReflection=now;
    }
    const shadows=shadowDue(now-lastShadow,idle,travel,reflect,arriving);
    // Split the two VSM passes over consecutive travel frames. Both maps
    // are refreshed together at rest and on arrival.
    const split=portrait&&travel&&!arriving;
    const skyOnly=split&&skyPending&&!reflect&&!shadows;
    studio.updatePortraitShadows(portrait&&shadows,skyOnly||(!split&&portrait&&shadows));
    skyPending=split&&(shadows||(skyPending&&!skyOnly));
    const shadowUpdate=(shadows||skyOnly)&&station<1.55;
    renderer.shadowMap.needsUpdate=shadowUpdate;
    if(shadowUpdate&&shadows)lastShadow=now;
    profile?.beforeDraw(transition,travel,shadowUpdate,transition.receivers);
    renderer.render(scene,camera);
    profile?.end();
    if(profile&&arriving)profile.report();
    if(inspect){
      if(travelStart)travelFrames++;
      const d=document.body.dataset;
      d.renderedFrames=String(+(d.renderedFrames||0)+1);
      d.reflectionFrames=String(+(d.reflectionFrames||0)+(reflect?1:0));
      d.shadowFrames=String(+d.shadowFrames+(shadowUpdate?1:0));
    }
  }
  function startAnimation(now) {
    if(initialFrame && now-last<250 && gl.clientWaitSync(initialFrame,0,0)===gl.TIMEOUT_EXPIRED){
      requestAnimationFrame(startAnimation);
      return;
    }
    if(initialFrame)gl.deleteSync(initialFrame);
    performance.mark('gallery-ready');
    profile?.firstPaint(now);
    last=now;
    transition.warmup();
    loop(now);
  }
  requestAnimationFrame(startAnimation);
}
