import * as THREE from 'three';
import './style.css';
import { createSounds } from './audio/sounds';
import { createFlightControls } from './controls/flightControls';
import { smootherStep, turnCameraTowards } from './controls/cameraTurn';
import { advanceVelocityTrack } from './controls/velocityTrack';
import {
  createSpaceScene,
  preloadStationModel,
  renderSpaceScene,
  resizeSpaceScene,
  setHighlightedOrbit,
  syncBodyMeshes,
  syncMoonOrbit,
  updateSunTexture,
} from './scene/createScene';
import { createCockpitView } from './scene/cockpitView';
import { toggleSkyGlow, updateSkyDome } from './scene/skyDome';
import { createStarship, updateStarshipEngines, updateStarshipPose } from './scene/starship';
import { ISS } from './simulation/bodies';
import {
  createSimulation,
  advanceSimulation,
  getJumpDurationMs,
  getJumpDestination,
  getTargetTelemetry,
  getTargetVelocity,
  getTelemetry,
} from './simulation/physics';
import type { Dashboard } from './ui/dashboard';
import { createDashboard } from './ui/dashboard';
import { JUMP_TURN_DURATION_MS, KM_PER_UNIT, TRACK_DURATION_MS } from './simulation/constants';
import type { JumpDestination } from './simulation/physics';
import { createMotionMeter } from './simulation/motionMeter';

type JumpTransition = {
  startedAt: number;
  durationMs: number;
  previousFrameAt: number;
  startPosition: THREE.Vector3;
  previousPosition: THREE.Vector3;
  startRotation: THREE.Quaternion;
  destination: JumpDestination;
};

type ViewTransition = {
  startedAt: number;
  startProgress: number;
  targetProgress: number;
};

const VIEW_TRANSITION_DURATION_MS = JUMP_TURN_DURATION_MS;
const EXTERNAL_VIEW_THRESHOLD = 0.5;
const SHIP_TURN_SPEED = 0.7;

const app = document.querySelector<HTMLElement>('#space')!;
const blockStartupKeys = (event: KeyboardEvent): void => event.stopPropagation();
window.addEventListener('keydown', blockStartupKeys, true);
const canvas = document.createElement('canvas');
canvas.setAttribute('aria-label', 'Naprendszer 3D-s nézete. Kattints a vezetéshez.');
app.prepend(canvas);

const simulation = createSimulation();
const sounds = createSounds();
const space = createSpaceScene(canvas);
const cockpitView = createCockpitView(space.camera.aspect);
const starship = createStarship(space.renderer.capabilities.getMaxAnisotropy());
space.scene.add(starship.root);
const earthMaterial = space.bodyMeshes.get('earth')!.material;
const nightLightLevels = [0, 0.3, 0.7] as const;
const earthPosition = simulation.bodyPositions.get('earth')!;
space.camera.position.copy(simulation.shipPosition).divideScalar(KM_PER_UNIT);
space.camera.lookAt(earthPosition.clone().divideScalar(KM_PER_UNIT));
space.camera.rotation.y = -0.28;
const shipRotation = space.camera.quaternion.clone();
syncBodyMeshes(space, simulation.bodyPositions);

let selectedTargetId: string | null = null;
let orbitVisible = false;
let jumpTransition: JumpTransition | null = null;
let centerTransition: { startedAt: number; targetId: string; startRotation: THREE.Quaternion } | null = null;
let trackTransition: { startedAt: number; targetId: string; progress: number } | null = null;
let externalView = false;
let externalViewProgress = 0;
let viewTransition: ViewTransition | null = null;
let soundEnabled = true;
let nightLightLevel = 2;
let dashboard: Dashboard;
dashboard = createDashboard({
  onTimeScaleChange: (index) => {
    simulation.timeScaleIndex = index;
    dashboard.setTimeScale(index);
  },
  onPauseToggle: () => {
    simulation.paused = !simulation.paused;
    if (simulation.paused) sounds.setEngine(false, false);
    dashboard.setPaused(simulation.paused);
  },
  onSoundToggle: () => {
    soundEnabled = !soundEnabled;
    sounds.setEnabled(soundEnabled);
    dashboard.setSoundEnabled(soundEnabled);
  },
  onTargetChange: (targetId) => {
    selectedTargetId = targetId;
    centerTransition = null;
    trackTransition = null;
    if (!targetId) orbitVisible = false;
    setHighlightedOrbit(space, orbitVisible ? targetId : null);
    dashboard.setOrbitVisible(orbitVisible, targetId);
  },
  onTrack: (targetId) => {
    if (jumpTransition) return;
    const velocity = getTargetVelocity(simulation, targetId);
    if (!velocity) {
      console.error(`Nem található a követendő célpont: ${targetId}`);
      return;
    }
    trackTransition = { startedAt: performance.now(), targetId, progress: 0 };
  },
  onCenter: (targetId) => {
    if (jumpTransition) return;
    const target = getTargetTelemetry(simulation, targetId);
    if (!target || target.direction.lengthSq() < 1e-12) {
      console.error(`Nem lehet a célpont felé fordulni: ${targetId}`);
      return;
    }
    centerTransition = { startedAt: performance.now(), targetId, startRotation: space.camera.quaternion.clone() };
  },
  onOrbitToggle: () => {
    if (!selectedTargetId) return;
    orbitVisible = !orbitVisible;
    setHighlightedOrbit(space, orbitVisible ? selectedTargetId : null);
    dashboard.setOrbitVisible(orbitVisible, selectedTargetId);
  },
  onViewToggle: () => {
    const now = performance.now();
    if (viewTransition) externalViewProgress = getViewTransitionProgress(viewTransition, now);
    externalView = !externalView;
    viewTransition = {
      startedAt: now,
      startProgress: externalViewProgress,
      targetProgress: externalView ? 1 : 0,
    };
    controls.setExternal(externalView, now);
    dashboard.setExternalView(externalView);
  },
  onNightLightsCycle: () => {
    nightLightLevel = (nightLightLevel + 1) % nightLightLevels.length;
    earthMaterial.emissiveIntensity = nightLightLevels[nightLightLevel];
  },
  onSkyGlowToggle: () => toggleSkyGlow(space.sky),
  onJump: (targetId, fast) => {
    if (jumpTransition) return;
    const destination = getJumpDestination(simulation, targetId);
    if (!destination) return;
    if (targetId === ISS.id) preloadStationModel(space);
    centerTransition = null;
    trackTransition = null;
    const now = performance.now();
    const durationMs = getJumpDurationMs(destination.distanceKm) / (fast ? 3 : 1);
    sounds.setEngine(false, false);
    sounds.startJump(now, durationMs);
    jumpTransition = {
      startedAt: now,
      durationMs,
      previousFrameAt: now,
      startPosition: simulation.shipPosition.clone(),
      previousPosition: simulation.shipPosition.clone(),
      startRotation: space.camera.quaternion.clone(),
      destination,
    };
    simulation.thrusting = false;
    dashboard.setJumping(true, getTargetTelemetry(simulation, targetId)?.name, durationMs);
  },
});

const controls = createFlightControls(space.camera, canvas, {
  onPointerLockChange: (locked) => dashboard.setPointerLocked(locked),
  onPointerLockUnavailable: () => dashboard.showDragFallback(),
  onThrustKeyDown: sounds.unlock,
  onViewInput: () => { centerTransition = null; },
});

const motionMeter = createMotionMeter(simulation.shipVelocity, shipRotation);
const motionReading = { acceleration: new THREE.Vector3(), angularVelocity: new THREE.Vector3() };
const targetReading = { id: '', name: '', distanceKm: 0, direction: new THREE.Vector3() };
const thrustScratch = new THREE.Vector3();
const inverseShipRotationScratch = new THREE.Quaternion();
const shipTurnScratch = new THREE.Quaternion();
const rotationScratch = new THREE.Vector3();
const jumpLookTargetScratch = new THREE.Vector3();
const jumpTargetRotationScratch = new THREE.Quaternion();
let lastFrame = performance.now();
let previousSimulationTime = simulation.elapsedSeconds;
let uiUpdateElapsed = 0;

function animate(now: number): void {
  requestAnimationFrame(animate);
  const realDelta = (now - lastFrame) / 1000;
  const delta = Math.min(realDelta, 0.05);
  lastFrame = now;

  const activeJump = jumpTransition;
  controls.update(delta, now);
  const input = controls.getInput(shipRotation);
  const rotation = rotationScratch.copy(controls.rotationInput);
  if (activeJump || simulation.paused) rotation.set(0, 0, 0);
  if (rotation.lengthSq() > 0) {
    const speed = rotation.length();
    shipTurnScratch.setFromAxisAngle(rotation.multiplyScalar(1 / speed), speed * SHIP_TURN_SPEED * delta);
    shipRotation.multiply(shipTurnScratch).normalize();
    rotation.multiplyScalar(speed);
    controls.getInput(shipRotation);
  }
  const thrust = thrustScratch.set(0, 0, 0);
  if (!activeJump && !simulation.paused) {
    thrust.copy(input.thrustDirection).multiplyScalar(0.018 * (input.boost ? 4 : 1));
    const speed = simulation.shipVelocity.length();
    if (input.brake && speed > 0) {
      thrust.addScaledVector(simulation.shipVelocity, -0.035 / speed);
    }
    thrust.applyQuaternion(inverseShipRotationScratch.copy(shipRotation).invert());
  }
  updateStarshipEngines(starship, thrust, rotation, input.boost, now);
  sounds.setEngine(!document.hidden && (thrust.lengthSq() > 0 || rotation.lengthSq() > 0), input.boost);
  if (activeJump) advanceJumpTransition(activeJump, now);
  else advanceSimulation(simulation, delta, input);

  if (!activeJump && trackTransition) {
    const targetVelocity = getTargetVelocity(simulation, trackTransition.targetId);
    if (!targetVelocity) {
      console.error(`Nem található a követendő célpont: ${trackTransition.targetId}`);
      trackTransition = null;
    } else {
      trackTransition.progress = advanceVelocityTrack(
        simulation.shipVelocity,
        targetVelocity,
        trackTransition.progress,
        (now - trackTransition.startedAt) / TRACK_DURATION_MS,
      );
      if (trackTransition.progress >= 1) trackTransition = null;
    }
  }

  space.camera.position.copy(simulation.shipPosition).divideScalar(KM_PER_UNIT);
  space.camera.quaternion.copy(shipRotation).multiply(controls.viewRotation);
  if (viewTransition) {
    externalViewProgress = getViewTransitionProgress(viewTransition, now);
    if (now - viewTransition.startedAt >= VIEW_TRANSITION_DURATION_MS) {
      externalViewProgress = viewTransition.targetProgress;
      viewTransition = null;
    }
  }
  updateStarshipPose(starship, space.camera, shipRotation, controls.viewOffset, externalViewProgress);
  if (activeJump) {
    space.camera.lookAt(jumpLookTargetScratch.copy(activeJump.destination.targetPosition).divideScalar(KM_PER_UNIT));
    const turnProgress = Math.min((now - activeJump.startedAt) / JUMP_TURN_DURATION_MS, 1);
    const easedTurn = smootherStep(turnProgress);
    const targetRotation = jumpTargetRotationScratch.copy(space.camera.quaternion);
    space.camera.quaternion.copy(activeJump.startRotation).slerp(targetRotation, easedTurn);
    controls.setWorldViewRotation(space.camera.quaternion, shipRotation);
  } else if (centerTransition) {
    const target = getTargetTelemetry(simulation, centerTransition.targetId, targetReading);
    const progress = (now - centerTransition.startedAt) / JUMP_TURN_DURATION_MS;
    if (!target || !turnCameraTowards(space.camera, centerTransition.startRotation, target.direction, progress)) {
      console.error(`Nem lehet a célpont felé fordulni: ${centerTransition.targetId}`);
      centerTransition = null;
    } else if (progress >= 1) {
      centerTransition = null;
    }
    controls.setWorldViewRotation(space.camera.quaternion, shipRotation);
  }
  const motion = motionMeter.sample(
    simulation.shipVelocity,
    shipRotation,
    realDelta,
    simulation.elapsedSeconds - previousSimulationTime,
    activeJump !== null,
    motionReading,
  );
  previousSimulationTime = simulation.elapsedSeconds;
  dashboard.updateMotionMeter(motion);
  syncBodyMeshes(space, simulation.bodyPositions);
  syncMoonOrbit(space, simulation.bodyPositions, simulation.elapsedSeconds);
  updateSunTexture(space);
  dashboard.updateBodyLabels(space);
  dashboard.updateTargetGuide(
    getTargetTelemetry(simulation, selectedTargetId, targetReading),
    space.camera,
  );
  space.sun.rotation.y += delta * 0.025;
  updateSkyDome(space.sky, space.camera.position, delta);
  renderSpaceScene(space);
  if (externalViewProgress < EXTERNAL_VIEW_THRESHOLD) {
    cockpitView.render(space.renderer, controls.viewRotation, space.camera.fov);
  }

  uiUpdateElapsed += delta;
  if (uiUpdateElapsed > 0.1) {
    dashboard.updateTelemetry(getTelemetry(simulation, selectedTargetId));
    uiUpdateElapsed = 0;
  }
}

function getViewTransitionProgress(transition: ViewTransition, now: number): number {
  const progress = THREE.MathUtils.clamp((now - transition.startedAt) / VIEW_TRANSITION_DURATION_MS, 0, 1);
  return THREE.MathUtils.lerp(transition.startProgress, transition.targetProgress, smootherStep(progress));
}

function advanceJumpTransition(transition: JumpTransition, now: number): void {
  const progress = Math.min((now - transition.startedAt) / transition.durationMs, 1);
  sounds.updateJump(transition.durationMs - (now - transition.startedAt));
  const easedProgress = smootherStep(progress);
  const frameSeconds = Math.max((now - transition.previousFrameAt) / 1000, 1e-6);

  simulation.shipPosition.copy(transition.startPosition)
    .lerp(transition.destination.shipPosition, easedProgress);
  simulation.shipVelocity.subVectors(simulation.shipPosition, transition.previousPosition)
    .divideScalar(frameSeconds);
  simulation.thrusting = false;
  transition.previousPosition.copy(simulation.shipPosition);
  transition.previousFrameAt = now;
  dashboard.updateJumpProgress(progress);

  if (progress < 1) return;

  simulation.shipPosition.copy(transition.destination.shipPosition);
  simulation.shipVelocity.copy(transition.destination.shipVelocity);
  sounds.stopJump();
  jumpTransition = null;
  dashboard.setJumping(false);
}

window.addEventListener('resize', () => {
  resizeSpaceScene(space);
  cockpitView.resize(space.camera.aspect);
});
window.addEventListener('blur', () => sounds.setEngine(false, false));
document.addEventListener('visibilitychange', () => {
  if (document.hidden) sounds.setEngine(false, false);
  sounds.updateVisibility();
});
window.addEventListener('beforeunload', () => {
  controls.dispose();
  sounds.dispose();
  space.renderer.dispose();
});

dashboard.selectTarget('earth');
dashboard.updateTelemetry(getTelemetry(simulation, selectedTargetId));
dashboard.updateTargetGuide(getTargetTelemetry(simulation, selectedTargetId), space.camera);
requestAnimationFrame((now) => {
  lastFrame = now;
  animate(now);
  app.inert = false;
  window.removeEventListener('keydown', blockStartupKeys, true);
  document.querySelector('#startup-screen')!.remove();
});
