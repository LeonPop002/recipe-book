import { equipmentLabel } from './constants';
import { normalize } from './search';
import type { Category, Recipe } from './types';

export interface CategorySuggestion {
  categoryId: string;
  score: number;
  /** The keywords that matched, for showing "why". */
  matched: string[];
}

type Classifiable = Pick<Recipe, 'name' | 'tags' | 'equipment' | 'ingredientGroups'>;

/**
 * Suggests a category from keywords found in the name (weight 3), tags and equipment (2) and ingredients (1).
 * Each category's own name counts as a keyword. Returns null when nothing matches or two categories tie.
 */
export function suggestCategory(r: Classifiable, categories: Category[]): CategorySuggestion | null {
  const fields = [
    { text: normalize(r.name), w: 3 },
    { text: normalize(r.tags.join(' | ')), w: 2 },
    { text: normalize(r.equipment.map(equipmentLabel).join(' | ')), w: 2 },
    { text: normalize(r.ingredientGroups.flatMap((g) => [g.title, ...g.items.map((i) => i.name)]).join(' | ')), w: 1 },
  ];
  let best: CategorySuggestion | null = null;
  let tie = false;
  for (const c of categories) {
    let score = 0;
    const matched: string[] = [];
    const seen = new Set<string>();
    for (const kw of [c.name, ...c.keywords]) {
      const k = normalize(kw);
      if (!k || seen.has(k)) continue;
      seen.add(k);
      let hit = false;
      for (const f of fields) {
        if (f.text.includes(k)) {
          score += f.w;
          hit = true;
        }
      }
      if (hit) matched.push(kw);
    }
    if (score === 0) continue;
    if (!best || score > best.score) {
      best = { categoryId: c.id, score, matched };
      tie = false;
    } else if (score === best.score) {
      tie = true;
    }
  }
  return best && !tie ? best : null;
}
