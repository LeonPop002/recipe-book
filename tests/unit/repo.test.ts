import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../../src/db/db';
import {
  addCategory,
  deleteCategory,
  ensureSeeded,
  exportAll,
  getCategories,
  getSettings,
  importAll,
  moveCategory,
  saveRecipe,
} from '../../src/db/repo';
import { DEFAULT_CATEGORIES } from '../../src/db/seed';
import { parseBackup } from '../../src/lib/backup';
import { newRecipe } from '../../src/lib/model';

beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe('ensureSeeded', () => {
  it('adds default categories and 4 sample recipes once', async () => {
    await ensureSeeded();
    expect(await db.categories.count()).toBe(DEFAULT_CATEGORIES.length);
    expect(await db.recipes.count()).toBe(4);
    expect((await getSettings()).seeded).toBe(true);
  });

  it('does not re-seed after the user deleted everything', async () => {
    await ensureSeeded();
    await db.recipes.clear();
    await ensureSeeded();
    expect(await db.recipes.count()).toBe(0);
  });
});

describe('recipes', () => {
  it('keeps createdAt and bumps updatedAt on save', async () => {
    const r = await saveRecipe(newRecipe({ name: 'א', createdAt: 1000, updatedAt: 1000 }));
    expect(r.createdAt).toBe(1000);
    expect(r.updatedAt).toBeGreaterThan(1000);
    const again = await saveRecipe({ ...r, name: 'ב', createdAt: 5 });
    expect(again.createdAt).toBe(1000);
    expect((await db.recipes.get(r.id))!.name).toBe('ב');
  });
});

describe('categories', () => {
  beforeEach(ensureSeeded);

  it('adds a category at the end', async () => {
    const c = await addCategory('עופות');
    const all = await getCategories();
    expect(all.at(-1)!.id).toBe(c.id);
  });

  it('deleting a category leaves its recipes uncategorized', async () => {
    await deleteCategory('smoker');
    expect(await db.categories.get('smoker')).toBeUndefined();
    expect((await db.recipes.get('sample-brisket'))!.categoryId).toBeNull();
  });

  it('moves categories up and down', async () => {
    await moveCategory('grill', -1);
    expect((await getCategories()).slice(0, 2).map((c) => c.id)).toEqual(['grill', 'smoker']);
    await moveCategory('grill', -1); // already first: no-op
    expect((await getCategories())[0].id).toBe('grill');
  });
});

describe('backup export / import', () => {
  beforeEach(ensureSeeded);

  it('replace restores exactly what was exported', async () => {
    const backup = parseBackup(JSON.stringify(await exportAll()));
    await db.recipes.clear();
    await saveRecipe(newRecipe({ name: 'יימחק בהחלפה' }));
    const res = await importAll(backup, 'replace');
    expect(res.added).toBe(4);
    const names = (await db.recipes.toArray()).map((r) => r.name);
    expect(names).not.toContain('יימחק בהחלפה');
    expect(names).toHaveLength(4);
  });

  it('merge keeps local recipes and adds missing ones', async () => {
    const backup = parseBackup(JSON.stringify(await exportAll()));
    await db.recipes.delete('sample-pizza');
    await saveRecipe(newRecipe({ name: 'מקומי' }));
    const res = await importAll(backup, 'merge');
    expect(res).toEqual({ added: 1, updated: 0, skipped: 3 });
    expect(await db.recipes.count()).toBe(5);
  });

  it('merge re-points recipes to an existing category with the same name', async () => {
    const backup = parseBackup(
      JSON.stringify({
        app: 'recipe-book',
        version: 1,
        categories: [{ id: 'foreign-pizza', name: 'פיצה ובצקים', icon: '🍕', order: 0 }],
        recipes: [{ id: 'r1', name: 'פוקאצ׳ה', categoryId: 'foreign-pizza' }],
      }),
    );
    await importAll(backup, 'merge');
    expect((await db.recipes.get('r1'))!.categoryId).toBe('pizza');
    expect(await db.categories.get('foreign-pizza')).toBeUndefined();
  });
});
