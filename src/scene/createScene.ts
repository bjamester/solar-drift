import * as THREE from 'three';
import { MOON, PLANETS, SATELLITES, getVisualRadiusKm } from '../simulation/bodies';
import type { CelestialBody } from '../simulation/bodies';
import { AU_KM, KM_PER_UNIT } from '../simulation/constants';
import { getSatelliteOrbitOffset } from '../simulation/physics';
import { createStation, requestStationModel, updateStation } from './station';
import type { Station } from './station';
import { createPlanetTexture, createSunGlowTexture, loadPlanetTexture, loadCloudTexture } from './textures';

type SatelliteOrbit = THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial>;
type BodyMesh = THREE.Mesh<THREE.SphereGeometry, THREE.MeshStandardMaterial>;

export type SpaceScene = {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  sun: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  sunTextureRequested: boolean;
  sunGlow: THREE.Sprite;
  stars: THREE.Points;
  bodyMeshes: Map<string, BodyMesh>;
  bodyObjects: Map<string, THREE.Object3D>;
  station: Station;
  orbitLines: Map<string, THREE.LineLoop<THREE.BufferGeometry, THREE.LineBasicMaterial>>;
  moonOrbit: SatelliteOrbit;
  satelliteOrbits: Map<string, SatelliteOrbit>;
};

const SUN_TEXTURE_LOAD_DISTANCE_KM = 50_000_000;
// The scene is drawn in consecutive depth ranges, from far to near, so that both
// distant planets and objects a few metres away keep enough depth precision.
// Each range spans at most ~1000x, which also keeps the float32 clip planes exact.
const CAMERA_NEAR = 1e-9;
const CAMERA_FAR = 12_000;
const DEPTH_PASS_SPLITS = [1e-3, 1e-6] as const;
// Nearer passes reach slightly beyond the next split to avoid a gap at the seam.
const DEPTH_PASS_OVERLAP = 1.002;
// Dense enough that the flat faces stay within the collision margin when flying low.
const BODY_WIDTH_SEGMENTS = 128;
const BODY_HEIGHT_SEGMENTS = 96;
const moonOffsetScratch = new THREE.Vector3();

export function createSpaceScene(canvas: HTMLCanvasElement): SpaceScene {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#050812');

  const camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, CAMERA_NEAR, CAMERA_FAR);
  camera.rotation.order = 'YXZ';

  scene.add(new THREE.AmbientLight(0x9aafd8, 0.32));
  scene.add(new THREE.PointLight(0xfff0d7, 5_000, 0, 1.15));

  const anisotropy = renderer.capabilities.getMaxAnisotropy();
  const sun = new THREE.Mesh(
    new THREE.SphereGeometry(0.696, 64, 48),
    new THREE.MeshBasicMaterial({
      map: createPlanetTexture('sun', '#ffad43', anisotropy),
      color: '#fff1cf',
    }),
  );
  scene.add(sun);

  const sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: createSunGlowTexture(),
    color: '#ffac50',
    transparent: true,
    opacity: 0.68,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }));
  sunGlow.scale.set(42, 42, 1);
  scene.add(sunGlow);

  const stars = createStarField();
  scene.add(stars);
  scene.add(createAsteroidBelt());

  const bodyMeshes = new Map<string, BodyMesh>();
  const bodyObjects = new Map<string, THREE.Object3D>();
  const orbitLines = new Map<string, THREE.LineLoop<THREE.BufferGeometry, THREE.LineBasicMaterial>>();
  for (const body of PLANETS) {
    const orbitRadius = body.orbitAU * AU_KM / KM_PER_UNIT;
    const orbit = createOrbitLine(orbitRadius, body.color);
    orbitLines.set(body.id, orbit);
    scene.add(orbit);
    const mesh = createBodyMesh(body, anisotropy);
    bodyMeshes.set(body.id, mesh);
    bodyObjects.set(body.id, mesh);
    scene.add(mesh);
  }

  let station: Station | null = null;
  const satelliteOrbits = new Map<string, SatelliteOrbit>();
  for (const satellite of SATELLITES) {
    if (satellite.kind === 'station') {
      station = createStation(satellite);
      bodyObjects.set(satellite.id, station.anchor);
      scene.add(station.anchor);
    } else {
      const mesh = createBodyMesh(satellite, anisotropy);
      bodyMeshes.set(satellite.id, mesh);
      bodyObjects.set(satellite.id, mesh);
      scene.add(mesh);
    }

    const orbit = createSatelliteOrbitLine(satellite.color);
    satelliteOrbits.set(satellite.id, orbit);
    scene.add(orbit);
  }
  if (!station) throw new Error('Nem található űrállomás az égitestek között.');

  const moonOrbit = satelliteOrbits.get(MOON.id)!;
  return {
    scene,
    camera,
    renderer,
    sun,
    sunTextureRequested: false,
    sunGlow,
    stars,
    bodyMeshes,
    bodyObjects,
    station,
    orbitLines,
    moonOrbit,
    satelliteOrbits,
  };
}

export function renderSpaceScene(space: SpaceScene): void {
  const { renderer, scene, camera } = space;
  setCameraDepthRange(camera, DEPTH_PASS_SPLITS[0], CAMERA_FAR);
  renderer.render(scene, camera);

  // A colour background forces a full clear even with autoClear off, which would
  // erase the previous passes, so it is detached for the nearer passes.
  const autoClear = renderer.autoClear;
  const background = scene.background;
  renderer.autoClear = false;
  scene.background = null;
  for (let index = 0; index < DEPTH_PASS_SPLITS.length; index += 1) {
    const near = DEPTH_PASS_SPLITS[index + 1] ?? CAMERA_NEAR;
    renderer.clearDepth();
    setCameraDepthRange(camera, near, DEPTH_PASS_SPLITS[index] * DEPTH_PASS_OVERLAP);
    renderer.render(scene, camera);
  }
  scene.background = background;
  renderer.autoClear = autoClear;

  // Restore the full range for label projection and other camera users.
  setCameraDepthRange(camera, CAMERA_NEAR, CAMERA_FAR);
}

function setCameraDepthRange(camera: THREE.PerspectiveCamera, near: number, far: number): void {
  camera.near = near;
  camera.far = far;
  camera.updateProjectionMatrix();
}

export function preloadStationModel(space: SpaceScene): void {
  requestStationModel(space.station, space.renderer.capabilities.getMaxAnisotropy());
}

export function updateSunTexture(space: SpaceScene): void {
  if (space.sunTextureRequested) return;
  const distanceKm = space.camera.position.distanceTo(space.sun.position) * KM_PER_UNIT;
  if (distanceKm > SUN_TEXTURE_LOAD_DISTANCE_KM) return;

  space.sunTextureRequested = true;
  const material = space.sun.material;
  loadPlanetTexture('sun', space.renderer.capabilities.getMaxAnisotropy(), (texture) => {
    material.map?.dispose();
    material.map = texture;
    material.needsUpdate = true;
  });
}

export function setHighlightedOrbit(space: SpaceScene, targetId: string | null): void {
  for (const body of PLANETS) {
    const material = space.orbitLines.get(body.id)!.material;
    const selected = body.id === targetId;
    material.color.set(selected ? '#6ae3d1' : body.color);
    material.opacity = selected ? 1 : 0.18;
    material.toneMapped = !selected;
    material.needsUpdate = true;
  }
  for (const satellite of SATELLITES) {
    const orbit = space.satelliteOrbits.get(satellite.id)!;
    const selected = satellite.id === targetId;
    orbit.visible = selected;
    orbit.material.color.set(selected ? '#6ae3d1' : satellite.color);
    orbit.material.opacity = selected ? 1 : 0.24;
  }
}

export function syncMoonOrbit(space: SpaceScene, positions: Map<string, THREE.Vector3>, time: number): void {
  for (const satellite of SATELLITES) {
    const orbit = space.satelliteOrbits.get(satellite.id)!;
    if (!orbit.visible) continue;
    const parent = positions.get(satellite.parentId);
    if (!parent) continue;
    orbit.position.copy(parent).divideScalar(KM_PER_UNIT);
    const position = orbit.geometry.getAttribute('position');
    for (let i = 0; i <= 360; i += 1) {
      getSatelliteOrbitOffset(
        satellite,
        time + (i / 360) * satellite.periodDays * 86_400,
        moonOffsetScratch,
      ).divideScalar(KM_PER_UNIT);
      position.setXYZ(i, moonOffsetScratch.x, moonOffsetScratch.y, moonOffsetScratch.z);
    }
    position.needsUpdate = true;
  }
}

export function syncBodyMeshes(space: SpaceScene, positions: Map<string, THREE.Vector3>): void {
  for (const [id, object] of space.bodyObjects) {
    const position = positions.get(id);
    if (position) object.position.copy(position).divideScalar(KM_PER_UNIT);
  }
  const stationParent = space.bodyObjects.get(space.station.parentId);
  if (stationParent) {
    updateStation(space.station, stationParent.position, space.camera, space.renderer.capabilities.getMaxAnisotropy());
  }
}

export function resizeSpaceScene(space: SpaceScene): void {
  space.camera.aspect = window.innerWidth / window.innerHeight;
  space.camera.updateProjectionMatrix();
  space.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  space.renderer.setSize(window.innerWidth, window.innerHeight);
}

function createBodyMesh(body: CelestialBody, anisotropy: number): BodyMesh {
  const radius = getVisualRadiusKm(body) / KM_PER_UNIT;
  const bodyColorOverrides: Record<string, string> = {
    mercury: '#939393',
    venus: '#a89370',
  };
  const material = new THREE.MeshStandardMaterial({
    map: createPlanetTexture(body.texture, body.color, anisotropy),
    color: bodyColorOverrides[body.id] ?? '#ffffff',
    roughness: body.kind === 'gas' ? 0.78 : 0.92,
    metalness: 0.02,
  });
  loadPlanetTexture(body.texture, anisotropy, (texture) => {
    material.map?.dispose();
    material.map = texture;
    material.needsUpdate = true;
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, BODY_WIDTH_SEGMENTS, BODY_HEIGHT_SEGMENTS), material);
  mesh.name = body.name;

  if (body.ring) {
    const inner = radius * (body.id === 'saturn' ? 1.35 : 1.55);
    const outer = radius * (body.id === 'saturn' ? 2.55 : 1.95);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(inner, outer, 96),
      new THREE.MeshBasicMaterial({
        color: body.id === 'saturn' ? '#d5bd91' : '#89aab0',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: body.id === 'saturn' ? 0.72 : 0.24,
        depthWrite: false,
      }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.rotation.z = body.id === 'uranus' ? 0.32 : 0.055;
    mesh.add(ring);
  }

  if (body.atmosphere) {
    mesh.add(new THREE.Mesh(
      new THREE.SphereGeometry(radius * 1.09, 40, 32),
      new THREE.MeshBasicMaterial({
        color: body.id === 'earth' ? '#51a9ff' : '#ddb987',
        transparent: true,
        opacity: body.id === 'earth' ? 0.075 : 0.045,
        side: THREE.BackSide,
        depthWrite: false,
      }),
    ));
  }

  if (body.id === 'earth') {
    // The scene's first point light is the Sun.
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        #if NUM_POINT_LIGHTS > 0
          float sunlight = dot(normal, normalize(pointLights[0].position + vViewPosition));
          float night = 1.0 - smoothstep(-0.2, 0.0, sunlight);
          vec3 cityLights = totalEmissiveRadiance;
          float brightness = dot(cityLights, vec3(0.2126, 0.7152, 0.0722));
          float cityMask = smoothstep(0.003, 0.02, brightness);
          totalEmissiveRadiance = cityLights * cityMask * night;
        #else
          totalEmissiveRadiance = vec3(0.0);
        #endif`,
      );
    };
    material.emissiveIntensity = 0.7;
    loadPlanetTexture('earthNight', anisotropy, (texture) => {
      material.emissiveMap = texture;
      material.emissive.set('#ffffff');
      material.needsUpdate = true;
    });

    const cloudRadius = radius * 1.025;
    const cloudMaterial = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
      visible: false,
    });
    
    loadCloudTexture('earth', anisotropy, (texture) => {
      cloudMaterial.alphaMap = texture;
      cloudMaterial.visible = true;
      cloudMaterial.needsUpdate = true;
    });

    const cloudMesh = new THREE.Mesh(
      new THREE.SphereGeometry(cloudRadius, BODY_WIDTH_SEGMENTS, BODY_HEIGHT_SEGMENTS),
      cloudMaterial,
    );
    mesh.add(cloudMesh);
  }

  return mesh;
}

function createOrbitLine(radius: number, color: string): THREE.LineLoop<THREE.BufferGeometry, THREE.LineBasicMaterial> {
  const points: THREE.Vector3[] = [];
  for (let i = 0; i <= 360; i += 1) {
    const angle = (i / 360) * Math.PI * 2;
    points.push(new THREE.Vector3(Math.cos(angle) * radius, 0, Math.sin(angle) * radius));
  }
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  const material = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.18 });
  return new THREE.LineLoop(geometry, material);
}

function createSatelliteOrbitLine(color: string): SatelliteOrbit {
  const geometry = new THREE.BufferGeometry()
    .setAttribute('position', new THREE.BufferAttribute(new Float32Array(361 * 3), 3));
  const orbit = new THREE.Line(geometry, new THREE.LineBasicMaterial({
    color,
    transparent: true,
    opacity: 0.24,
    toneMapped: false,
  }));
  orbit.visible = false;
  orbit.frustumCulled = false;
  return orbit;
}

function createStarField(): THREE.Points {
  const count = 5600;
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    const radius = 1500 + Math.random() * 6500;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = radius * Math.cos(phi);
    positions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
    const tint = Math.random();
    colors[i * 3] = tint < 0.16 ? 0.58 : 0.76 + Math.random() * 0.24;
    colors[i * 3 + 1] = tint < 0.16 ? 0.72 : 0.82 + Math.random() * 0.18;
    colors[i * 3 + 2] = tint > 0.82 ? 1 : 0.92 + Math.random() * 0.08;
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return new THREE.Points(geometry, new THREE.PointsMaterial({
    size: 2.1,
    sizeAttenuation: false,
    vertexColors: true,
    transparent: true,
    opacity: 0.82,
  }));
}

function createAsteroidBelt(): THREE.Points {
  const count = 2600;
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const radius = (2.05 + Math.random() * 1.25) * AU_KM / KM_PER_UNIT;
    positions[i * 3] = Math.cos(angle) * radius;
    positions[i * 3 + 1] = (Math.random() - 0.5) * 0.85;
    positions[i * 3 + 2] = Math.sin(angle) * radius;
    const shade = 0.38 + Math.random() * 0.38;
    colors[i * 3] = shade;
    colors[i * 3 + 1] = shade * 0.91;
    colors[i * 3 + 2] = shade * 0.79;
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return new THREE.Points(geometry, new THREE.PointsMaterial({
    size: 1.3,
    sizeAttenuation: false,
    vertexColors: true,
    transparent: true,
    opacity: 0.62,
  }));
}
