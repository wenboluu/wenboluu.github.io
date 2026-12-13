import test from 'node:test';
import assert from 'node:assert/strict';
import * as physics from '../physics.js';

test('hover spins only the selected charm, with a gradual start', () => {
  assert.equal(typeof physics.HoverSpin, 'function');
  const badge = new physics.HoverSpin(), shark = new physics.HoverSpin();
  badge.step(true, 1 / 120);
  assert.ok(badge.velocity > 0 && badge.velocity < 0.5);
  for (let i = 0; i < 480; i++) {
    badge.step(true, 1 / 120);
    shark.step(false, 1 / 120);
  }
  assert.ok(badge.angle > 0, 'hover winds the chain');
  assert.equal(shark.angle, 0, 'the other charm stays still');
});

test('leaving hover settles smoothly with the front facing outward again', () => {
  assert.equal(typeof physics.HoverSpin, 'function');
  for (const duration of [0.15, 0.8, 2.2, 4.1]) {
    const spin = new physics.HoverSpin();
    for (let i = 0; i < duration * 120; i++) spin.step(true, 1 / 120);
    for (let i = 0; i < 1200; i++) {
      const previous = spin.angle;
      spin.step(false, 1 / 120);
      assert.ok(Math.abs(spin.angle - previous) < 0.06, 'no orientation snap');
    }
    assert.ok(Math.abs(spin.velocity) < 1e-3);
    assert.ok(Math.abs(spin.angle) < 1e-3, 'leaving hover fully unwinds the chain');
    assert.equal(spin.moving, false);
  }
});


test('one hover winds once, unwinds with a small damped rebound, then stays still', () => {
  const spin = new physics.HoverSpin(), tau = 2 * Math.PI;
  let peak = 0, reversed = false, crossed = false, rebound = false, minimum = 0;
  const turningPoints = [];
  for (let i = 0; i < 3600; i++) {
    const velocity = spin.velocity;
    spin.step(true, 1 / 120);
    peak = Math.max(peak, spin.angle);
    minimum = Math.min(minimum, spin.angle);
    assert.ok(spin.angle <= tau + 1e-8, 'chain winds no more than once');
    assert.ok(Math.abs(spin.velocity - velocity) < 0.12, 'no velocity snap');
    if (peak > tau - 0.02 && spin.velocity < -0.1) reversed = true;
    if (reversed && spin.angle < -0.02) crossed = true;
    if (crossed && velocity * spin.velocity < 0) turningPoints.push(Math.abs(spin.angle));
    if (crossed && spin.angle > 0.005) rebound = true;
  }
  assert.ok(reversed);
  assert.ok(crossed && rebound, 'inertia passes the rest pose and gently rebounds');
  assert.ok(minimum > -0.6, 'rebound stays subtle');
  assert.ok(turningPoints.length >= 2);
  assert.ok(turningPoints[1] < turningPoints[0] * 0.5, 'rebound loses energy');
  assert.equal(spin.moving, false, 'continued hover does not loop');
  assert.equal(spin.angle, 0);
  spin.step(false, 1 / 120);
  spin.step(true, 1 / 120);
  assert.ok(spin.velocity > 0, 'leaving and hovering again triggers a new turn');
});
