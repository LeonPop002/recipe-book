import { describe, expect, it } from 'vitest';
import { DEFAULT_CATEGORIES, sampleRecipes } from '../../src/db/seed';
import { BackupError, backupFilename, makeBackup, mergeCategories, mergeRecipes, parseBackup } from '../../src/lib/backup';
import { cleanRecipe, newGroup, newIngredient, newRecipe, newStep, normalizeRecipe, safeUrl } from '../../src/lib/model';

describe('cleanRecipe', () => {
  it('drops empty ingredient rows, empty groups and empty steps', () => {
    const r = cleanRecipe(
      newRecipe({
        name: '  שם  ',
        tags: [' בקר ', 'בקר', ''],
        ingredientGroups: [
          newGroup('', [newIngredient({ name: 'מלח' }), newIngredient()]),
          newGroup('', [newIngredient()]),
        ],
        steps: [newStep({ text: 'לחמם' }), newStep(), newStep({ timerMin: 5 })],
      }),
    );
    expect(r.name).toBe('שם');
    expect(r.tags).toEqual(['בקר']);
    expect(r.ingredientGroups).toHaveLength(1);
    expect(r.ingredientGroups[0].items).toHaveLength(1);
    expect(r.steps).toHaveLength(2);
  });
});

describe('normalizeRecipe', () => {
  it('fills defaults for a minimal object', () => {
    const r = normalizeRecipe({ name: 'פיצה' });
    expect(r.name).toBe('פיצה');
    expect(r.servings).toBe(4);
    expect(r.tags).toEqual([]);
    expect(r.id).toBeTruthy();
  });

  it('coerces bad values safely', () => {
    const r = normalizeRecipe({
      name: 'x',
      rating: 9,
      servings: -2,
      equipment: ['pan', 'spaceship'],
      burners: ['high', 'nuclear'],
      image: 'javascript:alert(1)',
      source: { type: 'evil', value: 'v' },
      steps: ['טקסט פשוט', { text: 'שלב', tempC: '110' }],
    });
    expect(r.rating).toBe(5);
    expect(r.servings).toBe(4);
    expect(r.equipment).toEqual(['pan']);
    expect(r.burners).toEqual(['high', 'off']);
    expect(r.image).toBeNull();
    expect(r.source.type).toBe('other');
    expect(r.steps.map((s) => s.text)).toEqual(['טקסט פשוט', 'שלב']);
    expect(r.steps[1].tempC).toBe(110);
  });

  it('keeps a valid recipe unchanged', () => {
    const [brisket] = sampleRecipes();
    expect(normalizeRecipe(JSON.parse(JSON.stringify(brisket)))).toEqual(brisket);
  });
});

describe('safeUrl', () => {
  it('allows only http(s)', () => {
    expect(safeUrl('https://example.com')).toBe('https://example.com');
    expect(safeUrl('javascript:alert(1)')).toBeNull();
    expect(safeUrl('example.com')).toBeNull();
  });
});

describe('backup', () => {
  const recipes = sampleRecipes();
  const settings = { id: 'app' as const, units: ['כף'], seeded: true, lastBackupAt: null };

  it('round-trips export → parse', () => {
    const file = makeBackup({ recipes, categories: DEFAULT_CATEGORIES, settings });
    const parsed = parseBackup(JSON.stringify(file));
    expect(parsed.recipes).toEqual(recipes);
    expect(parsed.categories).toEqual(DEFAULT_CATEGORIES);
    expect(parsed.settings).toEqual({ units: ['כף'] });
  });

  it('rejects invalid JSON', () => {
    expect(() => parseBackup('{oops')).toThrow(BackupError);
  });

  it('rejects files from other apps', () => {
    expect(() => parseBackup(JSON.stringify({ recipes: [] }))).toThrow(/אינו גיבוי/);
    expect(() => parseBackup('[]')).toThrow(BackupError);
  });

  it('rejects backups from a newer app version', () => {
    expect(() => parseBackup(JSON.stringify({ app: 'recipe-book', version: 99, recipes: [] }))).toThrow(/גרסה חדשה/);
  });

  it('drops recipes without a name', () => {
    const parsed = parseBackup(JSON.stringify({ app: 'recipe-book', version: 1, recipes: [{ name: '' }, { name: 'טוב' }] }));
    expect(parsed.recipes.map((r) => r.name)).toEqual(['טוב']);
  });

  it('names the file by date', () => {
    expect(backupFilename(new Date(2026, 11, 1))).toBe('recipes-backup-2026-12-01.json');
  });
});

describe('mergeRecipes', () => {
  it('adds new, updates newer, skips older or equal', () => {
    const a = newRecipe({ id: 'a', name: 'A', updatedAt: 100 });
    const b = newRecipe({ id: 'b', name: 'B', updatedAt: 100 });
    const res = mergeRecipes(
      [a, b],
      [
        { ...a, name: 'A2', updatedAt: 200 },
        { ...b, name: 'B-old', updatedAt: 50 },
        newRecipe({ id: 'c', name: 'C' }),
      ],
    );
    expect(res).toMatchObject({ added: 1, updated: 1, skipped: 1 });
    expect(res.toPut.map((r) => r.name).sort()).toEqual(['A2', 'C']);
  });
});

describe('mergeCategories', () => {
  it('adds missing categories after existing ones and maps same-name categories', () => {
    const existing = DEFAULT_CATEGORIES.slice(0, 2);
    const { toAdd, idMap } = mergeCategories(existing, [
      { id: 'x1', name: 'עופות', icon: '🍗', order: 0, keywords: [] },
      { id: 'other-id', name: existing[0].name, icon: '?', order: 1, keywords: [] },
      existing[1],
    ]);
    expect(toAdd.map((c) => c.name)).toEqual(['עופות']);
    expect(toAdd[0].order).toBe(2);
    expect(idMap.get('other-id')).toBe(existing[0].id);
  });
});
