// Pure movement regression checks, without a browser or WebGL.
// Human gait and rig checks live in tests/people.spec.ts.
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { movementDelta, facingAlong } from '../components/world/motion.ts';

const UP = new Vector3(0, 1, 0);

for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2, .73]) {
  const forward = movementDelta(yaw, 1, 0, 1);
  const backward = movementDelta(yaw, -1, 0, 1);
  const look = new Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
  assert.ok(new Vector3(forward.x, 0, forward.z).dot(look) > .999);
  assert.ok(new Vector3(backward.x, 0, backward.z).dot(look) < -.999);
  const diagonal = movementDelta(yaw, 1, 1, 1);
  assert.ok(Math.abs(Math.hypot(diagonal.x, diagonal.z) - 1) < 1e-9);
}
console.log('PASS: forward/backward match camera heading; diagonal speed is capped.');

// A model whose nose points along `nose` must point along its travel direction once turned.
for (const [nose, offset] of [[[0, 0, 1], 0], [[1, 0, 0], -Math.PI / 2], [[0, 0, -1], Math.PI]]) {
  for (const [x, z] of [[1, .3], [-1, .3], [0, 1], [0, -1], [.6, -.8]]) {
    const faced = new Vector3(...nose).applyAxisAngle(UP, facingAlong(x, z, offset));
    assert.ok(faced.dot(new Vector3(x, 0, z).normalize()) > .999, `nose ${nose} travels backwards along ${x},${z}`);
  }
}
console.log('PASS: moving models face their direction of travel for every model offset.');
