import * as THREE from 'three';
import { smootherStep } from './cameraTurn';

export function advanceVelocityTrack(
  velocity: THREE.Vector3,
  targetVelocity: THREE.Vector3,
  previousProgress: number,
  progress: number,
): number {
  const easedProgress = THREE.MathUtils.clamp(smootherStep(THREE.MathUtils.clamp(progress, 0, 1)), 0, 1);
  const fraction = previousProgress >= 1
    ? 1
    : THREE.MathUtils.clamp((easedProgress - previousProgress) / (1 - previousProgress), 0, 1);
  velocity.lerp(targetVelocity, fraction);
  return easedProgress;
}
