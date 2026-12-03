import * as THREE from 'three';

const lookMatrix = new THREE.Matrix4();
const lookTarget = new THREE.Vector3();
const targetRotation = new THREE.Quaternion();

export function smootherStep(progress: number): number {
  return progress ** 3 * (progress * (progress * 6 - 15) + 10);
}

export function turnCameraTowards(
  camera: THREE.Camera,
  startRotation: THREE.Quaternion,
  direction: THREE.Vector3,
  progress: number,
): boolean {
  if (direction.lengthSq() < 1e-12) return false;
  lookTarget.copy(camera.position).add(direction);
  targetRotation.setFromRotationMatrix(lookMatrix.lookAt(camera.position, lookTarget, camera.up));
  camera.quaternion.copy(startRotation).slerp(targetRotation, smootherStep(THREE.MathUtils.clamp(progress, 0, 1)));
  return true;
}
