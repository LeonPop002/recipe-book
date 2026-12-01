import { DEFAULT_BURNER_NAMES, LID_LABELS, MAX_BURNERS, ZONE_LABELS } from './constants';
import { uid } from './ids';
import { normalizeBurners } from './model';
import { normalize } from './search';
import type { BurnerLevel, CookZone, Grill, GrillProfile, LidState, Recipe, ThermoSpot } from './types';

export function newGrill(p: Partial<Grill> = {}): Grill {
  const now = Date.now();
  return { id: uid(), name: '', burnerNames: [...DEFAULT_BURNER_NAMES], order: 0, createdAt: now, updatedAt: now, ...p };
}

export function newProfile(grill: Pick<Grill, 'id' | 'burnerNames'>, p: Partial<GrillProfile> = {}): GrillProfile {
  const now = Date.now();
  return {
    id: uid(),
    grillId: grill.id,
    name: '',
    burners: grill.burnerNames.map((): BurnerLevel => 'off'),
    lid: 'closed',
    tempC: null,
    measuredAt: 'lid',
    zone: 'direct',
    zoneSide: null,
    notes: '',
    createdAt: now,
    updatedAt: now,
    ...p,
  };
}

/** Pads with "off" or truncates so there is one level per burner. */
export function fitBurners(burners: BurnerLevel[], count: number): BurnerLevel[] {
  return Array.from({ length: count }, (_, i) => burners[i] ?? 'off');
}

/** Default names for a grill with n burners: 3 → שמאל/אמצע/ימין, otherwise numbered. */
export function defaultBurnerNames(count: number): string[] {
  if (count === 3) return [...DEFAULT_BURNER_NAMES];
  if (count === 2) return ['שמאל', 'ימין'];
  return Array.from({ length: count }, (_, i) => String(i + 1));
}

export function sameBurners(a: BurnerLevel[] | null | undefined, b: BurnerLevel[] | null | undefined): boolean {
  return !!a && !!b && a.length === b.length && a.every((l, i) => l === b[i]);
}

/** Profiles whose burner setting is exactly this one (used to suggest a link). */
export function profilesWithBurners(profiles: GrillProfile[], burners: BurnerLevel[] | null): GrillProfile[] {
  if (!burners || burners.every((l) => l === 'off')) return [];
  return profiles.filter((p) => sameBurners(p.burners, burners));
}

export interface ProfileMatch {
  profile: GrillProfile;
  /** Measured temperature minus the target, °C. */
  diff: number;
}

/**
 * "Which setting gives X°C?" – profiles with a measured temperature, closest first.
 * Ties go to the cooler profile (easier to raise the heat than to lose it), then by name.
 */
export function closestProfiles(profiles: GrillProfile[], targetC: number, grillId?: string | null): ProfileMatch[] {
  return profiles
    .filter((p) => p.tempC != null && (!grillId || p.grillId === grillId))
    .map((profile) => ({ profile, diff: profile.tempC! - targetC }))
    .sort(
      (a, b) =>
        Math.abs(a.diff) - Math.abs(b.diff) ||
        a.profile.tempC! - b.profile.tempC! ||
        a.profile.name.localeCompare(b.profile.name, 'he'),
    );
}

/** "ישיר" / "עקיף, מעל ימין". */
export function zoneText(p: Pick<GrillProfile, 'zone' | 'zoneSide'>, burnerNames: string[] = DEFAULT_BURNER_NAMES): string {
  const side = p.zoneSide != null ? burnerNames[p.zoneSide] : undefined;
  return side ? `${ZONE_LABELS[p.zone]}, מעל ${side}` : ZONE_LABELS[p.zone];
}

/** One line under a profile name: "עקיף, מעל ימין · מכסה סגור". */
export function describeProfile(p: GrillProfile, grill?: Pick<Grill, 'burnerNames'> | null): string {
  return [zoneText(p, grill?.burnerNames), LID_LABELS[p.lid]].join(' · ');
}

/** Finds a profile by the name written in imported text: exact, then partial match. */
export function findProfileByName(name: string, profiles: GrillProfile[]): GrillProfile | null {
  const n = normalize(name);
  if (!n) return null;
  return (
    profiles.find((p) => normalize(p.name) === n) ??
    profiles.find((p) => normalize(p.name).includes(n) || n.includes(normalize(p.name))) ??
    null
  );
}

/** Recipes that use the profile, for the whole recipe or in one of its steps. */
export function recipesUsingProfile(recipes: Recipe[], profileId: string): Recipe[] {
  return recipes.filter((r) => r.grillProfileId === profileId || r.steps.some((s) => s.grillProfileId === profileId));
}

/**
 * The profile was deleted: links to it are replaced with a copy of its burner setting,
 * so the recipe still shows what to do. Returns null when the recipe doesn't use it.
 */
export function unlinkProfile(r: Recipe, p: GrillProfile): Recipe | null {
  if (!recipesUsingProfile([r], p.id).length) return null;
  return {
    ...r,
    ...(r.grillProfileId === p.id ? { grillProfileId: null, burners: r.burners ?? [...p.burners] } : {}),
    steps: r.steps.map((s) => (s.grillProfileId === p.id ? { ...s, grillProfileId: null, burners: s.burners ?? [...p.burners] } : s)),
  };
}

/* ---------- Defensive coercion (backups) ---------- */

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);
const str = (x: unknown) => (typeof x === 'string' ? x : '');
const num = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) ? x : null);

export function normalizeGrill(raw: unknown, index = 0): Grill | null {
  if (!isObj(raw)) return null;
  const name = str(raw.name).trim();
  if (!name || typeof raw.id !== 'string' || !raw.id) return null;
  const names = Array.isArray(raw.burnerNames) ? raw.burnerNames.map((n) => str(n).trim() || '?').slice(0, MAX_BURNERS) : [];
  const now = Date.now();
  return {
    id: raw.id,
    name,
    burnerNames: names.length ? names : [...DEFAULT_BURNER_NAMES],
    order: num(raw.order) ?? index,
    createdAt: num(raw.createdAt) ?? now,
    updatedAt: num(raw.updatedAt) ?? now,
  };
}

export function normalizeProfile(raw: unknown): GrillProfile | null {
  if (!isObj(raw)) return null;
  const name = str(raw.name).trim();
  if (!name || typeof raw.id !== 'string' || !raw.id || typeof raw.grillId !== 'string') return null;
  const burners = normalizeBurners(raw.burners) ?? ['off', 'off', 'off'];
  const side = num(raw.zoneSide);
  const now = Date.now();
  return {
    id: raw.id,
    grillId: raw.grillId,
    name,
    burners,
    lid: (raw.lid === 'open' ? 'open' : 'closed') as LidState,
    tempC: num(raw.tempC),
    measuredAt: (raw.measuredAt === 'grate' ? 'grate' : 'lid') as ThermoSpot,
    zone: (raw.zone === 'indirect' ? 'indirect' : 'direct') as CookZone,
    zoneSide: side != null && side >= 0 && side < burners.length ? Math.round(side) : null,
    notes: str(raw.notes),
    createdAt: num(raw.createdAt) ?? now,
    updatedAt: num(raw.updatedAt) ?? now,
  };
}
