import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import * as THREE from 'three';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, ws: false } });
after(() => server.close());
const { mergeStaticMeshes } = await server.ssrLoadModule('/src/scene/mergeStaticMeshes.ts');
const { createMotionMeter } = await server.ssrLoadModule('/src/simulation/motionMeter.ts');
const { createSimulation, getTargetTelemetry } = await server.ssrLoadModule('/src/simulation/physics.ts');
const { createFlightControls } = await server.ssrLoadModule('/src/controls/flightControls.ts');

test('flight input reuses its result and preserves diagonal, camera rotation, modifiers and reset', () => {
  const previousWindow = globalThis.window;
  const previousDocument = globalThis.document;
  const documentEvents = new EventTarget();
  globalThis.window = new EventTarget();
  globalThis.document = documentEvents;
  const camera = new THREE.PerspectiveCamera();
  camera.rotation.y = Math.PI / 2;
  const controls = createFlightControls(camera, new EventTarget(), {
    onPointerLockChange() {}, onPointerLockUnavailable() {}, onThrustKeyDown() {},
  });
  const key = (type, code) => {
    const event = new Event(type);
    Object.defineProperty(event, 'code', { value: code });
    documentEvents.dispatchEvent(event);
  };
  try {
    const initial = controls.getInput();
    key('keydown', 'KeyW');
    key('keydown', 'KeyD');
    key('keydown', 'ShiftLeft');
    key('keydown', 'KeyX');
    const input = controls.getInput();
    const expected = new THREE.Vector3(1, 0, -1).normalize().applyQuaternion(camera.quaternion);
    assert.equal(input, initial);
    assert.ok(input.thrustDirection.distanceTo(expected) < 1e-10);
    assert.equal(input.boost, true);
    assert.equal(input.brake, true);
    key('keydown', 'KeyS');
    key('keydown', 'KeyA');
    assert.equal(controls.getInput().thrustDirection.length(), 0);
    globalThis.window.dispatchEvent(new Event('blur'));
    assert.equal(controls.getInput().boost, false);
    assert.equal(controls.getInput().brake, false);
  } finally {
    controls.dispose();
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
});

test('static batching preserves transformed positions, normals, UVs and triangle count per material', () => {
  const parent = new THREE.Group();
  parent.scale.x = 1.4;
  const material = new THREE.MeshStandardMaterial();
  const originals = [];
  const expected = { position: [], normal: [], uv: [] };
  let triangles = 0;
  for (const side of [-1, 1]) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 3), material);
    mesh.position.set(side * 2, 0.3, -1);
    mesh.rotation.set(0.1, side * 0.2, 0.4);
    mesh.scale.set(0.7, 1.2, 0.8);
    mesh.updateMatrix();
    const transformed = mesh.geometry.clone().applyMatrix4(mesh.matrix);
    for (const name of Object.keys(expected)) expected[name].push(...transformed.attributes[name].array);
    triangles += mesh.geometry.index.count / 3;
    transformed.dispose();
    originals.push(mesh.geometry);
    parent.add(mesh);
  }
  let disposed = 0;
  for (const geometry of originals) geometry.addEventListener('dispose', () => disposed++);
  mergeStaticMeshes(parent);
  assert.equal(parent.children.length, 1);
  const merged = parent.children[0];
  assert.equal(merged.material, material);
  assert.equal(merged.geometry.index.count / 3, triangles);
  assert.equal(merged.geometry.groups.length, 0);
  for (const name of Object.keys(expected)) assert.deepEqual([...merged.geometry.attributes[name].array], expected[name]);
  assert.equal(parent.scale.x, 1.4);
  assert.equal(disposed, 2);
});

test('static batching keeps different materials, transparent meshes and animated groups separate', () => {
  const parent = new THREE.Group();
  const materials = [new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial({ transparent: true })];
  for (const material of materials) {
    for (let i = 0; i < 2; i++) parent.add(new THREE.Mesh(new THREE.BoxGeometry(), material));
  }
  const animated = new THREE.Group();
  parent.add(animated);
  mergeStaticMeshes(parent);
  assert.equal(parent.children.length, 4);
  assert.ok(parent.children.includes(animated));
  assert.equal(parent.children.filter((mesh) => mesh.material === materials[1]).length, 2);
});

test('motion meter supports allocation-free output without changing default snapshot behavior', () => {
  const rotation = new THREE.Quaternion();
  const velocity = new THREE.Vector3();
  const meter = createMotionMeter(velocity, rotation);
  const output = { acceleration: new THREE.Vector3(), angularVelocity: new THREE.Vector3() };
  const acceleration = output.acceleration;
  const angularVelocity = output.angularVelocity;
  assert.equal(meter.sample(velocity.set(1, 0, 0), rotation, 0.1, 0.1, false, output), output);
  assert.equal(output.acceleration.x, 10);
  meter.sample(velocity, rotation, 1, 1, false, output);
  assert.equal(output.acceleration, acceleration);
  assert.equal(output.angularVelocity, angularVelocity);
  assert.equal(acceleration.length(), 0);
  const snapshot = meter.sample(velocity.set(2, 0, 0), rotation, 0.1, 0.1, false);
  const next = meter.sample(velocity.set(3, 0, 0), rotation, 0.1, 0.1, false);
  assert.notEqual(snapshot, next);
  assert.notEqual(snapshot.acceleration, next.acceleration);
});

test('target telemetry supports reusable output, independent snapshots and the Sun origin', () => {
  const state = createSimulation();
  const output = { id: '', name: '', distanceKm: 0, direction: new THREE.Vector3() };
  const snapshot = getTargetTelemetry(state, 'earth');
  assert.equal(getTargetTelemetry(state, 'earth', output), output);
  assert.deepEqual(output, snapshot);
  assert.notEqual(output.direction, snapshot.direction);
  getTargetTelemetry(state, 'sun', output);
  assert.ok(output.direction.clone().add(state.shipPosition).length() < 1e-10);
  assert.equal(snapshot.id, 'earth');
  assert.equal(getTargetTelemetry(state, null, output), null);
  assert.equal(getTargetTelemetry(state, 'missing', output), null);
});