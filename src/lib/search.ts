import { UNCATEGORIZED } from './constants';
import { totalMinutes } from './time';
import type { EquipmentId, Recipe } from './types';

const FINALS: Record<string, string> = { ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ' };

/** Lower-case, strip niqqud/quotes, unify Hebrew final letters, collapse whitespace. */
export function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/[֑-ׇ]/g, '')
    .replace(/["'`״׳]/g, '')
    .replace(/[ךםןףץ]/g, (c) => FINALS[c])
    .replace(/\s+/g, ' ')
    .trim();
}

function haystack(r: Recipe): string {
  const parts = [
    r.name,
    r.tags.join(' '),
    r.notes,
    ...r.ingredientGroups.flatMap((g) => [g.title, ...g.items.map((i) => `${i.name} ${i.note}`)]),
    ...r.steps.map((s) => s.text),
  ];
  return normalize(parts.join(' '));
}

/** Every word of the query must appear somewhere in the recipe. */
export function matchesQuery(r: Recipe, query: string): boolean {
  const tokens = normalize(query).split(' ').filter(Boolean);
  if (tokens.length === 0) return true;
  const hay = haystack(r);
  return tokens.every((t) => hay.includes(t));
}

export interface RecipeFilter {
  query?: string;
  /** Category id, UNCATEGORIZED for recipes without one, empty/undefined for all. */
  categoryId?: string;
  tag?: string;
  equipment?: EquipmentId | '';
  maxTotalMin?: number | null;
  favoritesOnly?: boolean;
}

export function filterRecipes(recipes: Recipe[], f: RecipeFilter): Recipe[] {
  return recipes.filter((r) => {
    if (f.categoryId) {
      if (f.categoryId === UNCATEGORIZED ? r.categoryId != null : r.categoryId !== f.categoryId) return false;
    }
    if (f.tag && !r.tags.includes(f.tag)) return false;
    if (f.equipment && !r.equipment.includes(f.equipment)) return false;
    if (f.favoritesOnly && !r.favorite) return false;
    if (f.maxTotalMin != null) {
      const t = totalMinutes(r);
      if (t == null || t > f.maxTotalMin) return false;
    }
    if (f.query && !matchesQuery(r, f.query)) return false;
    return true;
  });
}

export type SortKey = 'name' | 'rating' | 'created' | 'updated' | 'cooked';

export const SORT_LABELS: Record<SortKey, string> = {
  name: 'שם',
  rating: 'דירוג',
  created: 'תאריך הוספה',
  updated: 'עודכן לאחרונה',
  cooked: 'הוכן לאחרונה',
};

const byName = (a: Recipe, b: Recipe) => a.name.localeCompare(b.name, 'he');

export function sortRecipes(recipes: Recipe[], key: SortKey): Recipe[] {
  const list = [...recipes];
  switch (key) {
    case 'rating':
      return list.sort((a, b) => b.rating - a.rating || byName(a, b));
    case 'created':
      return list.sort((a, b) => b.createdAt - a.createdAt);
    case 'updated':
      return list.sort((a, b) => b.updatedAt - a.updatedAt);
    case 'cooked':
      return list.sort((a, b) => (b.lastCookedAt ?? 0) - (a.lastCookedAt ?? 0) || byName(a, b));
    default:
      return list.sort(byName);
  }
}

export function allTags(recipes: Recipe[]): string[] {
  return [...new Set(recipes.flatMap((r) => r.tags))].sort((a, b) => a.localeCompare(b, 'he'));
}
