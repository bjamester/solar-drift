import * as THREE from 'three';

export type PlumeStyle = {
  /** Full-throttle plume length in metres. */
  length: number;
  nozzleRadius: number;
  /** Plume radius at its far end; vacuum plumes expand far beyond the nozzle. */
  exitRadius: number;
  /** Below 1 the plume widens quickly right after the nozzle, like an under-expanded jet. */
  expansion: number;
  /** Axial decay rate of the brightness. */
  falloff: number;
  intensity: number;
  coreColor: THREE.ColorRepresentation;
  midColor: THREE.ColorRepresentation;
  tailColor: THREE.ColorRepresentation;
};

/** Uniforms shared by every plume of one engine group, so a single write drives all of them. */
export type PlumeDrive = {
  time: THREE.IUniform<number>;
  throttle: THREE.IUniform<number>;
  stretch: THREE.IUniform<number>;
};

const vertexShader = /* glsl */ `
  uniform float uLength;
  uniform float uNozzleRadius;
  uniform float uExitRadius;
  uniform float uExpansion;
  uniform float uStretch;
  varying float vAxial;
  varying vec2 vCircle;
  varying vec3 vViewNormal;
  varying vec3 vViewPosition;

  void main() {
    float axial = position.y;
    float length = uLength * uStretch;
    float radius = mix(uNozzleRadius, uExitRadius, pow(axial, uExpansion));
    float slope = (uExitRadius - uNozzleRadius) * uExpansion * pow(max(axial, 1e-3), uExpansion - 1.0) / length;
    vec4 viewPosition = modelViewMatrix * vec4(position.x * radius, axial * length, position.z * radius, 1.0);
    vAxial = axial;
    vCircle = position.xz;
    vViewNormal = normalize(normalMatrix * vec3(position.x, -slope, position.z));
    vViewPosition = -viewPosition.xyz;
    gl_Position = projectionMatrix * viewPosition;
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 uCoreColor;
  uniform vec3 uMidColor;
  uniform vec3 uTailColor;
  uniform float uIntensity;
  uniform float uFalloff;
  uniform float uThrottle;
  uniform float uTime;
  uniform float uSeed;
  varying float vAxial;
  varying vec2 vCircle;
  varying vec3 vViewNormal;
  varying vec3 vViewPosition;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  float valueNoise(vec2 p) {
    vec2 cell = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(cell), hash(cell + vec2(1.0, 0.0)), f.x),
      mix(hash(cell + vec2(0.0, 1.0)), hash(cell + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  void main() {
    // A shell seen face-on is crossed by more gas than at its silhouette.
    float density = pow(abs(dot(normalize(vViewNormal), normalize(vViewPosition))), 1.4);
    float axialFade = smoothstep(0.0, 0.03, vAxial) * exp(-vAxial * uFalloff) * (1.0 - smoothstep(0.65, 1.0, vAxial));
    float flow = vAxial * 10.0 - uTime * 7.0;
    float turbulence = 0.62
      + 0.26 * valueNoise(vec2(vCircle.x * 2.5 + uSeed, flow))
      + 0.12 * valueNoise(vec2(vCircle.y * 5.0 - uSeed, flow * 2.3));
    vec3 color = mix(uCoreColor, uMidColor, smoothstep(0.0, 0.15, vAxial));
    color = mix(color, uTailColor, smoothstep(0.15, 0.85, vAxial));
    gl_FragColor = vec4(color * uIntensity * uThrottle * density * axialFade * turbulence, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

let sharedGeometry: THREE.CylinderGeometry | null = null;

/** Unit open cylinder spanning y = 0..1; the vertex shader shapes it into a plume. */
function getPlumeGeometry(): THREE.CylinderGeometry {
  if (!sharedGeometry) {
    sharedGeometry = new THREE.CylinderGeometry(1, 1, 1, 40, 32, true);
    sharedGeometry.translate(0, 0.5, 0);
  }
  return sharedGeometry;
}

export function createPlumeDrive(time: THREE.IUniform<number>): PlumeDrive {
  return { time, throttle: { value: 0 }, stretch: { value: 1 } };
}

/** Creates a plume that starts at the local origin and points along local +Y. */
export function createPlume(style: PlumeStyle, drive: PlumeDrive, seed: number): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: {
      uLength: { value: style.length },
      uNozzleRadius: { value: style.nozzleRadius },
      uExitRadius: { value: style.exitRadius },
      uExpansion: { value: style.expansion },
      uFalloff: { value: style.falloff },
      uIntensity: { value: style.intensity },
      uCoreColor: { value: new THREE.Color(style.coreColor) },
      uMidColor: { value: new THREE.Color(style.midColor) },
      uTailColor: { value: new THREE.Color(style.tailColor) },
      uSeed: { value: seed },
      uTime: drive.time,
      uThrottle: drive.throttle,
      uStretch: drive.stretch,
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(getPlumeGeometry(), material);
  // The shader reshapes the unit cylinder, so its bounds are not meaningful for culling.
  mesh.frustumCulled = false;
  return mesh;
}
