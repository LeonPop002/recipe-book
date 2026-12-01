import { describe, expect, it } from 'vitest';
import { formatQuantity, parseQuantity, scaleQuantity } from '../../src/lib/quantity';

describe('parseQuantity', () => {
  it.each([
    ['2', 2],
    ['1.5', 1.5],
    ['1,5', 1.5],
    ['1/2', 0.5],
    ['1 1/2', 1.5],
    ['1½', 1.5],
    ['½', 0.5],
    ['¾', 0.75],
    ['2-3', 2],
    ['  3  ', 3],
  ])('%s → %d', (input, expected) => {
    expect(parseQuantity(input)).toBeCloseTo(expected);
  });

  it.each(['', '   ', 'abc', '1/0', null, undefined])('returns null for %s', (input) => {
    expect(parseQuantity(input as string)).toBeNull();
  });
});

describe('formatQuantity', () => {
  it.each([
    [2, '2'],
    [1.5, '1½'],
    [0.5, '½'],
    [1 / 3, '⅓'],
    [2 / 3, '⅔'],
    [0.25, '¼'],
    [2.75, '2¾'],
    [0.125, '⅛'],
    [0.99, '1'],
    [1.2, '1.2'],
    [12.25, '12.3'],
    [1500, '1500'],
    [0, '0'],
  ])('%d → %s', (n, expected) => {
    expect(formatQuantity(n)).toBe(expected);
  });

  it('returns empty for null', () => {
    expect(formatQuantity(null)).toBe('');
  });

  it('round-trips through parseQuantity', () => {
    for (const n of [0.5, 1.5, 2.25, 3, 0.75]) expect(parseQuantity(formatQuantity(n))).toBeCloseTo(n);
  });
});

describe('scaleQuantity', () => {
  it('scales proportionally to servings', () => {
    expect(scaleQuantity(3, 8, 4)).toBe(1.5);
    expect(scaleQuantity(2, 4, 6)).toBe(3);
  });

  it('keeps null quantities (e.g. "salt to taste")', () => {
    expect(scaleQuantity(null, 4, 8)).toBeNull();
  });

  it('does not divide by zero servings', () => {
    expect(scaleQuantity(2, 0, 4)).toBe(2);
  });

  it('formats scaled brisket rub for half the servings', () => {
    expect(formatQuantity(scaleQuantity(3, 8, 4))).toBe('1½');
    expect(formatQuantity(scaleQuantity(2, 8, 2))).toBe('½');
    expect(formatQuantity(scaleQuantity(500, 4, 6))).toBe('750');
  });
});
