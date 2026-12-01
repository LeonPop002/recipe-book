import { describe, expect, it } from 'vitest';
import { formatDuration, formatDurationShort, totalMinutes } from '../../src/lib/time';

describe('totalMinutes', () => {
  it('sums prep + cook + rest', () => {
    expect(totalMinutes({ prepMin: 30, cookMin: 480, restMin: 60 })).toBe(570);
  });

  it('ignores missing parts', () => {
    expect(totalMinutes({ prepMin: 10, cookMin: null, restMin: 5 })).toBe(15);
  });

  it('is null when nothing is set', () => {
    expect(totalMinutes({ prepMin: null, cookMin: null, restMin: null })).toBeNull();
  });

  it('counts explicit zeros', () => {
    expect(totalMinutes({ prepMin: 0, cookMin: null, restMin: null })).toBe(0);
  });
});

describe('formatDuration', () => {
  it.each([
    [45, "45 דק'"],
    [60, 'שעה'],
    [90, "שעה ו־30 דק'"],
    [120, 'שעתיים'],
    [480, '8 שעות'],
    [570, "9 שעות ו־30 דק'"],
    [1440, '24 שעות'],
  ])('%d → %s', (min, expected) => {
    expect(formatDuration(min)).toBe(expected);
  });

  it('is empty for null', () => {
    expect(formatDuration(null)).toBe('');
  });
});

describe('formatDurationShort', () => {
  it.each([
    [25, "25 ד'"],
    [60, "1 ש'"],
    [570, "9:30 ש'"],
    [65, "1:05 ש'"],
  ])('%d → %s', (min, expected) => {
    expect(formatDurationShort(min)).toBe(expected);
  });
});
