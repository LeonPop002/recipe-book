import { type BackupFile, makeBackup, mergeCategories, mergeRecipes } from '../lib/backup';
import { uid } from '../lib/ids';
import type { Category, Recipe, Settings } from '../lib/types';
import { db } from './db';
import { DEFAULT_CATEGORIES, DEFAULT_SETTINGS, sampleRecipes } from './seed';

/** First run: default categories + sample recipes. Runs once; deleting everything later won't re-seed. */
export async function ensureSeeded(): Promise<void> {
  await db.transaction('rw', db.recipes, db.categories, db.settings, async () => {
    const s = await db.settings.get('app');
    if (s?.seeded) return;
    if ((await db.categories.count()) === 0) await db.categories.bulkPut(DEFAULT_CATEGORIES);
    if ((await db.recipes.count()) === 0) await db.recipes.bulkPut(sampleRecipes());
    await db.settings.put({ ...DEFAULT_SETTINGS, ...s, seeded: true });
  });
}

/* ---------- Settings ---------- */

export async function getSettings(): Promise<Settings> {
  return (await db.settings.get('app')) ?? DEFAULT_SETTINGS;
}

export async function updateSettings(patch: Partial<Omit<Settings, 'id'>>): Promise<void> {
  const s = await getSettings();
  await db.settings.put({ ...s, ...patch, id: 'app' });
}

/* ---------- Recipes ---------- */

export async function saveRecipe(r: Recipe): Promise<Recipe> {
  const existing = await db.recipes.get(r.id);
  const saved: Recipe = { ...r, createdAt: existing?.createdAt ?? r.createdAt ?? Date.now(), updatedAt: Date.now() };
  await db.recipes.put(saved);
  return saved;
}

export async function deleteRecipe(id: string): Promise<void> {
  await db.recipes.delete(id);
}

export async function patchRecipe(id: string, patch: Partial<Recipe>): Promise<void> {
  await db.recipes.update(id, { ...patch, updatedAt: Date.now() });
}

/* ---------- Categories ---------- */

export async function getCategories(): Promise<Category[]> {
  return db.categories.orderBy('order').toArray();
}

export async function addCategory(name: string, icon = '🍽️'): Promise<Category> {
  const all = await db.categories.toArray();
  const cat: Category = {
    id: uid(),
    name: name.trim(),
    icon,
    order: all.reduce((m, c) => Math.max(m, c.order), -1) + 1,
    keywords: [],
  };
  await db.categories.add(cat);
  return cat;
}

export async function updateCategory(id: string, patch: Partial<Omit<Category, 'id'>>): Promise<void> {
  await db.categories.update(id, patch);
}

/** Deletes a category; its recipes become uncategorized. */
export async function deleteCategory(id: string): Promise<void> {
  await db.transaction('rw', db.recipes, db.categories, async () => {
    await db.recipes.where('categoryId').equals(id).modify({ categoryId: null });
    await db.categories.delete(id);
  });
}

/** Moves a category one place up (-1) or down (+1) and renumbers all orders. */
export async function moveCategory(id: string, dir: -1 | 1): Promise<void> {
  await db.transaction('rw', db.categories, async () => {
    const list = await db.categories.orderBy('order').toArray();
    const i = list.findIndex((c) => c.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    await db.categories.bulkPut(list.map((c, order) => ({ ...c, order })));
  });
}

/* ---------- Backup ---------- */

export async function exportAll(): Promise<BackupFile> {
  const [recipes, categories, settings] = await Promise.all([
    db.recipes.toArray(),
    getCategories(),
    db.settings.get('app'),
  ]);
  return makeBackup({ recipes, categories, settings: settings ?? null });
}

export interface ImportResult {
  added: number;
  updated: number;
  skipped: number;
}

export async function importAll(backup: BackupFile, mode: 'merge' | 'replace'): Promise<ImportResult> {
  return db.transaction('rw', db.recipes, db.categories, db.settings, async () => {
    const settings = await getSettings();
    if (mode === 'replace') {
      await db.recipes.clear();
      await db.categories.clear();
      await db.categories.bulkPut(backup.categories.length ? backup.categories : DEFAULT_CATEGORIES);
      await db.recipes.bulkPut(backup.recipes);
      await db.settings.put({ ...settings, units: backup.settings?.units ?? settings.units, seeded: true });
      return { added: backup.recipes.length, updated: 0, skipped: 0 };
    }

    const { toAdd, idMap } = mergeCategories(await db.categories.toArray(), backup.categories);
    await db.categories.bulkPut(toAdd);
    const incoming = backup.recipes.map((r) =>
      r.categoryId && idMap.has(r.categoryId) ? { ...r, categoryId: idMap.get(r.categoryId)! } : r,
    );
    const merged = mergeRecipes(await db.recipes.toArray(), incoming);
    await db.recipes.bulkPut(merged.toPut);
    if (backup.settings?.units) {
      const units = [...new Set([...settings.units, ...backup.settings.units])];
      await db.settings.put({ ...settings, units, seeded: true });
    }
    return { added: merged.added, updated: merged.updated, skipped: merged.skipped };
  });
}
