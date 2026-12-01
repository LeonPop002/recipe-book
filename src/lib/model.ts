import { BURNER_LEVELS, EQUIPMENT } from './constants';
import { uid } from './ids';
import type {
  BurnerLevel,
  Category,
  CookLogEntry,
  EquipmentId,
  Ingredient,
  IngredientGroup,
  Recipe,
  SourceType,
  Step,
} from './types';

export function newIngredient(p: Partial<Ingredient> = {}): Ingredient {
  return { id: uid(), qty: null, unit: '', name: '', note: '', ...p };
}

export function newGroup(title = '', items: Ingredient[] = []): IngredientGroup {
  return { id: uid(), title, items };
}

export function newStep(p: Partial<Step> = {}): Step {
  return { id: uid(), text: '', timerMin: null, tempC: null, burners: null, grillProfileId: null, ...p };
}

export function newRecipe(p: Partial<Recipe> = {}): Recipe {
  const now = Date.now();
  return {
    id: uid(),
    name: '',
    image: null,
    rating: 0,
    favorite: false,
    categoryId: null,
    tags: [],
    equipment: [],
    grillProfileId: null,
    tempC: null,
    burners: null,
    prepMin: null,
    cookMin: null,
    restMin: null,
    servings: 4,
    ingredientGroups: [],
    steps: [],
    notes: '',
    source: { type: 'other', value: '' },
    cookLog: [],
    createdAt: now,
    updatedAt: now,
    lastCookedAt: null,
    ...p,
  };
}

/** A blank recipe for the "new recipe" form, with one empty ingredient row and one empty step. */
export function blankRecipeDraft(): Recipe {
  return newRecipe({ ingredientGroups: [newGroup('', [newIngredient()])], steps: [newStep()] });
}

/* ---------- Defensive coercion (used when importing backups / external data) ---------- */

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);
const str = (x: unknown, def = ''): string => (typeof x === 'string' ? x : typeof x === 'number' ? String(x) : def);
const num = (x: unknown): number | null => {
  const n = typeof x === 'string' && x.trim() !== '' ? Number(x) : x;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
};
const arr = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);
const id = (x: unknown): string => (typeof x === 'string' && x ? x : uid());

const EQUIPMENT_IDS = new Set<string>(EQUIPMENT.map((e) => e.id));
const SOURCE_TYPES = new Set<string>(['chatgpt', 'claude', 'link', 'other']);

export function normalizeBurners(x: unknown): BurnerLevel[] | null {
  if (!Array.isArray(x) || x.length === 0) return null;
  return x.map((l) => (BURNER_LEVELS.includes(l as BurnerLevel) ? (l as BurnerLevel) : 'off'));
}

function normalizeIngredient(x: unknown): Ingredient {
  const o = isObj(x) ? x : {};
  return { id: id(o.id), qty: num(o.qty), unit: str(o.unit), name: str(o.name), note: str(o.note) };
}

function normalizeStep(x: unknown): Step {
  const o = isObj(x) ? x : { text: str(x) };
  return {
    id: id(o.id),
    text: str(o.text),
    timerMin: num(o.timerMin),
    tempC: num(o.tempC),
    burners: normalizeBurners(o.burners),
    grillProfileId: typeof o.grillProfileId === 'string' ? o.grillProfileId : null,
  };
}

function normalizeLog(x: unknown): CookLogEntry {
  const o = isObj(x) ? x : {};
  return {
    id: id(o.id),
    date: str(o.date),
    result: str(o.result),
    nextTime: str(o.nextTime),
    rating: num(o.rating),
  };
}

export function normalizeRecipe(raw: unknown): Recipe {
  const o = isObj(raw) ? raw : {};
  const base = newRecipe();
  const src = isObj(o.source) ? o.source : {};
  const rating = num(o.rating) ?? 0;
  const servings = num(o.servings);
  return {
    ...base,
    id: id(o.id),
    name: str(o.name).trim(),
    image: typeof o.image === 'string' && o.image.startsWith('data:image/') ? o.image : null,
    rating: Math.max(0, Math.min(5, Math.round(rating))),
    favorite: o.favorite === true,
    categoryId: typeof o.categoryId === 'string' && o.categoryId ? o.categoryId : null,
    tags: arr(o.tags).map((t) => str(t).trim()).filter(Boolean),
    equipment: arr(o.equipment).filter((e): e is EquipmentId => EQUIPMENT_IDS.has(e as string)),
    grillProfileId: typeof o.grillProfileId === 'string' ? o.grillProfileId : null,
    tempC: num(o.tempC),
    burners: normalizeBurners(o.burners),
    prepMin: num(o.prepMin),
    cookMin: num(o.cookMin),
    restMin: num(o.restMin),
    servings: servings && servings > 0 ? servings : base.servings,
    ingredientGroups: arr(o.ingredientGroups).map((g) => {
      const go = isObj(g) ? g : {};
      return { id: id(go.id), title: str(go.title), items: arr(go.items).map(normalizeIngredient) };
    }),
    steps: arr(o.steps).map(normalizeStep),
    notes: str(o.notes),
    source: {
      type: (SOURCE_TYPES.has(src.type as string) ? src.type : 'other') as SourceType,
      value: str(src.value),
    },
    cookLog: arr(o.cookLog).map(normalizeLog),
    createdAt: num(o.createdAt) ?? base.createdAt,
    updatedAt: num(o.updatedAt) ?? base.updatedAt,
    lastCookedAt: num(o.lastCookedAt),
  };
}

export function normalizeCategory(raw: unknown, index = 0): Category | null {
  const o = isObj(raw) ? raw : null;
  if (!o) return null;
  const name = str(o.name).trim();
  if (!name) return null;
  return {
    id: id(o.id),
    name,
    icon: str(o.icon) || '🍽️',
    order: num(o.order) ?? index,
    keywords: arr(o.keywords).map((k) => str(k).trim()).filter(Boolean),
  };
}

/** Drops empty ingredient rows, empty groups and empty steps; trims text before saving. */
export function cleanRecipe(r: Recipe): Recipe {
  const groups = r.ingredientGroups
    .map((g) => ({
      ...g,
      title: g.title.trim(),
      items: g.items
        .filter((i) => i.name.trim() || i.qty != null)
        .map((i) => ({ ...i, name: i.name.trim(), unit: i.unit.trim(), note: i.note.trim() })),
    }))
    .filter((g) => g.items.length > 0 || g.title);
  const steps = r.steps
    .map((s) => ({ ...s, text: s.text.trim() }))
    .filter((s) => s.text || s.timerMin != null || s.tempC != null || s.burners || s.grillProfileId);
  return {
    ...r,
    name: r.name.trim(),
    tags: [...new Set(r.tags.map((t) => t.trim()).filter(Boolean))],
    ingredientGroups: groups,
    steps,
    notes: r.notes.trim(),
    source: { ...r.source, value: r.source.value.trim() },
  };
}

/** Only http(s) links are rendered as links (imported data could contain javascript: URLs). */
export function safeUrl(value: string): string | null {
  return /^https?:\/\//i.test(value.trim()) ? value.trim() : null;
}
