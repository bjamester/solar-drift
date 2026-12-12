import * as THREE from 'three';
import { KM_PER_UNIT } from '../simulation/constants';

const MAX_ARROW_LENGTH_PX = 140;
const MIN_ARROW_SPEED_KM_S = 0.0005;
const MIN_SPEED_SCALE_KM_S = 0.01;
const LABEL_GAP_PX = 10;
const speedFormatter = new Intl.NumberFormat('hu-HU', { maximumSignificantDigits: 4 });

const tenthsFormatter = new Intl.NumberFormat('hu-HU', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const wholeFormatter = new Intl.NumberFormat('hu-HU', { maximumFractionDigits: 0 });

function formatSpeed(speed: number): string {
  if (speed >= 1) return `${speedFormatter.format(speed)} km/s`;
  return `${speedFormatter.format(speed * 1_000)} m/s`;
}

function formatLabelSpeed(speed: number): string {
  const metersPerSecond = speed * 1_000;
  const text = metersPerSecond < 10 ? tenthsFormatter.format(metersPerSecond) : wholeFormatter.format(metersPerSecond);
  return `${text} m/s`;
}

function getSpeedScale(speed: number): number {
  const magnitude = 10 ** Math.floor(Math.log10(speed));
  const normalized = speed / magnitude;
  return Math.max(
    MIN_SPEED_SCALE_KM_S,
    magnitude * (normalized <= 1 ? 1 : speed >= 1 && normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10),
  );
}

export function createVelocityVectors(container: HTMLElement) {
  const marker = document.createElement('div');
  marker.className = 'velocity-vector velocity-vector--ship';
  marker.dataset.targetId = 'ship';
  const shaft = document.createElement('div');
  shaft.className = 'velocity-vector-shaft';
  const symbol = document.createElement('span');
  symbol.className = 'velocity-vector-symbol';
  const label = document.createElement('div');
  label.className = 'velocity-vector-label';
  const reading = document.createElement('span');
  const scaleLabel = document.createElement('small');
  label.append(reading, scaleLabel);
  marker.append(shaft, symbol, label);
  container.append(marker);

  const localPosition = new THREE.Vector3();
  const localVelocity = new THREE.Vector3();
  const projectedPosition = new THREE.Vector3();
  const inverseCameraRotation = new THREE.Quaternion();
  let visible = false;

  function positionLabel(x: number, y: number, dx: number, dy: number, hasArrow: boolean): void {
    let alignLeft = x >= window.innerWidth * 0.4;
    let gap = 0;
    let above = hasArrow ? dy >= 0 : y > 60;
    if ((above && y < 60) || (!above && y > window.innerHeight - 60)) {
      const sideLeft = dx >= 0;
      const availableWidth = sideLeft ? x - LABEL_GAP_PX - 8 : window.innerWidth - x - LABEL_GAP_PX - 8;
      if (!hasArrow || availableWidth >= 80) {
        above = !above;
        if (hasArrow) {
          alignLeft = sideLeft;
          gap = LABEL_GAP_PX;
        }
      }
    }
    label.style.left = alignLeft ? 'auto' : `${gap}px`;
    label.style.right = alignLeft ? `${gap}px` : 'auto';
    label.style.maxWidth = `${Math.max(0, (alignLeft ? x : window.innerWidth - x) - gap - 8)}px`;
    label.classList.toggle('velocity-vector-label--above', above);
  }

  return {
    get visible(): boolean { return visible; },
    toggle: (): void => {
      visible = !visible;
      container.hidden = !visible;
    },
    update: (
      shipPosition: THREE.Vector3,
      camera: THREE.PerspectiveCamera,
      external: boolean,
      relativeVelocity: THREE.Vector3 | null,
      targetName: string | null,
    ): void => {
      if (!visible) return;
      inverseCameraRotation.copy(camera.quaternion).invert();
      localPosition.copy(shipPosition).divideScalar(KM_PER_UNIT).sub(camera.position)
        .applyQuaternion(inverseCameraRotation);
      let screenAnchoredShip = !external;
      let x = window.innerWidth / 2;
      let y = window.innerHeight * 0.62;
      if (!screenAnchoredShip) {
        projectedPosition.copy(shipPosition).divideScalar(KM_PER_UNIT).project(camera);
        const inView = localPosition.z < 0 && Math.abs(projectedPosition.x) <= 1
          && Math.abs(projectedPosition.y) <= 1 && projectedPosition.z >= -1 && projectedPosition.z <= 1;
        if (inView) {
          x = (projectedPosition.x + 1) * window.innerWidth / 2;
          y = (1 - projectedPosition.y) * window.innerHeight / 2;
        } else screenAnchoredShip = true;
      }

      marker.style.translate = `${x}px ${y}px`;
      if (!relativeVelocity || !targetName) {
        shaft.hidden = true;
        symbol.hidden = true;
        label.hidden = false;
        positionLabel(x, y, 0, 0, false);
        reading.textContent = targetName ? 'Nem érhető el a célpont sebessége' : 'Válassz célpontot a mozgásvektorhoz';
        scaleLabel.hidden = true;
        return;
      }

      localVelocity.copy(relativeVelocity).applyQuaternion(inverseCameraRotation);
      const depth = screenAnchoredShip ? 1 : -localPosition.z;
      const dx = screenAnchoredShip ? localVelocity.x : localVelocity.x * depth + localPosition.x * localVelocity.z;
      const dy = screenAnchoredShip ? -localVelocity.y : -(localVelocity.y * depth + localPosition.y * localVelocity.z);
      const projectedSpeed = Math.hypot(dx, dy);
      const speed = relativeVelocity.length();
      const showDirection = speed >= MIN_ARROW_SPEED_KM_S;
      const axial = speed > 0 && projectedSpeed <= speed * Math.max(Math.abs(depth), 1e-12) * 1e-8;
      label.hidden = !showDirection;
      if (!showDirection) {
        shaft.hidden = true;
        symbol.hidden = true;
        return;
      }
      const scale = getSpeedScale(speed);
      const length = MAX_ARROW_LENGTH_PX * speed / scale;
      const angle = projectedSpeed > 0 ? Math.atan2(dy, dx) : 0;
      shaft.hidden = axial;
      shaft.style.width = `${length}px`;
      shaft.style.rotate = `${angle}rad`;
      symbol.hidden = !axial;
      const towardsCamera = screenAnchoredShip ? localVelocity.z > 0 : localVelocity.dot(localPosition) < 0;
      symbol.textContent = towardsCamera ? '⊙' : '⊗';
      positionLabel(x, y, dx, dy, !axial);
      const text = `${targetName} · ${formatLabelSpeed(speed)}`;
      if (reading.textContent !== text) reading.textContent = text;
      scaleLabel.hidden = false;
      const scaleText = `SKÁLA: ${formatSpeed(scale)}`;
      if (scaleLabel.textContent !== scaleText) scaleLabel.textContent = scaleText;
    },
  };
}
