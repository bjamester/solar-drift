import * as THREE from 'three';
import type { SatelliteBody } from '../simulation/bodies';
import { KM_PER_UNIT } from '../simulation/constants';
import { getSatelliteOrbitNormal } from '../simulation/physics';

const MODEL_URL = new URL('../assets/models/iss.glb', import.meta.url).href;
const METERS_PER_UNIT = KM_PER_UNIT * 1000;
const MODEL_LOAD_DISTANCE_KM = 5_000;
// Beyond this distance the ~110 m model is smaller than a pixel, so it is not drawn.
const MODEL_VISIBLE_DISTANCE_KM = 400;

type ModelState = 'unloaded' | 'loading' | 'loaded' | 'failed';

export type Station = {
  anchor: THREE.Group;
  parentId: string;
  orbitNormal: THREE.Vector3;
  modelState: ModelState;
};

const radialScratch = new THREE.Vector3();
const forwardScratch = new THREE.Vector3();
const basisScratch = new THREE.Matrix4();

export function createStation(body: SatelliteBody): Station {
  const anchor = new THREE.Group();
  anchor.name = body.name;
  anchor.visible = false;
  return {
    anchor,
    parentId: body.parentId,
    orbitNormal: getSatelliteOrbitNormal(body),
    modelState: 'unloaded',
  };
}

export function requestStationModel(station: Station, anisotropy: number): void {
  if (station.modelState === 'loading' || station.modelState === 'loaded') return;
  station.modelState = 'loading';
  loadStationModel(anisotropy)
    .then((model) => {
      station.anchor.add(model);
      station.modelState = 'loaded';
    })
    .catch((error: unknown) => {
      station.modelState = 'failed';
      console.error(`Nem sikerült betölteni az űrállomás modelljét: ${MODEL_URL}`, error);
    });
}

export function updateStation(
  station: Station,
  parentPosition: THREE.Vector3,
  camera: THREE.Camera,
  anisotropy: number,
): void {
  const distanceKm = camera.position.distanceTo(station.anchor.position) * KM_PER_UNIT;
  if (station.modelState === 'unloaded' && distanceKm <= MODEL_LOAD_DISTANCE_KM) {
    requestStationModel(station, anisotropy);
  }
  station.anchor.visible = station.modelState === 'loaded' && distanceKm <= MODEL_VISIBLE_DISTANCE_KM;
  if (!station.anchor.visible) return;

  // Model axes: +X along the truss (orbit normal), +Y towards zenith, +Z along the velocity.
  const radial = radialScratch.subVectors(station.anchor.position, parentPosition).normalize();
  const forward = forwardScratch.crossVectors(station.orbitNormal, radial);
  basisScratch.makeBasis(station.orbitNormal, radial, forward);
  station.anchor.quaternion.setFromRotationMatrix(basisScratch);
}

async function loadStationModel(anisotropy: number): Promise<THREE.Object3D> {
  const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
    import('three/examples/jsm/loaders/GLTFLoader.js'),
    import('three/examples/jsm/libs/meshopt_decoder.module.js'),
  ]);
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(MODEL_URL);
  const model = gltf.scene;
  model.scale.setScalar(1 / METERS_PER_UNIT);
  model.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const materials: THREE.Material[] = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      if (material instanceof THREE.MeshStandardMaterial && material.map) material.map.anisotropy = anisotropy;
    }
  });
  return model;
}
