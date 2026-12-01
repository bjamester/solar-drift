import * as THREE from 'three';
import type { FlightInput } from '../simulation/physics';

type FlightControlCallbacks = {
  onPointerLockChange: (locked: boolean) => void;
  onPointerLockUnavailable: () => void;
  onThrustKeyDown: () => void;
};

export type FlightControls = {
  getInput: () => FlightInput;
  isPointerLocked: () => boolean;
  dispose: () => void;
};

export function createFlightControls(
  camera: THREE.Camera,
  canvas: HTMLCanvasElement,
  callbacks: FlightControlCallbacks,
): FlightControls {
  const keys = new Set<string>();
  let pointerLocked = false;
  let dragging = false;
  let lastMouseX = 0;
  let lastMouseY = 0;

  const onCanvasClick = (): void => {
    if (pointerLocked) return;
    canvas.requestPointerLock().catch(callbacks.onPointerLockUnavailable);
  };

  const onPointerDown = (event: PointerEvent): void => {
    if (pointerLocked) return;
    dragging = true;
    lastMouseX = event.clientX;
    lastMouseY = event.clientY;
  };

  const onPointerUp = (): void => {
    dragging = false;
  };

  const onPointerLockChange = (): void => {
    pointerLocked = document.pointerLockElement === canvas;
    callbacks.onPointerLockChange(pointerLocked);
  };

  const onMouseMove = (event: MouseEvent): void => {
    if (!pointerLocked && !dragging) return;
    const movementX = pointerLocked ? event.movementX : event.clientX - lastMouseX;
    const movementY = pointerLocked ? event.movementY : event.clientY - lastMouseY;
    lastMouseX = event.clientX;
    lastMouseY = event.clientY;
    camera.rotation.y -= movementX * 0.0022;
    camera.rotation.x = THREE.MathUtils.clamp(
      camera.rotation.x - movementY * 0.0022,
      -Math.PI * 0.49,
      Math.PI * 0.49,
    );
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
      event.preventDefault();
    }
    if (!event.repeat && ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'Space', 'ControlLeft', 'ControlRight', 'KeyX'].includes(event.code)) {
      callbacks.onThrustKeyDown();
    }
    keys.add(event.code);
    if (event.code === 'Escape') keys.clear();
  };

  const onKeyUp = (event: KeyboardEvent): void => {
    keys.delete(event.code);
  };

  const onBlur = (): void => keys.clear();

  canvas.addEventListener('click', onCanvasClick);
  canvas.addEventListener('pointerdown', onPointerDown);
  document.addEventListener('pointerup', onPointerUp);
  document.addEventListener('pointerlockchange', onPointerLockChange);
  document.addEventListener('mousemove', onMouseMove);
  document.addEventListener('keydown', onKeyDown);
  document.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);

  return {
    getInput: () => {
      const direction = new THREE.Vector3();
      const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
      if (keys.has('KeyW')) direction.add(forward);
      if (keys.has('KeyS')) direction.sub(forward);
      if (keys.has('KeyD')) direction.add(right);
      if (keys.has('KeyA')) direction.sub(right);
      if (keys.has('Space')) direction.add(up);
      if (keys.has('ControlLeft') || keys.has('ControlRight')) direction.sub(up);
      if (direction.lengthSq() > 0) direction.normalize();

      return {
        thrustDirection: direction,
        boost: keys.has('ShiftLeft') || keys.has('ShiftRight'),
        brake: keys.has('KeyX'),
      };
    },
    isPointerLocked: () => pointerLocked,
    dispose: () => {
      canvas.removeEventListener('click', onCanvasClick);
      canvas.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('pointerup', onPointerUp);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    },
  };
}
