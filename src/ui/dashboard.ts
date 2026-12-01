import * as THREE from 'three';
import { TARGET_OBJECTS } from '../simulation/bodies';
import { TIME_STEPS } from '../simulation/constants';
import type { TargetTelemetry, Telemetry } from '../simulation/physics';

type DashboardCallbacks = {
  onTimeScaleChange: (index: number) => void;
  onPauseToggle: () => void;
  onSoundToggle: () => void;
  onViewToggle: () => void;
  onTargetChange: (targetId: string | null) => void;
  onJump: (targetId: string, fast: boolean) => void;
};

export type Dashboard = {
  updateTelemetry: (telemetry: Telemetry) => void;
  updateTargetGuide: (target: TargetTelemetry | null, camera: THREE.PerspectiveCamera) => void;
  setTimeScale: (index: number) => void;
  setPaused: (paused: boolean) => void;
  setPointerLocked: (locked: boolean) => void;
  setExternalView: (external: boolean) => void;
  setSoundEnabled: (enabled: boolean) => void;
  setJumping: (jumping: boolean, targetName?: string, durationMs?: number) => void;
  updateJumpProgress: (progress: number) => void;
  showDragFallback: () => void;
};

export function createDashboard(callbacks: DashboardCallbacks): Dashboard {
  const speedValue = document.querySelector<HTMLElement>('#speed-value')!;
  const speedBar = document.querySelector<HTMLElement>('#speed-bar')!;
  const nearestName = document.querySelector<HTMLElement>('#nearest-name')!;
  const nearestDistance = document.querySelector<HTMLElement>('#nearest-distance')!;
  const thrustState = document.querySelector<HTMLElement>('#thrust-state')!;
  const elapsedTime = document.querySelector<HTMLElement>('#elapsed-time')!;
  const coordinates = document.querySelector<HTMLElement>('#coordinates')!;
  const simDate = document.querySelector<HTMLElement>('#sim-date')!;
  const timeSpeedLabel = document.querySelector<HTMLElement>('#time-speed-label')!;
  const slider = document.querySelector<HTMLInputElement>('#time-speed')!;
  const pauseButton = document.querySelector<HTMLButtonElement>('#pause-toggle')!;
  const helpPanel = document.querySelector<HTMLElement>('#help-panel')!;
  const helpToggle = document.querySelector<HTMLButtonElement>('#help-toggle')!;
  const soundToggle = document.querySelector<HTMLButtonElement>('#sound-toggle')!;
  const soundLabel = document.querySelector<HTMLElement>('#sound-label')!;
  const viewToggle = document.querySelector<HTMLButtonElement>('#view-toggle')!;
  const viewLabel = document.querySelector<HTMLElement>('#view-label')!;
  const sceneHint = document.querySelector<HTMLElement>('#scene-hint')!;
  const sceneHintText = document.querySelector<HTMLElement>('#scene-hint-text')!;
  const flightState = document.querySelector<HTMLElement>('#flight-state')!;
  const targetSelect = document.querySelector<HTMLSelectElement>('#target-select')!;
  const targetClear = document.querySelector<HTMLButtonElement>('#target-clear')!;
  const targetJump = document.querySelector<HTMLButtonElement>('#target-jump')!;
  const targetDistance = document.querySelector<HTMLElement>('#target-distance')!;
  const targetGuide = document.querySelector<HTMLElement>('#target-guide')!;
  const targetGuideArrow = document.querySelector<HTMLElement>('#target-guide-arrow')!;
  const targetGuideName = document.querySelector<HTMLElement>('#target-guide-name')!;
  const targetGuideDistance = document.querySelector<HTMLElement>('#target-guide-distance')!;
  const viewfinder = document.querySelector<HTMLElement>('#viewfinder')!;
  const jumpOverlay = document.querySelector<HTMLElement>('#jump-overlay')!;
  const jumpTargetName = document.querySelector<HTMLElement>('#jump-target-name')!;
  const jumpProgress = document.querySelector<HTMLElement>('#jump-progress')!;
  const jumpProgressLabel = document.querySelector<HTMLElement>('#jump-progress-label')!;
  const jumpDurationLabel = document.querySelector<HTMLElement>('#jump-duration-label')!;

  let paused = false;
  let pointerLocked = false;
  let jumping = false;
  let timeScaleIndex = 1;
  let selectedTargetId: string | null = null;

  const setTimeScale = (index: number): void => {
    timeScaleIndex = Math.max(0, Math.min(TIME_STEPS.length - 1, index));
    slider.value = String(timeScaleIndex);
    timeSpeedLabel.textContent = `${TIME_STEPS[timeScaleIndex]}×`;
    document.querySelectorAll<HTMLButtonElement>('.time-shortcuts button').forEach((button) => {
      button.classList.toggle('selected', Number(button.dataset.speed) === timeScaleIndex);
    });
  };

  const setFlightState = (): void => {
    flightState.textContent = jumping
      ? 'UGRÁS AKTÍV'
      : paused
        ? 'SZÜNETELTETVE'
      : pointerLocked
        ? 'KORMÁNYZÁS AKTÍV'
        : 'FELFEDEZŐ MÓD';
  };

  const toggleHelp = (): void => {
    helpPanel.classList.toggle('hidden');
    helpToggle.setAttribute(
      'aria-label',
      helpPanel.classList.contains('hidden') ? 'Súgó megnyitása' : 'Súgó bezárása',
    );
  };

  const onSliderInput = (): void => callbacks.onTimeScaleChange(Number(slider.value));
  const onTargetChange = (): void => {
    const selectedTarget = TARGET_OBJECTS.find((target) => target.id === targetSelect.value);
    selectedTargetId = selectedTarget?.id ?? null;
    targetJump.disabled = selectedTargetId === null;
    callbacks.onTargetChange(selectedTargetId);
  };
  const onTargetClear = (): void => {
    targetSelect.value = '';
    selectedTargetId = null;
    targetJump.disabled = true;
    callbacks.onTargetChange(null);
    targetSelect.focus();
  };
  const onTargetJump = (event: MouseEvent): void => {
    if (selectedTargetId) callbacks.onJump(selectedTargetId, event.shiftKey);
  };
  const onPauseClick = (): void => callbacks.onPauseToggle();
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.target instanceof HTMLSelectElement) return;
    if (event.key === '?' || (event.code === 'Slash' && event.shiftKey)) toggleHelp();
    if (event.code === 'KeyP' && !jumping) callbacks.onPauseToggle();
    if (
      event.code === 'KeyV' && !event.repeat && !event.ctrlKey && !event.altKey && !event.metaKey
      && !(event.target instanceof HTMLInputElement)
      && !(event.target instanceof HTMLTextAreaElement)
      && !(event.target instanceof HTMLElement && event.target.isContentEditable)
    ) callbacks.onViewToggle();
    if (
      !jumping && !event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey
      && !(event.target instanceof HTMLInputElement)
      && !(event.target instanceof HTMLTextAreaElement)
      && !(event.target instanceof HTMLElement && event.target.isContentEditable)
      && /^[1-5]$/.test(event.key)
    ) {
      callbacks.onTimeScaleChange(Number(event.key) - 1);
    }
  };

  for (const target of TARGET_OBJECTS) {
    const option = document.createElement('option');
    option.value = target.id;
    option.textContent = target.name;
    targetSelect.append(option);
  }

  slider.addEventListener('input', onSliderInput);
  document.querySelectorAll<HTMLButtonElement>('.time-shortcuts button').forEach((button) => {
    button.addEventListener('click', () => callbacks.onTimeScaleChange(Number(button.dataset.speed)));
  });
  targetSelect.addEventListener('change', onTargetChange);
  targetClear.addEventListener('click', onTargetClear);
  targetJump.addEventListener('click', onTargetJump);
  pauseButton.addEventListener('click', onPauseClick);
  viewToggle.addEventListener('click', callbacks.onViewToggle);
  soundToggle.addEventListener('click', callbacks.onSoundToggle);
  helpToggle.addEventListener('click', toggleHelp);
  document.querySelector('#help-close')!.addEventListener('click', toggleHelp);
  document.addEventListener('keydown', onKeyDown);

  setTimeScale(timeScaleIndex);

  return {
    updateTelemetry: (telemetry) => {
      speedValue.textContent = jumping ? '—' : telemetry.speedKmPerSecond.toFixed(1);
      speedBar.style.width = jumping ? '0%' : `${Math.min(100, (telemetry.speedKmPerSecond / 80) * 100)}%`;
      nearestName.textContent = telemetry.nearestBodyName;
      nearestDistance.innerHTML = `${formatDistance(telemetry.nearestDistanceKm)} <small>km</small>`;
      thrustState.textContent = jumping ? 'UGRÁS' : telemetry.thrusting ? 'AKTÍV' : 'KÉSZENLÉT';
      thrustState.classList.toggle('muted-value', !jumping && !telemetry.thrusting);
      coordinates.textContent = `${telemetry.distanceAU.toFixed(2)} AU  ·  Ekliptika`;
      elapsedTime.textContent = formatElapsed(telemetry.elapsedSeconds);
      simDate.textContent = `NAP ${String(Math.floor(telemetry.elapsedSeconds / 86_400) + 1).padStart(3, '0')}`;
    },
    updateTargetGuide: (target, camera) => {
      if (!target) {
        targetDistance.textContent = 'NINCS CÉL';
        targetGuide.classList.add('hidden');
        return;
      }

      const distance = `${formatDistance(target.distanceKm)} km`;
      targetDistance.textContent = distance;
      targetGuideName.textContent = target.name;
      targetGuideDistance.textContent = distance;

      const bounds = viewfinder.getBoundingClientRect();
      const centerX = bounds.left + bounds.width / 2;
      const centerY = bounds.top + bounds.height / 2;
      const localDirection = target.direction.clone().applyQuaternion(camera.quaternion.clone().invert());
      const inFront = localDirection.z < -1e-5;
      const depth = Math.max(-localDirection.z, 1e-5);
      const halfFovTangent = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const ndcX = localDirection.x / (depth * halfFovTangent * camera.aspect);
      const ndcY = localDirection.y / (depth * halfFovTangent);
      const screenX = (ndcX + 1) * window.innerWidth / 2;
      const screenY = (1 - ndcY) * window.innerHeight / 2;
      const margin = 22;
      const isVisible = inFront
        && screenX >= bounds.left + margin
        && screenX <= bounds.right - margin
        && screenY >= bounds.top + margin
        && screenY <= bounds.bottom - margin;

      let bearingX: number;
      let bearingY: number;
      let x = screenX;
      let y = screenY;
      if (isVisible) {
        bearingX = screenX - centerX;
        bearingY = screenY - centerY;
      } else {
        bearingX = inFront ? screenX - centerX : -localDirection.x;
        bearingY = inFront ? screenY - centerY : localDirection.y;
        if (Math.hypot(bearingX, bearingY) < 1e-6) bearingY = 1;
        const scaleX = Math.abs(bearingX) > 1e-6
          ? (bounds.width / 2 - margin) / Math.abs(bearingX)
          : Number.POSITIVE_INFINITY;
        const scaleY = Math.abs(bearingY) > 1e-6
          ? (bounds.height / 2 - margin) / Math.abs(bearingY)
          : Number.POSITIVE_INFINITY;
        const scale = Math.min(scaleX, scaleY);
        x = centerX + bearingX * scale;
        y = centerY + bearingY * scale;
      }

      targetGuide.style.left = `${x}px`;
      targetGuide.style.top = `${y}px`;
      targetGuideArrow.style.transform = `rotate(${Math.atan2(bearingY, bearingX) * 180 / Math.PI}deg)`;
      targetGuide.classList.toggle('is-visible-target', isVisible);
      targetGuide.classList.toggle('label-left', x > bounds.right - 120);
      targetGuide.classList.toggle('label-up', y > bounds.bottom - 48);
      targetGuide.classList.remove('hidden');
    },
    setTimeScale,
    setPaused: (value) => {
      paused = value;
      pauseButton.classList.toggle('is-paused', paused);
      pauseButton.setAttribute('aria-label', paused ? 'Szimuláció folytatása' : 'Szimuláció szüneteltetése');
      setFlightState();
    },
    setPointerLocked: (value) => {
      pointerLocked = value;
      sceneHint.classList.toggle('hidden', pointerLocked);
      setFlightState();
    },
    setExternalView: (external) => {
      viewLabel.textContent = external ? 'Külső nézet' : 'Belső nézet';
      viewToggle.setAttribute('aria-pressed', String(external));
      viewToggle.setAttribute('aria-label', `Nézet váltása: jelenleg ${external ? 'külső' : 'belső'} nézet`);
    },
    setSoundEnabled: (enabled) => {
      soundLabel.textContent = enabled ? 'Hang' : 'Néma';
      soundToggle.setAttribute('aria-pressed', String(enabled));
      soundToggle.setAttribute('aria-label', enabled ? 'Hangok némítása' : 'Hangok bekapcsolása');
      soundToggle.title = enabled ? 'Hangok némítása' : 'Hangok bekapcsolása';
    },
    setJumping: (value, targetName, durationMs) => {
      jumping = value;
      jumpOverlay.classList.toggle('hidden', !jumping);
      targetSelect.disabled = jumping;
      targetClear.disabled = jumping || selectedTargetId === null;
      targetJump.disabled = jumping || selectedTargetId === null;
      pauseButton.disabled = jumping;
      slider.disabled = jumping;
      document.querySelectorAll<HTMLButtonElement>('.time-shortcuts button').forEach((button) => {
        button.disabled = jumping;
      });
      if (jumping) {
        jumpTargetName.textContent = targetName ?? '';
        jumpProgress.style.width = '0%';
        jumpProgressLabel.textContent = '0%';
        jumpDurationLabel.textContent =
          `ÉRKEZÉS ${(durationMs ? durationMs / 1000 : 5).toFixed(1)} MÁSODPERC ALATT · A SZIMULÁCIÓ SZÜNETEL`;
      }
      setFlightState();
    },
    updateJumpProgress: (progress) => {
      const percent = Math.round(progress * 100);
      jumpProgress.style.width = `${percent}%`;
      jumpProgressLabel.textContent = `${percent}%`;
    },
    showDragFallback: () => {
      sceneHintText.textContent = 'HÚZD AZ EGÉR A FORDULÁSHOZ';
    },
  };
}

function formatDistance(distance: number): string {
  return new Intl.NumberFormat('hu-HU', { maximumFractionDigits: 0 }).format(distance);
}

function formatElapsed(seconds: number): string {
  const total = Math.floor(seconds);
  const days = Math.floor(total / 86_400);
  const hours = Math.floor((total % 86_400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (days > 0) return `${days}n ${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
