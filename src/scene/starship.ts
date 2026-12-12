import * as THREE from 'three';
import { KM_PER_UNIT } from '../simulation/constants';
import { bakeSkinnedMeshes } from './bakeSkinning';
import { createPlume, createPlumeDrive } from './enginePlume';
import type { PlumeDrive, PlumeStyle } from './enginePlume';
import { createEngineGlowTexture } from './textures';

const MODEL_URL = new URL('../assets/models/starship.glb', import.meta.url).href;
const METERS_PER_UNIT = KM_PER_UNIT * 1000;
// Starship upper stage: 50 m long, 9 m in diameter.
const SHIP_LENGTH_M = 50;
const HULL_RADIUS_M = 4.5;
const AFT_Z_M = SHIP_LENGTH_M / 2;
// Thrust magnitude of a normal (non-boost) burn; it maps to full throttle.
const FULL_THROTTLE_THRUST = 0.018;
const SPOOL_UP_RATE = 9;
const SPOOL_DOWN_RATE = 5;
const BOOST_STRETCH = 1.45;
const BOOST_GLOW = 1.3;

type EngineRing = { count: number; radius: number; angleOffset: number; nozzleRadius: number; style: PlumeStyle };

// Engine layout of the model: three sea-level Raptors in the centre and four Raptor Vacuums around them.
const SEA_LEVEL_RAPTORS: EngineRing = {
  count: 3,
  radius: 0.7,
  angleOffset: Math.PI / 2,
  nozzleRadius: 0.55,
  style: {
    length: 22, nozzleRadius: 0.52, exitRadius: 4.5, expansion: 0.55, falloff: 2.4, intensity: 0.75,
    coreColor: '#f4f1ff', midColor: '#8eacff', tailColor: '#a383f0',
  },
};
const VACUUM_RAPTORS: EngineRing = {
  count: 4,
  radius: 2.37,
  angleOffset: Math.PI / 4,
  nozzleRadius: 1.5,
  style: {
    length: 34, nozzleRadius: 1.45, exitRadius: 11, expansion: 0.5, falloff: 2.8, intensity: 0.45,
    coreColor: '#fff2e0', midColor: '#86a6ff', tailColor: '#9c7cf0',
  },
};
const ENGINE_CORE_STYLE: Omit<PlumeStyle, 'nozzleRadius' | 'exitRadius'> = {
  length: 7, expansion: 0.8, falloff: 3.2, intensity: 1.2,
  coreColor: '#ffffff', midColor: '#cfe0ff', tailColor: '#8fb2ff',
};
const RCS_STYLE: PlumeStyle = {
  length: 6, nozzleRadius: 0.12, exitRadius: 1.8, expansion: 0.45, falloff: 3, intensity: 1,
  coreColor: '#ffffff', midColor: '#e3ecff', tailColor: '#a9b9d6',
};

type Jet = {
  /** Thrust direction produced by the jet, in ship-local space. */
  direction: THREE.Vector3;
  torque: THREE.Vector3;
  drive: PlumeDrive;
  object: THREE.Object3D;
  level: number;
  glow: THREE.SpriteMaterial | null;
};

export type Starship = {
  root: THREE.Group;
  jets: Jet[];
  time: THREE.IUniform<number>;
  lastUpdate: number;
};

const chaseOffsetScratch = new THREE.Vector3();
const plumeAxis = new THREE.Vector3(0, 1, 0);

export function createStarship(anisotropy: number): Starship {
  const root = new THREE.Group();
  root.name = 'Starship';
  root.scale.setScalar(1 / METERS_PER_UNIT);
  root.visible = false;

  const time: THREE.IUniform<number> = { value: 0 };
  const starship: Starship = { root, jets: [], time, lastUpdate: 0 };
  addMainEngines(starship);
  addReactionControl(starship);

  loadStarshipModel(anisotropy)
    .then((model) => root.add(model))
    .catch((error: unknown) => {
      console.error(`Nem sikerült betölteni a Starship modelljét: ${MODEL_URL}`, error);
    });
  return starship;
}

/**
 * Places the ship at the simulated position and offsets the external camera in ship-local metres.
 */
export function updateStarshipPose(
  starship: Starship,
  camera: THREE.Camera,
  shipRotation: THREE.Quaternion,
  viewOffset: THREE.Vector3,
  externalProgress: number,
): void {
  starship.root.visible = externalProgress >= 0.5;
  if (externalProgress <= 0) return;
  starship.root.position.copy(camera.position);
  starship.root.quaternion.copy(shipRotation);
  chaseOffsetScratch.copy(viewOffset).multiplyScalar(externalProgress)
    .applyQuaternion(shipRotation).divideScalar(METERS_PER_UNIT);
  camera.position.add(chaseOffsetScratch);
}

/** Spools the engines and RCS jets towards the requested ship-local thrust. */
export function updateStarshipEngines(
  starship: Starship, localThrust: THREE.Vector3, localRotation: THREE.Vector3, boost: boolean, now: number,
  mainOnly = false,
): void {
  const deltaSeconds = THREE.MathUtils.clamp((now - starship.lastUpdate) / 1000, 0, 0.1);
  starship.lastUpdate = now;
  starship.time.value = (now / 1000) % 1000;
  for (const jet of starship.jets) {
    if (mainOnly && jet.direction.z !== -1) {
      jet.level = 0;
      jet.object.visible = false;
      continue;
    }
    const target = THREE.MathUtils.clamp(
      localThrust.dot(jet.direction) / FULL_THROTTLE_THRUST + localRotation.dot(jet.torque), 0, 1,
    );
    const rate = target > jet.level ? SPOOL_UP_RATE : SPOOL_DOWN_RATE;
    jet.level += (target - jet.level) * (1 - Math.exp(-rate * deltaSeconds));
    jet.object.visible = jet.level > 0.01;
    if (!jet.object.visible) continue;
    const flicker = 0.94 + 0.06 * Math.sin(now * 0.041 + jet.direction.x * 3 + jet.direction.y * 5);
    jet.drive.throttle.value = jet.level * flicker * (boost ? BOOST_GLOW : 1);
    jet.drive.stretch.value = (0.55 + 0.45 * jet.level) * (boost ? BOOST_STRETCH : 1);
    if (jet.glow) jet.glow.opacity = Math.min(0.75 * jet.level * flicker * (boost ? BOOST_GLOW : 1), 1);
  }
}

function addMainEngines(starship: Starship): void {
  const drive = createPlumeDrive(starship.time);
  const engines = new THREE.Group();
  const glow = new THREE.SpriteMaterial({
    map: createEngineGlowTexture(),
    color: '#b9cdff',
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  let seed = 0;
  for (const ring of [SEA_LEVEL_RAPTORS, VACUUM_RAPTORS]) {
    for (let index = 0; index < ring.count; index += 1) {
      const angle = ring.angleOffset + index * Math.PI * 2 / ring.count;
      const nozzle = new THREE.Group();
      nozzle.position.set(Math.cos(angle) * ring.radius, Math.sin(angle) * ring.radius, AFT_Z_M);
      nozzle.quaternion.setFromUnitVectors(plumeAxis, new THREE.Vector3(0, 0, 1));
      seed += 1.7;
      nozzle.add(createPlume(ring.style, drive, seed));
      nozzle.add(createPlume({
        ...ENGINE_CORE_STYLE,
        nozzleRadius: ring.nozzleRadius * 0.85,
        exitRadius: ring.nozzleRadius * 1.25,
      }, drive, seed + 0.5));
      const sprite = new THREE.Sprite(glow);
      sprite.scale.setScalar(ring.nozzleRadius * 2.6);
      sprite.position.y = 0.6;
      nozzle.add(sprite);
      engines.add(nozzle);
    }
  }
  engines.visible = false;
  starship.root.add(engines);
  starship.jets.push({ direction: new THREE.Vector3(0, 0, -1), torque: new THREE.Vector3(), drive, object: engines, level: 0, glow });
}

function addReactionControl(starship: Starship): void {
  const noseZ = -AFT_Z_M + 13;
  const tailZ = AFT_Z_M - 6;
  const thrustDirections = [
    new THREE.Vector3(1, 0, 0),
    new THREE.Vector3(-1, 0, 0),
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(0, -1, 0),
  ];
  let seed = 10;
  for (const direction of thrustDirections) {
    for (const z of [noseZ, tailZ]) {
      const drive = createPlumeDrive(starship.time);
      seed += 1.3;
      const jet = createRcsJet(direction, z, drive, seed);
      jet.visible = false;
      starship.root.add(jet);
      const torque = new THREE.Vector3().crossVectors(jet.position, direction).normalize();
      starship.jets.push({ direction, torque, drive, object: jet, level: 0, glow: null });
    }
  }

  for (const side of [-1, 1]) {
    for (const sign of [-1, 1]) {
      const direction = new THREE.Vector3(sign, 0, 0);
      const drive = createPlumeDrive(starship.time);
      const jet = createRcsJet(direction, 0, drive, seed += 1.3);
      jet.position.set(0, side * HULL_RADIUS_M, 0);
      jet.visible = false;
      starship.root.add(jet);
      const torque = new THREE.Vector3().crossVectors(jet.position, direction).normalize();
      starship.jets.push({ direction, torque, drive, object: jet, level: 0, glow: null });
    }
  }

  // Backward thrust: nose jets firing forward on both sides.
  const drive = createPlumeDrive(starship.time);
  const group = new THREE.Group();
  for (const side of [-1, 1]) {
    const jet = new THREE.Group();
    jet.position.set(side * HULL_RADIUS_M * 0.92, 0, noseZ);
    jet.quaternion.setFromUnitVectors(plumeAxis, new THREE.Vector3(side * 0.25, 0, -1).normalize());
    jet.add(createPlume(RCS_STYLE, drive, seed + side));
    group.add(jet);
  }
  group.visible = false;
  starship.root.add(group);
  starship.jets.push({ direction: new THREE.Vector3(0, 0, 1), torque: new THREE.Vector3(), drive, object: group, level: 0, glow: null });
}

function createRcsJet(thrustDirection: THREE.Vector3, z: number, drive: PlumeDrive, seed: number): THREE.Object3D {
  const exhaust = thrustDirection.clone().negate();
  const jet = new THREE.Group();
  jet.position.copy(exhaust).multiplyScalar(HULL_RADIUS_M);
  jet.position.z = z;
  jet.quaternion.setFromUnitVectors(plumeAxis, exhaust);
  jet.add(createPlume(RCS_STYLE, drive, seed));
  return jet;
}

async function loadStarshipModel(anisotropy: number): Promise<THREE.Object3D> {
  const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
    import('three/examples/jsm/loaders/GLTFLoader.js'),
    import('three/examples/jsm/libs/meshopt_decoder.module.js'),
  ]);
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(MODEL_URL);

  // The model lies along +X with the nose at +X; the ship's nose points to -Z.
  const pivot = new THREE.Group();
  pivot.rotation.y = Math.PI / 2;
  pivot.add(gltf.scene);
  pivot.updateMatrixWorld(true);
  bakeSkinnedMeshes(pivot);
  pivot.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const materials: THREE.Material[] = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      if (material instanceof THREE.MeshStandardMaterial && material.map) material.map.anisotropy = anisotropy;
    }
  });

  const bounds = new THREE.Box3().setFromObject(pivot);
  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  const scale = SHIP_LENGTH_M / size.z;
  pivot.scale.setScalar(scale);
  pivot.position.copy(center).multiplyScalar(-scale);
  return pivot;
}
