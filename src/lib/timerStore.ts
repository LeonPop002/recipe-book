import { useEffect, useState, useSyncExternalStore } from 'react';
import { beep, notify, unlockAlerts, vibrate } from './alerts';
import { addTime, type CookTimer, createTimer, parseTimers, pauseTimer, resumeTimer, tick } from './timers';

/**
 * The running cook timers, shared by the whole app and kept in localStorage,
 * so they survive closing the app or reloading the page.
 */
const KEY = 'cook-timers';
/** A finished timer keeps beeping for this long, unless it is stopped. */
const RING_MS = 2 * 60_000;

let timers: CookTimer[] = parseTimers(localStorage.getItem(KEY));
const listeners = new Set<() => void>();

function set(next: CookTimer[]) {
  timers = next;
  localStorage.setItem(KEY, JSON.stringify(next));
  listeners.forEach((l) => l());
}

const update = (id: string, fn: (t: CookTimer) => CookTimer) => set(timers.map((t) => (t.id === id ? fn(t) : t)));

export const timerStore = {
  get: () => timers,
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  start(p: Parameters<typeof createTimer>[0]) {
    unlockAlerts();
    const t = createTimer(p);
    set([...timers, t]);
    return t;
  },
  pause: (id: string) => update(id, (t) => pauseTimer(t)),
  resume: (id: string) => update(id, (t) => resumeTimer(t)),
  addMinutes: (id: string, minutes: number) => update(id, (t) => addTime(t, minutes * 60_000)),
  remove: (id: string) => set(timers.filter((t) => t.id !== id)),
  removeForRecipe: (recipeId: string) => set(timers.filter((t) => t.recipeId !== recipeId)),
  /** Checks for timers that ended. Called every second, and when the app comes back to the front. */
  check(now = Date.now()) {
    const r = tick(timers, now);
    if (!r.fired.length) return;
    set(r.timers);
    for (const t of r.fired) {
      void notify('⏰ הטיימר הסתיים', t.label, t.id);
      vibrate();
    }
  },
  ringing(now = Date.now()) {
    return timers.filter((t) => t.state === 'done' && t.doneAt != null && now - t.doneAt < RING_MS);
  },
};

// Another tab changed the timers.
window.addEventListener('storage', (e) => {
  if (e.key !== KEY) return;
  timers = parseTimers(e.newValue);
  listeners.forEach((l) => l());
});

export const useTimers = () => useSyncExternalStore(timerStore.subscribe, timerStore.get);

/** The current time, updated every `ms` (for countdowns). */
export function useNow(ms = 1000): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

/** Mounted once in App: checks timers every second and beeps while one is ringing. */
export function TimerRunner() {
  useEffect(() => {
    let lastBeep = 0;
    const loop = () => {
      const now = Date.now();
      timerStore.check(now);
      if (timerStore.ringing(now).length && now - lastBeep >= 2500) {
        lastBeep = now;
        beep();
      }
    };
    loop();
    const id = setInterval(loop, 1000);
    const onVisible = () => document.visibilityState === 'visible' && loop();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);
  return null;
}
