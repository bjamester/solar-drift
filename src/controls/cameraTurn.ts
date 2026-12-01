import * as THREE from 'three';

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
  const targetRotation = new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().lookAt(camera.position, camera.position.clone().add(direction), camera.up),
  );
  camera.quaternion.copy(startRotation).slerp(targetRotation, smootherStep(THREE.MathUtils.clamp(progress, 0, 1)));
  return true;
}
