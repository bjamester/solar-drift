import * as THREE from 'three';

export type MotionReading = {
  acceleration: THREE.Vector3;
  angularVelocity: THREE.Vector3;
};

export function createMotionMeter(initialVelocity: THREE.Vector3, initialRotation: THREE.Quaternion) {
  const previousVelocity = initialVelocity.clone();
  const previousRotation = initialRotation.clone();
  const inverseRotation = new THREE.Quaternion();
  const change = new THREE.Quaternion();

  return {
    sample: (
      velocity: THREE.Vector3,
      rotation: THREE.Quaternion,
      realDelta: number,
      simulationDelta: number,
      jumping: boolean,
      target: MotionReading = { acceleration: new THREE.Vector3(), angularVelocity: new THREE.Vector3() },
    ): MotionReading => {
      const { acceleration, angularVelocity } = target;
      acceleration.set(0, 0, 0);
      angularVelocity.set(0, 0, 0);
      if (realDelta > 0 && realDelta <= 0.25) {
        const velocityTime = jumping || simulationDelta <= 0 ? realDelta : simulationDelta;
        acceleration.subVectors(velocity, previousVelocity).divideScalar(velocityTime)
          .applyQuaternion(inverseRotation.copy(rotation).invert());

        change.copy(previousRotation).invert().multiply(rotation).normalize();
        if (change.w < 0) change.set(-change.x, -change.y, -change.z, -change.w);
        const axisLength = Math.hypot(change.x, change.y, change.z);
        if (axisLength > 1e-10) {
          const angle = 2 * Math.atan2(axisLength, change.w);
          angularVelocity.set(change.x, change.y, change.z).multiplyScalar(angle / (axisLength * realDelta));
        }
      }
      previousVelocity.copy(velocity);
      previousRotation.copy(rotation);
      return target;
    },
  };
}
