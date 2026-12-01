import { describe, expect, it } from 'vitest';
import { DEFAULT_CATEGORIES, sampleRecipes } from '../../src/db/seed';
import { suggestCategory } from '../../src/lib/classify';
import { newGroup, newIngredient, newRecipe } from '../../src/lib/model';
import type { Category } from '../../src/lib/types';

const suggest = (r: Parameters<typeof suggestCategory>[0], cats: Category[] = DEFAULT_CATEGORIES) => suggestCategory(r, cats)?.categoryId ?? null;

describe('suggestCategory', () => {
  it('classifies every sample recipe into its real category', () => {
    for (const r of sampleRecipes()) expect(suggest(r), r.name).toBe(r.categoryId);
  });

  it('follows the SPEC examples', () => {
    expect(suggest(newRecipe({ name: 'brisket' }))).toBe('smoker');
    expect(suggest(newRecipe({ name: 'צלעות בעישון' }))).toBe('smoker');
    expect(suggest(newRecipe({ name: 'משהו', equipment: ['smoker'] }))).toBe('smoker');
    expect(suggest(newRecipe({ name: 'מאפה', ingredientGroups: [newGroup('', [newIngredient({ name: 'מוצרלה' })])] }))).toBe('pizza');
    expect(suggest(newRecipe({ name: 'בצק פריך' }))).toBe('pizza');
  });

  it('name outweighs ingredients', () => {
    const r = newRecipe({
      name: 'רוטב צ׳ימיצ׳ורי',
      ingredientGroups: [newGroup('', [newIngredient({ name: 'עלי בזיליקום' }), newIngredient({ name: 'פיצה' })])],
    });
    expect(suggest(r)).toBe('sauces');
  });

  it('reports which keywords matched', () => {
    expect(suggestCategory(newRecipe({ name: 'בריסקט מעושן' }), DEFAULT_CATEGORIES)?.matched).toEqual(['מעושן', 'בריסקט']);
  });

  it('returns null with no match or a tie', () => {
    expect(suggest(newRecipe({ name: 'משהו טעים' }))).toBeNull();
    expect(suggest(newRecipe({ name: 'פיצה ברוטב' }))).toBeNull(); // pizza 3 vs sauces 3
  });

  it('uses edited keywords and the category name itself', () => {
    const cats: Category[] = [...DEFAULT_CATEGORIES, { id: 'chicken', name: 'עופות', icon: '🍗', order: 9, keywords: ['פרגית', 'כנפיים'] }];
    expect(suggest(newRecipe({ name: 'כנפיים חריפות' }), cats)).toBe('chicken');
    expect(suggest(newRecipe({ name: 'עופות ממולאים' }), cats)).toBe('chicken');
  });
});
