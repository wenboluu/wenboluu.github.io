// The introduction is ink on the room's back wall. Its DOM counterpart keeps
// providing the approved responsive layout, but is never used as a moving layer.
// Keep the lowest line clear of the studio cove at taller viewport ratios.
const INK_Z = -1.0;
const RETINA = 2;

function rectSnapshot(rect) {
  return {left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom,
    width: rect.width, height: rect.height};
}

function drawTextNode(context, node, bounds) {
  const style = getComputedStyle(node.parentElement);
  const fontSize = parseFloat(style.fontSize);
  if (!fontSize || style.display === 'none') return;
  context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  context.fillStyle = style.color;
  context.textBaseline = 'alphabetic';
  context.textAlign = 'left';
  context.direction = style.direction;
  context.fontKerning = 'normal';
  if ('letterSpacing' in context) context.letterSpacing = style.letterSpacing === 'normal' ? '0px' : style.letterSpacing;
  if ('wordSpacing' in context) context.wordSpacing = style.wordSpacing === 'normal' ? '0px' : style.wordSpacing;

  // Range boxes preserve the browser's wrapping, proportional spacing, and the
  // positions of inline links. Draw complete runs to preserve normal kerning.
  const range = document.createRange();
  let line = null;
  const flush = () => {
    if (!line) return;
    const metrics = context.measureText(line.text);
    const ascent = Number.isFinite(metrics.fontBoundingBoxAscent)
      ? metrics.fontBoundingBoxAscent : fontSize * .8;
    context.fillText(line.text, line.left - bounds.left, line.top - bounds.top + ascent);
    line = null;
  };
  for (let start = 0; start < node.length;) {
    // Keep supplementary Unicode characters intact when making DOM ranges.
    const character = String.fromCodePoint(node.data.codePointAt(start));
    const end = start + character.length;
    range.setStart(node, start);
    range.setEnd(node, end);
    const rect = range.getBoundingClientRect();
    start = end;
    if (rect.width < .001 || rect.height < .001) continue;
    const text = /\s/.test(character) && style.whiteSpace === 'normal' ? ' ' : character;
    if (!line || Math.abs(rect.top - line.top) > .75) {
      flush();
      line = {text, left: rect.left, top: rect.top};
    } else line.text += text;
  }
  flush();
  range.detach();
}

function drawUnderlines(context, element, bounds) {
  const style = getComputedStyle(element);
  const thickness = parseFloat(style.borderBottomWidth);
  if (!(thickness > 0) || style.borderBottomStyle === 'none') return;
  context.fillStyle = style.borderBottomColor;
  for (const rect of element.getClientRects()) {
    context.fillRect(rect.left - bounds.left, rect.bottom - bounds.top - thickness, rect.width, thickness);
  }
}

export async function createPhysicalIntro({THREE, scene, camera, domIntro, renderer}) {
  if (!domIntro) throw new Error('Physical introduction requires the retained .intro layout.');
  await document.fonts.ready;
  const images = [...domIntro.querySelectorAll('.socials img')];
  await Promise.all(images.map(image => image.decode().catch(() => {})));

  const material = new THREE.MeshBasicMaterial({
    transparent: true, alphaTest: .005, toneMapped: false, depthWrite: false,
    side: THREE.DoubleSide,
  });
  const object = new THREE.Mesh(new THREE.BufferGeometry(), material);
  object.name = 'Permanent introduction wall lettering';
  object.userData.physicalWallInk = true;
  scene.add(object);
  let texture;
  // The wall lettering is only seen during camera travel. Adjust its ink
  // without re-uploading the entire text atlas or using a travelling camera
  // to lay it out again. Source colours come from the current DOM edition.
  const reverse={value:0};
  let sourceDark;
  material.onBeforeCompile=shader=>{
    shader.uniforms.uReverse=reverse;
    shader.fragmentShader='uniform float uReverse;\n'+shader.fragmentShader.replace(
      '#include <colorspace_fragment>',
      '#include <colorspace_fragment>\nif(uReverse>0.5) gl_FragColor.rgb = (1.-gl_FragColor.rgb).bgr;'
    );
  };

  function resize(homeCamera = camera) {
    const bounds = rectSnapshot(domIntro.getBoundingClientRect());
    const viewport = renderer.domElement.getBoundingClientRect();
    if (!(bounds.width > 0 && bounds.height > 0 && viewport.width > 0 && viewport.height > 0)) return;
    const canvas = document.createElement('canvas');
    const maxTexture = renderer.capabilities.maxTextureSize || 8192;
    const scale = Math.min(RETINA, maxTexture / bounds.width, maxTexture / bounds.height);
    canvas.width = Math.max(1, Math.ceil(bounds.width * scale));
    canvas.height = Math.max(1, Math.ceil(bounds.height * scale));
    const context = canvas.getContext('2d');
    sourceDark=document.documentElement.dataset.theme==='dusk';
    reverse.value=0;
    context.setTransform(canvas.width / bounds.width, 0, 0, canvas.height / bounds.height, 0, 0);
    const walker = document.createTreeWalker(domIntro, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) drawTextNode(context, node, bounds);
    for (const image of images) {
      if (!image.complete || !image.naturalWidth) continue;
      const rect = image.getBoundingClientRect();
      context.save();
      const style = getComputedStyle(image);
      context.globalAlpha = parseFloat(style.opacity) || 0;
      context.filter = style.filter;
      context.drawImage(image, rect.left - bounds.left, rect.top - bounds.top, rect.width, rect.height);
      context.restore();
    }

    for (const anchor of domIntro.querySelectorAll('a[href]')) drawUnderlines(context, anchor, bounds);
    const nextTexture = new THREE.CanvasTexture(canvas);
    nextTexture.colorSpace = THREE.SRGBColorSpace;
    nextTexture.anisotropy = Math.min(8,renderer.capabilities.getMaxAnisotropy());
    // Upload before the first camera movement, while the DOM is still in front.
    renderer.initTexture(nextTexture);
    material.map = nextTexture;
    material.needsUpdate = true;
    texture?.dispose();
    texture = nextTexture;

    homeCamera.updateMatrixWorld(true);
    const origin = new THREE.Vector3().setFromMatrixPosition(homeCamera.matrixWorld);
    const onWall = (x, y) => {
      const point = new THREE.Vector3(
        (x - viewport.left) / viewport.width * 2 - 1,
        1 - (y - viewport.top) / viewport.height * 2, .5,
      ).unproject(homeCamera);
      const direction = point.sub(origin);
      return origin.clone().addScaledVector(direction, (INK_Z - origin.z) / direction.z);
    };
    const corners = [
      onWall(bounds.left, bounds.bottom), onWall(bounds.right, bounds.bottom),
      onWall(bounds.right, bounds.top), onWall(bounds.left, bounds.top),
    ];
    // A transient resize/camera pose can make a wall ray parallel to the
    // lettering plane. Retain the last valid quad until the next resize.
    if(!corners.every(point=>point.toArray().every(Number.isFinite)))return;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(corners.flatMap(point => point.toArray()), 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    object.geometry.dispose();
    object.geometry = geometry;
    object.userData.layoutBounds = bounds;
    object.userData.wallBounds = {
      x0: Math.min(...corners.map(point => point.x)), x1: Math.max(...corners.map(point => point.x)),
      y0: Math.min(...corners.map(point => point.y)), y1: Math.max(...corners.map(point => point.y)), z: INK_Z,
    };
    object.userData.textureSize = {width: canvas.width, height: canvas.height, scale};
  }

  resize(camera);
  function refreshInk() {
    reverse.value=Number(sourceDark!==(document.documentElement.dataset.theme==='dusk'));
  }
  return {object, resize, refreshInk};
}
