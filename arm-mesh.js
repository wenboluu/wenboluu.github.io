// Lossless wire format. The mesh generator and browser share the revision,
// part order and sample precision. Runtime mesh caching stays independent.
import {SHAPES, SHELL_REVISION} from './robot-shapes.js?v=3';

export const armAsset = './assets/models/arm-v' + SHELL_REVISION + '.bin';
const names = [...SHAPES.map((_, i) => 'link' + i), 'finger'];
const fields = ['positions', 'normals', 'indices'];
const magic = 0x314d5241; // ARM1, little endian
const headerSize = 2 + names.length * 2;

// Positions and normals share a vertex count. Each scalar uses all 32 bits.
// Delta-code the bit patterns along each axis and separate the byte planes
// so gzip sees repeated high bytes, even when the low bits are noisy.
export function encodeArm(meshes) {
  const parts = names.map(key => meshes[key]);
  const words = parts.reduce((n, m) => n + 2*m.positions.length + m.indices.length, headerSize);
  const bytes = new Uint8Array(words * 4);
  const header = new Uint32Array(bytes.buffer, 0, headerSize);
  header[0] = magic;
  header[1] = SHELL_REVISION;
  let offset = header.byteLength;
  parts.forEach((mesh, i) => {
    header[2 + i*2] = mesh.positions.length;
    header[3 + i*2] = mesh.indices.length;
    for (const key of fields) {
      const a = mesh[key];
      const raw = new Uint32Array(a.buffer, a.byteOffset, a.length);
      const stride = key === 'indices' ? 1 : 3;
      for (let j = 0; j < raw.length; j++) {
        const delta = raw[j] - (j < stride ? 0 : raw[j-stride]);
        for (let plane = 0; plane < 4; plane++) {
          bytes[offset + plane*raw.length + j] = delta >>> (8*plane);
        }
      }
      offset += raw.byteLength;
    }
  });
  return bytes;
}

export function decodeArm(buffer) {
  const header = new Uint32Array(buffer, 0, headerSize);
  if (header[0] !== magic || header[1] !== SHELL_REVISION) throw Error('Unexpected arm revision');
  let offset = header.byteLength;
  const bytes = new Uint8Array(buffer);
  const meshes = {};
  names.forEach((name, i) => {
    const n = header[2 + i*2], count = header[3 + i*2];
    if (!n || !count || n%3 || count%3 || offset + (2*n + count)*4 > bytes.length) {
      throw Error('Invalid arm geometry');
    }
    const mesh = meshes[name] = {};
    for (const key of fields) {
      const index = key === 'indices';
      const stride = index ? 1 : 3;
      const raw = new Uint32Array(index ? count : n);
      const length = raw.length;
      const planes = [0, 1, 2, 3].map(i => new Uint8Array(buffer, offset + i*length, length));
      const [a, b, c, d] = planes;
      for (let j = 0; j < length; j++) {
        const delta = a[j] | b[j]<<8 | c[j]<<16 | d[j]<<24;
        raw[j] = delta + (j < stride ? 0 : raw[j-stride]);
        if (index && raw[j] >= n/3) throw Error('Invalid arm index');
      }
      mesh[key] = index ? raw : new Float32Array(raw.buffer);
      offset += raw.byteLength;
    }
  });
  if (offset !== bytes.length) throw Error('Unexpected arm data');
  return meshes;
}

export async function loadArmAsset(cold) {
  if (typeof DecompressionStream !== 'function') throw Error('Gzip unavailable');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch(new URL(armAsset, import.meta.url), {
      cache: cold ? 'no-store' : 'default', signal: controller.signal
    });
    if (!response.ok) throw Error('Arm asset HTTP ' + response.status);
    const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
    return decodeArm(await new Response(stream).arrayBuffer());
  } finally {
    clearTimeout(timer);
  }
}
