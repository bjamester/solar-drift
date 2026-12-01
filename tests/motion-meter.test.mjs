import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import * as THREE from 'three';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, ws: false } });
after(() => server.close());
const { createMotionMeter } = await server.ssrLoadModule('/src/simulation/motionMeter.ts');

test('linear acceleration uses simulation time normally and real time during a jump', () => {
  const rotation = new THREE.Quaternion();
  const meter = createMotionMeter(new THREE.Vector3(), rotation);
  const normal = meter.sample(new THREE.Vector3(0, 0, -0.18), rotation, 0.1, 10, false);
  assert.ok(Math.abs(normal.acceleration.z + 0.018) < 1e-10);
  const jump = meter.sample(new THREE.Vector3(0, 0, -1.18), rotation, 0.1, 0, true);
  assert.ok(Math.abs(jump.acceleration.z + 10) < 1e-10);
  const paused = meter.sample(new THREE.Vector3(0, 0, -1.18), rotation, 0.1, 0, false);
  assert.equal(paused.acceleration.length(), 0);
});

test('turning is separate from acceleration and respects quaternion sign and long frame gaps', () => {
  const initial = new THREE.Quaternion();
  const meter = createMotionMeter(new THREE.Vector3(), initial);
  const rotated = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.2);
  const turn = meter.sample(new THREE.Vector3(), rotated, 0.1, 0.1, false);
  assert.equal(turn.acceleration.length(), 0);
  assert.ok(Math.abs(turn.angularVelocity.y - 2) < 1e-10);
  const equivalent = new THREE.Quaternion(-rotated.x, -rotated.y, -rotated.z, -rotated.w);
  assert.ok(meter.sample(new THREE.Vector3(), equivalent, 0.1, 0.1, false).angularVelocity.length() < 1e-10);
  const afterGap = meter.sample(new THREE.Vector3(100, 0, 0), initial, 1, 1, false);
  assert.equal(afterGap.acceleration.length(), 0);
  assert.equal(afterGap.angularVelocity.length(), 0);
  assert.equal(meter.sample(new THREE.Vector3(100, 0, 0), initial, 0.1, 0.1, false).acceleration.length(), 0);
});

test('linear acceleration is displayed in the current camera frame', () => {
  const rotation = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
  const meter = createMotionMeter(new THREE.Vector3(), rotation);
  const reading = meter.sample(new THREE.Vector3(-0.1, 0, 0), rotation, 0.1, 0.1, false);
  assert.ok(Math.abs(reading.acceleration.z + 1) < 1e-10);
  assert.ok(Math.abs(reading.acceleration.x) < 1e-10);
});
