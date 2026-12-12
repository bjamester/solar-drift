import * as THREE from 'three';

type StarPoints = THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
type GalacticGlow = THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;

/** Stars, Milky Way and nebulae, drawn as an infinitely distant sky that follows the camera. */
export type SkyDome = {
  root: THREE.Group;
  stars: StarPoints;
  glow: GalacticGlow;
};

type StarBuffers = {
  positions: Float32Array;
  colors: Float32Array;
  sizes: Float32Array;
  coreRadii: Float32Array;
  halos: Float32Array;
};

type GalacticPoint = { longitude: number; latitude: number };

/** The sky is rendered in a pass of its own, so it has a layer apart from the rest of the scene. */
export const SKY_LAYER = 1;
// Depth range of the sky pass; it brackets the star shell and the glow sphere with a wide margin,
// so no sky triangle ends up on the clipping plane.
export const SKY_NEAR = 1_000;
export const SKY_FAR = 20_000;

const SKY_ROTATION_SPEED = 0.00015;
// Beyond any planet seen from inside the solar system.
const STAR_SHELL_RADIUS = 10_000;
const STAR_SHELL_DEPTH = 800;
const GLOW_RADIUS = 11_200;
const GLOW_WIDTH_SEGMENTS = 48;
const GLOW_HEIGHT_SEGMENTS = 32;
// Below these strengths a contribution is under one 8-bit output step, so its noise is skipped.
const BAND_CUTOFF = 0.002;
const NEBULA_CUTOFF = 0.0005;

const STAR_COUNT = 5600;
// Apparent magnitude range, from the brightest stars to the naked-eye limit.
const STAR_MAGNITUDE_BRIGHTEST = -1.5;
const STAR_MAGNITUDE_FAINTEST = 6.5;
// Each fainter magnitude holds 10^0.45 ≈ 2.8× more stars, close to the real sky.
const STAR_COUNT_SLOPE = 0.45;
// The brightest few stars are toned down to small-sparkle magnitudes to avoid oversized spikes.
const STAR_TONED_DOWN_COUNT = 2;
const STAR_TONED_DOWN_MAGNITUDE_MIN = 1.8;
const STAR_TONED_DOWN_MAGNITUDE_MAX = 2.6;
// Approximate share of naked-eye stars per spectral class (B, A, F, G, K, M).
const STAR_SPECTRAL_CLASSES = [
  { share: 0.1, color: '#aabfff' },
  { share: 0.22, color: '#cad7ff' },
  { share: 0.19, color: '#f8f7ff' },
  { share: 0.14, color: '#fff4ea' },
  { share: 0.28, color: '#ffd2a1' },
  { share: 0.07, color: '#ffcc6f' },
] as const;

// The galactic plane is tilted ~60° to the ecliptic, and its centre lies close to the ecliptic.
const GALACTIC_NORMAL = new THREE.Vector3(0.62, 0.5, -0.6).normalize();
const GALACTIC_CENTER = new THREE.Vector3(0.7, 0, 0.72).projectOnPlane(GALACTIC_NORMAL).normalize();
const GALACTIC_SIDE = new THREE.Vector3().crossVectors(GALACTIC_NORMAL, GALACTIC_CENTER);

const MILKY_WAY_STAR_COUNT = 35_000;
// Share of stars sampled around the galactic bulge rather than evenly along the band.
const MILKY_WAY_BULGE_SHARE = 0.4;
const MILKY_WAY_BULGE_SPREAD = 0.6;
// Share of stars gathered into star clouds, which gives the band its grainy, clumpy look.
const MILKY_WAY_CLOUD_SHARE = 0.32;
const MILKY_WAY_CLOUD_COUNT = 50;
// Angular half-thickness of the band (radians); the bulge is noticeably thicker.
const BAND_THICKNESS = 0.085;
const BAND_BULGE_THICKNESS = 0.16;
const BAND_BULGE_LENGTH = 0.35;
// Dark dust lane splitting the band towards the centre, like the Great Rift.
const RIFT_REACH = 1.9;
const RIFT_OFFSET = 0.006;
const RIFT_WOBBLE = 0.02;
const RIFT_FREQUENCY = 2.3;
const RIFT_HALF_WIDTH = 0.03;
const RIFT_LENGTH = 1.2;
const RIFT_EDGE = 0.004;
const RIFT_OPACITY = 0.35;
const MILKY_WAY_COLORS = { cool: '#bccbff', neutral: '#fff3e6', warm: '#ffd3a0' } as const;

const NEBULAE = [
  // Pinkish emission nebula inside the band, near the galactic centre (like the Lagoon Nebula).
  { longitude: 0.32, latitude: -0.3, size: 0.065, color: '#f76da2' },
  // Bluish-violet nebula just off the band, on the outer side (like the Orion Nebula).
  { longitude: 3.4, latitude: -0.20, size: 0.035, color: '#7d8cff' },
] as const;

const glsl = (value: number): string => value.toFixed(5);

const STAR_VERTEX_SHADER = /* glsl */ `
  attribute float size;
  attribute float coreRadius;
  attribute float halo;
  uniform float uPixelRatio;
  varying vec3 vColor;
  varying float vSize;
  varying float vCoreRadius;
  varying float vHalo;

  void main() {
    vColor = color;
    vSize = size * uPixelRatio;
    vCoreRadius = coreRadius * uPixelRatio;
    vHalo = halo;
    gl_PointSize = vSize;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const STAR_FRAGMENT_SHADER = /* glsl */ `
  #define STAR_SPIKE_STRENGTH 2.6
  varying vec3 vColor;
  varying float vSize;
  varying float vCoreRadius;
  varying float vHalo;

  void main() {
    vec2 offset = gl_PointCoord * 2.0 - 1.0;
    float edge = dot(offset, offset);
    vec2 offsetPx = abs(offset) * vSize * 0.5;
    float distancePx = length(offsetPx);
    float core = exp(-distancePx * distancePx / (2.0 * vCoreRadius * vCoreRadius));
    float glow = vHalo * exp(-distancePx / (vSize * 0.16)) * max(1.0 - edge, 0.0);
    // Four-point diffraction spikes, tapering towards the sprite edge.
    float spikeWidth = vCoreRadius * 0.45;
    vec2 taper = pow(max(1.0 - abs(offset), 0.0), vec2(1.8));
    float spikes = vHalo * STAR_SPIKE_STRENGTH * (
      exp(-offsetPx.y / spikeWidth) * taper.x + exp(-offsetPx.x / spikeWidth) * taper.y
    );
    gl_FragColor = vec4(vColor * (core + glow + spikes), 1.0);
    #include <colorspace_fragment>
  }
`;
const GLOW_VERTEX_SHADER = /* glsl */ `
  varying vec3 vDirection;

  void main() {
    vDirection = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const GLOW_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uGalacticNormal;
  uniform vec3 uGalacticCenter;
  uniform vec3 uGalacticSide;
  uniform vec3 uNebulaDirections[${NEBULAE.length}];
  uniform vec3 uNebulaColors[${NEBULAE.length}];
  uniform float uNebulaSizes[${NEBULAE.length}];
  uniform vec3 uCoolColor;
  uniform vec3 uWarmColor;
  varying vec3 vDirection;

  float hash31(vec3 point) {
    point = fract(point * 0.1031);
    point += dot(point, point.yzx + 33.33);
    return fract((point.x + point.y) * point.z);
  }

  float noise3(vec3 point) {
    vec3 cell = floor(point);
    vec3 part = fract(point);
    part = part * part * (3.0 - 2.0 * part);
    float lower = mix(
      mix(hash31(cell), hash31(cell + vec3(1.0, 0.0, 0.0)), part.x),
      mix(hash31(cell + vec3(0.0, 1.0, 0.0)), hash31(cell + vec3(1.0, 1.0, 0.0)), part.x),
      part.y
    );
    float upper = mix(
      mix(hash31(cell + vec3(0.0, 0.0, 1.0)), hash31(cell + vec3(1.0, 0.0, 1.0)), part.x),
      mix(hash31(cell + vec3(0.0, 1.0, 1.0)), hash31(cell + vec3(1.0, 1.0, 1.0)), part.x),
      part.y
    );
    return mix(lower, upper, part.z);
  }

  // Octaves finer than the pixel footprint fade to their mean to avoid aliasing.
  // The footprint is passed in because screen-space derivatives are only valid in uniform control flow.
  float filteredNoise(vec3 point, float footprint) {
    float value = 0.0;
    float amplitude = 0.5;
    for (int octave = 0; octave < 3; octave++) {
      float detail = 1.0 - smoothstep(0.3, 1.0, footprint);
      float octaveValue = 0.5;
      if (detail > 0.0) octaveValue = mix(0.5, noise3(point), detail);
      value += octaveValue * amplitude;
      point *= 2.03;
      footprint *= 2.03;
      amplitude *= 0.5;
    }
    return value;
  }

  float bandThickness(float longitude) {
    return ${glsl(BAND_THICKNESS)} + ${glsl(BAND_BULGE_THICKNESS)} * exp(-longitude * longitude / ${glsl(BAND_BULGE_LENGTH)});
  }

  float riftDepth(float longitude, float latitude) {
    if (abs(longitude) > ${glsl(RIFT_REACH)}) return 0.0;
    float center = ${glsl(RIFT_OFFSET)} + ${glsl(RIFT_WOBBLE)} * sin(longitude * ${glsl(RIFT_FREQUENCY)});
    float halfWidth = ${glsl(RIFT_HALF_WIDTH)} * exp(-longitude * longitude / ${glsl(RIFT_LENGTH)}) + ${glsl(RIFT_EDGE)};
    return 1.0 - smoothstep(halfWidth * 0.6, halfWidth, abs(latitude - center));
  }

  void main() {
    vec3 direction = normalize(vDirection);
    vec3 directionDerivative = fwidth(direction);
    float footprint = max(max(directionDerivative.x, directionDerivative.y), directionDerivative.z);
    float latitude = asin(clamp(dot(direction, uGalacticNormal), -1.0, 1.0));
    float longitude = atan(dot(direction, uGalacticSide), dot(direction, uGalacticCenter));
    float thickness = bandThickness(longitude);
    float band = exp(-latitude * latitude / (2.0 * thickness * thickness));

    vec3 milkyWay = vec3(0.0);
    if (band > ${glsl(BAND_CUTOFF)}) {
      float bulge = exp(-longitude * longitude / ${glsl(2 * MILKY_WAY_BULGE_SPREAD * MILKY_WAY_BULGE_SPREAD)});
      float structure = 0.35 + 0.65 * filteredNoise(direction * 18.0, footprint * 18.0);
      float dust = 1.0 - ${glsl(RIFT_OPACITY)} * riftDepth(longitude, latitude);
      dust *= 0.55 + 0.45 * smoothstep(0.3, 0.7, filteredNoise(direction * 28.0 + 17.0, footprint * 28.0));
      // Faint unresolved starlight; the individual stars carry most of the brightness.
      milkyWay = mix(uCoolColor, uWarmColor, bulge) * band * structure * dust * (0.025 + 0.0035 * bulge);
    }

    vec3 nebulae = vec3(0.0);
    for (int index = 0; index < ${NEBULAE.length}; index++) {
      float angularDistanceSquared = max(1.0 - clamp(dot(direction, uNebulaDirections[index]), -1.0, 1.0), 0.0);
      float shape = exp(-angularDistanceSquared / (uNebulaSizes[index] * uNebulaSizes[index]));
      if (shape > ${glsl(NEBULA_CUTOFF)}) {
        float filaments = smoothstep(0.25, 0.85, filteredNoise(direction * 14.0 + float(index) * 31.0, footprint * 14.0));
        nebulae += uNebulaColors[index] * shape * (0.25 + 0.75 * filaments) * 0.12;
      }
    }

    gl_FragColor = vec4(milkyWay + nebulae, 1.0);
    #include <colorspace_fragment>
  }
`;

const directionScratch = new THREE.Vector3();
const colorScratch = new THREE.Color();
const neutralColor = new THREE.Color(MILKY_WAY_COLORS.neutral);
const coolColor = new THREE.Color(MILKY_WAY_COLORS.cool);
const warmColor = new THREE.Color(MILKY_WAY_COLORS.warm);

export function createSkyDome(pixelRatio: number): SkyDome {
  const root = new THREE.Group();
  const glow = createGalacticGlow();
  const stars = createStars();
  stars.material.uniforms.uPixelRatio.value = pixelRatio;
  glow.layers.set(SKY_LAYER);
  stars.layers.set(SKY_LAYER);
  // The glow is drawn under the stars.
  glow.renderOrder = -2;
  stars.renderOrder = -1;
  root.add(glow, stars);
  return { root, stars, glow };
}

export function toggleSkyGlow(sky: SkyDome): void {
  sky.glow.visible = !sky.glow.visible;
}

export function updateSkyDome(sky: SkyDome, cameraPosition: THREE.Vector3, delta: number): void {
  sky.root.position.copy(cameraPosition);
  sky.root.rotation.y += delta * SKY_ROTATION_SPEED;
}

export function setSkyDomePixelRatio(sky: SkyDome, pixelRatio: number): void {
  sky.stars.material.uniforms.uPixelRatio.value = pixelRatio;
}

function createStars(): StarPoints {
  const buffers = createStarBuffers(STAR_COUNT + MILKY_WAY_STAR_COUNT);
  writeFieldStars(buffers);
  writeMilkyWayStars(buffers, STAR_COUNT);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(buffers.positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(buffers.colors, 3));
  geometry.setAttribute('size', new THREE.BufferAttribute(buffers.sizes, 1));
  geometry.setAttribute('coreRadius', new THREE.BufferAttribute(buffers.coreRadii, 1));
  geometry.setAttribute('halo', new THREE.BufferAttribute(buffers.halos, 1));

  const material = new THREE.ShaderMaterial({
    uniforms: { uPixelRatio: { value: 1 } },
    vertexShader: STAR_VERTEX_SHADER,
    fragmentShader: STAR_FRAGMENT_SHADER,
    vertexColors: true,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  return new THREE.Points(geometry, material);
}

function createStarBuffers(count: number): StarBuffers {
  return {
    positions: new Float32Array(count * 3),
    colors: new Float32Array(count * 3),
    sizes: new Float32Array(count),
    coreRadii: new Float32Array(count),
    halos: new Float32Array(count),
  };
}

function writeStar(
  buffers: StarBuffers,
  index: number,
  direction: THREE.Vector3,
  color: THREE.Color,
  size: number,
  coreRadius: number,
  halo: number,
): void {
  const radius = STAR_SHELL_RADIUS + Math.random() * STAR_SHELL_DEPTH;
  buffers.positions[index * 3] = direction.x * radius;
  buffers.positions[index * 3 + 1] = direction.y * radius;
  buffers.positions[index * 3 + 2] = direction.z * radius;
  buffers.colors[index * 3] = color.r;
  buffers.colors[index * 3 + 1] = color.g;
  buffers.colors[index * 3 + 2] = color.b;
  buffers.sizes[index] = size;
  buffers.coreRadii[index] = coreRadius;
  buffers.halos[index] = halo;
}

function writeFieldStars(buffers: StarBuffers): void {
  const magnitudes = sampleStarMagnitudes();
  for (let i = 0; i < STAR_COUNT; i += 1) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    directionScratch.setFromSphericalCoords(1, phi, theta);

    const magnitude = magnitudes[i];
    // 0 for the faintest visible stars, 1 for the brightest ones.
    const prominence = (STAR_MAGNITUDE_FAINTEST - magnitude) / (STAR_MAGNITUDE_FAINTEST - STAR_MAGNITUDE_BRIGHTEST);
    const flux = 10 ** (-0.4 * (magnitude - STAR_MAGNITUDE_FAINTEST));
    const intensity = Math.min(0.4 * flux ** 0.32, 3.6);
    colorScratch.set(pickSpectralColor(Math.random())).multiplyScalar(intensity);

    const coreRadius = 0.55 + 0.8 * prominence ** 2;
    const size = Math.max(3, coreRadius * 5) + 14 * prominence ** 4 + 34 * prominence ** 6;
    writeStar(buffers, i, directionScratch, colorScratch, size, coreRadius, 0.55 * prominence ** 3);
  }
}

/** Dense, faint stars concentrated in the galactic band, clumped into star clouds and split by dust lanes. */
function writeMilkyWayStars(buffers: StarBuffers, firstIndex: number): void {
  const clouds = Array.from({ length: MILKY_WAY_CLOUD_COUNT }, createStarCloud);
  const point: GalacticPoint = { longitude: 0, latitude: 0 };
  for (let i = 0; i < MILKY_WAY_STAR_COUNT; i += 1) {
    do {
      sampleMilkyWayPoint(point, clouds);
    } while (Math.random() < RIFT_OPACITY * riftDepth(point.longitude, point.latitude));
    setGalacticDirection(directionScratch, point.longitude, point.latitude);

    const bulge = Math.exp(-(point.longitude ** 2) / (2 * MILKY_WAY_BULGE_SPREAD ** 2));
    const warmth = Math.min(bulge * 0.7 + Math.random() * 0.5, 1);
    colorScratch.copy(coolColor).lerp(neutralColor, Math.min(warmth * 2, 1));
    if (warmth > 0.5) colorScratch.lerp(warmColor, (warmth - 0.5) * 2);
    const brightness = 0.028 + 0.17 * Math.random() ** 5 + 0.045 * bulge;
    colorScratch.multiplyScalar(brightness);

    const coreRadius = 0.5 + Math.random() * 0.15;
    writeStar(buffers, firstIndex + i, directionScratch, colorScratch, 2.5, coreRadius, 0);
  }
}

function createStarCloud(): GalacticPoint & { spread: number } {
  const longitude = sampleBandLongitude();
  return {
    longitude,
    latitude: gaussian() * bandThickness(longitude) * 0.6,
    spread: 0.02 + Math.random() * 0.07,
  };
}

function sampleMilkyWayPoint(target: GalacticPoint, clouds: ReadonlyArray<GalacticPoint & { spread: number }>): void {
  if (Math.random() < MILKY_WAY_CLOUD_SHARE) {
    const cloud = clouds[Math.floor(Math.random() * clouds.length)];
    target.longitude = cloud.longitude + gaussian() * cloud.spread;
    target.latitude = cloud.latitude + gaussian() * cloud.spread * 0.6;
    return;
  }
  target.longitude = sampleBandLongitude();
  target.latitude = gaussian() * bandThickness(target.longitude);
}

function sampleBandLongitude(): number {
  if (Math.random() < MILKY_WAY_BULGE_SHARE) return gaussian() * MILKY_WAY_BULGE_SPREAD;
  return (Math.random() * 2 - 1) * Math.PI;
}

function bandThickness(longitude: number): number {
  return BAND_THICKNESS + BAND_BULGE_THICKNESS * Math.exp(-(longitude ** 2) / BAND_BULGE_LENGTH);
}

function riftDepth(longitude: number, latitude: number): number {
  if (Math.abs(longitude) > RIFT_REACH) return 0;
  const center = RIFT_OFFSET + RIFT_WOBBLE * Math.sin(longitude * RIFT_FREQUENCY);
  const halfWidth = RIFT_HALF_WIDTH * Math.exp(-(longitude ** 2) / RIFT_LENGTH) + RIFT_EDGE;
  return 1 - THREE.MathUtils.smoothstep(Math.abs(latitude - center), halfWidth * 0.6, halfWidth);
}

function setGalacticDirection(target: THREE.Vector3, longitude: number, latitude: number): THREE.Vector3 {
  const cosLatitude = Math.cos(latitude);
  return target
    .copy(GALACTIC_CENTER).multiplyScalar(cosLatitude * Math.cos(longitude))
    .addScaledVector(GALACTIC_SIDE, cosLatitude * Math.sin(longitude))
    .addScaledVector(GALACTIC_NORMAL, Math.sin(latitude));
}

function createGalacticGlow(): GalacticGlow {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uGalacticNormal: { value: GALACTIC_NORMAL },
      uGalacticCenter: { value: GALACTIC_CENTER },
      uGalacticSide: { value: GALACTIC_SIDE },
      uNebulaDirections: {
        value: NEBULAE.map(({ longitude, latitude }) => setGalacticDirection(new THREE.Vector3(), longitude, latitude)),
      },
      uNebulaColors: { value: NEBULAE.map(({ color }) => new THREE.Color(color)) },
      uNebulaSizes: { value: NEBULAE.map(({ size }) => size) },
      uCoolColor: { value: new THREE.Color(MILKY_WAY_COLORS.cool) },
      uWarmColor: { value: new THREE.Color(MILKY_WAY_COLORS.warm) },
    },
    vertexShader: GLOW_VERTEX_SHADER,
    fragmentShader: GLOW_FRAGMENT_SHADER,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(GLOW_RADIUS, GLOW_WIDTH_SEGMENTS, GLOW_HEIGHT_SEGMENTS), material);
}

function sampleStarMagnitudes(): Float32Array {
  const magnitudes = new Float32Array(STAR_COUNT);
  for (let i = 0; i < STAR_COUNT; i += 1) {
    magnitudes[i] = sampleStarMagnitude(Math.random());
  }
  const brightestFirst = Array.from(magnitudes.keys()).sort((a, b) => magnitudes[a] - magnitudes[b]);
  for (const index of brightestFirst.slice(0, STAR_TONED_DOWN_COUNT)) {
    magnitudes[index] =
      STAR_TONED_DOWN_MAGNITUDE_MIN + Math.random() * (STAR_TONED_DOWN_MAGNITUDE_MAX - STAR_TONED_DOWN_MAGNITUDE_MIN);
  }
  return magnitudes;
}

/** Inverse CDF of a star-count law where fainter stars are exponentially more common. */
function sampleStarMagnitude(random: number): number {
  const brightest = 10 ** (STAR_COUNT_SLOPE * STAR_MAGNITUDE_BRIGHTEST);
  const faintest = 10 ** (STAR_COUNT_SLOPE * STAR_MAGNITUDE_FAINTEST);
  return Math.log10(brightest + random * (faintest - brightest)) / STAR_COUNT_SLOPE;
}

function pickSpectralColor(random: number): string {
  for (const spectralClass of STAR_SPECTRAL_CLASSES) {
    if (random < spectralClass.share) return spectralClass.color;
    random -= spectralClass.share;
  }
  return STAR_SPECTRAL_CLASSES[STAR_SPECTRAL_CLASSES.length - 1].color;
}

/** Standard normal sample (Box–Muller). */
function gaussian(): number {
  return Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
}
