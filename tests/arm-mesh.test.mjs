import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {armAsset, loadArmAsset, decodeArm} from '../arm-mesh.js';
import {SHAPES, FINGER, ARM_RESOLUTION} from '../robot-shapes.js?v=3';
import {mesh} from '../sdf.js';

const asset = readFileSync(new URL('../'+armAsset, import.meta.url));

test('offline shells preserve every vertex, normal and triangle bit for bit', async t => {
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(options.cache, 'no-store');
    return new Response(asset);
  });
  const parts = await loadArmAsset(true);
  for (const [i, shape] of [...SHAPES,FINGER].entries()) {
    const finger = shape === FINGER;
    const live = mesh(shape.sdf, ...shape.bounds, finger ? FINGER.h : ARM_RESOLUTION);
    const key = finger ? 'finger' : 'link' + i;
    for (const attr of ['positions','normals','indices']) {
      const baked = parts[key][attr];
      assert.equal(baked.constructor, live[attr].constructor);
      assert.ok(Buffer.from(baked.buffer).equals(Buffer.from(live[attr].buffer)), key+' '+attr);
    }
  }
});

test('reject incomplete or outdated arm geometry', () => {
  const bytes = Uint8Array.from(gunzipSync(asset));
  assert.throws(() => decodeArm(bytes.buffer.slice(0, 200)), /geometry/);
  bytes[4] ^= 1;
  assert.throws(() => decodeArm(bytes.buffer), /revision/);
});
