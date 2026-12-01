import { normalizeGrill, normalizeProfile } from './grill';
import { normalizeCategory, normalizeRecipe } from './model';
import type { Category, Grill, GrillProfile, Recipe, Settings } from './types';

export const BACKUP_APP = 'recipe-book';
export const BACKUP_VERSION = 1;

export interface BackupFile {
  app: typeof BACKUP_APP;
  version: number;
  exportedAt: string;
  recipes: Recipe[];
  categories: Category[];
  settings: { units: string[] } | null;
  /** Stage 3. Missing in older backups – then the grills on the device are left alone. */
  grills?: Grill[];
  profiles?: GrillProfile[];
}

export class BackupError extends Error {}

export function makeBackup(
  data: { recipes: Recipe[]; categories: Category[]; settings: Settings | null; grills?: Grill[]; profiles?: GrillProfile[] },
  now = new Date(),
): BackupFile {
  return {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exportedAt: now.toISOString(),
    recipes: data.recipes,
    categories: data.categories,
    settings: data.settings ? { units: data.settings.units } : null,
    grills: data.grills ?? [],
    profiles: data.profiles ?? [],
  };
}

export function backupFilename(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `recipes-backup-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`;
}

/** Parses and validates a backup file. Throws BackupError with a user-facing Hebrew message. */
export function parseBackup(text: string): BackupFile {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new BackupError('הקובץ אינו קובץ JSON תקין.');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new BackupError('הקובץ אינו גיבוי של ספר המתכונים.');
  }
  const o = raw as Record<string, unknown>;
  if (o.app !== BACKUP_APP || !Array.isArray(o.recipes)) {
    throw new BackupError('הקובץ אינו גיבוי של ספר המתכונים.');
  }
  if (typeof o.version === 'number' && o.version > BACKUP_VERSION) {
    throw new BackupError('הגיבוי נוצר בגרסה חדשה יותר של האפליקציה. עדכנו את האפליקציה ונסו שוב.');
  }
  const recipes = o.recipes.map(normalizeRecipe).filter((r) => r.name);
  const categories = (Array.isArray(o.categories) ? o.categories : [])
    .map((c, i) => normalizeCategory(c, i))
    .filter((c): c is Category => c !== null);
  const s = o.settings as Record<string, unknown> | null | undefined;
  const units = s && Array.isArray(s.units) ? s.units.filter((u): u is string => typeof u === 'string' && !!u.trim()) : null;
  const result: BackupFile = {
    app: BACKUP_APP,
    version: typeof o.version === 'number' ? o.version : BACKUP_VERSION,
    exportedAt: typeof o.exportedAt === 'string' ? o.exportedAt : '',
    recipes,
    categories,
    settings: units ? { units } : null,
  };
  if (Array.isArray(o.grills)) {
    result.grills = o.grills.map((g, i) => normalizeGrill(g, i)).filter((g): g is Grill => g !== null);
    result.profiles = (Array.isArray(o.profiles) ? o.profiles : [])
      .map(normalizeProfile)
      .filter((p): p is GrillProfile => p !== null);
  }
  return result;
}

export interface MergeResult<T> {
  toPut: T[];
  added: number;
  updated: number;
  skipped: number;
}

/** Merge by id: new items are added, existing ones are replaced only when the incoming copy is newer. */
export function mergeById<T extends { id: string; updatedAt: number }>(existing: T[], incoming: T[]): MergeResult<T> {
  const byId = new Map(existing.map((r) => [r.id, r]));
  const result: MergeResult<T> = { toPut: [], added: 0, updated: 0, skipped: 0 };
  for (const r of incoming) {
    const cur = byId.get(r.id);
    if (!cur) {
      result.toPut.push(r);
      result.added++;
    } else if (r.updatedAt > cur.updatedAt) {
      result.toPut.push(r);
      result.updated++;
    } else {
      result.skipped++;
    }
  }
  return result;
}

export const mergeRecipes = (existing: Recipe[], incoming: Recipe[]) => mergeById(existing, incoming);

/**
 * Categories: add the ones that don't exist yet. Existing ones are kept as-is.
 * An incoming category with the same name as an existing one is mapped onto it (idMap),
 * so recipes pointing at the incoming id can be re-pointed.
 */
export function mergeCategories(existing: Category[], incoming: Category[]): { toAdd: Category[]; idMap: Map<string, string> } {
  const ids = new Set(existing.map((c) => c.id));
  const byName = new Map(existing.map((c) => [c.name, c.id]));
  const idMap = new Map<string, string>();
  const toAdd: Category[] = [];
  let order = existing.reduce((m, c) => Math.max(m, c.order), -1);
  for (const c of incoming) {
    if (ids.has(c.id)) continue;
    const sameName = byName.get(c.name);
    if (sameName) {
      idMap.set(c.id, sameName);
      continue;
    }
    toAdd.push({ ...c, order: ++order });
    ids.add(c.id);
    byName.set(c.name, c.id);
  }
  return { toAdd, idMap };
}
