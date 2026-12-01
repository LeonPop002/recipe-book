export interface Timed {
  prepMin: number | null;
  cookMin: number | null;
  restMin: number | null;
}

/** Total time = prep + cook + rest. Null when none of them is set. */
export function totalMinutes(r: Timed): number | null {
  const parts = [r.prepMin, r.cookMin, r.restMin].filter((v): v is number => v != null && Number.isFinite(v));
  if (parts.length === 0) return null;
  return parts.reduce((a, b) => a + b, 0);
}

function hoursLabel(h: number): string {
  if (h === 1) return 'שעה';
  if (h === 2) return 'שעתיים';
  return `${h} שעות`;
}

/** 45 → "45 דק'", 60 → "שעה", 90 → "שעה ו־30 דק'", 480 → "8 שעות". */
export function formatDuration(min: number | null | undefined): string {
  if (min == null || !Number.isFinite(min)) return '';
  const total = Math.round(min);
  if (total < 60) return `${total} דק'`;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return m ? `${hoursLabel(h)} ו־${m} דק'` : hoursLabel(h);
}

/** Compact form for cards: 90 → "1:30 ש'", 45 → "45 ד'". */
export function formatDurationShort(min: number | null | undefined): string {
  if (min == null || !Number.isFinite(min)) return '';
  const total = Math.round(min);
  if (total < 60) return `${total} ד'`;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return m ? `${h}:${String(m).padStart(2, '0')} ש'` : `${h} ש'`;
}
