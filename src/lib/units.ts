/** Canonical unit → spellings that mean it (Hebrew singular/plural/abbreviations, English). */
const UNIT_ALIASES: Record<string, string[]> = {
  כף: ['כף', 'כפות', "כ'", 'tbsp', 'tbs', 'tablespoon', 'tablespoons'],
  כפית: ['כפית', 'כפיות', "כפ'", 'tsp', 'teaspoon', 'teaspoons'],
  כוס: ['כוס', 'כוסות', 'cup', 'cups'],
  גרם: ['גרם', 'גרמים', "גר'", 'גר', "ג'", 'g', 'gr', 'gram', 'grams'],
  'ק"ג': ['ק"ג', 'קג', 'קילו', 'קילוגרם', 'kg', 'kilo'],
  'מ"ל': ['מ"ל', 'מל', 'ml'],
  ליטר: ['ליטר', 'ליטרים', "ל'", 'l', 'liter', 'liters', 'litre'],
  יחידה: ['יחידה', 'יחידות', "יח'", 'יח', 'pcs', 'pc', 'piece', 'pieces'],
  שן: ['שן', 'שיני', 'שיניים', 'clove', 'cloves'],
  קורט: ['קורט', 'pinch'],
  חבילה: ['חבילה', 'חבילות', "חב'", 'package', 'pack'],
  פרוסה: ['פרוסה', 'פרוסות', 'slice', 'slices'],
  ענף: ['ענף', 'ענפים', 'ענפי', 'sprig', 'sprigs'],
  צרור: ['צרור', 'צרורות', 'bunch'],
  קופסה: ['קופסה', 'קופסת', 'קופסאות', 'פחית', 'פחיות', 'can', 'cans'],
  'ס"מ': ['ס"מ', 'סמ', 'cm'],
};

const ALIAS_TO_UNIT = new Map<string, string>();
for (const [unit, aliases] of Object.entries(UNIT_ALIASES)) for (const a of aliases) ALIAS_TO_UNIT.set(a.toLowerCase(), unit);

/** Unify Hebrew gershayim/geresh with plain quotes. */
export const unifyQuotes = (s: string) => s.replace(/״/g, '"').replace(/[׳’`]/g, "'");

/** Returns the canonical unit for a token, or null. Custom units (from settings) match as-is. */
export function lookupUnit(token: string, customUnits: string[] = []): string | null {
  const t = unifyQuotes(token).toLowerCase().replace(/[.,:;]+$/, '');
  if (!t) return null;
  const known = ALIAS_TO_UNIT.get(t);
  if (known) return known;
  return customUnits.find((u) => unifyQuotes(u).toLowerCase() === t) ?? null;
}
