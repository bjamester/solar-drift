import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import * as THREE from 'three';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, ws: false } });
after(() => server.close());

const physics = await server.ssrLoadModule('/src/simulation/physics.ts');
const scene = await server.ssrLoadModule('/src/scene/createScene.ts');
const { turnCameraTowards } = await server.ssrLoadModule('/src/controls/cameraTurn.ts');
const { advanceVelocityTrack } = await server.ssrLoadModule('/src/controls/velocityTrack.ts');
const { PLANETS, MOON } = await server.ssrLoadModule('/src/simulation/bodies.ts');
const { JUMP_TURN_DURATION_MS, TRACK_DURATION_MS } = await server.ssrLoadModule('/src/simulation/constants.ts');

test('track smoothly matches the latest target velocity over the center turn duration', () => {
  const velocity = new THREE.Vector3(40, 0, 0);
  const target = new THREE.Vector3();
  let progress = advanceVelocityTrack(velocity, target, 0, 0);
  assert.equal(velocity.x, 40);
  assert.equal(TRACK_DURATION_MS, JUMP_TURN_DURATION_MS);
  progress = advanceVelocityTrack(velocity, target, progress, 0.5);
  assert.ok(Math.abs(velocity.x - 20) < 1e-10);
  target.set(1, 2, 3);
  progress = advanceVelocityTrack(velocity, target, progress, 1);
  assert.equal(progress, 1);
  assert.ok(velocity.distanceTo(target) < 1e-10);
});

test('track incorporates velocity changes from the running simulation', () => {
  const velocity = new THREE.Vector3(40, 0, 0);
  const target = new THREE.Vector3();
  let progress = advanceVelocityTrack(velocity, target, 0, 0.5);
  velocity.y += 4;
  progress = advanceVelocityTrack(velocity, target, progress, 0.75);
  assert.ok(velocity.y > 0 && velocity.y < 4);
  advanceVelocityTrack(velocity, target, progress, 1);
  assert.ok(velocity.length() < 1e-10);
});

test('center turn eases from the current orientation toward the latest target direction', () => {
  const camera = new THREE.PerspectiveCamera();
  const start = camera.quaternion.clone();
  const initialDirection = new THREE.Vector3(1, 0, 0);
  assert.equal(turnCameraTowards(camera, start, initialDirection, 0), true);
  assert.ok(camera.quaternion.angleTo(start) < 1e-8);

  turnCameraTowards(camera, start, initialDirection, 0.5);
  assert.ok(Math.abs(camera.quaternion.angleTo(start) - Math.PI / 4) < 1e-8);

  const movedDirection = new THREE.Vector3(0, 1, -1).normalize();
  turnCameraTowards(camera, start, movedDirection, 1);
  const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
  assert.ok(forward.distanceTo(movedDirection) < 1e-8);
  const rotation = camera.quaternion.clone();
  assert.equal(turnCameraTowards(camera, start, new THREE.Vector3(), 1), false);
  assert.ok(camera.quaternion.angleTo(rotation) < 1e-8);
});

test('target velocities match the simulated motion, including the Moon and Sun', () => {
  const input = { thrustDirection: new THREE.Vector3(), boost: false, brake: false };
  for (const time of [0, 10_000_000]) {
    const state = physics.createSimulation();
    state.elapsedSeconds = time;
    physics.advanceSimulation(state, 0.1, input);
    const positions = new Map([...state.bodyPositions].map(([id, position]) => [id, position.clone()]));
    physics.advanceSimulation(state, 0.1, input);

    for (const [id, position] of positions) {
      const actual = physics.getTargetVelocity({ ...state, elapsedSeconds: time }, id);
      const numerical = state.bodyPositions.get(id).clone().sub(position).divideScalar(0.1);
      assert.ok(actual.distanceTo(numerical) < 0.0001, `${id} velocity differs from its motion`);
    }
    assert.equal(physics.getTargetVelocity(state, 'sun').length(), 0);
    assert.equal(physics.getTargetVelocity(state, 'invalid'), null);
  }
});

test('the ship starts 80 000 km from Earth', () => {
  const state = physics.createSimulation();
  const distance = state.shipPosition.distanceTo(state.bodyPositions.get('earth'));
  assert.ok(Math.abs(distance - 80_000) < 1e-6);
});

test('the ship starts on a stable circular orbit around Earth', () => {
  const state = physics.createSimulation();
  state.timeScaleIndex = 4;
  const input = { thrustDirection: new THREE.Vector3(), boost: false, brake: false };
  const distances = [];
  for (let i = 0; i < 4000; i += 1) {
    physics.advanceSimulation(state, 0.05, input);
    distances.push(state.shipPosition.distanceTo(state.bodyPositions.get('earth')));
  }
  assert.ok(Math.min(...distances) > 75_000);
  assert.ok(Math.max(...distances) < 85_000);
});

test('planetary gravity pulls the ship with the real gravitational parameter', () => {
  const state = physics.createSimulation();
  const earth = state.bodyPositions.get('earth');
  const distanceKm = 10_000;
  state.shipPosition.copy(earth).add(new THREE.Vector3(distanceKm, 0, 0));
  state.shipVelocity.copy(physics.getTargetVelocity(state, 'earth'));
  const initialVelocity = state.shipVelocity.clone();

  physics.advanceSimulation(state, 10, { thrustDirection: new THREE.Vector3(), boost: false, brake: false });

  const pull = -state.shipVelocity.clone().sub(initialVelocity).x / 10;
  const expected = PLANETS.find((body) => body.id === 'earth').mu / distanceKm ** 2;
  assert.ok(Math.abs(pull - expected) / expected < 0.02);
});

test('orbit highlighting follows the selected planet or the Moon around Earth', () => {
  const orbitLines = new Map(PLANETS.map((body) => [
    body.id,
    new THREE.LineLoop(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: body.color, opacity: 0.18 })),
  ]));
  const moonOrbit = new THREE.Line(
    new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(361 * 3), 3)),
    new THREE.LineBasicMaterial(),
  );
  const space = { orbitLines, moonOrbit };

  scene.setHighlightedOrbit(space, 'mars');
  assert.equal(orbitLines.get('mars').material.color.getHexString(), '6ae3d1');
  assert.equal(orbitLines.get('mars').material.opacity, 1);
  assert.equal(moonOrbit.visible, false);

  scene.setHighlightedOrbit(space, MOON.id);
  assert.equal(orbitLines.get('mars').material.opacity, 0.18);
  assert.equal(moonOrbit.visible, true);
  const earth = new THREE.Vector3(100_000_000, 0, 20_000_000);
  const time = 10_000_000;
  scene.syncMoonOrbit(space, new Map([['earth', earth]]), time);
  assert.ok(moonOrbit.position.distanceTo(earth.clone().divideScalar(1_000_000)) < 1e-10);
  const firstPoint = new THREE.Vector3().fromBufferAttribute(moonOrbit.geometry.getAttribute('position'), 0);
  assert.ok(firstPoint.distanceTo(physics.getMoonOrbitOffset(time).divideScalar(1_000_000)) < 1e-6);

  scene.setHighlightedOrbit(space, null);
  assert.equal(moonOrbit.visible, false);
});
