import * as THREE from 'three';

export type MotionReading = {
  acceleration: THREE.Vector3;
  angularVelocity: THREE.Vector3;
};

export function createMotionMeter(initialVelocity: THREE.Vector3, initialRotation: THREE.Quaternion) {
  const previousVelocity = initialVelocity.clone();
  const previousRotation = initialRotation.clone();

  return {
    sample: (
      velocity: THREE.Vector3,
      rotation: THREE.Quaternion,
      realDelta: number,
      simulationDelta: number,
      jumping: boolean,
    ): MotionReading => {
      const acceleration = new THREE.Vector3();
      const angularVelocity = new THREE.Vector3();
      if (realDelta > 0 && realDelta <= 0.25) {
        const velocityDelta = new THREE.Vector3().subVectors(velocity, previousVelocity);
        const velocityTime = jumping || simulationDelta <= 0 ? realDelta : simulationDelta;
        acceleration.copy(velocityDelta).divideScalar(velocityTime).applyQuaternion(rotation.clone().invert());

        const change = previousRotation.clone().invert().multiply(rotation).normalize();
        if (change.w < 0) change.set(-change.x, -change.y, -change.z, -change.w);
        const axisLength = Math.hypot(change.x, change.y, change.z);
        if (axisLength > 1e-10) {
          const angle = 2 * Math.atan2(axisLength, change.w);
          angularVelocity.set(change.x, change.y, change.z).multiplyScalar(angle / (axisLength * realDelta));
        }
      }
      previousVelocity.copy(velocity);
      previousRotation.copy(rotation);
      return { acceleration, angularVelocity };
    },
  };
}
