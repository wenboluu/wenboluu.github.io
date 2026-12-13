// Run node generate-arm.mjs after changing the arm SDF or its resolution.
// Bump SHELL_REVISION for new geometry, just as for the runtime mesh cache.
import {writeFile} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
import {SHAPES, FINGER, ARM_RESOLUTION} from './robot-shapes.js?v=3';
import {mesh} from './sdf.js';
import {armAsset, encodeArm} from './arm-mesh.js';

const parts = {};
for (const [i, shape] of [...SHAPES, FINGER].entries()) {
  const finger = shape === FINGER;
  parts[finger ? 'finger' : 'link' + i] = mesh(shape.sdf, ...shape.bounds, finger ? FINGER.h : ARM_RESOLUTION);
}
const data = encodeArm(parts);
const compressed = gzipSync(data, {level:9});
await writeFile(new URL(armAsset, import.meta.url), compressed);
console.log(armAsset, data.length, 'bytes compressed to', compressed.length);
