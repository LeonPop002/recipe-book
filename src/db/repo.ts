import { type BackupFile, makeBackup, mergeById, mergeCategories, mergeRecipes } from '../lib/backup';
import { fitBurners, profilesWithBurners, unlinkProfile } from '../lib/grill';
import { uid } from '../lib/ids';
import type { Category, CookLogEntry, Grill, GrillProfile, Recipe, Settings } from '../lib/types';
import { db } from './db';
import { DEFAULT_CATEGORIES, DEFAULT_GRILL, DEFAULT_SETTINGS, sampleProfiles, sampleRecipes } from './seed';

/**
 * Sample recipes from before stage 3 had plain burner settings. Where a setting is exactly one of the
 * sample profiles, link it instead (what the recipe shows stays the same).
 */
function linkSampleRecipe(r: Recipe, profiles: GrillProfile[]): Recipe | null {
  const match = (burners: Recipe['burners']) => profilesWithBurners(profiles, burners)[0];
  let changed = false;
  const top = !r.grillProfileId ? match(r.burners) : undefined;
  const steps = r.steps.map((s) => {
    const p = !s.grillProfileId ? match(s.burners) : undefined;
    if (!p) return s;
    changed = true;
    return { ...s, grillProfileId: p.id, burners: null };
  });
  if (!top && !changed) return null;
  return { ...r, ...(top ? { grillProfileId: top.id, burners: null } : {}), steps };
}

/**
 * First run: default categories, sample recipes, the default grill and sample grill profiles.
 * Each part runs once; deleting everything later won't re-seed.
 */
export async function ensureSeeded(): Promise<void> {
  await db.transaction('rw', [db.recipes, db.categories, db.settings, db.grills, db.profiles], async () => {
    const s = await db.settings.get('app');
    if (s?.seeded && s.grillsSeeded) return;
    if (!s?.seeded) {
      if ((await db.categories.count()) === 0) await db.categories.bulkPut(DEFAULT_CATEGORIES);
      if ((await db.recipes.count()) === 0) await db.recipes.bulkPut(sampleRecipes());
    }
    if (!s?.grillsSeeded) {
      if ((await db.grills.count()) === 0) await db.grills.put(DEFAULT_GRILL);
      if ((await db.profiles.count()) === 0) {
        const profiles = sampleProfiles();
        await db.profiles.bulkPut(profiles);
        const samples = await db.recipes.filter((r) => r.id.startsWith('sample-')).toArray();
        const linked = samples.map((r) => linkSampleRecipe(r, profiles)).filter((r): r is Recipe => r !== null);
        if (linked.length) await db.recipes.bulkPut(linked);
      }
    }
    await db.settings.put({ ...DEFAULT_SETTINGS, ...s, seeded: true, grillsSeeded: true });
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

/** Adds an entry to the recipe's cook log and marks it as cooked now. */
export async function addCookLog(recipeId: string, entry: Omit<CookLogEntry, 'id'>): Promise<void> {
  await db.transaction('rw', db.recipes, async () => {
    const r = await db.recipes.get(recipeId);
    if (!r) return;
    const now = Date.now();
    await db.recipes.put({ ...r, cookLog: [...r.cookLog, { ...entry, id: uid() }], lastCookedAt: now, updatedAt: now });
  });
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

/* ---------- Grills & profiles ---------- */

export async function getGrills(): Promise<Grill[]> {
  return db.grills.orderBy('order').toArray();
}

/** All profiles, coolest first (profiles without a measured temperature last). */
export async function getProfiles(): Promise<GrillProfile[]> {
  const list = await db.profiles.toArray();
  return list.sort((a, b) => (a.tempC ?? Infinity) - (b.tempC ?? Infinity) || a.name.localeCompare(b.name, 'he'));
}

/** Saves a grill. If its burner count changed, its profiles are resized to match. */
export async function saveGrill(g: Grill): Promise<Grill> {
  return db.transaction('rw', db.grills, db.profiles, async () => {
    const existing = await db.grills.get(g.id);
    const all = await db.grills.toArray();
    const saved: Grill = {
      ...g,
      order: existing?.order ?? all.reduce((m, x) => Math.max(m, x.order), -1) + 1,
      createdAt: existing?.createdAt ?? g.createdAt ?? Date.now(),
      updatedAt: Date.now(),
    };
    await db.grills.put(saved);
    const n = saved.burnerNames.length;
    const profiles = await db.profiles.where('grillId').equals(g.id).toArray();
    const resized = profiles
      .filter((p) => p.burners.length !== n)
      .map((p) => ({
        ...p,
        burners: fitBurners(p.burners, n),
        zoneSide: p.zoneSide != null && p.zoneSide < n ? p.zoneSide : null,
        updatedAt: Date.now(),
      }));
    if (resized.length) await db.profiles.bulkPut(resized);
    return saved;
  });
}

async function unlinkFromRecipes(profiles: GrillProfile[]) {
  if (!profiles.length) return;
  const recipes = await db.recipes.toArray();
  const changed: Recipe[] = [];
  for (const r of recipes) {
    let cur = r;
    for (const p of profiles) cur = unlinkProfile(cur, p) ?? cur;
    if (cur !== r) changed.push({ ...cur, updatedAt: Date.now() });
  }
  if (changed.length) await db.recipes.bulkPut(changed);
}

/** Deletes a grill and its profiles. Recipes that used them keep a copy of the burner settings. */
export async function deleteGrill(id: string): Promise<void> {
  await db.transaction('rw', db.grills, db.profiles, db.recipes, async () => {
    const profiles = await db.profiles.where('grillId').equals(id).toArray();
    await unlinkFromRecipes(profiles);
    await db.profiles.bulkDelete(profiles.map((p) => p.id));
    await db.grills.delete(id);
  });
}

export async function saveProfile(p: GrillProfile): Promise<GrillProfile> {
  const existing = await db.profiles.get(p.id);
  const saved: GrillProfile = { ...p, createdAt: existing?.createdAt ?? p.createdAt ?? Date.now(), updatedAt: Date.now() };
  await db.profiles.put(saved);
  return saved;
}

/** Deletes a profile. Recipes and steps linked to it keep a copy of its burner setting. */
export async function deleteProfile(id: string): Promise<void> {
  await db.transaction('rw', db.profiles, db.recipes, async () => {
    const p = await db.profiles.get(id);
    if (!p) return;
    await unlinkFromRecipes([p]);
    await db.profiles.delete(id);
  });
}

/* ---------- Backup ---------- */

export async function exportAll(): Promise<BackupFile> {
  const [recipes, categories, settings, grills, profiles] = await Promise.all([
    db.recipes.toArray(),
    getCategories(),
    db.settings.get('app'),
    getGrills(),
    db.profiles.toArray(),
  ]);
  return makeBackup({ recipes, categories, settings: settings ?? null, grills, profiles });
}

export interface ImportResult {
  added: number;
  updated: number;
  skipped: number;
}

/** Grills and profiles from a backup. Older backups have none – then the device's grills are kept. */
async function importGrills(backup: BackupFile, mode: 'merge' | 'replace') {
  if (!backup.grills) return;
  if (mode === 'replace') {
    await db.grills.clear();
    await db.profiles.clear();
    await db.grills.bulkPut(backup.grills.length ? backup.grills : [DEFAULT_GRILL]);
  } else {
    await db.grills.bulkPut(mergeById(await db.grills.toArray(), backup.grills).toPut);
  }
  const grillIds = new Set((await db.grills.toArray()).map((g) => g.id));
  const incoming = (backup.profiles ?? []).filter((p) => grillIds.has(p.grillId));
  await db.profiles.bulkPut(mode === 'replace' ? incoming : mergeById(await db.profiles.toArray(), incoming).toPut);
}

export async function importAll(backup: BackupFile, mode: 'merge' | 'replace'): Promise<ImportResult> {
  return db.transaction('rw', [db.recipes, db.categories, db.settings, db.grills, db.profiles], async () => {
    const settings = await getSettings();
    await importGrills(backup, mode);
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
