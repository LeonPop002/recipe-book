import { describe, expect, it } from 'vitest';
import { sampleProfiles, sampleRecipes } from '../../src/db/seed';
import {
  closestProfiles,
  defaultBurnerNames,
  describeProfile,
  findProfileByName,
  fitBurners,
  newGrill,
  newProfile,
  normalizeGrill,
  normalizeProfile,
  profilesWithBurners,
  recipesUsingProfile,
  sameBurners,
  unlinkProfile,
  zoneText,
} from '../../src/lib/grill';
import { newRecipe, newStep } from '../../src/lib/model';
import { buildAiPrompt, AI_PROMPT, parseRecipeText } from '../../src/lib/parser';
import { DEFAULT_CATEGORIES } from '../../src/db/seed';

const weber = newGrill({ id: 'g1', name: 'Weber' });
const prof = (id: string, tempC: number | null, extra = {}) => newProfile(weber, { id, name: id, tempC, ...extra });

describe('closestProfiles ("which setting for X°C?")', () => {
  const list = [prof('low', 110), prof('mid', 180), prof('high', 290), prof('unmeasured', null)];

  it('returns the closest profile first, with the difference', () => {
    const m = closestProfiles(list, 170);
    expect(m[0].profile.id).toBe('mid');
    expect(m[0].diff).toBe(10);
    expect(m.map((x) => x.profile.id)).toEqual(['mid', 'low', 'high']);
  });

  it('exact match has diff 0; below the lowest picks the lowest', () => {
    expect(closestProfiles(list, 290)[0]).toMatchObject({ diff: 0 });
    expect(closestProfiles(list, 80)[0]).toMatchObject({ profile: { id: 'low' }, diff: 30 });
  });

  it('skips profiles without a measured temperature', () => {
    expect(closestProfiles(list, 0).some((m) => m.profile.id === 'unmeasured')).toBe(false);
    expect(closestProfiles([prof('x', null)], 100)).toEqual([]);
  });

  it('a tie goes to the cooler profile', () => {
    expect(closestProfiles(list, 145)[0].profile.id).toBe('low');
  });

  it('can be limited to one grill', () => {
    const other = newProfile({ id: 'g2', burnerNames: ['א', 'ב'] }, { id: 'kamado', name: 'kamado', tempC: 170 });
    expect(closestProfiles([...list, other], 170)[0].profile.id).toBe('kamado');
    expect(closestProfiles([...list, other], 170, 'g1')[0].profile.id).toBe('mid');
  });
});

describe('burner helpers', () => {
  it('fitBurners pads with off and truncates', () => {
    expect(fitBurners(['high'], 3)).toEqual(['high', 'off', 'off']);
    expect(fitBurners(['high', 'low', 'low', 'medium'], 2)).toEqual(['high', 'low']);
  });

  it('defaultBurnerNames', () => {
    expect(defaultBurnerNames(3)).toEqual(['שמאל', 'אמצע', 'ימין']);
    expect(defaultBurnerNames(2)).toEqual(['שמאל', 'ימין']);
    expect(defaultBurnerNames(4)).toEqual(['1', '2', '3', '4']);
  });

  it('sameBurners / profilesWithBurners', () => {
    expect(sameBurners(['low', 'off'], ['low', 'off'])).toBe(true);
    expect(sameBurners(['low', 'off'], ['low', 'off', 'off'])).toBe(false);
    expect(sameBurners(null, ['low'])).toBe(false);
    const p = sampleProfiles();
    expect(profilesWithBurners(p, ['low', 'off', 'off']).map((x) => x.id)).toEqual(['profile-low-smoke']);
    expect(profilesWithBurners(p, ['high', 'off', 'off'])).toEqual([]);
    expect(profilesWithBurners([prof('off', 0)], ['off', 'off', 'off'])).toEqual([]); // all-off never suggests
  });
});

describe('describing a profile', () => {
  it('zone text names the burner the food sits over', () => {
    expect(zoneText({ zone: 'indirect', zoneSide: 2 })).toBe('עקיף, מעל ימין');
    expect(zoneText({ zone: 'direct', zoneSide: null })).toBe('ישיר');
    expect(zoneText({ zone: 'indirect', zoneSide: 0 }, ['A', 'B'])).toBe('עקיף, מעל A');
  });

  it('describeProfile', () => {
    expect(describeProfile(sampleProfiles()[0])).toBe('עקיף, מעל ימין · מכסה סגור');
  });

  it('findProfileByName: exact, partial, Hebrew normalization', () => {
    const p = sampleProfiles();
    expect(findProfileByName('עישון נמוך – עקיף', p)?.id).toBe('profile-low-smoke');
    expect(findProfileByName('עישון נמוך', p)?.id).toBe('profile-low-smoke');
    expect(findProfileByName('צלייה עקיפה', p)?.id).toBe('profile-indirect-medium');
    expect(findProfileByName('קמאדו', p)).toBeNull();
    expect(findProfileByName('  ', p)).toBeNull();
  });
});

describe('recipes and profiles', () => {
  const p = prof('p1', 110, { burners: ['low', 'off', 'off'] });
  const linkedTop = newRecipe({ id: 'a', grillProfileId: 'p1' });
  const linkedStep = newRecipe({ id: 'b', steps: [newStep({ text: 'x', grillProfileId: 'p1' }), newStep({ text: 'y', burners: ['high', 'high', 'high'] })] });
  const unrelated = newRecipe({ id: 'c' });

  it('recipesUsingProfile finds recipe-level and step-level links', () => {
    expect(recipesUsingProfile([linkedTop, linkedStep, unrelated], 'p1').map((r) => r.id)).toEqual(['a', 'b']);
  });

  it('unlinkProfile keeps a copy of the burners where the link was', () => {
    const a = unlinkProfile(linkedTop, p)!;
    expect(a.grillProfileId).toBeNull();
    expect(a.burners).toEqual(['low', 'off', 'off']);
    const b = unlinkProfile(linkedStep, p)!;
    expect(b.steps[0]).toMatchObject({ grillProfileId: null, burners: ['low', 'off', 'off'] });
    expect(b.steps[1].burners).toEqual(['high', 'high', 'high']);
    expect(unlinkProfile(unrelated, p)).toBeNull();
  });

  it('sample recipes link to sample profiles that exist', () => {
    const ids = new Set(sampleProfiles().map((x) => x.id));
    const links = sampleRecipes().flatMap((r) => [r.grillProfileId, ...r.steps.map((s) => s.grillProfileId)]).filter(Boolean);
    expect(links.length).toBeGreaterThan(0);
    for (const l of links) expect(ids.has(l!)).toBe(true);
  });

  it('there are 3 sample profiles, each with a measured temperature', () => {
    const list = sampleProfiles();
    expect(list).toHaveLength(3);
    for (const x of list) {
      expect(x.tempC).toBeGreaterThan(0);
      expect(x.burners).toHaveLength(3);
    }
  });
});

describe('normalizing grills and profiles from a backup', () => {
  it('normalizeGrill', () => {
    expect(normalizeGrill({ id: 'g', name: ' Kamado ', burnerNames: ['a', '', 'c'] }, 2)).toMatchObject({
      id: 'g',
      name: 'Kamado',
      burnerNames: ['a', '?', 'c'],
      order: 2,
    });
    expect(normalizeGrill({ id: 'g', name: 'x' })!.burnerNames).toEqual(['שמאל', 'אמצע', 'ימין']);
    expect(normalizeGrill({ id: 'g' })).toBeNull();
    expect(normalizeGrill('x')).toBeNull();
  });

  it('normalizeProfile', () => {
    const p = normalizeProfile({ id: 'p', grillId: 'g', name: 'x', burners: ['low', 'bogus'], lid: 'weird', zone: 'indirect', zoneSide: 5, tempC: '120' });
    expect(p).toMatchObject({ burners: ['low', 'off'], lid: 'closed', zone: 'indirect', zoneSide: null, tempC: null, measuredAt: 'lid' });
    expect(normalizeProfile({ id: 'p', name: 'x' })).toBeNull();
    expect(normalizeProfile({ id: 'p', grillId: 'g', name: '' })).toBeNull();
  });
});

describe('import text with grill profiles', () => {
  const ctx = { categories: DEFAULT_CATEGORIES, profiles: sampleProfiles() };

  it('links "פרופיל:" and [פרופיל: …] by name, replacing the written burners', () => {
    const { recipe, warnings } = parseRecipeText(
      `# בריסקט
פרופיל: עישון נמוך
מבערים: שמאל=גבוה

## מצרכים
- 1 בריסקט

## שלבים
1. לחמם [מבערים: שמאל=גבוה, אמצע=כבוי, ימין=כבוי]
2. לעשן [פרופיל: עישון נמוך – עקיף] [טיימר: 4 שעות]
3. לצרוב [profile: חום מרבי]`,
      ctx,
    );
    expect(warnings).toEqual([]);
    expect(recipe.grillProfileId).toBe('profile-low-smoke');
    expect(recipe.burners).toBeNull();
    expect(recipe.steps[0]).toMatchObject({ grillProfileId: null, burners: ['high', 'off', 'off'] });
    expect(recipe.steps[1]).toMatchObject({ text: 'לעשן', grillProfileId: 'profile-low-smoke', burners: null, timerMin: 240 });
    expect(recipe.steps[2].grillProfileId).toBe('profile-direct-high');
  });

  it('warns once about an unknown profile and keeps the burners', () => {
    const { recipe, warnings } = parseRecipeText(
      `# x
## שלבים
1. a [פרופיל: קמאדו] [מבערים: שמאל=נמוך]
2. b [פרופיל: קמאדו]`,
      ctx,
    );
    expect(warnings).toContain('פרופיל הגריל "קמאדו" לא קיים אצלך.');
    expect(warnings.filter((w) => w.includes('קמאדו'))).toHaveLength(1);
    expect(recipe.steps[0]).toMatchObject({ grillProfileId: null, burners: ['low', 'off', 'off'] });
  });

  it('without profiles in the context, a profile tag is only a warning', () => {
    const { recipe, warnings } = parseRecipeText('# x\n## שלבים\n1. a [פרופיל: עישון נמוך]', { categories: DEFAULT_CATEGORIES });
    expect(recipe.steps[0].text).toBe('a');
    expect(warnings).toContain('פרופיל הגריל "עישון נמוך" לא קיים אצלך.');
  });

  it('the AI prompt lists the measured profiles', () => {
    expect(buildAiPrompt([])).toBe(AI_PROMPT);
    const prompt = buildAiPrompt([...sampleProfiles(), prof('לא נמדד', null)]);
    expect(prompt).toContain('- עישון נמוך – עקיף: 110°C, שמאל=נמוך, אמצע=כבוי, ימין=כבוי');
    expect(prompt).toContain('[פרופיל: שם הפרופיל]');
    expect(prompt).not.toContain('לא נמדד');
  });
});
