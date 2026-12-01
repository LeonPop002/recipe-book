import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../../src/db/db';
import {
  deleteGrill,
  deleteProfile,
  ensureSeeded,
  exportAll,
  getGrills,
  getProfiles,
  getSettings,
  importAll,
  saveGrill,
  saveProfile,
} from '../../src/db/repo';
import { DEFAULT_CATEGORIES, DEFAULT_GRILL, DEFAULT_SETTINGS, sampleRecipes } from '../../src/db/seed';
import { parseBackup } from '../../src/lib/backup';
import { newGrill, newProfile } from '../../src/lib/grill';

beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe('seeding grills', () => {
  it('a fresh install gets the Weber, 3 sample profiles and linked sample recipes', async () => {
    await ensureSeeded();
    expect((await getGrills()).map((g) => g.name)).toEqual(['Weber Spirit 310']);
    const profiles = await getProfiles();
    expect(profiles.map((p) => p.tempC)).toEqual([110, 180, 290]); // coolest first
    const brisket = (await db.recipes.get('sample-brisket'))!;
    expect(brisket.grillProfileId).toBe('profile-low-smoke');
    expect((await getSettings()).grillsSeeded).toBe(true);
  });

  it('an install from before stage 3 gets them too, and its sample recipes are linked', async () => {
    // State after stage 2: seeded, sample recipes with plain burner settings, no grills.
    const old = sampleRecipes().map((r) => ({
      ...r,
      grillProfileId: null,
      burners: r.id === 'sample-brisket' ? (['low', 'off', 'off'] as const).slice() : r.burners,
      steps: r.steps.map((s) => (s.grillProfileId === 'profile-low-smoke' ? { ...s, grillProfileId: null, burners: ['low', 'off', 'off'] as never } : s)),
    }));
    await db.categories.bulkPut(DEFAULT_CATEGORIES);
    await db.recipes.bulkPut(old);
    await db.settings.put({ ...DEFAULT_SETTINGS, seeded: true });

    await ensureSeeded();
    expect(await db.grills.count()).toBe(1);
    expect(await db.profiles.count()).toBe(3);
    const brisket = (await db.recipes.get('sample-brisket'))!;
    expect(brisket).toMatchObject({ grillProfileId: 'profile-low-smoke', burners: null });
    const smokeStep = brisket.steps.find((s) => s.text.startsWith('כשיש עשן'))!;
    expect(smokeStep).toMatchObject({ grillProfileId: 'profile-low-smoke', burners: null });
    // A burner setting with no matching profile stays as it is.
    expect(brisket.steps[1]).toMatchObject({ grillProfileId: null, burners: ['high', 'off', 'off'] });
  });

  it('does not re-add profiles the user deleted', async () => {
    await ensureSeeded();
    await db.profiles.clear();
    await ensureSeeded();
    expect(await db.profiles.count()).toBe(0);
  });
});

describe('profiles', () => {
  beforeEach(ensureSeeded);

  it('saveProfile keeps createdAt and bumps updatedAt', async () => {
    const p = newProfile(DEFAULT_GRILL, { name: 'חדש', tempC: 200, createdAt: 5, updatedAt: 5 });
    await saveProfile(p);
    const again = await saveProfile({ ...p, name: 'שונה', createdAt: 999 });
    expect(again.createdAt).toBe(5);
    expect(again.updatedAt).toBeGreaterThan(5);
  });

  it('deleting a profile leaves its burner setting in linked recipes and steps', async () => {
    await deleteProfile('profile-low-smoke');
    expect(await db.profiles.get('profile-low-smoke')).toBeUndefined();
    const brisket = (await db.recipes.get('sample-brisket'))!;
    expect(brisket).toMatchObject({ grillProfileId: null, burners: ['low', 'off', 'off'] });
    expect(brisket.steps.some((s) => s.grillProfileId)).toBe(false);
    expect(brisket.steps.filter((s) => s.burners?.join() === 'low,off,off')).toHaveLength(1);
  });
});

describe('grills', () => {
  beforeEach(ensureSeeded);

  it('adds a grill at the end', async () => {
    await saveGrill(newGrill({ name: 'קמאדו', burnerNames: ['אש'] }));
    expect((await getGrills()).map((g) => g.name)).toEqual(['Weber Spirit 310', 'קמאדו']);
  });

  it('changing the burner count resizes the grill profiles', async () => {
    await saveGrill({ ...DEFAULT_GRILL, burnerNames: ['1', '2'] });
    const p = (await db.profiles.get('profile-low-smoke'))!;
    expect(p.burners).toEqual(['low', 'off']);
    expect(p.zoneSide).toBeNull(); // was "over the right (3rd) burner"
    await saveGrill({ ...DEFAULT_GRILL, burnerNames: ['1', '2', '3', '4'] });
    expect((await db.profiles.get('profile-low-smoke'))!.burners).toEqual(['low', 'off', 'off', 'off']);
  });

  it('deleting a grill deletes its profiles and unlinks recipes', async () => {
    await saveGrill(newGrill({ id: 'other', name: 'אחר' }));
    await deleteGrill(DEFAULT_GRILL.id);
    expect(await db.profiles.count()).toBe(0);
    expect((await db.recipes.get('sample-pizza'))!).toMatchObject({ grillProfileId: null, burners: ['high', 'high', 'high'] });
  });
});

describe('backup with grills', () => {
  beforeEach(ensureSeeded);

  it('export includes grills and profiles; replace restores them', async () => {
    const backup = parseBackup(JSON.stringify(await exportAll()));
    expect(backup.grills).toHaveLength(1);
    expect(backup.profiles).toHaveLength(3);
    await deleteProfile('profile-direct-high');
    await saveGrill(newGrill({ name: 'זמני' }));
    await importAll(backup, 'replace');
    expect((await getGrills()).map((g) => g.name)).toEqual(['Weber Spirit 310']);
    expect(await db.profiles.count()).toBe(3);
    expect((await db.recipes.get('sample-pizza'))!.grillProfileId).toBe('profile-direct-high');
  });

  it('merge adds new profiles and keeps newer local ones', async () => {
    const backup = parseBackup(JSON.stringify(await exportAll()));
    backup.profiles!.push(newProfile(DEFAULT_GRILL, { id: 'from-backup', name: 'מהגיבוי', tempC: 150 }));
    await saveProfile({ ...(await db.profiles.get('profile-low-smoke'))!, name: 'שם מקומי' });
    await importAll(backup, 'merge');
    expect(await db.profiles.count()).toBe(4);
    expect((await db.profiles.get('profile-low-smoke'))!.name).toBe('שם מקומי');
  });

  it('an old backup without grills leaves the device grills alone', async () => {
    const backup = parseBackup(JSON.stringify({ app: 'recipe-book', version: 1, recipes: [], categories: [] }));
    expect(backup.grills).toBeUndefined();
    await importAll(backup, 'replace');
    expect(await db.grills.count()).toBe(1);
    expect(await db.profiles.count()).toBe(3);
  });

  it('profiles of a grill that is not in the backup or on the device are dropped', async () => {
    const backup = parseBackup(JSON.stringify(await exportAll()));
    backup.profiles!.push(newProfile({ id: 'ghost', burnerNames: ['a'] }, { id: 'orphan', name: 'יתום' }));
    await importAll(backup, 'merge');
    expect(await db.profiles.get('orphan')).toBeUndefined();
  });
});

describe('cook log', () => {
  beforeEach(ensureSeeded);

  it('addCookLog appends an entry and marks the recipe as cooked now', async () => {
    const { addCookLog } = await import('../../src/db/repo');
    const before = (await db.recipes.get('sample-ribeye'))!;
    expect(before.lastCookedAt).toBeNull();
    await addCookLog('sample-ribeye', { date: '2026-12-01', rating: 4, result: 'מעולה', nextTime: '' });
    const after = (await db.recipes.get('sample-ribeye'))!;
    expect(after.cookLog).toHaveLength(1);
    expect(after.cookLog[0]).toMatchObject({ date: '2026-12-01', rating: 4, result: 'מעולה' });
    expect(after.cookLog[0].id).toBeTruthy();
    expect(after.lastCookedAt).toBeGreaterThan(0);
    expect(after.updatedAt).toBeGreaterThan(before.updatedAt);
    await addCookLog('missing', { date: '', rating: null, result: '', nextTime: '' }); // no throw
  });
});
