import * as THREE from 'three';
import { smootherStep } from './cameraTurn';
import type { FlightInput } from '../simulation/physics';

type FlightControlCallbacks = {
  onPointerLockChange: (locked: boolean) => void;
  onPointerLockUnavailable: () => void;
  onThrustKeyDown: () => void;
  onViewInput: () => void;
  canRotate: () => boolean;
  onRotationBlocked: () => void;
};

export type FlightControls = {
  rotationInput: THREE.Vector3;
  rotationBrake: boolean;
  viewRotation: THREE.Quaternion;
  viewOffset: THREE.Vector3;
  readonly isViewResetting: boolean;
  getInput: (shipRotation: THREE.Quaternion) => FlightInput;
  update: (delta: number, now: number) => void;
  resetView: (now: number, lockInput: boolean) => void;
  unlockViewInput: () => void;
  setExternal: (external: boolean, now: number) => void;
  setWorldViewRotation: (world: THREE.Quaternion, shipRotation: THREE.Quaternion) => void;
  startRotationBrake: () => void;
  cancelRotationBrake: () => void;
  dispose: () => void;
};

const CHASE_OFFSET = new THREE.Vector3(0, 30, 88);
const VIEW_RESET_MS = 1_000;
const MIN_FOV = 20;
const MAX_FOV = 90;
const MAX_EXTERNAL_FOV = THREE.MathUtils.radToDeg(2 * Math.atan(4 * Math.tan(THREE.MathUtils.degToRad(MAX_FOV / 2))));

export function createFlightControls(
  camera: THREE.PerspectiveCamera,
  canvas: HTMLCanvasElement,
  callbacks: FlightControlCallbacks,
): FlightControls {
  const keys = new Set<string>();
  const input: FlightInput = { thrustDirection: new THREE.Vector3(), boost: false, brake: false };
  const rotationInput = new THREE.Vector3();
  const viewRotation = new THREE.Quaternion();
  const viewOffset = CHASE_OFFSET.clone();
  const startRotation = new THREE.Quaternion();
  const targetRotation = new THREE.Quaternion();
  const startOffset = new THREE.Vector3();
  const lookMatrix = new THREE.Matrix4();
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const orbitRotation = new THREE.Quaternion();
  const orbitAxis = new THREE.Vector3();
  const inverseShipRotation = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const origin = new THREE.Vector3();
  const defaultFov = camera.fov;
  let external = false;
  let resetStartedAt: number | null = null;
  let viewInputLocked = false;
  let startFov = defaultFov;
  let targetFov = defaultFov;
  let pointerLocked = false;
  let dragging = false;
  let lastMouseX = 0;
  let lastMouseY = 0;
  let zoomIn = false;
  let zoomOut = false;
  let rotationBrake = false;

  const setFov = (fov: number, maxFov = external ? MAX_EXTERNAL_FOV : MAX_FOV): void => {
    const next = THREE.MathUtils.clamp(fov, MIN_FOV, maxFov);
    if (camera.fov === next) return;
    camera.fov = next;
    camera.updateProjectionMatrix();
  };

  const resetView = (now: number, resetZoom: boolean): void => {
    startRotation.copy(viewRotation);
    startOffset.copy(viewOffset);
    startFov = camera.fov;
    targetFov = resetZoom ? defaultFov : Math.min(startFov, external ? MAX_EXTERNAL_FOV : MAX_FOV);
    if (external) targetRotation.setFromRotationMatrix(lookMatrix.lookAt(CHASE_OFFSET, origin, up));
    else targetRotation.identity();
    resetStartedAt = now;
    callbacks.onViewInput();
  };

  const onCanvasClick = (): void => {
    if (!pointerLocked) canvas.requestPointerLock().catch(callbacks.onPointerLockUnavailable);
  };
  const onPointerDown = (event: PointerEvent): void => {
    if (pointerLocked || viewInputLocked) return;
    dragging = true;
    lastMouseX = event.clientX;
    lastMouseY = event.clientY;
  };
  const onPointerUp = (): void => { dragging = false; };
  const onPointerLockChange = (): void => {
    pointerLocked = document.pointerLockElement === canvas;
    callbacks.onPointerLockChange(pointerLocked);
  };
  const onMouseMove = (event: MouseEvent): void => {
    if (viewInputLocked) return;
    if (!pointerLocked && !dragging) return;
    const movementX = pointerLocked ? event.movementX : event.clientX - lastMouseX;
    const movementY = pointerLocked ? event.movementY : event.clientY - lastMouseY;
    lastMouseX = event.clientX;
    lastMouseY = event.clientY;
    if (!movementX && !movementY) return;
    resetStartedAt = null;
    callbacks.onViewInput();
    if (external && event.shiftKey) {
      orbitRotation.setFromAxisAngle(up, -movementX * 0.0022);
      viewOffset.applyQuaternion(orbitRotation);
      viewRotation.premultiply(orbitRotation);
      orbitAxis.set(1, 0, 0).applyQuaternion(viewRotation);
      orbitRotation.setFromAxisAngle(orbitAxis, -movementY * 0.0022);
      viewOffset.applyQuaternion(orbitRotation);
      viewRotation.premultiply(orbitRotation);
    } else {
      euler.setFromQuaternion(viewRotation, 'YXZ');
      euler.y -= movementX * 0.0022;
      euler.x = THREE.MathUtils.clamp(euler.x - movementY * 0.0022, -Math.PI * 0.49, Math.PI * 0.49);
      viewRotation.setFromEuler(euler);
    }
  };
  const onWheel = (event: WheelEvent): void => {
    event.preventDefault();
    if (viewInputLocked) return;
    resetStartedAt = null;
    setFov(camera.fov + event.deltaY * (event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 0.8 : 0.05));
  };
  const onKeyDown = (event: KeyboardEvent): void => {
    const target = event.target;
    if (target instanceof HTMLElement && (target.isContentEditable || target.closest('input, textarea, select, [role="combobox"], [role="listbox"]'))) return;
    if ((event.code === 'Enter' || event.code === 'Space') && target instanceof HTMLElement && target.closest('button, a')) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code.startsWith('Arrow') || event.code === 'Space') event.preventDefault();
    if (viewInputLocked) return;
    if (event.code === 'Enter' && !event.repeat) {
      event.preventDefault();
      resetView(performance.now(), true);
      return;
    }
    if (event.code === 'Space' && !event.repeat) rotationBrake = true;
    if (event.code.startsWith('Arrow')) {
      if (!callbacks.canRotate()) {
        if (!event.repeat) callbacks.onRotationBlocked();
        return;
      }
      if (!event.repeat) rotationBrake = false;
    }
    if (!event.repeat && ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'KeyE', 'KeyX', 'KeyB', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
      callbacks.onThrustKeyDown();
    }
    if (event.key.toLowerCase() === 'u') zoomIn = true;
    if (event.key.toLowerCase() === 'z') zoomOut = true;
    keys.add(event.code);
    if (event.code === 'Escape') {
      keys.clear();
      zoomIn = false;
      zoomOut = false;
    }
  };
  const onKeyUp = (event: KeyboardEvent): void => {
    keys.delete(event.code);
    if (event.key.toLowerCase() === 'u') zoomIn = false;
    if (event.key.toLowerCase() === 'z') zoomOut = false;
  };
  const onBlur = (): void => {
    keys.clear();
    zoomIn = false;
    zoomOut = false;
    dragging = false;
  };

  canvas.addEventListener('click', onCanvasClick);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  document.addEventListener('pointerup', onPointerUp);
  document.addEventListener('pointerlockchange', onPointerLockChange);
  document.addEventListener('mousemove', onMouseMove);
  document.addEventListener('keydown', onKeyDown);
  document.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);

  return {
    rotationInput,
    get rotationBrake() { return rotationBrake; },
    get isViewResetting() { return resetStartedAt !== null; },
    viewRotation,
    viewOffset,
    getInput: (shipRotation) => {
      const shift = keys.has('ShiftLeft') || keys.has('ShiftRight');
      input.thrustDirection.set(
        Number(keys.has('KeyD')) - Number(keys.has('KeyA')),
        Number(keys.has('KeyE')) - Number(keys.has('KeyX')),
        Number(keys.has('KeyS')) - Number(keys.has('KeyW')),
      ).applyQuaternion(shipRotation);
      if (input.thrustDirection.lengthSq() > 0) input.thrustDirection.normalize();
      const horizontal = Number(keys.has('ArrowLeft')) - Number(keys.has('ArrowRight'));
      rotationInput.set(
        Number(keys.has('ArrowDown')) - Number(keys.has('ArrowUp')),
        shift ? 0 : horizontal,
        shift ? horizontal : 0,
      ).clampLength(0, 1);
      if (rotationBrake || !callbacks.canRotate()) rotationInput.set(0, 0, 0);
      input.boost = shift;
      input.brake = keys.has('KeyB');
      return input;
    },
    update: (delta, now) => {
      if (zoomIn !== zoomOut) {
        resetStartedAt = null;
        setFov(camera.fov + (zoomIn ? -1 : 1) * 40 * delta);
      }
      if (resetStartedAt === null) return;
      const progress = THREE.MathUtils.clamp((now - resetStartedAt) / VIEW_RESET_MS, 0, 1);
      const eased = smootherStep(progress);
      viewRotation.copy(startRotation).slerp(targetRotation, eased);
      viewOffset.copy(startOffset).lerp(CHASE_OFFSET, eased);
      setFov(THREE.MathUtils.lerp(startFov, targetFov, eased), MAX_EXTERNAL_FOV);
      if (progress === 1) resetStartedAt = null;
    },
    resetView: (now, lockInput) => {
      viewInputLocked = lockInput;
      if (lockInput) {
        keys.clear();
        zoomIn = false;
        zoomOut = false;
        dragging = false;
      }
      resetView(now, true);
    },
    unlockViewInput: () => { viewInputLocked = false; },
    setExternal: (value, now) => {
      external = value;
      resetView(now, false);
    },
    setWorldViewRotation: (world, shipRotation) => {
      resetStartedAt = null;
      viewRotation.copy(inverseShipRotation.copy(shipRotation).invert()).multiply(world);
    },
    startRotationBrake: () => { rotationBrake = true; },
    cancelRotationBrake: () => { rotationBrake = false; },
    dispose: () => {
      canvas.removeEventListener('click', onCanvasClick);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('wheel', onWheel);
      document.removeEventListener('pointerup', onPointerUp);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    },
  };
}
