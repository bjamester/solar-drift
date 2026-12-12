const DEFAULT_DURATION_MS = 3_000;
const FADE_MS = 300;

export type Notifier = {
  show: (message: string, durationMs?: number) => void;
};

export function createNotifier(container: HTMLElement): Notifier {
  const active = new Map<string, { element: HTMLElement; timer: number }>();

  function dismiss(message: string): void {
    const entry = active.get(message);
    if (!entry) return;
    active.delete(message);
    entry.element.classList.add('notification--hiding');
    window.setTimeout(() => entry.element.remove(), FADE_MS);
  }

  return {
    show: (message, durationMs = DEFAULT_DURATION_MS) => {
      const existing = active.get(message);
      if (existing) window.clearTimeout(existing.timer);
      const element = existing?.element ?? document.createElement('div');
      if (!existing) {
        element.className = 'notification';
        element.textContent = message;
        container.append(element);
      }
      element.style.setProperty('--notification-duration', `${durationMs}ms`);
      element.style.animation = 'none';
      void element.offsetWidth;
      element.style.animation = '';
      active.set(message, { element, timer: window.setTimeout(() => dismiss(message), durationMs) });
    },
  };
}
