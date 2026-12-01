import { describe, expect, it } from 'vitest';
import { addTime, createTimer, formatClock, MINUTE, parseTimers, pauseTimer, progress, remainingMs, resumeTimer, tick } from '../../src/lib/timers';

const T0 = 1_000_000;
const make = (minutes: number) => createTimer({ recipeId: 'r', stepId: 's', label: 'שלב 1', minutes }, T0);

describe('timer math', () => {
  it('counts down from the end time', () => {
    const t = make(15);
    expect(t.state).toBe('running');
    expect(remainingMs(t, T0)).toBe(15 * MINUTE);
    expect(remainingMs(t, T0 + 5 * MINUTE)).toBe(10 * MINUTE);
    expect(remainingMs(t, T0 + 20 * MINUTE)).toBe(0);
  });

  it('never shows more than the duration (render with a slightly stale clock)', () => {
    expect(remainingMs(make(15), T0 - 800)).toBe(15 * MINUTE);
  });

  it('pause freezes the time left, resume continues from it', () => {
    const paused = pauseTimer(make(10), T0 + 4 * MINUTE);
    expect(paused.state).toBe('paused');
    expect(remainingMs(paused, T0 + 60 * MINUTE)).toBe(6 * MINUTE);
    const resumed = resumeTimer(paused, T0 + 60 * MINUTE);
    expect(remainingMs(resumed, T0 + 61 * MINUTE)).toBe(5 * MINUTE);
    expect(pauseTimer(paused, T0)).toBe(paused);
    expect(resumeTimer(resumed, T0)).toBe(resumed);
  });

  it('addTime extends running and paused timers, and restarts a finished one', () => {
    expect(remainingMs(addTime(make(5), MINUTE, T0), T0)).toBe(6 * MINUTE);
    const paused = pauseTimer(make(5), T0);
    expect(remainingMs(addTime(paused, MINUTE, T0), T0)).toBe(6 * MINUTE);
    const done = tick([make(1)], T0 + MINUTE).timers[0];
    const again = addTime(done, MINUTE, T0 + 2 * MINUTE);
    expect(again.state).toBe('running');
    expect(remainingMs(again, T0 + 2 * MINUTE)).toBe(MINUTE);
    // Removing time can't go below one second.
    expect(remainingMs(addTime(make(1), -5 * MINUTE, T0), T0)).toBe(1000);
  });

  it('tick fires each timer once, when it reaches its end', () => {
    const a = make(1);
    const b = make(10);
    const r1 = tick([a, b], T0 + 30_000);
    expect(r1.fired).toEqual([]);
    expect(r1.timers).toEqual([a, b]); // unchanged array when nothing fired
    const r2 = tick(r1.timers, T0 + MINUTE);
    expect(r2.fired.map((t) => t.id)).toEqual([a.id]);
    expect(r2.timers[0]).toMatchObject({ state: 'done', doneAt: T0 + MINUTE, remainingMs: 0 });
    expect(tick(r2.timers, T0 + 2 * MINUTE).fired).toEqual([]);
  });

  it('a timer that ended while the app was closed fires on the next check, with its real end time', () => {
    const r = tick([make(30)], T0 + 5 * 60 * MINUTE);
    expect(r.fired[0].doneAt).toBe(T0 + 30 * MINUTE);
  });

  it('paused timers never fire', () => {
    expect(tick([pauseTimer(make(1), T0)], T0 + 10 * MINUTE).fired).toEqual([]);
  });

  it('progress', () => {
    const t = make(10);
    expect(progress(t, T0)).toBe(0);
    expect(progress(t, T0 + 5 * MINUTE)).toBe(0.5);
    expect(progress(t, T0 + 50 * MINUTE)).toBe(1);
  });
});

describe('formatClock', () => {
  it.each([
    [0, '0:00'],
    [9_000, '0:09'],
    [8_200, '0:09'], // rounds up
    [5 * MINUTE + 5_000, '5:05'],
    [15 * MINUTE, '15:00'],
    [60 * MINUTE, '1:00:00'],
    [4 * 60 * MINUTE - 1_000, '3:59:59'],
    [-5, '0:00'],
  ])('%i ms → %s', (ms, s) => expect(formatClock(ms)).toBe(s));
});

describe('parseTimers (localStorage)', () => {
  it('restores valid timers and drops the rest', () => {
    const t = make(5);
    expect(parseTimers(JSON.stringify([t, { id: 'x' }, null, 'bad']))).toEqual([t]);
    expect(parseTimers('not json')).toEqual([]);
    expect(parseTimers(null)).toEqual([]);
    expect(parseTimers('{"a":1}')).toEqual([]);
  });
});
