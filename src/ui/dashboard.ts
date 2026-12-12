import * as THREE from 'three';
import type { SpaceScene } from '../scene/createScene';
import { TARGET_OBJECTS } from '../simulation/bodies';
import { TIME_STEPS } from '../simulation/constants';
import type { TargetTelemetry, Telemetry } from '../simulation/physics';
import type { MotionReading } from '../simulation/motionMeter';
import { BODY_INFO } from './bodyInfoData';

type DashboardCallbacks = {
  onTimeScaleChange: (index: number) => void;
  onPauseToggle: () => void;
  onSoundToggle: () => void;
  onViewToggle: () => void;
  onNightLightsCycle: () => void;
  onSkyGlowToggle: () => void;
  onVelocityVectorsToggle: () => void;
  onTargetChange: (targetId: string | null) => void;
  onJump: (targetId: string, fast: boolean) => void;
  onTrack: (targetId: string) => void;
  onCenter: (targetId: string) => void;
  onOrbitToggle: () => void;
};

export type Dashboard = {
  updateTelemetry: (telemetry: Telemetry) => void;
  updateMotionMeter: (motion: MotionReading) => void;
  updateTargetGuide: (target: TargetTelemetry | null, camera: THREE.PerspectiveCamera) => void;
  updateBodyLabels: (space: SpaceScene) => void;
  setTimeScale: (index: number) => void;
  selectTarget: (targetId: string | null) => void;
  setPaused: (paused: boolean) => void;
  setPointerLocked: (locked: boolean) => void;
  setExternalView: (external: boolean) => void;
  setSoundEnabled: (enabled: boolean) => void;
  setJumping: (jumping: boolean, targetName?: string, durationMs?: number, preparing?: boolean) => void;
  setOrbitVisible: (visible: boolean, targetId: string | null) => void;
  updateJumpProgress: (progress: number) => void;
  showDragFallback: () => void;
};

type BodyLabel = {
  targetId: string;
  element: HTMLElement;
  shown: boolean;
  translate: string;
  leftAligned: boolean;
  distance: number;
  x: number;
  y: number;
};

const MAX_VISIBLE_LABELS = 10;
const distanceFormatter = new Intl.NumberFormat('hu-HU', { maximumFractionDigits: 0 });

function setText(element: HTMLElement, text: string): void {
  if (element.textContent !== text) element.textContent = text;
}

function setStyle(element: HTMLElement, property: 'transform' | 'translate' | 'width', value: string): void {
  if (element.style[property] !== value) element.style[property] = value;
}

export function createDashboard(callbacks: DashboardCallbacks): Dashboard {
  const speedValue = document.querySelector<HTMLElement>('#speed-value')!;
  const speedBar = document.querySelector<HTMLElement>('#speed-bar')!;
  const nearestName = document.querySelector<HTMLElement>('#nearest-name')!;
  const nearestDistance = document.querySelector<HTMLElement>('#nearest-distance')!;
  const nearestDistanceText = document.createTextNode('');
  const distanceUnit = document.createElement('small');
  distanceUnit.textContent = 'km';
  nearestDistance.replaceChildren(nearestDistanceText, distanceUnit);
  const thrustState = document.querySelector<HTMLElement>('#thrust-state')!;
  const elapsedTime = document.querySelector<HTMLElement>('#elapsed-time')!;
  const coordinates = document.querySelector<HTMLElement>('#coordinates')!;
  const simDate = document.querySelector<HTMLElement>('#sim-date')!;
  const timeSpeedLabel = document.querySelector<HTMLElement>('#time-speed-label')!;
  const slider = document.querySelector<HTMLInputElement>('#time-speed')!;
  const pauseButton = document.querySelector<HTMLButtonElement>('#pause-toggle')!;
  const telemetryPanel = document.querySelector<HTMLElement>('#telemetry-panel')!;
  const timePanel = document.querySelector<HTMLElement>('#time-panel')!;
  const panelCollapse = document.querySelector<HTMLButtonElement>('#panel-collapse')!;
  const panelRestore = document.querySelector<HTMLButtonElement>('#panel-restore')!;
  const helpPanel = document.querySelector<HTMLElement>('#help-panel')!;
  const helpToggle = document.querySelector<HTMLButtonElement>('#help-toggle')!;
  const soundToggle = document.querySelector<HTMLButtonElement>('#sound-toggle')!;
  const soundLabel = document.querySelector<HTMLElement>('#sound-label')!;
  const viewToggle = document.querySelector<HTMLButtonElement>('#view-toggle')!;
  const viewLabel = document.querySelector<HTMLElement>('#view-label')!;
  const sceneHint = document.querySelector<HTMLElement>('#scene-hint')!;
  const sceneHintText = document.querySelector<HTMLElement>('#scene-hint-text')!;
  const flightState = document.querySelector<HTMLElement>('#flight-state')!;
  const targetSelect = document.querySelector<HTMLButtonElement>('#target-select')!;
  const targetSelectLabel = document.querySelector<HTMLElement>('#target-select-label')!;
  const targetOptions = document.querySelector<HTMLElement>('#target-options')!;
  const targetClear = document.querySelector<HTMLButtonElement>('#target-clear')!;
  const targetJump = document.querySelector<HTMLButtonElement>('#target-jump')!;
  const targetTrack = document.querySelector<HTMLButtonElement>('#target-track')!;
  const targetCenter = document.querySelector<HTMLButtonElement>('#target-center')!;
  const orbitStatus = document.querySelector<HTMLElement>('#orbit-status')!;
  const targetDistance = document.querySelector<HTMLElement>('#target-distance')!;
  const infoToggle = document.querySelector<HTMLButtonElement>('#info-toggle')!;
  const infoPanel = document.querySelector<HTMLElement>('#body-info-panel')!;
  const infoClose = document.querySelector<HTMLButtonElement>('#info-close')!;
  const infoName = document.querySelector<HTMLElement>('#body-info-name')!;
  const infoDescription = document.querySelector<HTMLElement>('#body-info-description')!;
  const infoFacts = document.querySelector<HTMLElement>('#body-info-facts')!;
  const infoSources = document.querySelector<HTMLElement>('#body-info-sources')!;
  const targetGuide = document.querySelector<HTMLElement>('#target-guide')!;
  const targetGuideArrow = document.querySelector<HTMLElement>('#target-guide-arrow')!;
  const targetGuideName = document.querySelector<HTMLElement>('#target-guide-name')!;
  const targetGuideDistance = document.querySelector<HTMLElement>('#target-guide-distance')!;
  const targetGuideLabel = document.querySelector<HTMLElement>('.target-guide-label')!;
  const accelerationDot = document.querySelector<HTMLElement>('#motion-acceleration-dot')!;
  const turnDot = document.querySelector<HTMLElement>('#motion-turn-dot')!;
  const accelerationValue = document.querySelector<HTMLOutputElement>('#motion-acceleration-value')!;
  const viewfinder = document.querySelector<HTMLElement>('#viewfinder')!;
  const bodyLabels = document.querySelector<HTMLElement>('#body-labels')!;
  const jumpOverlay = document.querySelector<HTMLElement>('#jump-overlay')!;
  const jumpTargetName = document.querySelector<HTMLElement>('#jump-target-name')!;
  const jumpProgress = document.querySelector<HTMLElement>('#jump-progress')!;
  const jumpProgressLabel = document.querySelector<HTMLElement>('#jump-progress-label')!;
  const jumpDurationLabel = document.querySelector<HTMLElement>('#jump-duration-label')!;

  let paused = false;
  let pointerLocked = false;
  let jumping = false;
  let jumpPreparing = false;
  let timeScaleIndex = 0;
  let selectedTargetId: string | null = null;
  let activeTargetIndex = 0;
  let infoOpen = false;
  const compactNumber = new Intl.NumberFormat('hu-HU', { notation: 'compact', maximumFractionDigits: 1 });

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
      ? jumpPreparing ? 'UGRÁS ELŐKÉSZÍTÉSE' : 'UGRÁS AKTÍV'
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
  const setInfoOpen = (open: boolean): void => {
    infoOpen = open && selectedTargetId !== null;
    if (!infoOpen && infoPanel.contains(document.activeElement) && selectedTargetId) infoToggle.focus();
    infoPanel.inert = !infoOpen;
    infoPanel.setAttribute('aria-hidden', String(!infoOpen));
    infoPanel.classList.toggle('hidden', !infoOpen);
    infoToggle.setAttribute('aria-expanded', String(infoOpen));
    infoToggle.setAttribute('aria-label', infoOpen ? 'Égitest adatainak bezárása' : 'Égitest adatainak megnyitása');
  };
  const updateBodyInfo = (): void => {
    infoToggle.hidden = selectedTargetId === null;
    if (!selectedTargetId) {
      setInfoOpen(false);
      return;
    }

    const target = TARGET_OBJECTS.find((item) => item.id === selectedTargetId);
    const info = BODY_INFO[selectedTargetId];
    infoName.textContent = target?.name ?? selectedTargetId;
    infoFacts.replaceChildren();
    infoSources.replaceChildren();
    infoPanel.scrollTop = 0;
    if (!info) {
      console.error(`Nincsenek ismertetőadatok ehhez az égitesthez: ${selectedTargetId}`);
      infoDescription.textContent = 'Az égitest adatai nem érhetők el.';
      return;
    }
    infoDescription.textContent = info.description;
    const facts = [
      ['Átmérő', info.diameter],
      ['Tömeg', info.mass],
      ['Hőmérséklet', info.temperature],
      ['Összetétel', info.composition],
      ['Légkör', info.atmosphere],
      [info.distanceLabel ?? 'Távolság a Naptól', info.distance],
      ['Keringés', info.orbit],
      ['További érdekesség', info.additional],
    ];
    for (const [label, value] of facts) {
      const term = document.createElement('dt');
      const detail = document.createElement('dd');
      term.textContent = label;
      detail.textContent = value;
      infoFacts.append(term, detail);
    }
    for (const source of info.sources) {
      const link = document.createElement('a');
      link.textContent = source.label;
      link.href = source.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      infoSources.append(link);
    }
  };
  const updateTargetActions = (): void => {
    targetJump.disabled = jumping || selectedTargetId === null;
    targetTrack.disabled = jumping || selectedTargetId === null;
    targetCenter.disabled = jumping || selectedTargetId === null;
    targetClear.disabled = jumping || selectedTargetId === null;
  };
  const positionTargetOptions = (): void => {
    if (targetOptions.hidden) return;
    const bounds = targetSelect.getBoundingClientRect();
    const width = Math.min(Math.max(bounds.width, 180), window.innerWidth - 16);
    const below = window.innerHeight - bounds.bottom - 8;
    const above = bounds.top - 8;
    const openAbove = below < 220 && above > below;
    targetOptions.style.width = `${width}px`;
    targetOptions.style.left = `${Math.max(8, Math.min(bounds.left, window.innerWidth - width - 8))}px`;
    targetOptions.style.maxHeight = `${Math.max(0, Math.min(300, openAbove ? above : below))}px`;
    targetOptions.style.top = `${openAbove ? bounds.top - targetOptions.offsetHeight - 4 : bounds.bottom + 4}px`;
  };
  const setTargetOptionsOpen = (open: boolean): void => {
    targetOptions.hidden = !open;
    targetSelect.setAttribute('aria-expanded', String(open));
    if (open) {
      activeTargetIndex = Math.max(0, TARGET_OBJECTS.findIndex((target) => target.id === selectedTargetId));
      updateActiveTarget();
      positionTargetOptions();
      targetOptions.children[activeTargetIndex]?.scrollIntoView({ block: 'nearest' });
    } else {
      targetSelect.removeAttribute('aria-activedescendant');
    }
  };
  const updateActiveTarget = (): void => {
    for (const [index, option] of Array.from(targetOptions.children).entries()) {
      option.classList.toggle('active', index === activeTargetIndex);
    }
    targetSelect.setAttribute('aria-activedescendant', `target-option-${TARGET_OBJECTS[activeTargetIndex].id}`);
  };
  const selectTarget = (targetId: string | null): void => {
    selectedTargetId = targetId;
    targetSelectLabel.textContent = TARGET_OBJECTS.find((target) => target.id === targetId)?.name ?? 'Válassz célpontot…';
    for (const option of targetOptions.querySelectorAll<HTMLElement>('[role="option"]')) {
      option.setAttribute('aria-selected', String(option.dataset.targetId === targetId));
    }
    setTargetOptionsOpen(false);
    updateTargetActions();
    updateBodyInfo();
    callbacks.onTargetChange(selectedTargetId);
  };
  const onTargetClear = (): void => {
    selectTarget(null);
    targetSelect.focus();
  };
  const onTargetJump = (event: MouseEvent): void => {
    if (selectedTargetId && !jumping) callbacks.onJump(selectedTargetId, event.shiftKey);
  };
  const onTargetTrack = (): void => {
    if (selectedTargetId && !jumping) callbacks.onTrack(selectedTargetId);
  };
  const onTargetCenter = (): void => {
    if (selectedTargetId && !jumping) callbacks.onCenter(selectedTargetId);
  };
  const onPauseClick = (): void => callbacks.onPauseToggle();
  const setPanelsCollapsed = (collapsed: boolean): void => {
    if (collapsed) setTargetOptionsOpen(false);
    telemetryPanel.inert = collapsed;
    timePanel.inert = collapsed;
    panelCollapse.setAttribute('aria-expanded', String(!collapsed));
    panelRestore.setAttribute('aria-expanded', String(!collapsed));
    document.querySelector('#space')!.classList.toggle('controls-collapsed', collapsed);
    (collapsed ? panelRestore : panelCollapse).focus();
  };
  const onKeyDown = (event: KeyboardEvent): void => {
    if (!targetOptions.hidden) return;
    if (
      event.code === 'KeyI' && !event.repeat && !event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey
      && !(event.target instanceof HTMLInputElement && event.target.type !== 'range')
      && !(event.target instanceof HTMLTextAreaElement)
      && !(event.target instanceof HTMLElement && event.target.isContentEditable)
      && selectedTargetId
    ) {
      event.preventDefault();
      setInfoOpen(!infoOpen);
    }
    if (
      event.code === 'KeyL' && !event.repeat && !event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey
      && !(event.target instanceof HTMLInputElement && event.target.type !== 'range')
      && !(event.target instanceof HTMLTextAreaElement)
      && !(event.target instanceof HTMLElement && event.target.isContentEditable)
      && selectedTargetId
    ) {
      event.preventDefault();
      targetGuideLabel.hidden = !targetGuideLabel.hidden;
    }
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
      event.code === 'KeyN' && !event.repeat && !event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey
      && !(event.target instanceof HTMLInputElement && event.target.type !== 'range')
      && !(event.target instanceof HTMLTextAreaElement)
      && !(event.target instanceof HTMLElement && event.target.isContentEditable)
    ) {
      event.preventDefault();
      callbacks.onNightLightsCycle();
    }
    if (
      (event.code === 'KeyM' || event.code === 'KeyK') && !event.repeat
      && !event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey
      && !(event.target instanceof HTMLInputElement && event.target.type !== 'range')
      && !(event.target instanceof HTMLTextAreaElement)
      && !(event.target instanceof HTMLElement && event.target.isContentEditable)
    ) {
      event.preventDefault();
      if (event.code === 'KeyM') callbacks.onVelocityVectorsToggle();
      else callbacks.onSkyGlowToggle();
    }
    if (
      !jumping && !event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey
      && !(event.target instanceof HTMLInputElement)
      && !(event.target instanceof HTMLTextAreaElement)
      && !(event.target instanceof HTMLElement && event.target.isContentEditable)
      && /^[1-5]$/.test(event.key)
    ) {
      callbacks.onTimeScaleChange(Number(event.key) - 1);
    }
    if (
      !event.repeat && !event.ctrlKey && !event.altKey && !event.metaKey
      && !(event.target instanceof HTMLInputElement)
      && !(event.target instanceof HTMLTextAreaElement)
      && !(event.target instanceof HTMLElement && event.target.isContentEditable)
      && selectedTargetId
    ) {
      if (event.code === 'KeyJ' && !jumping) callbacks.onJump(selectedTargetId, event.shiftKey);
      if (event.code === 'KeyT' && !event.shiftKey) onTargetTrack();
      if (event.code === 'KeyC' && !event.shiftKey) onTargetCenter();
      if (event.code === 'KeyO' && !event.shiftKey) callbacks.onOrbitToggle();
    }
  };

  for (const target of TARGET_OBJECTS) {
    const option = document.createElement('div');
    option.id = `target-option-${target.id}`;
    option.className = target.parentId ? 'target-option target-option--satellite' : 'target-option';
    option.setAttribute('role', 'option');
    option.setAttribute('aria-selected', 'false');
    option.dataset.targetId = target.id;
    option.textContent = target.name;
    option.addEventListener('click', () => {
      selectTarget(target.id);
      targetSelect.focus();
    });
    targetOptions.append(option);
  }

  const labels: BodyLabel[] = TARGET_OBJECTS.map((target) => {
    const element = document.createElement('span');
    element.className = 'body-label';
    element.textContent = target.name;
    element.hidden = true;
    bodyLabels.append(element);
    return { targetId: target.id, element, shown: false, translate: '', leftAligned: false, distance: 0, x: 0, y: 0 };
  });
  const visibleLabels: BodyLabel[] = [];
  const projectedPosition = new THREE.Vector3();
  const localTargetDirection = new THREE.Vector3();
  const inverseCameraRotation = new THREE.Quaternion();

  let viewfinderBounds = viewfinder.getBoundingClientRect();
  const refreshViewfinderBounds = (): void => {
    viewfinderBounds = viewfinder.getBoundingClientRect();
  };
  new ResizeObserver(refreshViewfinderBounds).observe(viewfinder);
  window.addEventListener('resize', refreshViewfinderBounds);

  const updateBodyLabel = (label: BodyLabel): void => {
    const { element } = label;
    if (element.hidden === label.shown) element.hidden = !label.shown;
    if (!label.shown) return;

    const translate = `${(label.x + 1) * window.innerWidth / 2}px ${(1 - label.y) * window.innerHeight / 2}px`;
    if (translate !== label.translate) {
      label.translate = translate;
      element.style.translate = translate;
    }
    const leftAligned = label.x > 0.8;
    if (leftAligned !== label.leftAligned) {
      label.leftAligned = leftAligned;
      element.classList.toggle('label-left', leftAligned);
    }
  };

  slider.addEventListener('input', onSliderInput);
  document.querySelectorAll<HTMLButtonElement>('.time-shortcuts button').forEach((button) => {
    button.addEventListener('click', () => callbacks.onTimeScaleChange(Number(button.dataset.speed)));
  });
  targetSelect.addEventListener('click', () => setTargetOptionsOpen(targetOptions.hidden));
  targetSelect.addEventListener('keydown', (event) => {
    const open = !targetOptions.hidden;
    if (event.key === 'Tab') {
      setTargetOptionsOpen(false);
      return;
    }
    if (event.key === 'Escape' && open) {
      event.preventDefault();
      event.stopPropagation();
      setTargetOptionsOpen(false);
      return;
    }
    if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      event.preventDefault();
      event.stopPropagation();
      if (!open) setTargetOptionsOpen(true);
      else if (event.key === 'Home') activeTargetIndex = 0;
      else if (event.key === 'End') activeTargetIndex = TARGET_OBJECTS.length - 1;
      else activeTargetIndex = Math.max(0, Math.min(TARGET_OBJECTS.length - 1, activeTargetIndex + (event.key === 'ArrowDown' ? 1 : -1)));
      updateActiveTarget();
      targetOptions.children[activeTargetIndex]?.scrollIntoView({ block: 'nearest' });
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      event.stopPropagation();
      if (open) selectTarget(TARGET_OBJECTS[activeTargetIndex].id);
      else setTargetOptionsOpen(true);
      return;
    }
    if (open) {
      event.stopPropagation();
      if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
        const index = TARGET_OBJECTS.findIndex((target, i) => i > activeTargetIndex && target.name.toLocaleLowerCase('hu').startsWith(event.key.toLocaleLowerCase('hu')));
        const first = TARGET_OBJECTS.findIndex((target) => target.name.toLocaleLowerCase('hu').startsWith(event.key.toLocaleLowerCase('hu')));
        if (index >= 0 || first >= 0) {
          activeTargetIndex = index >= 0 ? index : first;
          updateActiveTarget();
          targetOptions.children[activeTargetIndex]?.scrollIntoView({ block: 'nearest' });
        }
      }
    }
  });
  document.addEventListener('pointerdown', (event) => {
    if (event.target instanceof Node && !targetOptions.contains(event.target) && !targetSelect.contains(event.target)) setTargetOptionsOpen(false);
  });
  window.addEventListener('resize', positionTargetOptions);
  document.addEventListener('scroll', positionTargetOptions, true);
  targetClear.addEventListener('click', onTargetClear);
  targetJump.addEventListener('click', onTargetJump);
  targetTrack.addEventListener('click', onTargetTrack);
  targetCenter.addEventListener('click', onTargetCenter);
  infoToggle.addEventListener('click', () => setInfoOpen(!infoOpen));
  infoClose.addEventListener('click', () => setInfoOpen(false));
  pauseButton.addEventListener('click', onPauseClick);
  for (const button of [panelCollapse, panelRestore, infoToggle, infoClose, targetJump, targetTrack, targetCenter]) {
    button.addEventListener('keydown', (event) => {
      if (event.code === 'Space') event.stopPropagation();
    });
  }
  panelCollapse.addEventListener('click', () => setPanelsCollapsed(true));
  panelRestore.addEventListener('click', () => setPanelsCollapsed(false));
  viewToggle.addEventListener('click', callbacks.onViewToggle);
  soundToggle.addEventListener('click', callbacks.onSoundToggle);
  helpToggle.addEventListener('click', toggleHelp);
  document.querySelector('#help-close')!.addEventListener('click', toggleHelp);
  document.addEventListener('keydown', onKeyDown);

  setTimeScale(timeScaleIndex);
  updateTargetActions();

  return {
    updateMotionMeter: ({ acceleration, angularVelocity }) => {
      const magnitude = acceleration.length();
      const linearScale = 38 / (0.018 + magnitude);
      // translate percentages refer to the dial through cqw (see .motion-meter-dial).
      setStyle(accelerationDot, 'translate', `${acceleration.x * linearScale}cqw ${acceleration.z * linearScale}cqw`);
      const turnSpeed = angularVelocity.length();
      const turnScale = 38 / (2 + turnSpeed);
      const hideTurn = turnSpeed < 0.01;
      if (turnDot.hidden !== hideTurn) turnDot.hidden = hideTurn;
      setStyle(turnDot, 'translate', `${-angularVelocity.y * turnScale}cqw ${-angularVelocity.x * turnScale}cqw`);
      const value = magnitude * 1000;
      const label = `${value < 1000 ? value.toFixed(1).replace('.', ',') : compactNumber.format(value)} m/s²`;
      if (accelerationValue.textContent !== label) accelerationValue.textContent = label;
    },
    updateBodyLabels: (space) => {
      space.camera.updateMatrixWorld();
      visibleLabels.length = 0;
      for (const label of labels) {
        const mesh = label.targetId === 'sun' ? space.sun : space.bodyObjects.get(label.targetId);
        if (!mesh) continue;

        projectedPosition.copy(mesh.position).project(space.camera);
        if (
          !Number.isFinite(projectedPosition.x) || !Number.isFinite(projectedPosition.y)
          || !Number.isFinite(projectedPosition.z)
          || projectedPosition.x < -1 || projectedPosition.x > 1
          || projectedPosition.y < -1 || projectedPosition.y > 1
          || projectedPosition.z < -1 || projectedPosition.z > 1
        ) continue;

        label.distance = space.camera.position.distanceToSquared(mesh.position);
        label.x = projectedPosition.x;
        label.y = projectedPosition.y;
        visibleLabels.push(label);
      }

      visibleLabels.sort((a, b) => a.distance - b.distance);
      for (const label of labels) label.shown = false;
      for (let i = 0; i < Math.min(visibleLabels.length, MAX_VISIBLE_LABELS); i += 1) {
        visibleLabels[i].shown = true;
      }
      for (const label of labels) updateBodyLabel(label);
    },
    updateTelemetry: (telemetry) => {
      setText(speedValue, jumping ? '—' : telemetry.speedKmPerSecond.toFixed(1));
      setStyle(speedBar, 'width', jumping ? '0%' : `${Math.min(100, (telemetry.speedKmPerSecond / 80) * 100)}%`);
      setText(nearestName, telemetry.nearestBodyName);
      const nearest = formatDistance(telemetry.nearestDistanceKm);
      const distance = `${nearest.value} `;
      if (nearestDistanceText.data !== distance) nearestDistanceText.data = distance;
      setText(distanceUnit, nearest.unit);
      setText(thrustState, jumping ? 'UGRÁS' : telemetry.thrusting ? 'AKTÍV' : 'KÉSZENLÉT');
      thrustState.classList.toggle('muted-value', !jumping && !telemetry.thrusting);
      setText(coordinates, `${telemetry.distanceAU.toFixed(2)} AU  ·  Ekliptika`);
      setText(elapsedTime, formatElapsed(telemetry.elapsedSeconds));
      setText(simDate, `NAP ${String(Math.floor(telemetry.elapsedSeconds / 86_400) + 1).padStart(3, '0')}`);
    },
    updateTargetGuide: (target, camera) => {
      if (!target) {
        setText(targetDistance, 'NINCS CÉL');
        targetGuide.classList.add('hidden');
        return;
      }

      const formattedTargetDistance = formatDistance(target.distanceKm);
      const distance = `${formattedTargetDistance.value} ${formattedTargetDistance.unit}`;
      setText(targetDistance, distance);
      setText(targetGuideName, target.name);
      setText(targetGuideDistance, distance);

      const bounds = viewfinderBounds;
      const centerX = bounds.left + bounds.width / 2;
      const centerY = bounds.top + bounds.height / 2;
      const localDirection = localTargetDirection
        .copy(target.direction)
        .applyQuaternion(inverseCameraRotation.copy(camera.quaternion).invert());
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

      setStyle(targetGuide, 'transform', `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`);
      setStyle(targetGuideArrow, 'transform', `rotate(${Math.atan2(bearingY, bearingX) * 180 / Math.PI}deg)`);
      targetGuide.classList.toggle('is-visible-target', isVisible);
      targetGuide.classList.toggle('label-left', x > bounds.right - 120);
      targetGuide.classList.toggle('label-up', y > bounds.bottom - 48);
      targetGuide.classList.remove('hidden');
    },
    setTimeScale,
    selectTarget,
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
    setOrbitVisible: (visible, targetId) => {
      orbitStatus.textContent = !visible ? '' : targetId === 'sun'
        ? 'A Napnak nincs megjeleníthető pályája.'
        : 'A célpont pályája látható · O';
    },
    setJumping: (value, targetName, durationMs, preparing = false) => {
      jumping = value;
      jumpPreparing = value && preparing;
      viewToggle.disabled = jumpPreparing;
      if (jumping) setTargetOptionsOpen(false);
      jumpOverlay.classList.toggle('hidden', !jumping);
      targetSelect.disabled = jumping;
      targetClear.disabled = jumping || selectedTargetId === null;
      updateTargetActions();
      pauseButton.disabled = jumping;
      slider.disabled = jumping;
      document.querySelectorAll<HTMLButtonElement>('.time-shortcuts button').forEach((button) => {
        button.disabled = jumping;
      });
      if (jumping) {
        jumpTargetName.textContent = targetName ?? '';
        jumpProgress.style.width = '0%';
        jumpProgressLabel.textContent = '0%';
        jumpDurationLabel.textContent = preparing
          ? 'NÉZET VISSZAÁLLÍTÁSA · A SZIMULÁCIÓ SZÜNETEL'
          : `ÉRKEZÉS ${(durationMs ? durationMs / 1000 : 5).toFixed(1)} MÁSODPERC ALATT · A SZIMULÁCIÓ SZÜNETEL`;
      }
      setFlightState();
    },
    updateJumpProgress: (progress) => {
      const percent = Math.round(progress * 100);
      setStyle(jumpProgress, 'width', `${percent}%`);
      setText(jumpProgressLabel, `${percent}%`);
    },
    showDragFallback: () => {
      sceneHintText.textContent = 'HÚZD AZ EGÉR A FORDULÁSHOZ';
    },
  };
}

type FormattedDistance = { value: string; unit: 'km' | 'm' };
const formattedDistanceScratch: FormattedDistance = { value: '', unit: 'km' };

function formatDistance(distanceKm: number): FormattedDistance {
  const useMeters = distanceKm < 1;
  formattedDistanceScratch.value = distanceFormatter.format(useMeters ? distanceKm * 1000 : distanceKm);
  formattedDistanceScratch.unit = useMeters ? 'm' : 'km';
  return formattedDistanceScratch;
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
