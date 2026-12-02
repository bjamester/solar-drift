const jumpSoundUrl = new URL('./hyper-jump.mp3', import.meta.url).href;
const JUMP_FADE_SECONDS = 0.5;
const ENGINE_RELEASE_MS = 600;

export function createSounds() {
  let context: AudioContext | null = null;
  let master: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  let engineGain: GainNode | null = null;
  let engineTone: OscillatorNode | null = null;
  let engineFilter: BiquadFilterNode | null = null;
  let engineSources: AudioScheduledSourceNode[] = [];
  let engineReleaseTimer: ReturnType<typeof setTimeout> | undefined;
  let jumpAudio: HTMLAudioElement | null = null;
  let jumpGain: GainNode | null = null;
  let jumpRequest = 0;
  let enabled = true;
  let engineActive = false;
  let engineBoost = false;
  let reportedUnavailable = false;

  function unlock(): Promise<AudioContext | null> {
    if (!enabled) return Promise.resolve(null);
    if (!context) {
      if (!window.AudioContext) {
        if (!reportedUnavailable) console.error('A böngésző nem támogatja a hangok lejátszását.');
        reportedUnavailable = true;
        return Promise.resolve(null);
      }
      try {
        context = new AudioContext();
      } catch (error) {
        if (!reportedUnavailable) console.error('Nem sikerült elindítani a hangokat.', error);
        reportedUnavailable = true;
        return Promise.resolve(null);
      }
      master = context.createGain();
      master.gain.value = document.hidden ? 0 : 0.35;
      master.connect(context.destination);
      noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
      const samples = noise.getChannelData(0);
      for (let i = 0; i < samples.length; i += 1) samples[i] = Math.random() * 2 - 1;
    }

    const audio = context;
    if (audio.state === 'running') return Promise.resolve(audio);
    return audio.resume().then(() => audio).catch((error: unknown) => {
      console.error('Nem sikerült engedélyezni a hangok lejátszását.', error);
      return null;
    });
  }

  function updateMaster(): void {
    if (!context || !master) return;
    master.gain.setTargetAtTime(enabled && !document.hidden ? 0.35 : 0, context.currentTime, 0.03);
  }

  function createEngine(audio: AudioContext): void {
    if (engineGain || !master || !noise) return;
    engineGain = audio.createGain();
    engineGain.gain.value = 0;
    engineGain.connect(master);

    engineTone = audio.createOscillator();
    engineTone.type = 'sawtooth';
    engineTone.frequency.value = 70;
    const toneGain = audio.createGain();
    toneGain.gain.value = 0.3;
    engineTone.connect(toneGain).connect(engineGain);
    engineTone.start();

    const noiseSource = audio.createBufferSource();
    noiseSource.buffer = noise;
    noiseSource.loop = true;
    engineFilter = audio.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 450;
    const noiseGain = audio.createGain();
    noiseGain.gain.value = 0.55;
    noiseSource.connect(engineFilter).connect(noiseGain).connect(engineGain);
    noiseSource.start();
    engineSources = [engineTone, noiseSource];
  }

  function destroyEngine(): void {
    for (const source of engineSources) {
      source.stop();
      source.disconnect();
    }
    engineSources = [];
    engineGain?.disconnect();
    engineGain = null;
    engineTone = null;
    engineFilter = null;
    engineActive = false;
    engineBoost = false;
  }

  function isJumpPlaying(): boolean {
    return jumpAudio !== null && !jumpAudio.paused;
  }

  function suspendWhenIdle(): void {
    if (!context || context.state !== 'running' || engineGain || isJumpPlaying()) return;
    // Sound may have been requested while the suspension was pending, so resume if so.
    void context.suspend().then(() => {
      if (engineGain || isJumpPlaying()) void unlock();
    });
  }

  function cancelEngineRelease(): void {
    clearTimeout(engineReleaseTimer);
    engineReleaseTimer = undefined;
  }

  // The engine nodes keep the audio thread busy even at zero gain, so drop them once the fade-out ends.
  function scheduleEngineRelease(): void {
    cancelEngineRelease();
    engineReleaseTimer = setTimeout(() => {
      engineReleaseTimer = undefined;
      destroyEngine();
      suspendWhenIdle();
    }, ENGINE_RELEASE_MS);
  }

  function setEngine(active: boolean, boost: boolean): void {
    if (!context || !master || !noise) return;
    if (active) {
      cancelEngineRelease();
      createEngine(context);
      if (context.state === 'suspended') void unlock();
    }
    if (!engineGain || !engineTone || !engineFilter) return;
    if (active === engineActive && boost === engineBoost) return;
    engineActive = active;
    engineBoost = boost;
    const now = context.currentTime;
    engineGain.gain.setTargetAtTime(active ? (boost ? 0.22 : 0.15) : 0, now, 0.06);
    engineTone.frequency.setTargetAtTime(boost ? 100 : 70, now, 0.12);
    engineFilter.frequency.setTargetAtTime(boost ? 800 : 450, now, 0.12);
    if (!active) scheduleEngineRelease();
  }

  function stopJump(): void {
    jumpRequest += 1;
    if (context && jumpGain) {
      jumpGain.gain.cancelScheduledValues(context.currentTime);
      jumpGain.gain.setValueAtTime(0, context.currentTime);
    }
    if (!jumpAudio) return;
    jumpAudio.pause();
    jumpAudio.currentTime = 0;
    suspendWhenIdle();
  }

  function startJump(startedAt: number, durationMs: number): void {
    if (!enabled) return;
    const audioReady = unlock();
    if (!context || !master) return;
    if (!jumpAudio) {
      jumpAudio = new Audio(jumpSoundUrl);
      jumpGain = context.createGain();
      jumpGain.gain.value = 0;
      context.createMediaElementSource(jumpAudio).connect(jumpGain).connect(master);
    }

    const request = ++jumpRequest;
    jumpAudio.currentTime = 0;
    void jumpAudio.play().catch((error: unknown) => {
      if (request === jumpRequest) console.error('Nem sikerült lejátszani az ugrás hangját.', error);
    });
    void audioReady.then((audio) => {
      if (request !== jumpRequest) return;
      const remaining = (startedAt + durationMs - performance.now()) / 1000;
      if (!audio || !jumpGain || remaining <= 0) {
        stopJump();
        return;
      }
      const now = audio.currentTime;
      jumpGain.gain.cancelScheduledValues(now);
      jumpGain.gain.setValueAtTime(Math.min(1, remaining / JUMP_FADE_SECONDS), now);
      if (remaining > JUMP_FADE_SECONDS) {
        jumpGain.gain.setValueAtTime(1, now + remaining - JUMP_FADE_SECONDS);
      }
      jumpGain.gain.linearRampToValueAtTime(0, now + remaining);
    });
  }

  function updateJump(remainingMs: number): void {
    if (!context || !jumpGain || remainingMs > JUMP_FADE_SECONDS * 1000) return;
    const remaining = Math.max(0, remainingMs) / 1000;
    // Keep the fade aligned when the audio and animation clocks drift.
    const now = context.currentTime;
    jumpGain.gain.cancelScheduledValues(now);
    jumpGain.gain.setValueAtTime(remaining / JUMP_FADE_SECONDS, now);
    jumpGain.gain.linearRampToValueAtTime(0, now + remaining);
  }

  return {
    unlock: () => { void unlock(); },
    setEngine,
    startJump,
    updateJump,
    stopJump,
    setEnabled: (value: boolean) => {
      enabled = value;
      updateMaster();
      if (enabled) void unlock();
    },
    updateVisibility: updateMaster,
    dispose: () => {
      cancelEngineRelease();
      stopJump();
      if (context && context.state !== 'closed') {
        void context.close().catch((error: unknown) => console.error('Nem sikerült lezárni a hangokat.', error));
      }
    },
  };
}
