const UNICODE_FRACTIONS: Record<string, number> = {
  '½': 1 / 2,
  '⅓': 1 / 3,
  '⅔': 2 / 3,
  '¼': 1 / 4,
  '¾': 3 / 4,
  '⅛': 1 / 8,
  '⅜': 3 / 8,
  '⅝': 5 / 8,
  '⅞': 7 / 8,
};

const QTY_RE = /^(\d+(?:\.\d+)?)?\s*(?:(\d+)\/(\d+)|([½⅓⅔¼¾⅛⅜⅝⅞]))?$/;

/** Parses "2", "1.5", "1,5", "1/2", "1 1/2", "1½", "½". Ranges like "2-3" take the first number. */
export function parseQuantity(input: string | null | undefined): number | null {
  if (input == null) return null;
  let s = String(input).trim().replace(',', '.');
  if (!s) return null;
  const range = s.match(/^(.+?)\s*[-–]\s*.+$/);
  if (range) s = range[1];
  const m = s.match(QTY_RE);
  if (!m || (!m[1] && !m[2] && !m[4])) return null;
  let value = m[1] ? parseFloat(m[1]) : 0;
  if (m[2] && m[3]) {
    const den = parseInt(m[3], 10);
    if (den === 0) return null;
    value += parseInt(m[2], 10) / den;
  }
  if (m[4]) value += UNICODE_FRACTIONS[m[4]];
  return value;
}

const NICE_FRACTIONS: [number, string][] = [
  [0, ''],
  [1 / 8, '⅛'],
  [1 / 4, '¼'],
  [1 / 3, '⅓'],
  [1 / 2, '½'],
  [2 / 3, '⅔'],
  [3 / 4, '¾'],
  [1, ''],
];

/** Formats a quantity for cooks: 1.5 → "1½", 0.333 → "⅓", 12.25 → "12.3", 1500 → "1500". */
export function formatQuantity(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '';
  if (n >= 100) return String(Math.round(n));
  if (n >= 10) return String(Math.round(n * 10) / 10);
  const whole = Math.floor(n);
  const frac = n - whole;
  for (const [v, sym] of NICE_FRACTIONS) {
    if (Math.abs(frac - v) < 0.03) {
      const w = v === 1 ? whole + 1 : whole;
      if (w === 0) return sym || '0';
      return `${w}${sym}`;
    }
  }
  return String(Math.round(n * 100) / 100);
}

export function scaleQuantity(qty: number | null, fromServings: number, toServings: number): number | null {
  if (qty == null) return null;
  if (!fromServings || fromServings <= 0) return qty;
  return (qty * toServings) / fromServings;
}
