import { uid } from './ids';

/**
 * Cook-mode timers. Pure functions over plain objects, so they can be stored in localStorage
 * and keep the right time after the app was closed: a running timer stores when it ends,
 * not how much is left.
 */
export interface CookTimer {
  id: string;
  recipeId: string;
  /** The step that started it (null for a free timer). */
  stepId: string | null;
  label: string;
  durationMs: number;
  state: 'running' | 'paused' | 'done';
  /** When it ends (running). */
  endAt: number | null;
  /** What is left (paused). */
  remainingMs: number;
  /** When it went off (done). */
  doneAt: number | null;
}

export const MINUTE = 60_000;

export function createTimer(p: { recipeId: string; stepId?: string | null; label: string; minutes: number }, now = Date.now()): CookTimer {
  const durationMs = Math.max(1, Math.round(p.minutes * MINUTE));
  return {
    id: uid(),
    recipeId: p.recipeId,
    stepId: p.stepId ?? null,
    label: p.label,
    durationMs,
    state: 'running',
    endAt: now + durationMs,
    remainingMs: durationMs,
    doneAt: null,
  };
}

export function remainingMs(t: CookTimer, now = Date.now()): number {
  if (t.state === 'done') return 0;
  if (t.state === 'paused') return t.remainingMs;
  // Clamped to the duration: a countdown rendered with a slightly stale "now" must not show 15:01 for 15 minutes.
  return Math.min(t.durationMs, Math.max(0, (t.endAt ?? now) - now));
}

export function pauseTimer(t: CookTimer, now = Date.now()): CookTimer {
  if (t.state !== 'running') return t;
  return { ...t, state: 'paused', remainingMs: remainingMs(t, now), endAt: null };
}

export function resumeTimer(t: CookTimer, now = Date.now()): CookTimer {
  if (t.state !== 'paused') return t;
  return { ...t, state: 'running', endAt: now + t.remainingMs };
}

/** Adds (or with a negative value removes) time. A finished timer starts again with the added time. */
export function addTime(t: CookTimer, ms: number, now = Date.now()): CookTimer {
  if (t.state === 'done') {
    if (ms <= 0) return t;
    return { ...t, state: 'running', endAt: now + ms, remainingMs: ms, doneAt: null, durationMs: t.durationMs + ms };
  }
  const left = Math.max(1000, remainingMs(t, now) + ms);
  const durationMs = Math.max(left, t.durationMs + ms);
  return t.state === 'running' ? { ...t, endAt: now + left, durationMs } : { ...t, remainingMs: left, durationMs };
}

/** Marks running timers that reached their end as done. Returns the ones that just went off. */
export function tick(timers: CookTimer[], now = Date.now()): { timers: CookTimer[]; fired: CookTimer[] } {
  const fired: CookTimer[] = [];
  const next = timers.map((t) => {
    if (t.state === 'running' && t.endAt != null && t.endAt <= now) {
      const done: CookTimer = { ...t, state: 'done', endAt: null, remainingMs: 0, doneAt: t.endAt };
      fired.push(done);
      return done;
    }
    return t;
  });
  return { timers: fired.length ? next : timers, fired };
}

/** 0–1, how much of the timer has passed. */
export function progress(t: CookTimer, now = Date.now()): number {
  if (t.state === 'done') return 1;
  return Math.min(1, Math.max(0, 1 - remainingMs(t, now) / t.durationMs));
}

/** "4:05", "1:00:09", "0:09". Rounds up, so a timer never shows 0:00 while it is still running. */
export function formatClock(ms: number): string {
  const total = Math.ceil(Math.max(0, ms) / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

/** Restores timers from storage, dropping anything malformed. */
export function parseTimers(json: string | null): CookTimer[] {
  if (!json) return [];
  try {
    const raw: unknown = JSON.parse(json);
    if (!Array.isArray(raw)) return [];
    return raw.filter(
      (t): t is CookTimer =>
        typeof t === 'object' &&
        t !== null &&
        typeof t.id === 'string' &&
        typeof t.recipeId === 'string' &&
        typeof t.durationMs === 'number' &&
        ['running', 'paused', 'done'].includes(t.state),
    );
  } catch {
    return [];
  }
}
