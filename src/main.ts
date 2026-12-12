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
  syncEarthRotation,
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
import { createNotifier } from './ui/notifications';
import { createVelocityVectors } from './ui/velocityVectors';
import { JUMP_TURN_DURATION_MS, KM_PER_UNIT, TIME_STEPS, TRACK_DURATION_MS } from './simulation/constants';
import type { JumpDestination } from './simulation/physics';
import { createMotionMeter } from './simulation/motionMeter';

type JumpTransition = {
  startedAt: number;
  durationMs: number;
  previousFrameAt: number;
  startPosition: THREE.Vector3;
  previousPosition: THREE.Vector3;
  startRotation: THREE.Quaternion;
  startShipRotation: THREE.Quaternion;
  destination: JumpDestination;
};

type JumpPreparation = {
  destination: JumpDestination;
  durationMs: number;
  targetName: string | undefined;
};

type ViewTransition = {
  startedAt: number;
  startProgress: number;
  targetProgress: number;
};

type CenterTransition = {
  startedAt: number;
  targetId: string;
  startRotation: THREE.Quaternion;
  startViewRotation: THREE.Quaternion;
  braking: boolean;
  durationMs: number;
};

const VIEW_TRANSITION_DURATION_MS = JUMP_TURN_DURATION_MS;
const EXTERNAL_VIEW_THRESHOLD = 0.5;
const SHIP_TURN_SPEED = 0.7;
const SHIP_TURN_ACCELERATION = 0.45;
const SHIP_BRAKE_RESPONSE = 2.5;
const SHIP_BRAKE_RAMP = 2;
const SHIP_BRAKE_STOP_SPEED = 0.001;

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
const notifier = createNotifier(document.querySelector<HTMLElement>('#notifications')!);
const MAX_ROTATION_TIME_STEP = 10;
const isRotationAllowed = (): boolean => TIME_STEPS[simulation.timeScaleIndex] <= MAX_ROTATION_TIME_STEP;
// Above the rotation limit the spin is only braked, in real time, so the stop stays visible.
const getRotationTimeStep = (): number => {
  if (!isRotationAllowed()) return 1;
  // Square root keeps the controls less sensitive at accelerated (but still allowed) time scales.
  return Math.sqrt(TIME_STEPS[simulation.timeScaleIndex]);
};
const velocityVectors = createVelocityVectors(document.querySelector<HTMLElement>('#velocity-vectors')!);
space.scene.add(starship.root);
const earthMaterial = space.bodyMeshes.get('earth')!.material;
const nightLightLevels = [0, 0.3, 0.7] as const;
const earthPosition = simulation.bodyPositions.get('earth')!;
space.camera.position.copy(simulation.shipPosition).divideScalar(KM_PER_UNIT);
space.camera.lookAt(earthPosition.clone().divideScalar(KM_PER_UNIT));
space.camera.rotation.y = -0.28;
const shipRotation = space.camera.quaternion.clone();
const shipAngularVelocity = new THREE.Vector3();
syncBodyMeshes(space, simulation.bodyPositions);

let selectedTargetId: string | null = null;
let orbitVisible = false;
let jumpTransition: JumpTransition | null = null;
let jumpPreparation: JumpPreparation | null = null;
let centerTransition: CenterTransition | null = null;
let trackTransition: { startedAt: number; targetId: string; progress: number } | null = null;
let externalView = false;
let externalViewProgress = 0;
let viewTransition: ViewTransition | null = null;
let soundEnabled = true;
let nightLightLevel = 2;
let silentRotationBrake = false;
let dashboard: Dashboard;
dashboard = createDashboard({
  onTimeScaleChange: (index) => {
    simulation.timeScaleIndex = index;
    dashboard.setTimeScale(index);
    if (!isRotationAllowed() && shipAngularVelocity.lengthSq() > 0) {
      controls.startRotationBrake();
      silentRotationBrake = true;
      notifier.show(`A forgatás ${MAX_ROTATION_TIME_STEP}× feletti idősebességnél le van tiltva, a hajó forgása leáll.`, 4_000);
    }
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
    if (jumpTransition || jumpPreparation) return;
    const velocity = getTargetVelocity(simulation, targetId);
    if (!velocity) {
      console.error(`Nem található a követendő célpont: ${targetId}`);
      return;
    }
    trackTransition = { startedAt: performance.now(), targetId, progress: 0 };
  },
  onCenter: (targetId) => {
    if (jumpTransition || jumpPreparation) return;
    const target = getTargetTelemetry(simulation, targetId);
    if (!target || target.direction.lengthSq() < 1e-12) {
      console.error(`Nem lehet a célpont felé fordulni: ${targetId}`);
      return;
    }
    controls.cancelRotationBrake();
    centerTransition = {
      startedAt: performance.now(),
      targetId,
      startRotation: shipRotation.clone(),
      startViewRotation: space.camera.quaternion.clone(),
      braking: shipAngularVelocity.lengthSq() > 0,
      durationMs: getCenterDurationMs(target.direction),
    };
  },
  onOrbitToggle: () => {
    if (!selectedTargetId) return;
    orbitVisible = !orbitVisible;
    setHighlightedOrbit(space, orbitVisible ? selectedTargetId : null);
    dashboard.setOrbitVisible(orbitVisible, selectedTargetId);
  },
  onViewToggle: () => {
    if (jumpPreparation) return;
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
  onVelocityVectorsToggle: () => velocityVectors.toggle(),
  onJump: (targetId, fast) => {
    if (jumpTransition || jumpPreparation) return;
    const destination = getJumpDestination(simulation, targetId);
    if (!destination) return;
    if (targetId === ISS.id) preloadStationModel(space);
    centerTransition = null;
    trackTransition = null;
    shipAngularVelocity.set(0, 0, 0);
    controls.cancelRotationBrake();
    brakeStrength = 0;
    const now = performance.now();
    const durationMs = getJumpDurationMs(destination.distanceKm) / (fast ? 3 : 1);
    sounds.setEngine(false, false);
    sounds.unlock();
    jumpPreparation = { destination, durationMs, targetName: getTargetTelemetry(simulation, targetId)?.name };
    controls.resetView(now, true);
    simulation.thrusting = false;
    dashboard.setJumping(true, jumpPreparation.targetName, durationMs, true);
  },
});

const controls = createFlightControls(space.camera, canvas, {
  onPointerLockChange: (locked) => dashboard.setPointerLocked(locked),
  onPointerLockUnavailable: () => dashboard.showDragFallback(),
  onThrustKeyDown: sounds.unlock,
  onViewInput: () => { centerTransition = null; },
  canRotate: isRotationAllowed,
  onRotationBlocked: () => notifier.show(`A forgatás ${MAX_ROTATION_TIME_STEP}× feletti idősebességnél le van tiltva.`),
});

const motionMeter = createMotionMeter(simulation.shipVelocity, shipRotation);
const motionReading = { acceleration: new THREE.Vector3(), angularVelocity: new THREE.Vector3() };
const targetReading = { id: '', name: '', distanceKm: 0, direction: new THREE.Vector3() };
const thrustScratch = new THREE.Vector3();
const trackVelocityScratch = new THREE.Vector3();
const trackThrustScratch = new THREE.Vector3();
const targetVelocityScratch = new THREE.Vector3();
const relativeVelocityScratch = new THREE.Vector3();
const inverseShipRotationScratch = new THREE.Quaternion();
const shipTurnScratch = new THREE.Quaternion();
const previousShipRotationScratch = new THREE.Quaternion();
const previousAngularVelocityScratch = new THREE.Vector3();
const rotationScratch = new THREE.Vector3();
const turnAxisScratch = new THREE.Vector3();
const jumpLookTargetScratch = new THREE.Vector3();
const jumpTargetRotationScratch = new THREE.Quaternion();
const centerTargetRotationScratch = new THREE.Quaternion();
const centerLookMatrixScratch = new THREE.Matrix4();
const centerOrigin = new THREE.Vector3();
let lastFrame = performance.now();
let previousSimulationTime = simulation.elapsedSeconds;
let uiUpdateElapsed = 0;
let brakeStrength = 0;

function animate(now: number): void {
  requestAnimationFrame(animate);
  const realDelta = (now - lastFrame) / 1000;
  const delta = Math.min(realDelta, 0.05);
  lastFrame = now;

  let centerViewTransition: CenterTransition | null = null;
  controls.update(delta, now);
  if (jumpPreparation && !controls.isViewResetting && !viewTransition) {
    const { destination, durationMs, targetName } = jumpPreparation;
    jumpPreparation = null;
    controls.unlockViewInput();
    sounds.startJump(now, durationMs);
    jumpTransition = {
      startedAt: now,
      durationMs,
      previousFrameAt: now,
      startPosition: simulation.shipPosition.clone(),
      previousPosition: simulation.shipPosition.clone(),
      startRotation: shipRotation.clone().multiply(controls.viewRotation),
      startShipRotation: shipRotation.clone(),
      destination,
    };
    dashboard.setJumping(true, targetName, durationMs);
  }
  const activeJump = jumpTransition;
  const input = controls.getInput(shipRotation);
  const rotation = rotationScratch.set(0, 0, 0);
  if (!activeJump && !jumpPreparation && !simulation.paused) {
    if (centerTransition && (controls.rotationInput.lengthSq() > 0 || controls.rotationBrake)) centerTransition = null;
    if (!centerTransition || centerTransition.braking) {
      advanceShipRotation(delta * getRotationTimeStep(), controls.rotationInput, controls.rotationBrake || !!centerTransition, rotation);
    }
    if (controls.rotationBrake && shipAngularVelocity.lengthSq() === 0) controls.cancelRotationBrake();
    controls.getInput(shipRotation);
  }
  if (!controls.rotationBrake) silentRotationBrake = false;
  const thrust = thrustScratch.set(0, 0, 0);
  if (!activeJump && !jumpPreparation && !simulation.paused) {
    thrust.copy(input.thrustDirection).multiplyScalar(0.018 * (input.boost ? 4 : 1));
    const speed = simulation.shipVelocity.length();
    if (input.brake && speed > 0) {
      thrust.addScaledVector(simulation.shipVelocity, -0.035 / speed);
    }
  }
  if (activeJump) advanceJumpTransition(activeJump, now);
  else if (!jumpPreparation) advanceSimulation(simulation, delta, input);

  trackThrustScratch.set(0, 0, 0);
  if (!activeJump && trackTransition) {
    const targetVelocity = getTargetVelocity(simulation, trackTransition.targetId);
    if (!targetVelocity) {
      console.error(`Nem található a követendő célpont: ${trackTransition.targetId}`);
      trackTransition = null;
    } else {
      trackVelocityScratch.copy(simulation.shipVelocity);
      trackTransition.progress = advanceVelocityTrack(
        simulation.shipVelocity,
        targetVelocity,
        trackTransition.progress,
        (now - trackTransition.startedAt) / TRACK_DURATION_MS,
      );
      if (realDelta > 0) {
        trackThrustScratch.subVectors(simulation.shipVelocity, trackVelocityScratch)
          .divideScalar(realDelta);
      }
      if (trackTransition.progress >= 1) trackTransition = null;
    }
  }

  space.camera.position.copy(simulation.shipPosition).divideScalar(KM_PER_UNIT);
  if (!activeJump && centerTransition) {
    const transition = centerTransition;
    if (transition.braking && shipAngularVelocity.lengthSq() === 0) {
      transition.braking = false;
      transition.startedAt = now;
      transition.startRotation.copy(shipRotation);
      transition.startViewRotation.copy(space.camera.quaternion);
      const target = getTargetTelemetry(simulation, transition.targetId, targetReading);
      if (target) transition.durationMs = getCenterDurationMs(target.direction);
    }
    if (!transition.braking) {
      const target = getTargetTelemetry(simulation, transition.targetId, targetReading);
      const progress = (now - transition.startedAt) / transition.durationMs;
      previousShipRotationScratch.copy(shipRotation);
      previousAngularVelocityScratch.copy(shipAngularVelocity);
      if (!target || !turnCameraTowards(space.camera, transition.startRotation, target.direction, progress)) {
        console.error(`Nem lehet a célpont felé fordulni: ${transition.targetId}`);
        centerTransition = null;
      } else {
        shipRotation.copy(space.camera.quaternion);
        updateAngularVelocityFromRotation(delta);
        if (progress >= 1) {
          shipAngularVelocity.set(0, 0, 0);
          centerTransition = null;
        }
        if (delta > 0) {
          rotation.subVectors(shipAngularVelocity, previousAngularVelocityScratch)
            .divideScalar(SHIP_TURN_ACCELERATION * delta).clampLength(0, 1);
        }
        // Keep the camera's own centering transition in sync with the ship.
        centerViewTransition = transition;
      }
    }
  }
  if (activeJump) {
    const direction = jumpLookTargetScratch.subVectors(activeJump.destination.targetPosition, simulation.shipPosition);
    if (direction.lengthSq() > 1e-12) {
      jumpTargetRotationScratch.setFromRotationMatrix(centerLookMatrixScratch.lookAt(centerOrigin, direction, space.camera.up));
      const progress = Math.min((now - activeJump.startedAt) / Math.min(JUMP_TURN_DURATION_MS, activeJump.durationMs), 1);
      shipRotation.copy(activeJump.startShipRotation).slerp(jumpTargetRotationScratch, smootherStep(progress));
    }
  }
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
    const turnProgress = Math.min((now - activeJump.startedAt) / Math.min(JUMP_TURN_DURATION_MS, activeJump.durationMs), 1);
    const easedTurn = smootherStep(turnProgress);
    const targetRotation = jumpTargetRotationScratch.copy(space.camera.quaternion);
    space.camera.quaternion.copy(activeJump.startRotation).slerp(targetRotation, easedTurn);
    controls.setWorldViewRotation(space.camera.quaternion, shipRotation);
  } else if (centerViewTransition) {
    const target = getTargetTelemetry(simulation, centerViewTransition.targetId, targetReading);
    const progress = (now - centerViewTransition.startedAt) / centerViewTransition.durationMs;
    if (target && turnCameraTowards(space.camera, centerViewTransition.startViewRotation, target.direction, progress)) {
      controls.setWorldViewRotation(space.camera.quaternion, shipRotation);
    }
  }
  if (activeJump) thrust.set(0, 0, -0.018);
  else {
    thrust.add(trackThrustScratch).applyQuaternion(inverseShipRotationScratch.copy(shipRotation).invert());
  }
  updateStarshipEngines(starship, thrust, rotation, input.boost && !activeJump, now, !!activeJump);
  sounds.setEngine(!document.hidden && !activeJump && (thrust.lengthSq() > 0 || (!silentRotationBrake && rotation.lengthSq() > 0)), input.boost);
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
  syncEarthRotation(space, simulation.elapsedSeconds);
  updateSunTexture(space);
  dashboard.updateBodyLabels(space);
  const target = getTargetTelemetry(simulation, selectedTargetId, targetReading);
  if (velocityVectors.visible) {
    const targetVelocity = target && getTargetVelocity(simulation, target.id, targetVelocityScratch);
    velocityVectors.update(
      simulation.shipPosition,
      space.camera,
      externalViewProgress >= EXTERNAL_VIEW_THRESHOLD,
      targetVelocity ? relativeVelocityScratch.subVectors(simulation.shipVelocity, targetVelocity) : null,
      target?.name ?? null,
    );
  }
  dashboard.updateTargetGuide(target, space.camera);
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

function getCenterDurationMs(direction: THREE.Vector3): number {
  centerTargetRotationScratch.setFromRotationMatrix(centerLookMatrixScratch.lookAt(centerOrigin, direction, space.camera.up));
  const angle = shipRotation.angleTo(centerTargetRotationScratch);
  return Math.max(
    JUMP_TURN_DURATION_MS,
    1000 * 1.875 * angle / SHIP_TURN_SPEED,
    1000 * Math.sqrt(5.774 * angle / SHIP_TURN_ACCELERATION),
  );
}

function advanceShipRotation(
  delta: number, input: THREE.Vector3, braking: boolean, torque: THREE.Vector3,
): void {
  if (delta <= 0) return;
  previousAngularVelocityScratch.copy(shipAngularVelocity);
  if (braking) {
    const speed = shipAngularVelocity.length();
    brakeStrength = Math.min(brakeStrength + SHIP_BRAKE_RAMP * delta, 1);
    const reduction = Math.min(
      speed * (1 - Math.exp(-SHIP_BRAKE_RESPONSE * delta)),
      SHIP_TURN_ACCELERATION * brakeStrength * delta,
    );
    if (speed - reduction <= SHIP_BRAKE_STOP_SPEED) {
      shipAngularVelocity.set(0, 0, 0);
      brakeStrength = 0;
    }
    else shipAngularVelocity.multiplyScalar(1 - reduction / speed);
  } else {
    brakeStrength = 0;
    shipAngularVelocity.addScaledVector(input, SHIP_TURN_ACCELERATION * delta).clampLength(0, SHIP_TURN_SPEED);
  }
  torque.subVectors(shipAngularVelocity, previousAngularVelocityScratch)
    .divideScalar(SHIP_TURN_ACCELERATION * delta).clampLength(0, 1);
  turnAxisScratch.addVectors(previousAngularVelocityScratch, shipAngularVelocity).multiplyScalar(0.5);
  const speed = turnAxisScratch.length();
  if (speed > 0) {
    shipTurnScratch.setFromAxisAngle(turnAxisScratch.multiplyScalar(1 / speed), speed * delta);
    shipRotation.multiply(shipTurnScratch).normalize();
  }
}

function updateAngularVelocityFromRotation(delta: number): void {
  if (delta <= 0) return;
  shipTurnScratch.copy(previousShipRotationScratch).invert().multiply(shipRotation).normalize();
  if (shipTurnScratch.w < 0) {
    shipTurnScratch.set(-shipTurnScratch.x, -shipTurnScratch.y, -shipTurnScratch.z, -shipTurnScratch.w);
  }
  const axisLength = Math.hypot(shipTurnScratch.x, shipTurnScratch.y, shipTurnScratch.z);
  if (axisLength < 1e-10) {
    shipAngularVelocity.set(0, 0, 0);
    return;
  }
  const angle = 2 * Math.atan2(axisLength, shipTurnScratch.w);
  shipAngularVelocity.set(shipTurnScratch.x, shipTurnScratch.y, shipTurnScratch.z)
    .multiplyScalar(angle / (axisLength * delta));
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
