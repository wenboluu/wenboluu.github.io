// These are permanent objects in the studio. Navigation only moves the camera.
const PUBLICATIONS = [
  {
    id: 'toma',
    title: 'ToMA: Token Merge with Attention for Diffusion Models',
    authors: 'Wenbo Lu, Shaoyi Zheng, Yuxuan Xia, Shengjie Wang',
    venue: 'ICML 2025',
    url: 'https://proceedings.mlr.press/v267/lu25v.html',
    image: './data/publications/images/toma.jpg',
  },
  {
    id: 'proprio',
    title: 'Do You Need Proprioceptive States in Visuomotor Policies?',
    authors: 'Juntu Zhao, Wenbo Lu, Di Zhang, Yufeng Liu, Yushen Liang, Tianluo Zhang, Yifeng Cao, Junyuan Xie, Yingdong Hu, Shengjie Wang, Junliang Guo, Dequan Wang, Yang Gao',
    venue: 'Preprint 2025',
    url: 'https://arxiv.org/abs/2509.18644',
    image: './data/publications/images/proprio.jpg',
  },
  {
    id: 'hilberta',
    title: 'HilbertA: Hilbert Attention for Image Generation with Diffusion Models',
    authors: 'Shaoyi Zheng, Wenbo Lu, Yuxuan Xia, Haomin Liu, Shengjie Wang',
    venue: 'Preprint 2025',
    url: 'https://arxiv.org/abs/2509.26538',
    image: './data/publications/images/hilberta.jpg',
  },
];

const IMAGE_W = 2.3;
const IMAGE_H = 1.65;
const CENTER_Y = 1.55;
const FRAME_Z = -.935;
const PRINT_Z = -.924;
const PLAQUE_W = 2.15;
const PLAQUE_H = 1.55;

function wrapText(context, text, maxWidth) {
  const lines = [];
  let current = '';
  for (const word of text.split(/\s+/)) {
    const next = current ? `${current} ${word}` : word;
    if (current && context.measureText(next).width > maxWidth) {
      lines.push(current);
      current = word;
    } else current = next;
  }
  if (current) lines.push(current);
  return lines;
}

async function loadPrintFont() {
  // Load the bundled font explicitly as well as awaiting the page font set;
  // the canvas consequently never captures a transient fallback typeface.
  const font = new FontFace('Gallery Inter',
    'url("./assets/fonts/inter-latin-wght.woff2")', {weight: '100 900'});
  document.fonts.add(await font.load());
  await document.fonts.ready;
  return 'Gallery Inter';
}

function metadataTexture(THREE, publication, family, renderer) {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = Math.round(canvas.width * PLAQUE_H / PLAQUE_W);
  const context = canvas.getContext('2d');
  const margin = 118;
  const width = canvas.width - margin * 2;

  // Ink and paper are one opaque printed surface, with no alpha sorting or
  // screen-space replacement. The box beneath supplies physical thickness.
  context.fillStyle = '#f5f4ef';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.textBaseline = 'top';
  context.fillStyle = '#252b30';
  context.font = `520 102px "${family}"`;
  const titleLines = wrapText(context, publication.title, width);
  let y = 124;
  for (const line of titleLines) {
    context.fillText(line, margin, y);
    y += 118;
  }

  y += 61;
  context.fillStyle = '#555e65';
  let authorSize = 62;
  let authorLines;
  do {
    context.font = `400 ${authorSize}px "${family}"`;
    authorLines = wrapText(context, publication.authors, width);
    if (y + authorLines.length * authorSize * 1.38 < canvas.height - 260) break;
    authorSize -= 2;
  } while (authorSize > 48);
  for (const line of authorLines) {
    context.fillText(line, margin, y);
    y += authorSize * 1.38;
  }

  y = Math.max(y + 100, canvas.height - 213);
  context.fillStyle = '#59636a';
  context.font = `500 60px "${family}"`;
  context.fillText(publication.venue, margin, y);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  texture.name = `${publication.id}-printed-metadata`;
  return texture;
}

export async function createGallery({THREE, scene, metal, sunlit, renderer}) {
  const objects = [];
  const clickables = [];
  const stations = [];
  const pendingPrints = [];
  const paper = sunlit(new THREE.MeshStandardMaterial({
    color: 0xf5f4ef, roughness: .94, metalness: 0, envMapIntensity: .8,
  }));
  const mounts = sunlit(new THREE.MeshStandardMaterial({
    color: 0x9b9ea1, metalness: .65, roughness: .62,
  }));

  function box(group, name, w, h, d, x, y, z, material) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.name = name;
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }

  PUBLICATIONS.forEach((publication, index) => {
    const imageX = 4.7 + index * 6;
    const group = new THREE.Group();
    group.name = `publication-${publication.id}`;
    // The group and every physical mounting are installed before asset waits.
    scene.add(group);
    objects.push(group);

    for (const sx of [-1, 1]) {
      box(group, `${publication.id}-wall-mount-${sx}`, .045, .12, .405,
        imageX + sx * .94, CENTER_Y + .51, -1.1825, mounts);
    }
    box(group, `${publication.id}-paper-backing`, IMAGE_W, IMAGE_H, .036,
      imageX, CENTER_Y, -.947, paper);
    const rail = .035;
    box(group, `${publication.id}-frame-top`, IMAGE_W + rail * 2, rail, .07,
      imageX, CENTER_Y + IMAGE_H / 2 + rail / 2, FRAME_Z, metal);
    box(group, `${publication.id}-frame-bottom`, IMAGE_W + rail * 2, rail, .07,
      imageX, CENTER_Y - IMAGE_H / 2 - rail / 2, FRAME_Z, metal);
    for (const sx of [-1, 1]) {
      box(group, `${publication.id}-frame-side-${sx}`, rail, IMAGE_H, .07,
        imageX + sx * (IMAGE_W / 2 + rail / 2), CENTER_Y, FRAME_Z, metal);
    }

    const imageMaterial = sunlit(new THREE.MeshStandardMaterial({
      color: 0xffffff, roughness: .92, metalness: 0, envMapIntensity: .7,
    }));
    const image = new THREE.Mesh(new THREE.PlaneGeometry(IMAGE_W, IMAGE_H), imageMaterial);
    image.name = `${publication.id}-publication-image`;
    image.position.set(imageX, CENTER_Y, PRINT_Z);
    image.receiveShadow = true;
    group.add(image);

    const plaqueX = imageX + 2.35;
    box(group, `${publication.id}-plaque-mount`, .45, .32, .399,
      plaqueX, CENTER_Y, -1.187, mounts);
    box(group, `${publication.id}-metadata-paper`, PLAQUE_W, PLAQUE_H, .025,
      plaqueX, CENTER_Y, -.9755, paper);
    const metadataMaterial = sunlit(new THREE.MeshStandardMaterial({
      color: 0xffffff, roughness: .98, metalness: 0, envMapIntensity: .65,
    }));
    const metadata = new THREE.Mesh(new THREE.PlaneGeometry(PLAQUE_W, PLAQUE_H), metadataMaterial);
    metadata.name = `${publication.id}-metadata-print`;
    metadata.position.set(plaqueX, CENTER_Y, -.962);
    metadata.receiveShadow = true;
    group.add(metadata);

    clickables.push({object: image, url: publication.url, label: publication.title});
    clickables.push({object: metadata, url: publication.url, label: publication.title});
    stations.push({
      id: publication.id,
      label: publication.title,
      center: new THREE.Vector3(imageX + 1.15, CENTER_Y, -.90),
      bounds: {left: imageX - 1.2, right: imageX + 3.5,
        top: 2.435, bottom: .665, z: -.90},
    });
    pendingPrints.push({publication, image, imageMaterial, metadataMaterial});
  });

  const loader = new THREE.TextureLoader();
  const [family, textures] = await Promise.all([
    loadPrintFont(),
    Promise.all(PUBLICATIONS.map(publication => loader.loadAsync(publication.image))),
  ]);
  pendingPrints.forEach(({publication, image, imageMaterial, metadataMaterial}, index) => {
    const texture = textures[index];
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    texture.name = `${publication.id}-original-publication-image`;
    const aspect = texture.image.width / texture.image.height;
    const width = Math.min(IMAGE_W, IMAGE_H * aspect);
    const height = width / aspect;
    image.geometry.dispose();
    image.geometry = new THREE.PlaneGeometry(width, height);
    imageMaterial.map = texture;
    imageMaterial.needsUpdate = true;
    metadataMaterial.map = metadataTexture(THREE, publication, family, renderer);
    metadataMaterial.needsUpdate = true;
    renderer.initTexture?.(texture);
    renderer.initTexture?.(metadataMaterial.map);
  });

  // Await createGallery before compiling the scene: all image and font uploads
  // have settled. ready is also awaitable for callers sharing a startup barrier.
  return {objects, clickables, stations, ready: Promise.resolve()};
}
