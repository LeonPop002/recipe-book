import { suggestCategory } from './classify';
import { BURNER_LABELS, DEFAULT_BURNER_NAMES } from './constants';
import { findProfileByName } from './grill';
import { newGroup, newIngredient, newRecipe, newStep } from './model';
import { parseQuantity } from './quantity';
import { normalize } from './search';
import { parseDuration } from './time';
import type { BurnerLevel, Category, EquipmentId, GrillProfile, Ingredient, IngredientGroup, Recipe, SourceType, Step } from './types';
import { lookupUnit, unifyQuotes } from './units';

/* ============================================================
 * Small field parsers
 * ============================================================ */

/** "110", "110°C", "230 מעלות", "450F" (→ °C). Returns whole °C. */
export function parseTemperature(input: string): number | null {
  const s = unifyQuotes(input).toLowerCase();
  const m = s.match(/(-?\d+(?:[.,]\d+)?)\s*(°\s*[cf]?|מעלות(?:\s*(?:צלזיוס|פרנהייט))?|[cf](?!\p{L})|צלזיוס|פרנהייט)?/u);
  if (!m) return null;
  const v = parseFloat(m[1].replace(',', '.'));
  const isF = /f|פרנהייט/.test(m[2] ?? '');
  return Math.round(isF ? ((v - 32) * 5) / 9 : v);
}

const LEVELS: [RegExp, BurnerLevel][] = [
  [/^(כבוי|כבויה|סגור|off|0)$/, 'off'],
  // In-between knob positions, either order: "נמוך-בינוני", "בינוני נמוך", "medium-low".
  [/^((נמוך|נמוכה)-(בינוני|בינונית)|(בינוני|בינונית)-(נמוך|נמוכה)|low-med(ium)?|med(ium)?-low)$/, 'low-medium'],
  [/^((בינוני|בינונית)-(גבוה|גבוהה)|(גבוה|גבוהה)-(בינוני|בינונית)|med(ium)?-high|high-med(ium)?)$/, 'medium-high'],
  [/^(נמוך|נמוכה|low|min)$/, 'low'],
  [/^(בינוני|בינונית|medium|med)$/, 'medium'],
  [/^(גבוה|גבוהה|high|max|מקסימום|מקס)$/, 'high'],
];

export function parseBurnerLevel(word: string): BurnerLevel | null {
  const w = word
    .trim()
    .toLowerCase()
    .replace(/[.!]$/, '')
    .replace(/\s*[-–־/]\s*|\s+/g, '-');
  return LEVELS.find(([re]) => re.test(w))?.[1] ?? null;
}

const POSITIONS: [RegExp, number][] = [
  [/^(שמאל|שמאלי|השמאלי|left)$/, 0],
  [/^(אמצע|אמצעי|האמצעי|מרכז|middle|center|centre|mid)$/, 1],
  [/^(ימין|ימני|הימני|right)$/, 2],
];

const ALL_RE = /^(הכל|הכול|כולם|כל המבערים|all)$/;

/** "שמאל=נמוך, אמצע=כבוי, ימין=כבוי" → ['low','off','off']. Unmentioned burners are off. */
export function parseBurners(input: string, count = 3): BurnerLevel[] | null {
  const result: BurnerLevel[] = Array(count).fill('off');
  let any = false;
  for (const part of unifyQuotes(input).split(/[,،;|]/)) {
    const p = part.trim().toLowerCase();
    if (!p) continue;
    // "שמאל=נמוך-בינוני", "שמאל: גבוה", "שמאל נמוך-בינוני", "שמאל בינוני גבוה": try the splits until
    // one gives a burner name and a level (the level itself may contain a hyphen or a space).
    const splits = [/^(.+?)\s*[=:]\s*(.+)$/, /^(.+?)\s*[–-]\s*(.+)$/, /^(\S+(?:\s+\S+)?)\s+(\S+(?:[\s-]+\S+)?)$/, /^(.+)\s+(\S+)$/];
    let name = '';
    let level: BurnerLevel | null = null;
    for (const re of splits) {
      const m = p.match(re);
      if (!m) continue;
      const n = m[1].replace(/^(מבער|burner)\s*/, '').trim();
      const l = parseBurnerLevel(m[2]);
      if (l && (ALL_RE.test(n) || POSITIONS.some(([pr]) => pr.test(n)))) {
        name = n;
        level = l;
        break;
      }
    }
    if (!level) continue;
    if (ALL_RE.test(name)) {
      result.fill(level);
      any = true;
      continue;
    }
    const pos = POSITIONS.find(([re]) => re.test(name));
    if (pos && pos[1] < count) {
      result[pos[1]] = level;
      any = true;
    }
  }
  return any ? result : null;
}

const EQUIPMENT_WORDS: [RegExp, EquipmentId][] = [
  [/מעשנה|smoker/i, 'smoker'],
  [/גריל|grill|וובר|weber/i, 'gas-grill'],
  [/מחבת|pan|skillet|ווק|wok/i, 'pan'],
  [/תנור|oven/i, 'oven'],
  [/סיר|pot|דאץ|dutch/i, 'pot'],
];

/** "גריל גז, מחבת" / "גריל ומחבת" → ['gas-grill', 'pan']. Unknown items → 'other'. */
export function parseEquipment(input: string): EquipmentId[] {
  const out = new Set<EquipmentId>();
  for (const part of input.split(/[,/،+]|\s+ו(?=[א-ת])/)) {
    const p = part.trim();
    if (!p) continue;
    out.add(EQUIPMENT_WORDS.find(([re]) => re.test(p))?.[1] ?? 'other');
  }
  return [...out];
}

function parseSource(value: string): { type: SourceType; value: string } {
  const v = value.trim();
  if (/chat\s*-?gpt|openai|צ'?אט\s*ג'?י?פי?טי/i.test(v)) return { type: 'chatgpt', value: '' };
  if (/claude|קלוד/i.test(v)) return { type: 'claude', value: '' };
  const url = v.match(/https?:\/\/\S+/);
  if (url) return { type: 'link', value: url[0] };
  return { type: 'other', value: v };
}

/* ============================================================
 * Ingredient line
 * ============================================================ */

const LIST_MARKER = /^\s*(?:[-*•·▪◦‣]\s+|\d+\s*[.)](?=\s)|\(\d+\)\s*|שלב\s*\d+\s*[:.)–-]?\s*|step\s*\d+\s*[:.)–-]?\s*)/i;
const hasListMarker = (line: string) => LIST_MARKER.test(line);
const stripListMarker = (line: string) => line.replace(LIST_MARKER, '').trim();
const stripMarkdown = (s: string) => s.replace(/\*\*|__/g, '').replace(/^\s*>\s?/, '');

const FRACTIONS = '½⅓⅔¼¾⅛⅜⅝⅞';
const NUM = `(?:\\d+\\s+\\d+\\/\\d+|\\d+\\/\\d+|\\d*\\s?[${FRACTIONS}]|\\d+(?:[.,]\\d+)?)`;
const QTY_RE = new RegExp(`^${NUM}(?:\\s*[-–]\\s*${NUM})?`);
const WORD_QTY: [string, number][] = [
  ['שלושת רבעי', 0.75],
  ['חצי', 0.5],
  ['רבע', 0.25],
  ['שליש', 1 / 3],
];

/** "2 כף מלח גס", "3 שיני שום (מעוך)", "500g קמח 00", "בריסקט, עם שכבת שומן", "מלח לפי הטעם". */
export function parseIngredientLine(raw: string, customUnits: string[] = []): Ingredient {
  let s = unifyQuotes(stripMarkdown(stripListMarker(raw))).trim();
  const notes: string[] = [];

  const paren = s.match(/\(([^)]*)\)/);
  if (paren && paren.index !== undefined) {
    if (paren[1].trim()) notes.push(paren[1].trim());
    s = (s.slice(0, paren.index) + s.slice(paren.index + paren[0].length)).replace(/\s{2,}/g, ' ').trim();
  }

  let qty: number | null = null;
  const qm = s.match(QTY_RE);
  if (qm) {
    qty = parseQuantity(qm[0]);
    s = s.slice(qm[0].length).trim();
  } else {
    for (const [word, value] of WORD_QTY) {
      if (s.startsWith(word + ' ')) {
        qty = value;
        s = s.slice(word.length).trim();
        break;
      }
    }
  }

  let unit = '';
  const token = s.split(/\s+/)[0] ?? '';
  const u = lookupUnit(token, customUnits);
  if (u && (qty != null || s.length > token.length)) {
    unit = u;
    s = s.slice(token.length).trim();
    if (qty == null && u !== 'קורט') qty = 1;
  }
  s = s.replace(/^(של|of)\s+/i, '');

  const comma = s.indexOf(',');
  if (comma > 0) {
    notes.unshift(s.slice(comma + 1).trim());
    s = s.slice(0, comma).trim();
  }

  return newIngredient({ qty, unit, name: s.replace(/[.;:]+$/, '').trim(), note: notes.filter(Boolean).join(', ') });
}

/* ============================================================
 * Whole recipe
 * ============================================================ */

type Mode = 'header' | 'ingredients' | 'steps' | 'notes';

const STEP_HEADERS = ['שלבים', 'השלבים', 'שלבי הכנה', 'שלבי ההכנה', 'אופן ההכנה', 'אופן הכנה', 'דרך ההכנה', 'דרך הכנה', 'הוראות הכנה', 'הוראות', 'הכנה', 'ההכנה', 'instructions', 'directions', 'method', 'steps', 'preparation'];
const NOTE_HEADERS = ['הערות', 'הערה', 'טיפים', 'טיפ', 'טיפים והערות', 'notes', 'tips', 'note'];

/** Recognises a section heading ("## מצרכים", "**אופן ההכנה:**", "מצרכים לבצק:", "Ingredients"). */
function sectionOf(line: string): { mode: Mode; group: string; rest: string } | null {
  let t = stripMarkdown(line).replace(/^#+\s*/, '').replace(/^[^\p{L}\d]+/u, '').trim();
  let rest = '';
  const colon = t.indexOf(':');
  if (colon >= 0) {
    rest = t.slice(colon + 1).trim();
    t = t.slice(0, colon).trim();
  }
  t = t.replace(/\s*\([^)]*\)\s*$/, '').trim();
  if (t.length > 40) return null;
  const lower = t.toLowerCase();
  if (/^(מצרכים|המצרכים|רכיבים|חומרים|ingredients)(\s|$)/.test(lower)) {
    return { mode: 'ingredients', group: t.replace(/^\S+\s*/, ''), rest };
  }
  if (STEP_HEADERS.includes(lower)) return { mode: 'steps', group: '', rest };
  if (NOTE_HEADERS.includes(lower)) return { mode: 'notes', group: '', rest };
  return null;
}

type Field = 'name' | 'category' | 'tags' | 'equipment' | 'temp' | 'burners' | 'profile' | 'prep' | 'cook' | 'rest' | 'total' | 'servings' | 'source';

const FIELDS: [RegExp, Field][] = [
  [/^(שם|שם המתכון|name|title)$/, 'name'],
  [/^(קטגוריה|category)$/, 'category'],
  [/^(תגיות|תגית|tags?)$/, 'tags'],
  [/^(ציוד|כלי|equipment)$/, 'equipment'],
  [/^(טמפרטורה|טמפרטורה כללית|טמפרטורת \S+|טמפ'|temp|temperature)$/, 'temp'],
  [/^(מבערים|מצב מבערים|burners)$/, 'burners'],
  [/^(פרופיל|פרופיל גריל|grill profile|profile)$/, 'profile'],
  [/^(זמן הכנה|זמן ההכנה|prep|prep time)$/, 'prep'],
  [/^(זמן בישול|זמן הבישול|זמן אפייה|זמן אפיה|זמן צלייה|זמן עישון|cook|cook time|cooking time|bake time)$/, 'cook'],
  [/^(זמן מנוחה|מנוחה|rest|rest time|resting time)$/, 'rest'],
  [/^(זמן כולל|total|total time)$/, 'total'],
  [/^(מנות|מספר מנות|כמות מנות|servings|serves|yield)$/, 'servings'],
  [/^(מקור|source)$/, 'source'],
];

function fieldOf(line: string): { field: Field; value: string } | null {
  const m = unifyQuotes(stripMarkdown(stripListMarker(line))).match(/^([^:]{1,24}):\s*(.+)$/);
  if (!m) return null;
  const key = m[1].trim().toLowerCase();
  const f = FIELDS.find(([re]) => re.test(key));
  return f ? { field: f[1], value: m[2].trim() } : null;
}

const CHAT_PREAMBLE = /^(בטח|הנה|בשמחה|כמובן|בוודאי|אין בעיה|sure|here(?:'s| is)|of course|certainly)(?!\p{L})/iu;

const STEP_TAG_RE = /\[\s*(מבערים|טיימר|טמפרטורה|טמפ'|פרופיל|burners|timer|temp(?:erature)?|profile)\s*:\s*([^\]]+)\]/giu;
const STEP_TEMP_RE = /(\d{2,3})\s*(?:°\s*[CF]?|מעלות)(?!\s*(?:בפנים|פנימית|במרכז))/iu;
const STEP_DURATION_RE =
  /(\d+(?:[.,]\d+)?(?:\s*[-–]\s*\d+(?:[.,]\d+)?)?\s*(?:דקות|דקה|דק'|שעות|שעה|minutes?|mins?|hours?|hrs?)(?:\s*וחצי)?|שעתיים|חצי שעה|רבע שעה|שעה וחצי)/iu;

function parseStep(raw: string): { step: Step; tagged: boolean; profileName: string } {
  let text = unifyQuotes(stripMarkdown(raw));
  const step = newStep();
  let tagged = false;
  let profileName = '';
  text = text.replace(STEP_TAG_RE, (_, key: string, value: string) => {
    tagged = true;
    const k = key.toLowerCase();
    if (k === 'פרופיל' || k === 'profile') profileName = value.trim();
    else if (k === 'מבערים' || k === 'burners') step.burners = parseBurners(value);
    else if (k === 'טיימר' || k === 'timer') step.timerMin = parseDuration(value);
    else step.tempC = parseTemperature(value);
    return ' ';
  });
  step.text = text.replace(/\s{2,}/g, ' ').replace(/\s+([.,])/g, '$1').trim();
  return { step, tagged, profileName };
}

/** Fills timer/temperature from the step's own words ("לצלות 4 דקות ב־250 מעלות"). Used when the text has no [tags]. */
function detectStepExtras(step: Step) {
  if (step.tempC == null) {
    const t = step.text.match(STEP_TEMP_RE);
    if (t) step.tempC = parseTemperature(t[0]);
  }
  if (step.timerMin == null) {
    const d = step.text.match(STEP_DURATION_RE);
    if (d) step.timerMin = parseDuration(d[0]);
  }
}

function resolveCategory(value: string, categories: Category[]): Category | null {
  const n = normalize(value);
  if (!n) return null;
  return (
    categories.find((c) => normalize(c.name) === n) ??
    categories.find((c) => normalize(c.name).includes(n) || n.includes(normalize(c.name))) ??
    categories.find((c) => c.keywords.some((k) => normalize(k) === n)) ??
    null
  );
}

export interface ParseContext {
  categories: Category[];
  units?: string[];
  /** Used when the text has no "מקור:" line. */
  defaultSource?: SourceType;
  /** Grill profiles, for "פרופיל: …" lines and [פרופיל: …] step tags. */
  profiles?: GrillProfile[];
}

export interface ParseResult {
  recipe: Recipe;
  warnings: string[];
  /** Set when the category was chosen by auto-classification. */
  autoCategory: { categoryId: string; matched: string[] } | null;
}

/**
 * Parses a recipe pasted from a chat. Supports the documented format (see IMPORT_TEMPLATE) and
 * extracts as much as possible from free text (markdown headings, bullet/numbered lists).
 */
export function parseRecipeText(input: string, ctx: ParseContext): ParseResult {
  const recipe = newRecipe({ servings: 4, source: { type: ctx.defaultSource ?? 'other', value: '' } });
  const warnings: string[] = [];
  const groups: IngredientGroup[] = [];
  const steps: Step[] = [];
  const noteLines: string[] = [];
  const descLines: string[] = [];
  let mode: Mode = 'header';
  let group: IngredientGroup | null = null;
  let anyTagged = false;
  let stepsNumbered = false;
  let totalMin: number | null = null;
  let categoryText = '';
  let profileText = '';
  const stepProfiles: [Step, string][] = [];

  const addIngredient = (ing: Ingredient) => {
    if (!ing.name && ing.qty == null) return;
    if (!group) {
      group = newGroup('');
      groups.push(group);
    }
    group.items.push(ing);
  };
  const startGroup = (title: string) => {
    if (group && group.items.length === 0) group.title = title;
    else {
      group = newGroup(title);
      groups.push(group);
    }
  };
  const addStepLine = (line: string) => {
    const marked = hasListMarker(line);
    if (marked) stepsNumbered = true;
    const content = stripListMarker(line);
    if (!content) return;
    if (!marked && stepsNumbered && steps.length > 0 && !/\[/.test(content)) {
      const last = steps[steps.length - 1];
      last.text = `${last.text} ${stripMarkdown(content)}`.trim();
      return;
    }
    const { step, tagged, profileName } = parseStep(content);
    if (tagged) anyTagged = true;
    if (profileName) stepProfiles.push([step, profileName]);
    if (step.text || tagged) steps.push(step);
  };

  const lines = unifyQuotes(input).replace(/\r\n?/g, '\n').split('\n');
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || /^[-=_*]{3,}$/.test(line)) continue;

    // Title: "# שם" (single #) anywhere before the first section.
    if (mode === 'header' && /^#\s+/.test(line) && !recipe.name && !sectionOf(line)) {
      recipe.name = stripMarkdown(line.replace(/^#\s+/, '')).trim();
      continue;
    }

    const section = sectionOf(line);
    const field = mode === 'header' ? fieldOf(line) : null;

    if (field) {
      const v = field.value;
      switch (field.field) {
        case 'name':
          recipe.name = v;
          break;
        case 'category':
          categoryText = v;
          break;
        case 'tags':
          recipe.tags = [...new Set(v.split(/[,،#]/).map((t) => t.trim()).filter(Boolean))];
          break;
        case 'equipment':
          recipe.equipment = parseEquipment(v);
          break;
        case 'temp':
          recipe.tempC = parseTemperature(v);
          break;
        case 'burners':
          recipe.burners = parseBurners(v);
          break;
        case 'profile':
          profileText = v;
          break;
        case 'prep':
          recipe.prepMin = parseDuration(v);
          break;
        case 'cook':
          recipe.cookMin = parseDuration(v);
          break;
        case 'rest':
          recipe.restMin = parseDuration(v);
          break;
        case 'total':
          totalMin = parseDuration(v);
          break;
        case 'servings': {
          const n = v.match(/\d+(?:[.,]\d+)?/);
          const q = n ? parseQuantity(n[0]) : null;
          if (q && q > 0) recipe.servings = Math.round(q);
          break;
        }
        case 'source':
          recipe.source = parseSource(v);
          break;
      }
      continue;
    }

    if (section) {
      mode = section.mode;
      group = null;
      if (section.mode === 'ingredients' && section.group) startGroup(section.group);
      if (section.rest) {
        if (mode === 'notes') noteLines.push(section.rest);
        else if (mode === 'steps') addStepLine(section.rest);
        else addIngredient(parseIngredientLine(section.rest, ctx.units));
      }
      continue;
    }

    switch (mode) {
      case 'header': {
        if (!recipe.name && CHAT_PREAMBLE.test(line)) {
          // "בטח! הנה מתכון ל…" – chat small talk, not the title.
        } else if (!recipe.name && !hasListMarker(line)) {
          recipe.name = stripMarkdown(line.replace(/^#+\s*/, '')).replace(/[:：]$/, '').trim();
        } else if (/^\s*\d+\s*[.)]\s/.test(line)) {
          addStepLine(line);
        } else if (/^\s*[-*•·]\s/.test(line) || QTY_RE.test(line)) {
          addIngredient(parseIngredientLine(line, ctx.units));
        } else {
          descLines.push(stripMarkdown(line.replace(/^#+\s*/, '')));
        }
        break;
      }
      case 'ingredients': {
        const isGroupHeading =
          /^#{2,}\s*/.test(line) ||
          (/^\*\*[^*]+\*\*:?$/.test(line) && !QTY_RE.test(stripMarkdown(line))) ||
          (/:$/.test(line) && !QTY_RE.test(stripListMarker(line)) && line.length <= 40);
        if (isGroupHeading) startGroup(stripMarkdown(line.replace(/^#+\s*/, '')).replace(/:$/, '').trim());
        else addIngredient(parseIngredientLine(line, ctx.units));
        break;
      }
      case 'steps':
        if (/^#+\s/.test(line)) break; // sub-headings inside the method are dropped
        addStepLine(line);
        break;
      case 'notes':
        noteLines.push(stripMarkdown(line));
        break;
    }
  }

  if (!anyTagged) steps.forEach(detectStepExtras);
  if (recipe.prepMin == null && recipe.cookMin == null && recipe.restMin == null && totalMin != null) {
    recipe.cookMin = totalMin;
  }

  recipe.ingredientGroups = groups.filter((g) => g.items.length > 0 || g.title);
  recipe.steps = steps;
  recipe.notes = [...descLines, ...noteLines].join('\n').trim();
  recipe.name = recipe.name.replace(/^מתכון\s*[:–-]\s*/, '').trim();

  let autoCategory: ParseResult['autoCategory'] = null;
  if (categoryText) {
    const cat = resolveCategory(categoryText, ctx.categories);
    if (cat) recipe.categoryId = cat.id;
    else warnings.push(`הקטגוריה "${categoryText}" לא קיימת אצלך.`);
  }
  if (!recipe.categoryId) {
    const s = suggestCategory(recipe, ctx.categories);
    if (s) {
      recipe.categoryId = s.categoryId;
      autoCategory = { categoryId: s.categoryId, matched: s.matched };
    }
  }

  // Grill profiles: a link replaces the burners written in the text (the profile is the source of truth).
  const missingProfiles = new Set<string>();
  const linkProfile = (target: Recipe | Step, name: string) => {
    const p = findProfileByName(name, ctx.profiles ?? []);
    if (p) {
      target.grillProfileId = p.id;
      target.burners = null;
    } else missingProfiles.add(name);
  };
  if (profileText) linkProfile(recipe, profileText);
  for (const [step, name] of stepProfiles) linkProfile(step, name);
  for (const name of missingProfiles) warnings.push(`פרופיל הגריל "${name}" לא קיים אצלך.`);

  if (!recipe.name) warnings.push('לא נמצא שם למתכון.');
  if (recipe.ingredientGroups.length === 0) warnings.push('לא זוהו מצרכים.');
  if (recipe.steps.length === 0) warnings.push('לא זוהו שלבים.');

  return { recipe, warnings, autoCategory };
}

/** The format to ask an AI for. Also shown/copied from the import screen. */
export const IMPORT_TEMPLATE = `# שם המתכון
קטגוריה: מעשנה
תגיות: בקר, ארוחת שישי
ציוד: גריל גז
טמפרטורה: 110
מבערים: שמאל=נמוך, אמצע=כבוי, ימין=כבוי
זמן הכנה: 30 דק'
זמן בישול: 8 שעות
זמן מנוחה: 1 שעה
מנות: 8

## מצרכים
### לשפשוף
- 2 כף מלח גס
- 2 כף פלפל שחור גרוס
### בשר
- 3 ק"ג בריסקט

## שלבים
1. לשפשף את הבשר בתערובת ולהשאיר בצד.
2. לחמם את הגריל [מבערים: שמאל=גבוה, אמצע=כבוי, ימין=כבוי] [טיימר: 15 דק']
3. להעביר לצד העקיף ולעשן [טמפרטורה: 110] [טיימר: 4 שעות]
4. לעטוף בנייר אפייה ולהמשיך [טיימר: 4 שעות]

## הערות
טקסט חופשי`;

export const AI_PROMPT = `החזר את המתכון בעברית, בדיוק בפורמט הבא (בלי טקסט נוסף לפני או אחרי):

${IMPORT_TEMPLATE}

כללים:
- קטגוריה אחת מתוך: מעשנה, גריל, מחבת, תנור, רטבים ומרינדות, פיצה ובצקים, תוספות, קינוחים, אחר.
- ציוד: מעשנה / גריל גז / מחבת / תנור / סיר / אחר.
- טמפרטורות במעלות צלזיוס.
- מבערים (גריל גז עם 3 מבערים): שמאל/אמצע/ימין = כבוי/נמוך/נמוך-בינוני/בינוני/בינוני-גבוה/גבוה.
- בכל שלב אפשר להוסיף [טיימר: ...], [טמפרטורה: ...], [מבערים: ...].
- מצרכים: כמות, יחידה, שם. הערה אחרי פסיק. אפשר לחלק לקבוצות עם ###.`;

const burnersText = (burners: BurnerLevel[]) =>
  burners.map((l, i) => `${DEFAULT_BURNER_NAMES[i] ?? i + 1}=${BURNER_LABELS[l]}`).join(', ');

/**
 * The prompt to copy into a chat. With the user's grill profiles, the AI is asked to use them by name
 * ([פרופיל: …]) where one fits, so imported steps come back linked.
 */
export function buildAiPrompt(profiles: GrillProfile[] = []): string {
  const list = profiles.filter((p) => p.tempC != null);
  if (!list.length) return AI_PROMPT;
  const lines = list.map((p) => `  - ${p.name}: ${p.tempC}°C, ${burnersText(p.burners)}`);
  return `${AI_PROMPT}
- פרופילי הגריל שלי (טמפרטורה שנמדדה ומצב מבערים):
${lines.join('\n')}
  כששלב מתאים לאחד מהם, הוסף לשלב [פרופיל: שם הפרופיל] במקום [מבערים: ...]. אפשר גם שורה "פרופיל: ..." בראש המתכון.`;
}
