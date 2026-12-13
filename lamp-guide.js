import * as THREE from 'three';
import {createLampCharacter} from './lamp-character.js?v=3';

const PAPER_CENTERS = [-2.72, 0, 2.72];
// Stop on the approach side; if already close, pivot in place rather than
// walking away from the target to reach a prescribed staging mark.
export function planLampDock(index, currentX, centers = PAPER_CENTERS) {
  const center = centers[index];
  const side = currentX > center ? 'right' : 'left';
  const sign = side === 'right' ? 1 : -1;
  const edge = (index === 0 && sign < 0) || (index === centers.length - 1 && sign > 0);
  const candidate = center + sign * (edge ? 1.00 : 1.98);
  return {side, x: sign > 0 ? Math.min(candidate, currentX) : Math.max(candidate, currentX)};
}
const initialDockX = PAPER_CENTERS[0] - 1.00;
const DWELL_SECONDS = 0.12;
const ARRIVAL_DISTANCE = 0.18;
const smooth = value => {
  const t = THREE.MathUtils.clamp(value, 0, 1);
  return t * t * (3 - 2 * t);
};

// Local lens scatter stays legible in three-quarter/profile views. The source
// tapers behind the rim; acting, rather than dimming, limits long eye contact.
export function sampleLampGlow(viewCosine, reaction = 0) {
  const visibility = THREE.MathUtils.smoothstep(viewCosine, -.12, .28);
  const front = Math.max(0, viewCosine);
  return {
    halo: .18 * visibility * (.66 + .34 * front ** 2) * (1 + reaction * .15),
    core: .24 * visibility * (.14 + .86 * front ** 6) * (1 + reaction * .12),
  };
}

// Only this small volume is sampled; the rest of the studio stays clear.
// There is no screen-sized depth buffer or continuously animated noise.
function createAirBeam() {
  const geometry = new THREE.CylinderGeometry(1, 1, 1, 40, 1, false);
  geometry.rotateX(Math.PI / 2);
  geometry.translate(0, 0, .5);
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, .9), 1.5);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uLength: {value: 1.8},
      uRadius: {value: .215},
      uSpread: {value: .38},
      uDensity: {value: .40},
      uBloom: {value: .095},
      uEye: {value: new THREE.Vector3()},
      uFloorRow: {value: new THREE.Vector4(0, 1, 0, 1)},
      uColor: {value: new THREE.Color(0xffe2bb)},
    },
    vertexShader: `
      uniform float uLength, uRadius, uSpread;
      varying vec3 vBeamPoint;
      void main() {
        float z = position.z * uLength;
        vBeamPoint = vec3(position.xy * (uRadius + z * uSpread), z);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(vBeamPoint, 1.0);
      }`,
    fragmentShader: `
      uniform float uLength, uRadius, uSpread, uDensity, uBloom;
      uniform vec3 uEye, uColor;
      uniform vec4 uFloorRow;
      varying vec3 vBeamPoint;
      void main() {
        if (uDensity <= 0.0) discard;
        vec3 ray = normalize(vBeamPoint - uEye);
        float enter = 0.0;
        float leave = length(vBeamPoint - uEye);
        // Clip the eye ray to the capped axial interval.
        if (abs(ray.z) > .0001) {
          float a = -uEye.z / ray.z;
          float b = (uLength - uEye.z) / ray.z;
          enter = max(enter, min(a, b));
          leave = min(leave, max(a, b));
        } else if (uEye.z < 0.0 || uEye.z > uLength) discard;
        // A tight enclosing cylinder avoids sampling the empty camera distance.
        float radius = uRadius + uLength * uSpread;
        float a = dot(ray.xy, ray.xy);
        float b = dot(uEye.xy, ray.xy);
        float c = dot(uEye.xy, uEye.xy) - radius * radius;
        if (a > .00001) {
          float d = b * b - a * c;
          if (d <= 0.0) discard;
          enter = max(enter, (-b - sqrt(d)) / a);
          leave = min(leave, (-b + sqrt(d)) / a);
        }
        if (leave <= enter) discard;
        float stepSize = (leave - enter) / 16.0;
        float opticalDepth = 0.0;
        for (int i = 0; i < 16; i++) {
          vec3 p = uEye + ray * (enter + (float(i) + .5) * stepSize);
          float width = uRadius + max(0.0, p.z) * uSpread;
          float radial = length(p.xy) / width;
          float edge = 1.0 - smoothstep(.65, 1.0, radial);
          float axial = smoothstep(0.0, .045, p.z)
            * (1.0 - smoothstep(uLength * .40, uLength, p.z));
          float floorFade = smoothstep(.015, .07, dot(vec4(p, 1.0), uFloorRow));
          float attenuation = exp(-p.z / (uLength * .85));
          opticalDepth += exp(-2.4 * radial * radial) * edge * axial * floorFade * attenuation * stepSize;
        }
        // Keep the thin side beam legible without creating a frontal glare disk.
        float sideView = .30 + .70 * (1.0 - pow(abs(ray.z), 4.0));
        float alpha = 1.0 - exp(-opticalDepth * uDensity * sideView);
        // In the projection bay the floor is near paper white. Model
        // the warm mist's transmission as well as the added light.
        float projection=smoothstep(.095,.26,uBloom);
        vec3 lightColor=mix(uColor,vec3(1.38,1.15,.84),projection);
        float coverage=mix(min(alpha,uBloom),uBloom*(1.-exp(-opticalDepth*2.45)),projection);
        gl_FragColor = vec4(lightColor,coverage);
        #include <colorspace_fragment>
      }`,
    transparent: true, blending: THREE.AdditiveBlending,
    side: THREE.BackSide, depthTest: true, depthWrite: false, toneMapped: false,
  });
  const beam = new THREE.Mesh(geometry, material);
  beam.name = 'lamp-air-beam';
  beam.position.z = .235;
  beam.castShadow = false;
  beam.receiveShadow = false;
  // The optical volume must not become an oversized lamp click target.
  beam.raycast = () => {};
  const inverseWorld = new THREE.Matrix4();
  beam.onBeforeRender = (_renderer, _scene, camera) => {
    material.uniforms.uEye.value.setFromMatrixPosition(camera.matrixWorld)
      .applyMatrix4(inverseWorld.copy(beam.matrixWorld).invert());
    const e = beam.matrixWorld.elements;
    material.uniforms.uFloorRow.value.set(e[1], e[5], e[9], e[13]);
    // Floor reflections contain reflected objects, not a second fog volume.
    material.uniforms.uDensity.value = beam.matrixWorld.determinant() < 0 ? 0 : .40;
  };
  return beam;
}

export function planLampStep(distance) {
  const urgency = smooth((Math.abs(distance) - 0.5) / 2.8);
  return {
    stride: Math.min(Math.abs(distance), THREE.MathUtils.lerp(0.52, 1.14, urgency)),
    timeScale: THREE.MathUtils.lerp(1.0, 0.76, urgency),
    turnSeconds: THREE.MathUtils.lerp(0.27, 0.18, urgency),
  };
}

function poseBetween(time, keys) {
  for (let i = 1; i < keys.length; i++) {
    if (time <= keys[i][0]) {
      const previous = keys[i - 1];
      const next = keys[i];
      return THREE.MathUtils.lerp(previous[1], next[1], smooth((time - previous[0]) / (next[0] - previous[0])));
    }
  }
  return keys.at(-1)[1];
}

// Landing compression feeds directly into the next push on a travelling run.
// Only the first hop anticipates fully and only the last hop settles upright.
export function sampleLampHop(seconds, distance, {continued = false, continuing = false} = {}) {
  const crouchSeconds = continued ? 0.065 : 0.17;
  const pushSeconds = 0.075;
  const landingSeconds = continuing ? 0.105 : 0.23;
  const brakeSeconds = 0.065;
  const flightSeconds = 0.29 + 0.055 * Math.min(1, Math.abs(distance) / 1.14);
  const takeoff = crouchSeconds + pushSeconds;
  const touchdown = takeoff + flightSeconds;
  const duration = touchdown + landingSeconds;
  const horizontalSpeed = distance / (flightSeconds + pushSeconds / 2 + brakeSeconds / 2);
  const sign = Math.sign(distance);
  const restCompression = continuing ? 0.24 : 0;
  let x = 0, y = 0, roll = 0, phase = 'crouch';
  if (seconds >= duration) return {x: distance, y: 0, compression: restCompression, lean: 0, roll: 0, phase: 'rest', duration};
  if (seconds < crouchSeconds) {
    roll = -sign * 0.025 * smooth(seconds / crouchSeconds);
  } else if (seconds < takeoff) {
    phase = 'push';
    const age = seconds - crouchSeconds;
    x = horizontalSpeed * age * age / (2 * pushSeconds);
    roll = sign * THREE.MathUtils.lerp(-0.025, 0.09, smooth(age / pushSeconds));
  } else if (seconds < touchdown) {
    phase = 'flight';
    const age = seconds - takeoff;
    x = horizontalSpeed * (pushSeconds / 2 + age);
    y = 0.5 * 12 * age * (flightSeconds - age);
    roll = sign * THREE.MathUtils.lerp(0.09, -0.06, smooth(age / flightSeconds));
  } else {
    phase = 'landing';
    const age = seconds - touchdown;
    const braking = Math.min(brakeSeconds, age);
    x = horizontalSpeed * (pushSeconds / 2 + flightSeconds + braking - braking * braking / (2 * brakeSeconds));
    roll = -sign * 0.06 * (1 - smooth(age / landingSeconds));
  }
  const compressionKeys = [
    [0, continued ? 0.24 : 0], [crouchSeconds, continued ? 0.34 : 0.43],
    [takeoff, -0.065], [takeoff + flightSeconds * 0.4, 0.17],
    [touchdown, -0.02], [touchdown + 0.065, 0.34],
  ];
  if (!continuing) compressionKeys.push([touchdown + 0.15, -0.025]);
  compressionKeys.push([duration, restCompression]);
  const compression = poseBetween(seconds, compressionKeys);
  const lean = poseBetween(seconds, [
    [0, 0], [crouchSeconds, -0.11 * sign], [takeoff, 0.12 * sign],
    [touchdown, 0.08 * sign], [touchdown + 0.065, 0.11 * sign], [duration, 0],
  ]);
  return {x, y, compression, lean, roll, phase, duration};
}

// The room darkens first. Fold slightly, look towards the high window,
// hold the gaze, then light the shade and settle back onto the subject.
export function windowGlance(seconds) {
  const ease=(a,b)=>THREE.MathUtils.smoothstep(seconds,a,b);
  const dip=ease(.14,.34)*(1-ease(.34,.57));
  const lift=ease(.34,.86)*(1-ease(1.31,2.08));
  const nod=ease(1.25,1.58)*(1-ease(1.58,1.97));
  const light=ease(1.05,1.29);
  return {
    lift, tuck:.14*dip-.075*lift+.06*nod,
    pitch:.26*dip+.12*nod,
    power:1-ease(0,.32)+light+.38*light*(1-ease(1.32,2.05)),
    flare:light*(1-ease(1.32,2.05))
  };
}

export function createLampGuide({ research, sunlit, metal, reducedMotion, study = 'curious',diagnostics=true,dusk=false }) {
  const paperCenters=research.userData.paperCenters||PAPER_CENTERS;
  const initialDockX=research.userData.lampStartX??paperCenters[0]-1.00;
  let forcedPaper=null;
  const stage = new THREE.Group();
  stage.name = 'research-lamp-guide';
  stage.position.y = research.userData.lampFloorY??-research.position.y;
  research.add(stage);

  const body = new THREE.Group();
  body.name = 'jumping-lamp';
  body.scale.setScalar(0.68);
  stage.add(body);
  const silver = sunlit(metal.clone());
  // A brushed finish keeps the slender links legible over the bright floor.
  const brushed = sunlit(metal.clone());
  brushed.color.multiplyScalar(.79);
  brushed.envMapIntensity = .91;
  brushed.roughness = .49;
  const interior = sunlit(new THREE.MeshStandardMaterial({
    color: 0xeee3d2, roughness: 0.68, metalness: 0.18, side: THREE.BackSide,
    emissive: 0xffdfa6, emissiveIntensity: 0.2,
  }));
  const emitter = new THREE.MeshBasicMaterial({ color: 0xffedcc, toneMapped: false });
  const up = new THREE.Vector3(0, 1, 0);
  const forward = new THREE.Vector3(0, 0, 1);

  function mesh(parent, geometry, material, position = [0, 0, 0]) {
    const object = new THREE.Mesh(geometry, material);
    object.position.set(...position);
    object.castShadow = true;
    object.receiveShadow = true;
    parent.add(object);
    return object;
  }
  const footProfile = [[0,0],[.276,0],[.284,.004],[.285,.012],[.282,.021],
    [.25,.061],[.241,.068],[.23,.071],[.06,.071],[.049,.073],[.041,.081],[.036,.096],[0,.096]];
  const base = mesh(body, new THREE.LatheGeometry(footProfile.map(([r,y])=>new THREE.Vector2(r,y)),80), silver);
  base.name = 'lamp-base';
  const lower = mesh(body, new THREE.CylinderGeometry(.025, .029, 1, 32), brushed);
  lower.name = 'lamp-lower-link';
  lower.userData.socketPlane = -.028;
  const upper = mesh(body, new THREE.CylinderGeometry(.020, .023, 1, 32), brushed);
  upper.name = 'lamp-upper-link';
  upper.userData.socketPlane = .028;
  const pedestal = mesh(body, new THREE.CylinderGeometry(.029, .036, .082, 32), silver, [0, .134, 0]);
  pedestal.name = 'lamp-base-pedestal';
  const joints = ['shoulder', 'elbow'].map(name => {
    const joint = new THREE.Group();
    joint.name = `lamp-${name}-joint`;
    body.add(joint);
    const hub = mesh(joint, new THREE.CylinderGeometry(.050, .050, .118, 48), brushed);
    hub.name = `lamp-${name}-hub`;
    hub.rotation.x = Math.PI / 2;
    for(const sign of [-1,1]) {
      const cap = mesh(joint, new THREE.CylinderGeometry(.047, .047, .008, 48), silver, [0,0,sign*.063]);
      cap.name = `lamp-${name}-cover-${sign}`;
      cap.rotation.x = Math.PI / 2;
    }
    return joint;
  });
  const wristSocket = mesh(body, new THREE.SphereGeometry(.033, 24, 16), silver);
  wristSocket.name = 'lamp-wrist-socket';
  // Visual references: Pixar's Luxo Jr. stills and Sam Bulthuis' articulated
  // replica drawing (visual reconstruction, not Pixar's production rig):
  // https://www.pixar.com/luxo-jr
  // https://www.sambulthuis.com/luxo-jr-lamp-model
  // The compact hinge sits UNDER the rear throat, rather
  // than carrying the shade inside a tall external fork.
  const swivel = mesh(body, new THREE.CylinderGeometry(.029, .032, .067, 32), brushed);
  swivel.name = 'lamp-neck-collar';
  const turret = new THREE.Group();
  turret.name = 'lamp-neck-swivel';
  body.add(turret);
  mesh(turret, new THREE.CylinderGeometry(0.030, 0.034, 0.028, 32), silver, [0, 0.007, 0]);
  // Short stationary cheeks straddle one shade-mounted lug. Their common
  // transverse pin is the pitch axis; the collar below supplies yaw.
  const cheekShape = new THREE.Shape();
  cheekShape.moveTo(.021, .028);
  cheekShape.lineTo(.021, .085);
  cheekShape.absarc(0, .085, .021, 0, Math.PI, false);
  cheekShape.lineTo(-.021, .028);
  cheekShape.absarc(0, .028, .021, Math.PI, 2 * Math.PI, false);
  const cheekGeometry = new THREE.ExtrudeGeometry(cheekShape, {
    depth: .012, bevelEnabled: true, bevelThickness: .0015,
    bevelSize: .0015, bevelSegments: 2, curveSegments: 12,
  });
  cheekGeometry.rotateY(Math.PI / 2);
  cheekGeometry.translate(-.006, 0, 0);
  for (const side of [-1, 1]) {
    const cheek = mesh(turret, cheekGeometry, silver, [side * .030, 0, 0]);
    cheek.name = 'lamp-hinge-cheek';
    const cap = mesh(turret, new THREE.CylinderGeometry(.021, .021, .012, 24), silver, [side * .043, .085, 0]);
    cap.name = `lamp-neck-cap-${side}`;
    cap.rotation.z = Math.PI / 2;
  }
  const head = new THREE.Group();
  head.name = 'silver-conical-lamp-head';
  head.position.y = 0.085;
  turret.add(head);
  const pin = mesh(head, new THREE.CylinderGeometry(0.012, 0.012, 0.098, 24), silver);
  pin.name = 'lamp-head-pitch-pin';
  pin.rotation.z = Math.PI / 2;
  const lug = mesh(head, new THREE.BoxGeometry(0.034, 0.09, 0.09), silver, [0, 0.045, 0.052]);
  lug.name = 'shade-underside-mount';
  const shell = new THREE.Group();
  shell.name = 'lamp-bell-shade';
  shell.position.set(0, 0.15, 0.18);
  head.add(shell);
  // A narrow cylindrical socket flows into the flared bell seen in the stills.
  // Lathe Y becomes local +Z: rear socket at -.21, rolled mouth at +.22.
  const shadeProfile = new THREE.SplineCurve([
    new THREE.Vector2(0.070, -0.210),
    new THREE.Vector2(0.078, -0.175),
    new THREE.Vector2(0.079, -0.120),
    new THREE.Vector2(0.088, -0.075),
    new THREE.Vector2(0.116, -0.020),
    new THREE.Vector2(0.160, 0.045),
    new THREE.Vector2(0.204, 0.115),
    new THREE.Vector2(0.233, 0.180),
    new THREE.Vector2(0.238, 0.220),
  ]).getPoints(48);
  const shadeGeometry = new THREE.LatheGeometry(shadeProfile, 64);
  shadeGeometry.rotateX(Math.PI / 2);
  mesh(shell, shadeGeometry, silver);
  // Close the throat with a real two-ended backplate. An outward-facing
  // single-sided disk left an annulus open from inside the lit shade.
  const shadeBack = mesh(shell, new THREE.CylinderGeometry(.070, .070, .014, 40), silver, [0,0,-.205]);
  shadeBack.name = 'lamp-shade-rear-closure';
  shadeBack.rotation.x = Math.PI / 2;
  const bulbStem = mesh(shell, new THREE.CylinderGeometry(.023, .023, .17, 24), silver, [0,0,-.12]);
  bulbStem.name = 'lamp-bulb-stem';bulbStem.rotation.x = Math.PI / 2;
  const bulbSocket = mesh(shell, new THREE.CylinderGeometry(.043, .043, .10, 32), silver, [0,0,-.035]);
  bulbSocket.name = 'lamp-bulb-socket';bulbSocket.rotation.x = Math.PI / 2;
  const lining = shadeGeometry.clone();
  lining.scale(0.97, 0.97, 0.99);
  mesh(shell, lining, interior);
  mesh(shell, new THREE.TorusGeometry(0.238, 0.006, 10, 64), silver, [0, 0, 0.22]);
  const socketRing = mesh(shell, new THREE.TorusGeometry(0.079, 0.003, 8, 48), silver, [0, 0, -0.15]);
  socketRing.name = 'shade-socket-seam';
  const bulb = mesh(shell, new THREE.SphereGeometry(0.064, 24, 16), emitter, [0, 0, 0.060]);
  bulb.castShadow = false;
  // Two small camera-facing sprites, depth tested against the real shade.
  // No full-screen bloom/composer or extra render targets are needed.
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = glowCanvas.height = 128;
  const glowContext = glowCanvas.getContext('2d');
  const glowGradient = glowContext.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [stop, alpha] of [[0, .75], [.08, .60], [.24, .34], [.5, .10], [.78, .015], [1, 0]]) {
    glowGradient.addColorStop(stop, `rgba(255,255,255,${alpha})`);
  }
  glowContext.fillStyle = glowGradient;
  glowContext.fillRect(0, 0, 128, 128);
  const glowTexture = new THREE.CanvasTexture(glowCanvas);
  const glowMaterial = new THREE.SpriteMaterial({map: glowTexture, color: 0xffd9ad,
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0, toneMapped: false});
  const halo = new THREE.Sprite(glowMaterial);
  halo.name = 'lamp-audience-halo';
  halo.visible = true;
  halo.position.z = .245;
  halo.scale.set(.90, .90, 1);
  shell.add(halo);
  const core = new THREE.Sprite(glowMaterial.clone());
  core.name = 'lamp-mouth-glow';
  core.visible = true;
  core.position.z = .247;
  core.scale.set(.35, .35, 1);
  shell.add(core);
  const airBeam = createAirBeam();
  shell.add(airBeam);
  // The other half of the glow is light scattered by an actual receiving
  // print. Anchor it to a beam/surface hit, never to a fixed screen position.
  const surfaceScatter = new THREE.Sprite(glowMaterial.clone());
  surfaceScatter.name = 'lamp-surface-scatter';
  surfaceScatter.material.color.set(0xffd1a2);
  surfaceScatter.visible = false;
  research.add(surfaceScatter);
  const spillRay = new THREE.Raycaster();
  const light = new THREE.SpotLight(0xffdfb7, 115, 5.5, 0.47, 0.92, 2);
  light.position.set(0, 0, 0.23);
  light.castShadow = true;
  light.shadow.mapSize.set(256, 256);
  light.shadow.radius = 8;
  light.shadow.blurSamples = 6;
  light.shadow.bias = -0.001;
  light.shadow.normalBias = 0.015;
  shell.add(light);
  const lightTarget = new THREE.Object3D();
  research.add(lightTarget);
  light.target = lightTarget;

  // A soft contact shadow widens and weakens as the base leaves the floor.
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = shadowCanvas.height = 128;
  const context = shadowCanvas.getContext('2d');
  const gradient = context.createRadialGradient(64, 64, 4, 64, 64, 64);
  gradient.addColorStop(0, 'rgba(58,68,80,0.28)');
  gradient.addColorStop(0.42, 'rgba(58,68,80,0.13)');
  gradient.addColorStop(1, 'rgba(58,68,80,0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  const shadowMaterial = new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(shadowCanvas), transparent: true,
    color: dusk ? 0x141827 : 0xffffff,
    depthWrite: false, toneMapped: false,
  });
  const shadow = mesh(stage, new THREE.PlaneGeometry(1.25, 0.88), shadowMaterial, [0, 0.008, 1.20]);
  shadow.rotation.x = -Math.PI / 2;
  shadow.castShadow = false;

  const pickableParts = [];
  body.traverse(object => { if (object.isMesh) pickableParts.push(object); });
  let hovered = -1;
  let overLamp = false;
  let readingCompression = 0, readingLean = 0, lookingBackUntil = 0;
  let readingIndex = 0;
  let nextGlance = Infinity;
  const character = createLampCharacter(study);
  let characterPhase = 'hold';
  let characterPose = {yaw:0,pitch:0,lean:0,compression:0,baseYaw:0,glow:0,focusU:0,focusV:0};
  let lastPoseState = [];
  let pendingReaction = false;
  let hoverSince = 0;
  let phase = 'rest';
  let hopStart = 0;
  let hopTimeScale = 1;
  let hopDirection = 1;
  let hopOptions = {continued: false, continuing: false};
  let settleStart = 0;
  let settleCompression = 0;
  let mouseU = 0;
  let mouseV = 0;
  let inResearch = false;
  let bodyYaw = 0;
  let turnStart = 0;
  let turnFrom = 0;
  let turnTo = 0;
  let turnSeconds = 0.25;
  let gazeYaw = 0;
  let gazePitch = .1;
  let dockSide = 'left';
  let startX = initialDockX;
  let endX = startX;
  let desiredX = startX;
  let x = startX;
  let hopHeight = 0;
  let previousTime = null;
  let pointerActive = false;
  const aim = new THREE.Vector3(0, 0, 8);
  const desiredAim = aim.clone();
  const audienceAim = aim.clone();
  const viewerPosition = new THREE.Vector3(0, 0, 8);
  const shoulder = new THREE.Vector3();
  const elbow = new THREE.Vector3();
  const wrist = new THREE.Vector3();
  const direction = new THREE.Vector3();
  const worldHead = new THREE.Vector3();
  const worldAim = new THREE.Vector3();
  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const plane = new THREE.Plane();
  const intersection = new THREE.Vector3();
  const inverse = new THREE.Quaternion();

  const pickBounds = new THREE.Sphere();
  function hitTest(clientX, clientY, camera, enabled = inResearch) {
    if (!enabled || !stage.visible) return false;
    pointer.set(clientX / innerWidth * 2 - 1, 1 - clientY / innerHeight * 2);
    ray.setFromCamera(pointer, camera);
    pickBounds.center.set(0,.84,0).applyMatrix4(body.matrixWorld);
    pickBounds.radius=1.26*body.matrixWorld.getMaxScaleOnAxis();
    if(!ray.ray.intersectsSphere(pickBounds))return false;
    return ray.intersectObjects(pickableParts, false).length > 0;
  }

  function react(now = performance.now()) {
    if (!inResearch) return false;
    // Ignore repeated taps until the current greeting finishes.
    if (pendingReaction || characterPhase === 'greet') return true;
    pendingReaction = true;
    return true;
  }

  function hover(clientX, clientY, camera, enabled) {
    if (enabled && !inResearch) nextGlance = performance.now()/1000 + 3.2;
    inResearch = enabled;
    pointerActive = enabled && clientX >= 0 && clientY >= 0;
    research.updateWorldMatrix(true, false);
    camera.getWorldPosition(viewerPosition);
    research.worldToLocal(viewerPosition);
    let index = -1;
    const physicalTargets=research.userData.paperTargets?.();
    overLamp = pointerActive && hitTest(clientX, clientY, camera, enabled);
    if (pointerActive) {
      pointer.set(clientX / innerWidth * 2 - 1, 1 - clientY / innerHeight * 2);
      mouseU = THREE.MathUtils.clamp(pointer.x, -1, 1);
      mouseV = THREE.MathUtils.clamp(pointer.y, -1, 1);
      ray.setFromCamera(pointer, camera);
      if(physicalTargets){
        const hit=ray.intersectObjects(physicalTargets.map(target=>target.object),false)[0];
        if(hit&&!overLamp){index=physicalTargets.findIndex(target=>target.object===hit.object);desiredAim.copy(research.worldToLocal(hit.point.clone()));}
      }else{
      const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(research.quaternion);
      plane.setFromNormalAndCoplanarPoint(normal, research.localToWorld(new THREE.Vector3(0, 0, 0.05)));
      if (ray.ray.intersectPlane(plane, intersection)) {
        const local = research.worldToLocal(intersection.clone());
        index = paperCenters.findIndex(center => Math.abs(local.x - center) < 1.23 && local.y > -0.64 && local.y < 1.13);
        if (overLamp) index = -1;
        if (index >= 0) {
          desiredAim.set(paperCenters[index] + THREE.MathUtils.clamp(local.x - paperCenters[index], -0.45, 0.45), THREE.MathUtils.clamp(local.y, -0.1, 0.65), 0.045);
        }
      }
      }
    }
    if(enabled&&forcedPaper!==null){index=forcedPaper;if(physicalTargets?.[index])desiredAim.copy(physicalTargets[index].center);else desiredAim.set(paperCenters[index],.25,.045);}
    // Outside a picture the base stays planted. If already airborne, complete
    // just this step and absorb the landing; never freeze or reverse a flight.
    if (index < 0) desiredX = ['crouch', 'push', 'flight', 'landing'].includes(phase) ? endX : x;
    if (index !== hovered) {
      if (index >= 0) {
        const dock = planLampDock(index, x, paperCenters);
        if(research.userData.lampPinned)dock.x=x;
        if(research.userData.lampDockDistance){
          const center=forcedPaper!==null?(research.userData.paperDockCenters?.[index]??paperCenters[index]):paperCenters[index],sign=x>center?1:-1,candidate=center+sign*research.userData.lampDockDistance;
          dock.x=sign>0?Math.min(x,candidate):Math.max(x,candidate);
          dock.side=sign>0?'right':'left';
        }
        desiredX = dock.x;
        dockSide = dock.side;
      }
      hovered = index;
      hoverSince = performance.now() / 1000;
    }
  }

  // Exposed metal stops inside its intended socket; pivot-to-pivot lengths
  // remain fixed. Rods cannot cross the outboard decorative cover faces.
  function setLink(object, a, b, trimStart = .038, trimEnd = .038) {
    direction.copy(b).sub(a);
    const length = direction.length();
    direction.normalize();
    object.position.copy(a).addScaledVector(direction, trimStart + (length-trimStart-trimEnd)/2);
    object.position.z += object.userData.socketPlane || 0;
    object.scale.y = length-trimStart-trimEnd;
    object.quaternion.setFromUnitVectors(up, direction);
  }

  function beginHop(time, continued = false) {
    const remaining = desiredX - x;
    const plan = planLampStep(remaining);
    startX = x;
    hopDirection = Math.sign(remaining);
    endX = x + hopDirection * plan.stride;
    hopTimeScale = plan.timeScale;
    hopOptions = {continued, continuing: Math.abs(remaining) - plan.stride > ARRIVAL_DISTANCE};
    hopStart = time;
    phase = 'crouch';
  }

  let twilight=Number(dusk), noticed=-Infinity;
  const shadowDay=new THREE.Color(0xffffff),shadowNight=new THREE.Color(0x141827);
  function setTwilight(level) {
    twilight=level;
    shadowMaterial.color.lerpColors(shadowDay,shadowNight,level);
  }
  function update(now, trip=null) {
    const time = now / 1000;
    const dt = previousTime === null ? 0 : Math.max(0, Math.min(0.05, time - previousTime));
    previousTime = time;
    const reduced = reducedMotion.matches;
    const reading = trip ? null : research.userData.readingLamp;
    if (trip) {
      stage.visible = true;
      phase = 'rest';
      x = desiredX = trip.x;
      body.scale.setScalar(trip.scale);
      shadow.position.z = trip.z;
    }
    if (reading) {
      stage.visible = !reading.hidden;
      x = desiredX = reading.x;
      body.scale.setScalar(reading.scale);
      shadow.position.z = reading.z;
      if (pendingReaction || overLamp) {
        lookingBackUntil = time + (pendingReaction ? 3.3 : 2.4);
        nextGlance = time + 9;
      }
      if (hovered >= 0) {
        readingIndex = hovered;
        nextGlance = time + 3.2;
        lookingBackUntil = 0;
      } else if (inResearch && !reduced && time >= nextGlance) {
        // Let one curious glance play, then return to the last illustration.
        // A reader returning to a row can interrupt the glance immediately.
        lookingBackUntil = time + 7.8;
        nextGlance = lookingBackUntil + 4.6;
      }
    }
    const ready = hovered >= 0 && time - hoverSince >= DWELL_SECONDS;
    if (ready && phase === 'rest' && Math.abs(desiredX - x) > ARRIVAL_DISTANCE) {
      const wantedBodyYaw = desiredX > x ? 0 : Math.PI;
      const yawDelta = Math.atan2(Math.sin(wantedBodyYaw - bodyYaw), Math.cos(wantedBodyYaw - bodyYaw));
      if (Math.abs(yawDelta) > 0.1 && !reduced) {
        turnStart = time;
        turnFrom = bodyYaw;
        turnTo = bodyYaw + yawDelta;
        turnSeconds = planLampStep(desiredX - x).turnSeconds;
        phase = 'turn';
      } else {
        bodyYaw = wantedBodyYaw;
        beginHop(time);
      }
    }
    if (reduced) {
      if (ready) x = desiredX;
      phase = 'rest';
    }
    let compression = 0, lean = 0, roll = 0;
    hopHeight = 0;
    if (phase === 'turn') {
      const progress = Math.min(1, (time - turnStart) / turnSeconds);
      bodyYaw = THREE.MathUtils.lerp(turnFrom, turnTo, smooth(progress));
      compression = 0.035 * Math.sin(Math.PI * progress);
      if (progress === 1) phase = 'rest';
    } else if (phase === 'settle') {
      const progress = Math.min(1, (time - settleStart) / 0.18);
      compression = settleCompression * (1 - smooth(progress));
      if (progress === 1) phase = 'rest';
    } else if (phase !== 'rest') {
      const hop = sampleLampHop((time - hopStart) / hopTimeScale, endX - startX, hopOptions);
      x = startX + hop.x;
      hopHeight = hop.y;
      compression = hop.compression;
      lean = hop.lean * hopDirection;
      roll = hop.roll * hopDirection;
      phase = hop.phase;
      if (phase === 'rest' && hopOptions.continuing) {
        if (ready && Math.sign(desiredX - x) === hopDirection && Math.abs(desiredX - x) > ARRIVAL_DISTANCE) {
          // Preserve the landing/push overlap without a stand-up pause.
          const nextStart = hopStart + hop.duration * hopTimeScale;
          beginHop(nextStart, true);
        } else {
          settleCompression = compression;
          settleStart = time;
          phase = 'settle';
        }
      }
    }
    // Hold the last print after a pointer leaves its row. A greeting or
    // direct interaction with the lamp briefly turns its attention back.
    const readingTargets = reading && research.userData.paperTargets();
    if (reading && !readingTargets[readingIndex]?.object.visible) {
      readingIndex = readingTargets.findIndex(target => target.object.visible);
    }
    const readingTarget = readingTargets?.[readingIndex];
    const audienceMode = hovered < 0 && (!readingTarget || time < lookingBackUntil);
    if (readingTarget && !audienceMode) {
      desiredAim.copy(readingTarget.center);
      desiredAim.x -= .12;
    }
    if (reading) {
      // Slide the wrist through the two-link workspace. The lower rows
      // invite the lamp to bend its elbow and lean into the illustration.
      const level = audienceMode ? .5 : THREE.MathUtils.smoothstep(-desiredAim.y,-.75,1.10);
      const ease = reduced ? 1 : 1-Math.exp(-dt*8);
      readingCompression += ((audienceMode ? 0 : -.19 + level*.44) - readingCompression)*ease;
      readingLean += ((audienceMode ? 0 : -.08 + level*.046) - readingLean)*ease;
      compression += readingCompression;
      lean += readingLean;
    }
    if (pendingReaction && phase === 'rest') {
      character.greet();
      pendingReaction = false;
    }
    characterPose = character.update(time, {
      enabled: inResearch && audienceMode && phase === 'rest',
      pointerActive, u:mouseU, v:mouseV, reduced,
    });
    characterPhase = characterPose.phase;
    const reacting = characterPhase === 'greet';
    const articulatedYaw = trip?.yaw ?? bodyYaw + characterPose.baseYaw;
    // Brief eye contact is welcome; the character director decides when to
    // glance aside again. Do not impose a camera-exclusion cone on the rig.
    audienceAim.copy(viewerPosition);
    audienceAim.x+=characterPose.focusU*.90;
    audienceAim.y+=characterPose.focusV*.55;
    if (audienceMode) desiredAim.copy(audienceAim);
    compression += characterPose.compression;
    lean += characterPose.lean;
    // Gaze follows a chosen point of interest, independently of the base.
    if(trip){
      ({lean,compression,hopHeight,roll}=trip);
      aim.copy(trip.aim);
    }else aim.lerp(desiredAim, reduced ? 1 : 1 - Math.exp(-dt * 7));
    const elapsed=(now-noticed)/1000;
    const glance=!reduced && elapsed>=0 && elapsed<2.08 ? windowGlance(elapsed) : null;
    // A projector must keep the photograph registered. On the reading
    // desk the lamp has less room to stretch than in the portrait bay.
    const response=trip?.projecting ? .085 : reading ? .72 : 1;
    if(glance) {
      compression=THREE.MathUtils.clamp(compression+glance.tuck*response,-.21,.55);
      lean-=.09*glance.lift*response;
    }
    // Lift by the tilted base's contact radius, so toe-off cannot enter the floor.
    body.position.set(x, hopHeight + Math.abs(Math.sin(roll)) * (trip ? .29*trip.scale : .20), trip?.z ?? reading?.z ?? 1.20);
    body.rotation.set(0, articulatedYaw, -roll);
    shoulder.set(0, 0.205, 0);
    wrist.set(0.12 + lean, 1.15 - compression, 0);
    const reach = wrist.clone().sub(shoulder);
    const distance = reach.length();
    const along = (0.59 ** 2 - 0.65 ** 2 + distance ** 2) / (2 * distance);
    const across = Math.sqrt(Math.max(0, 0.59 ** 2 - along ** 2));
    reach.normalize();
    elbow.copy(shoulder).addScaledVector(reach, along);
    elbow.add(new THREE.Vector3(-reach.y, reach.x, 0).multiplyScalar(across));
    setLink(lower, shoulder, elbow);
    setLink(upper, elbow, wrist, .040, .018);
    joints[0].position.copy(shoulder);
    joints[1].position.copy(elbow);
    wristSocket.position.copy(wrist).z += upper.userData.socketPlane;
    swivel.position.copy(wrist).add(new THREE.Vector3(0,.020,upper.userData.socketPlane));
    turret.position.copy(wrist).add(new THREE.Vector3(0, 0.055, upper.userData.socketPlane));
    stage.updateWorldMatrix(true, true);
    shell.getWorldPosition(worldHead);
    worldAim.copy(aim);
    research.localToWorld(worldAim);
    direction.copy(worldAim).sub(worldHead).normalize();
    body.getWorldQuaternion(inverse).invert();
    direction.applyQuaternion(inverse);
    // Dampen yaw in research/world space, independently of the turning base.
    // Otherwise a 180-degree body turn drags the face through the back hemisphere.
    const localYaw = Math.atan2(direction.x, direction.z);
    const wantedYaw = localYaw + articulatedYaw + characterPose.yaw;
    let pitch=-Math.atan2(direction.y, Math.hypot(direction.x, direction.z))+characterPose.pitch;
    if(glance) {
      // Even when already watching a high charm, glance down first.
      const down=THREE.MathUtils.smoothstep(elapsed,.04,.31)*(1-THREE.MathUtils.smoothstep(elapsed,.36,.83));
      pitch=THREE.MathUtils.lerp(pitch,.04,down*response);
      pitch=THREE.MathUtils.lerp(pitch,-.8,glance.lift*response)+glance.pitch*response;
    }
    const wantedPitch=THREE.MathUtils.clamp(pitch,reading ? -1.21 : -.8,.55);
    const gazeRate = reduced || (trip && !dt) ? 1 : 1 - Math.exp(-dt * (trip?23:13));
    gazeYaw += Math.atan2(Math.sin(wantedYaw - gazeYaw), Math.cos(wantedYaw - gazeYaw)) * gazeRate;
    gazePitch = THREE.MathUtils.lerp(gazePitch, wantedPitch, gazeRate);
    turret.rotation.y = gazeYaw - articulatedYaw;
    // The lug stays on the transverse pin. No decorative roll through the fork.
    head.rotation.set(gazePitch, 0, 0);
    stage.updateWorldMatrix(true, true);
    shell.getWorldQuaternion(inverse);
    direction.copy(forward).applyQuaternion(inverse);
    light.getWorldPosition(worldHead);
    worldAim.copy(viewerPosition);
    research.localToWorld(worldAim);
    // A small warm corona at the real mouth, depth-tested by the silver shade.
    // No screen-wide bloom, extra scene lights or render targets.
    const glow=sampleLampGlow(direction.dot(worldAim.sub(worldHead).normalize()),characterPose.glow);
    const gain=glance ? THREE.MathUtils.lerp(1,glance.power,response) : 1;
    const lampOutput=(trip?.output??1)*gain;
    const haloGain=(trip?.haloGain??1)*gain;
    halo.material.opacity=trip?.projecting ? .48*lampOutput : glow.halo*(1+.55*(trip?.glance||0))*haloGain;
    halo.position.z=trip?.projecting ? .36 : .245;
    core.material.opacity=glow.core*lampOutput;
    interior.emissiveIntensity=(.27+characterPose.glow*.08)*lampOutput;
    emitter.color.set(0xffedcc).multiplyScalar((.95+characterPose.glow*.10)*(.28+.72*lampOutput));
    worldAim.copy(worldHead).addScaledVector(direction, 8);
    const receivers=research.userData.lampReceivers||[];
    spillRay.set(worldHead,direction);
    const surfaceHit=!trip&&receivers.length?spillRay.intersectObjects(receivers,false)[0]:null;
    const beamLength = trip?.beam ?? (reading && !audienceMode ? 3.6 : 1.8);
    let beamReach=beamLength*body.scale.x;
    if(surfaceHit)beamReach=Math.min(beamReach,Math.max(.015,surfaceHit.distance-.025));
    if(direction.y<-.0001)beamReach=Math.min(beamReach,Math.max(.015,(worldHead.y-.04)/-direction.y));
    airBeam.material.uniforms.uLength.value=Math.min(beamLength,beamReach/body.scale.x);
    const flare=(glance?.flare??0)*response;
    const beamGlow=trip?.projecting ? 1-.24*twilight : 1+.18*twilight;
    airBeam.material.uniforms.uBloom.value=(trip?.bloom??.095)*beamGlow*gain+.105*flare;
    airBeam.material.uniforms.uSpread.value=trip?.spread??.38;
    airBeam.material.blending=trip?.projecting ? THREE.NormalBlending : THREE.AdditiveBlending;
    airBeam.geometry.boundingSphere.radius=Math.max(1.5,beamLength*.91);
    surfaceScatter.visible=!!surfaceHit && stage.visible;
    surfaceScatter.material.opacity=surfaceHit ? Math.min(.025,.10/(1+.65*surfaceHit.distance**2)) : 0;
    light.intensity = trip?.power ?? (reading ? (reading.hidden ? 0 : surfaceHit ? 5 : 2) : (surfaceHit ? 18 : 80));
    light.intensity=light.intensity*gain+.67*flare;
    if(surfaceHit){
      surfaceScatter.position.copy(surfaceHit.point);
      research.worldToLocal(surfaceScatter.position);
      surfaceScatter.position.z+=.035;
      surfaceScatter.scale.setScalar(Math.min(1.50,1.0+surfaceHit.distance*.20));
    }
    lightTarget.position.copy(worldAim);
    research.worldToLocal(lightTarget.position);
    shadow.position.x = x;
    shadow.scale.setScalar((1 + hopHeight * 0.55) * body.scale.x / .68);
    shadowMaterial.opacity = 1 - hopHeight * 0.55;
    stage.updateWorldMatrix(true, true);
    lightTarget.updateWorldMatrix(true, false);
    if(diagnostics){
    document.body.dataset.lampLightSide = dockSide;
    document.body.dataset.lampEngaged = String(characterPose.engaged);
    document.body.dataset.lampPaper = String(hovered >= 0 ? hovered : -1);
    document.body.dataset.lampMode = hovered >= 0 ? 'paper' : 'cursor';
    document.body.dataset.lampX = x.toFixed(3);
    document.body.dataset.lampFacing = Math.cos(bodyYaw) > 0 ? 'right' : 'left';
    document.body.dataset.lampPace = hopTimeScale.toFixed(3);
    document.body.dataset.lampHover = String(overLamp);
    document.body.dataset.lampReaction = reacting ? 'greeting' : 'idle';
    document.body.dataset.lampStudy = character.study;
    document.body.dataset.lampCharacter = characterPhase;
    document.body.dataset.lampBeat = characterPose.beat;
    document.body.dataset.lampMotion = phase;
    }
    const uniforms = research.userData.lampUniforms;
    if (uniforms) {
      light.getWorldPosition(uniforms.lampPosition.value);
      uniforms.lampDirection.value.copy(worldAim).sub(uniforms.lampPosition.value).normalize();
      uniforms.lampPower.value = gain*(trip ? 0 : reading ? (reading.hidden ? 0 : 2.15) : (surfaceHit ? .36 : 1.2));
      uniforms.lampNormal.value.set(0, 0, 1).applyQuaternion(research.quaternion);
    }
    const poseState = [x,body.position.y,body.position.z,articulatedYaw,compression,lean,gazeYaw,gazePitch,halo.material.opacity,core.material.opacity,surfaceScatter.material.opacity,surfaceScatter.position.x,surfaceScatter.position.y,airBeam.material.uniforms.uLength.value];
    const changed = poseState.some((value,index) => Math.abs(value-(lastPoseState[index]??Infinity)) > .00004);
    lastPoseState = poseState;
    return changed;

  }

  update(performance.now());
  return { hover, update, stage, setTwilight,
    noticeLight(now,night){noticed=night?now:-Infinity;},
    shadeMatrix:shell.matrixWorld, hitTest, react, focus(index){forcedPaper=Number.isInteger(index)&&index>=0&&index<paperCenters.length?index:null;}, get idleMotion(){return hovered<0&&phase==='rest'&&characterPhase==='idle';}, setStudy: value => character.setStudy(value) };
}
