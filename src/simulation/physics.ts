import * as THREE from 'three';
import { ALL_BODIES, MOON, PLANETS, SATELLITES, TARGET_OBJECTS, getVisualRadiusKm } from './bodies';
import type { CelestialBody, SatelliteBody } from './bodies';
import {
  AU_KM,
  INITIAL_EARTH_DISTANCE_KM,
  MAX_JUMP_DURATION_MS,
  MIN_JUMP_DURATION_MS,
  SUN_MU,
  TIME_STEPS,
} from './constants';

export type FlightInput = {
  thrustDirection: THREE.Vector3;
  boost: boolean;
  brake: boolean;
};

export type SimulationState = {
  shipPosition: THREE.Vector3;
  shipVelocity: THREE.Vector3;
  bodyPositions: Map<string, THREE.Vector3>;
  elapsedSeconds: number;
  timeScaleIndex: number;
  paused: boolean;
  thrusting: boolean;
};

export type Telemetry = {
  speedKmPerSecond: number;
  nearestBodyName: string;
  nearestDistanceKm: number;
  distanceAU: number;
  elapsedSeconds: number;
  thrusting: boolean;
  target: TargetTelemetry | null;
};

export type TargetTelemetry = {
  id: string;
  name: string;
  distanceKm: number;
  direction: THREE.Vector3;
};

export type JumpDestination = {
  shipPosition: THREE.Vector3;
  shipVelocity: THREE.Vector3;
  targetPosition: THREE.Vector3;
  distanceKm: number;
};

export function createSimulation(): SimulationState {
  const state: SimulationState = {
    shipPosition: new THREE.Vector3(),
    shipVelocity: new THREE.Vector3(),
    bodyPositions: new Map(),
    elapsedSeconds: 0,
    timeScaleIndex: 0,
    paused: false,
    thrusting: false,
  };
  updateCelestialPositions(state, 0);
  const earth = PLANETS.find((planet) => planet.id === 'earth')!;
  const earthOffset = new THREE.Vector3(0, 1, 1).setLength(INITIAL_EARTH_DISTANCE_KM);
  const circularOrbitSpeed = Math.sqrt(earth.mu / INITIAL_EARTH_DISTANCE_KM);
  state.shipPosition.copy(state.bodyPositions.get(earth.id)!).add(earthOffset);
  state.shipVelocity.copy(getOrbitalVelocity(earth, 0))
    .addScaledVector(getOrbitTangent(earthOffset.normalize()), circularOrbitSpeed);
  return state;
}

export function advanceSimulation(
  state: SimulationState,
  deltaSeconds: number,
  input: FlightInput,
): void {
  if (state.paused) {
    state.thrusting = false;
    return;
  }

  const simulationDelta = deltaSeconds * TIME_STEPS[state.timeScaleIndex];
  if (simulationDelta <= 0) return;

  const steps = Math.max(1, Math.ceil(simulationDelta / 120));
  const step = simulationDelta / steps;
  state.thrusting = input.thrustDirection.lengthSq() > 0 || input.brake;

  for (let i = 0; i < steps; i += 1) {
    updateCelestialPositions(state, state.elapsedSeconds + i * step);
    const acceleration = calculateGravity(state.shipPosition, state.bodyPositions, gravityScratch);
    if (input.thrustDirection.lengthSq() > 0) {
      acceleration.addScaledVector(input.thrustDirection, 0.018 * (input.boost ? 4 : 1));
    }
    const speed = state.shipVelocity.length();
    if (input.brake && speed > 0) {
      acceleration.addScaledVector(state.shipVelocity, -0.035 / speed);
    }

    state.shipVelocity.addScaledVector(acceleration, step);
    if (state.shipVelocity.length() > 120) state.shipVelocity.setLength(120);
    state.shipPosition.addScaledVector(state.shipVelocity, step);
    resolveCollisions(state);
  }

  state.elapsedSeconds += simulationDelta;
  updateCelestialPositions(state, state.elapsedSeconds);
}

export function getTelemetry(state: SimulationState, targetId: string | null = null): Telemetry {
  let nearestBody: CelestialBody = PLANETS[0];
  let nearestDistanceKm = Number.POSITIVE_INFINITY;
  for (const body of ALL_BODIES) {
    const position = state.bodyPositions.get(body.id);
    if (!position) continue;
    const distance = state.shipPosition.distanceTo(position);
    if (distance < nearestDistanceKm) {
      nearestDistanceKm = distance;
      nearestBody = body;
    }
  }

  return {
    speedKmPerSecond: state.shipVelocity.length(),
    nearestBodyName: nearestBody.name,
    nearestDistanceKm,
    distanceAU: state.shipPosition.length() / AU_KM,
    elapsedSeconds: state.elapsedSeconds,
    thrusting: state.thrusting,
    target: getTargetTelemetry(state, targetId),
  };
}

export function getTargetTelemetry(
  state: SimulationState,
  targetId: string | null,
  result: TargetTelemetry = { id: '', name: '', distanceKm: 0, direction: new THREE.Vector3() },
): TargetTelemetry | null {
  if (!targetId) return null;
  const target = TARGET_OBJECTS.find((item) => item.id === targetId);
  const targetPosition = targetId === 'sun'
    ? sunPosition
    : state.bodyPositions.get(targetId);
  if (!target || !targetPosition) return null;

  result.direction.subVectors(targetPosition, state.shipPosition);
  result.id = target.id;
  result.name = target.name;
  result.distanceKm = result.direction.length();
  return result;
}

export function getTargetVelocity(
  state: SimulationState, targetId: string, result = new THREE.Vector3(),
): THREE.Vector3 | null {
  if (targetId === 'sun') return result.set(0, 0, 0);
  const body = ALL_BODIES.find((item) => item.id === targetId);
  return body ? getOrbitalVelocity(body, state.elapsedSeconds, result) : null;
}

export function getJumpDestination(state: SimulationState, targetId: string): JumpDestination | null {
  const target = TARGET_OBJECTS.find((item) => item.id === targetId);
  if (!target) return null;

  updateCelestialPositions(state, state.elapsedSeconds);
  const targetBody = ALL_BODIES.find((body) => body.id === targetId);
  const targetPosition = targetId === 'sun'
    ? new THREE.Vector3()
    : state.bodyPositions.get(targetId);
  if (!targetPosition || (targetId !== 'sun' && !targetBody)) return null;
  const distanceKm = state.shipPosition.distanceTo(targetPosition);

  const radialDirection = state.shipPosition.clone().sub(targetPosition);
  if (radialDirection.lengthSq() < 1e-12) radialDirection.set(1, 0, 0);
  else radialDirection.normalize();

  const approachDistance = targetBody
    ? targetBody.approachDistanceKm ?? Math.max(targetBody.radiusKm * 5, 25_000)
    : 10_000_000;
  const shipPosition = targetPosition.clone().addScaledVector(radialDirection, approachDistance);

  const tangent = getOrbitTangent(radialDirection);
  const gravitationalParameter = targetBody?.mu ?? SUN_MU;
  const localOrbitSpeed = Math.min(Math.sqrt(gravitationalParameter / approachDistance), 100);
  const targetVelocity = targetBody ? getOrbitalVelocity(targetBody, state.elapsedSeconds) : new THREE.Vector3();
  const shipVelocity = targetVelocity.addScaledVector(tangent, localOrbitSpeed);

  return {
    shipPosition,
    shipVelocity,
    targetPosition: targetPosition.clone(),
    distanceKm,
  };
}

export function getJumpDurationMs(distanceKm: number): number {
  const cappedDistanceAU = Math.min(distanceKm / AU_KM, 30);
  const distanceProgress = Math.log1p(cappedDistanceAU) / Math.log1p(30);
  return MIN_JUMP_DURATION_MS
    + distanceProgress * (MAX_JUMP_DURATION_MS - MIN_JUMP_DURATION_MS);
}

// Keeps the ship above the flat faces of the tessellated body spheres.
const COLLISION_RADIUS_FACTOR = 1.001;
const gravityScratch = new THREE.Vector3();
const bodyOffsetScratch = new THREE.Vector3();
const sunPosition = new THREE.Vector3();

function getOrbitTangent(radialDirection: THREE.Vector3): THREE.Vector3 {
  const orbitNormal = Math.abs(radialDirection.y) > 0.95
    ? new THREE.Vector3(1, 0, 0)
    : new THREE.Vector3(0, 1, 0);
  return new THREE.Vector3().crossVectors(orbitNormal, radialDirection).normalize();
}

function getBodyPosition(state: SimulationState, bodyId: string): THREE.Vector3 {
  let position = state.bodyPositions.get(bodyId);
  if (!position) {
    position = new THREE.Vector3();
    state.bodyPositions.set(bodyId, position);
  }
  return position;
}

function updateCelestialPositions(state: SimulationState, time: number): void {
  for (const body of PLANETS) {
    setOrbitPosition(getBodyPosition(state, body.id), body, time);
  }

  for (const satellite of SATELLITES) {
    const parentPosition = state.bodyPositions.get(satellite.parentId);
    if (!parentPosition) {
      throw new Error(`Nem található a keringési középpont: ${satellite.parentId}`);
    }
    getSatelliteOrbitOffset(satellite, time, getBodyPosition(state, satellite.id)).add(parentPosition);
  }
}

export function getMoonOrbitOffset(time: number, target = new THREE.Vector3()): THREE.Vector3 {
  return getSatelliteOrbitOffset(MOON, time, target);
}

export function getSatelliteOrbitOffset(
  satellite: SatelliteBody,
  time: number,
  target = new THREE.Vector3(),
): THREE.Vector3 {
  const angularSpeed = (Math.PI * 2) / (satellite.periodDays * 86_400);
  const angle = satellite.phase + angularSpeed * time;
  const verticalAmplitude = satellite.verticalAmplitudeKm ?? 0;
  const verticalFrequency = satellite.verticalFrequency ?? 1;
  target.set(
    Math.cos(angle) * satellite.orbitRadiusKm,
    Math.sin(angle * verticalFrequency) * verticalAmplitude,
    Math.sin(angle) * satellite.orbitRadiusKm,
  );
  return applyOrbitInclination(target, satellite);
}

export function getSatelliteOrbitNormal(satellite: SatelliteBody, target = new THREE.Vector3()): THREE.Vector3 {
  return applyOrbitInclination(target.set(0, -1, 0), satellite);
}

function applyOrbitInclination(vector: THREE.Vector3, body: CelestialBody): THREE.Vector3 {
  const inclination = body.orbitInclinationRad ?? 0;
  if (inclination === 0) return vector;
  const cos = Math.cos(inclination);
  const sin = Math.sin(inclination);
  return vector.set(vector.x, vector.y * cos - vector.z * sin, vector.y * sin + vector.z * cos);
}

function setOrbitPosition(target: THREE.Vector3, body: CelestialBody, time: number): void {
  const distance = body.orbitAU * AU_KM;
  const angularSpeed = (Math.PI * 2) / (body.periodDays * 86_400);
  const angle = body.phase + angularSpeed * time;
  target.set(Math.cos(angle) * distance, 0, Math.sin(angle) * distance);
}

function getOrbitalVelocity(body: CelestialBody, time: number, target = new THREE.Vector3()): THREE.Vector3 {
  if (body.parentId) {
    const parent = ALL_BODIES.find((item) => item.id === body.parentId);
    if (!parent) throw new Error(`Nem található a keringési középpont: ${body.parentId}`);
    if (body.orbitRadiusKm === undefined) {
      throw new Error(`Nincs megadva a keringési sugár: ${body.id}`);
    }
    const angularSpeed = (Math.PI * 2) / (body.periodDays * 86_400);
    const angle = body.phase + angularSpeed * time;
    const verticalAmplitude = body.verticalAmplitudeKm ?? 0;
    const verticalFrequency = body.verticalFrequency ?? 1;
    const x = -Math.sin(angle) * angularSpeed * body.orbitRadiusKm;
    const y = Math.cos(angle * verticalFrequency) * angularSpeed * verticalFrequency * verticalAmplitude;
    const z = Math.cos(angle) * angularSpeed * body.orbitRadiusKm;
    const inclination = body.orbitInclinationRad ?? 0;
    const cos = Math.cos(inclination);
    const sin = Math.sin(inclination);
    getOrbitalVelocity(parent, time, target);
    target.x += x;
    target.y += y * cos - z * sin;
    target.z += y * sin + z * cos;
    return target;
  }

  const angularSpeed = (Math.PI * 2) / (body.periodDays * 86_400);
  const angle = body.phase + angularSpeed * time;
  const speed = angularSpeed * body.orbitAU * AU_KM;
  return target.set(-Math.sin(angle) * speed, 0, Math.cos(angle) * speed);
}

function calculateGravity(
  position: THREE.Vector3,
  bodyPositions: Map<string, THREE.Vector3>,
  acceleration: THREE.Vector3,
): THREE.Vector3 {
  const sunDistance = Math.max(position.length(), 100_000);
  acceleration.copy(position).multiplyScalar(-SUN_MU / sunDistance ** 3);

  for (const body of ALL_BODIES) {
    const bodyPosition = bodyPositions.get(body.id);
    if (!bodyPosition) continue;
    const delta = bodyOffsetScratch.subVectors(bodyPosition, position);
    const distance = Math.max(delta.length(), body.radiusKm + 100);
    acceleration.addScaledVector(delta, body.mu / distance ** 3);
  }
  return acceleration;
}

function resolveCollisions(state: SimulationState): void {
  for (const body of ALL_BODIES) {
    const bodyPosition = state.bodyPositions.get(body.id);
    if (!bodyPosition) continue;
    const offset = bodyOffsetScratch.subVectors(state.shipPosition, bodyPosition);
    const minimumDistance = getVisualRadiusKm(body) * COLLISION_RADIUS_FACTOR;
    if (offset.lengthSq() >= minimumDistance ** 2) continue;

    offset.setLength(minimumDistance);
    state.shipPosition.copy(bodyPosition).add(offset);
    const inwardSpeed = state.shipVelocity.dot(offset);
    if (inwardSpeed < 0) {
      state.shipVelocity.addScaledVector(offset, -inwardSpeed / minimumDistance ** 2);
    }
  }
}
