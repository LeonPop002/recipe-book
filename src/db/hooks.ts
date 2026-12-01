import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import { getCategories, getGrills, getProfiles, getSettings } from './repo';

export const useRecipes = () => useLiveQuery(() => db.recipes.toArray(), []);
export const useCategories = () => useLiveQuery(getCategories, []);
export const useSettings = () => useLiveQuery(getSettings, []);
export const useGrills = () => useLiveQuery(getGrills, []);
export const useProfiles = () => useLiveQuery(getProfiles, []);

/** undefined = loading, null = not found. */
export const useRecipe = (id: string | undefined) =>
  useLiveQuery(async () => (id ? ((await db.recipes.get(id)) ?? null) : null), [id]);

/** undefined = loading, null = not found. */
export const useProfile = (id: string | undefined) =>
  useLiveQuery(async () => (id ? ((await db.profiles.get(id)) ?? null) : null), [id]);
