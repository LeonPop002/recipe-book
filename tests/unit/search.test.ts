import { describe, expect, it } from 'vitest';
import { sampleRecipes } from '../../src/db/seed';
import { UNCATEGORIZED } from '../../src/lib/constants';
import { newRecipe } from '../../src/lib/model';
import { allTags, filterRecipes, matchesQuery, normalize, sortRecipes } from '../../src/lib/search';

const recipes = sampleRecipes(Date.UTC(2026, 0, 31));
const names = (list: { name: string }[]) => list.map((r) => r.name);

describe('normalize', () => {
  it('removes niqqud, quotes and final letters', () => {
    expect(normalize('בָּצֵק')).toBe('בצק');
    expect(normalize('ק"ג')).toBe('קג');
    expect(normalize('פלפל  שחור')).toBe('פלפל שחור');
    expect(normalize('טחון')).toBe('טחונ');
  });
});

describe('matchesQuery', () => {
  const brisket = recipes.find((r) => r.id === 'sample-brisket')!;

  it('matches by name, tag, ingredient and step text', () => {
    expect(matchesQuery(brisket, 'בריסקט')).toBe(true);
    expect(matchesQuery(brisket, 'ארוחת שישי')).toBe(true);
    expect(matchesQuery(brisket, 'היקורי')).toBe(true);
    expect(matchesQuery(brisket, 'צידנית')).toBe(true);
  });

  it('requires every word to match', () => {
    expect(matchesQuery(brisket, 'בריסקט פיצה')).toBe(false);
  });

  it('matches across final-letter forms', () => {
    expect(matchesQuery(brisket, 'מעושנ')).toBe(true);
  });

  it('empty query matches everything', () => {
    expect(matchesQuery(brisket, '  ')).toBe(true);
  });
});

describe('filterRecipes', () => {
  it('filters by category', () => {
    expect(names(filterRecipes(recipes, { categoryId: 'pizza' }))).toEqual(['פיצה מרגריטה על אבן בגריל גז']);
  });

  it('filters uncategorized recipes', () => {
    const extra = newRecipe({ name: 'בלי קטגוריה' });
    expect(names(filterRecipes([...recipes, extra], { categoryId: UNCATEGORIZED }))).toEqual(['בלי קטגוריה']);
  });

  it('filters by tag and equipment', () => {
    expect(filterRecipes(recipes, { tag: 'בקר' })).toHaveLength(2);
    expect(names(filterRecipes(recipes, { equipment: 'pot' }))).toEqual(['רוטב ברביקיו מעושן']);
  });

  it('filters by max total time (recipes without times are excluded)', () => {
    const quick = filterRecipes([...recipes, newRecipe({ name: 'ללא זמן' })], { maxTotalMin: 60 });
    // ribeye 25, sauce 35, pizza 50 minutes; brisket 9.5 hours
    expect(names(quick).sort()).toEqual(['אנטריקוט במחבת ברזל', 'רוטב ברביקיו מעושן', 'פיצה מרגריטה על אבן בגריל גז'].sort());
    expect(filterRecipes(recipes, { maxTotalMin: 30 })).toHaveLength(1);
  });

  it('filters favorites and combines with query', () => {
    expect(filterRecipes(recipes, { favoritesOnly: true })).toHaveLength(2);
    expect(names(filterRecipes(recipes, { favoritesOnly: true, query: 'מחבת' }))).toEqual(['אנטריקוט במחבת ברזל']);
  });
});

describe('sortRecipes', () => {
  it('sorts by Hebrew name', () => {
    expect(names(sortRecipes(recipes, 'name'))[0]).toBe('אנטריקוט במחבת ברזל');
  });

  it('sorts by rating, then name', () => {
    const top = sortRecipes(recipes, 'rating');
    expect(top[0].rating).toBe(5);
    expect(top.at(-1)!.rating).toBe(4);
  });

  it('sorts newest first by creation date', () => {
    expect(sortRecipes(recipes, 'created')[0].id).toBe('sample-pizza');
  });

  it('does not mutate the input', () => {
    const copy = [...recipes];
    sortRecipes(recipes, 'rating');
    expect(recipes).toEqual(copy);
  });
});

describe('allTags', () => {
  it('returns unique sorted tags', () => {
    const tags = allTags(recipes);
    expect(new Set(tags).size).toBe(tags.length);
    expect(tags).toContain('בקר');
  });
});
