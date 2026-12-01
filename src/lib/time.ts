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

const DURATION_UNIT_RE =
  /(\d+(?:[.,]\d+)?)(?:\s*[-–]\s*\d+(?:[.,]\d+)?)?\s*(ימים|יום|שעות|שעה|ש'|דקות|דקה|דק'|דק|ד'|days?|hours?|hrs?|hr|h|minutes?|mins?|min|m)(?!\p{L})/gu;

const unitMinutes = (u: string) => (/^(ימים|יום|day)/.test(u) ? 1440 : /^(שעות|שעה|ש'|h)/.test(u) ? 60 : 1);

/**
 * Parses free-text durations into minutes:
 * "30 דק'", "8 שעות", "שעה", "שעתיים", "שעה וחצי", "2 שעות וחצי", "חצי שעה", "1:30", "1.5 hours", "1 hr 30 min", "45".
 * Ranges ("3-4 שעות") take the lower bound. Returns null when nothing is found.
 */
export function parseDuration(input: string | null | undefined): number | null {
  if (input == null) return null;
  let s = String(input).toLowerCase().replace(/[״]/g, '"').replace(/[׳`’]/g, "'").trim();
  if (!s) return null;
  const hm = s.match(/^(\d{1,2}):(\d{2})$/);
  if (hm) return Number(hm[1]) * 60 + Number(hm[2]);

  s = s
    .replace(/שלושת רבעי שעה/g, '45 דקות')
    .replace(/חצי שעה/g, '30 דקות')
    .replace(/רבע שעה/g, '15 דקות')
    .replace(/(\d+(?:[.,]\d+)?)\s*(שעות|שעה)\s*וחצי/g, (_, n) => `${parseFloat(n.replace(',', '.')) + 0.5} שעות`)
    .replace(/(\d+(?:[.,]\d+)?)\s*(שעות|שעה)\s*ורבע/g, (_, n) => `${parseFloat(n.replace(',', '.')) + 0.25} שעות`)
    .replace(/שעתיים\s*וחצי/g, '2.5 שעות')
    .replace(/שעתיים/g, '2 שעות')
    .replace(/(?<!\d\s*)שעה\s*וחצי/g, '1.5 שעות')
    .replace(/(?<!\d\s*)שעה\s*ורבע/g, '1.25 שעות')
    .replace(/יומיים/g, '2 ימים')
    .replace(/(?<![\d.]\s*)(שעה|דקה|יום)(?!\p{L})/gu, '1 $1');

  let total = 0;
  let found = false;
  for (const m of s.matchAll(DURATION_UNIT_RE)) {
    total += parseFloat(m[1].replace(',', '.')) * unitMinutes(m[2]);
    found = true;
  }
  if (found) return Math.round(total);
  const plain = s.match(/^(\d+(?:[.,]\d+)?)$/);
  return plain ? Math.round(parseFloat(plain[1].replace(',', '.'))) : null;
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
