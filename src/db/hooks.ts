import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import { getCategories, getSettings } from './repo';

export const useRecipes = () => useLiveQuery(() => db.recipes.toArray(), []);
export const useCategories = () => useLiveQuery(getCategories, []);
export const useSettings = () => useLiveQuery(getSettings, []);

/** undefined = loading, null = not found. */
export const useRecipe = (id: string | undefined) =>
  useLiveQuery(async () => (id ? ((await db.recipes.get(id)) ?? null) : null), [id]);
