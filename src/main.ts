import * as THREE from 'three';
import './style.css';
import { createSounds } from './audio/sounds';
import { createFlightControls } from './controls/flightControls';
import { createSpaceScene, resizeSpaceScene, syncBodyMeshes } from './scene/createScene';
import { createShipView } from './scene/shipView';
import {
  createSimulation,
  advanceSimulation,
  getJumpDurationMs,
  getJumpDestination,
  getTargetTelemetry,
  getTelemetry,
} from './simulation/physics';
import type { Dashboard } from './ui/dashboard';
import { createDashboard } from './ui/dashboard';
import { JUMP_TURN_DURATION_MS, KM_PER_UNIT } from './simulation/constants';
import type { JumpDestination } from './simulation/physics';

type JumpTransition = {
  startedAt: number;
  durationMs: number;
  previousFrameAt: number;
  startPosition: THREE.Vector3;
  previousPosition: THREE.Vector3;
  startRotation: THREE.Quaternion;
  destination: JumpDestination;
};

const app = document.querySelector<HTMLElement>('#space')!;
const blockStartupKeys = (event: KeyboardEvent): void => event.stopPropagation();
window.addEventListener('keydown', blockStartupKeys, true);
const canvas = document.createElement('canvas');
canvas.setAttribute('aria-label', 'Naprendszer 3D-s nézete. Kattints a vezetéshez.');
app.prepend(canvas);

const simulation = createSimulation();
const sounds = createSounds();
const space = createSpaceScene(canvas);
const shipView = createShipView(space.camera.aspect);
const earthPosition = simulation.bodyPositions.get('earth')!;
space.camera.position.copy(simulation.shipPosition).divideScalar(KM_PER_UNIT);
space.camera.lookAt(earthPosition.clone().divideScalar(KM_PER_UNIT));
space.camera.rotation.y = -0.28;
syncBodyMeshes(space, simulation.bodyPositions);

let selectedTargetId: string | null = null;
let jumpTransition: JumpTransition | null = null;
let externalView = false;
let soundEnabled = true;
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
  },
  onViewToggle: () => {
    externalView = !externalView;
    dashboard.setExternalView(externalView);
  },
  onJump: (targetId, fast) => {
    if (jumpTransition) return;
    const destination = getJumpDestination(simulation, targetId);
    if (!destination) return;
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
});

let lastFrame = performance.now();
let uiUpdateElapsed = 0;

function animate(now: number): void {
    requestAnimationFrame(animate);
  const delta = Math.min((now - lastFrame) / 1000, 0.05);
  lastFrame = now;

  const activeJump = jumpTransition;
  const input = controls.getInput();
  const thrust = new THREE.Vector3();
  if (!activeJump && !simulation.paused) {
    thrust.copy(input.thrustDirection).multiplyScalar(0.018 * (input.boost ? 4 : 1));
    if (input.brake && simulation.shipVelocity.lengthSq() > 0) {
      thrust.addScaledVector(simulation.shipVelocity.clone().normalize(), -0.035);
    }
    thrust.applyQuaternion(space.camera.quaternion.clone().invert());
  }
  shipView.update(thrust, input.boost, now);
  sounds.setEngine(!document.hidden && thrust.lengthSq() > 0, input.boost);
  if (activeJump) advanceJumpTransition(activeJump, now);
  else advanceSimulation(simulation, delta, input);

  space.camera.position.copy(simulation.shipPosition).divideScalar(KM_PER_UNIT);
  if (activeJump) {
    space.camera.lookAt(activeJump.destination.targetPosition.clone().divideScalar(KM_PER_UNIT));
    const turnProgress = Math.min((now - activeJump.startedAt) / JUMP_TURN_DURATION_MS, 1);
    const easedTurn = smootherStep(turnProgress);
    const targetRotation = space.camera.quaternion.clone();
    space.camera.quaternion.copy(activeJump.startRotation).slerp(targetRotation, easedTurn);
  }
  syncBodyMeshes(space, simulation.bodyPositions);
  dashboard.updateTargetGuide(
    getTargetTelemetry(simulation, selectedTargetId),
    space.camera,
  );
  space.sun.rotation.y += delta * 0.025;
  space.stars.rotation.y += delta * 0.00015;
  space.renderer.render(space.scene, space.camera);
  shipView.render(space.renderer, externalView);

  uiUpdateElapsed += delta;
  if (uiUpdateElapsed > 0.1) {
    dashboard.updateTelemetry(getTelemetry(simulation, selectedTargetId));
    uiUpdateElapsed = 0;
  }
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

function smootherStep(progress: number): number {
  return progress ** 3 * (progress * (progress * 6 - 15) + 10);
}

window.addEventListener('resize', () => {
  resizeSpaceScene(space);
  shipView.resize(space.camera.aspect);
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

dashboard.updateTelemetry(getTelemetry(simulation));
dashboard.updateTargetGuide(null, space.camera);
requestAnimationFrame((now) => {
  lastFrame = now;
  animate(now);
  app.inert = false;
  window.removeEventListener('keydown', blockStartupKeys, true);
  document.querySelector('#startup-screen')!.remove();
});
