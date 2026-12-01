import Dexie, { type Table } from 'dexie';
import type { Category, Grill, GrillProfile, Recipe, Settings } from '../lib/types';

export class RecipeDB extends Dexie {
  recipes!: Table<Recipe, string>;
  categories!: Table<Category, string>;
  settings!: Table<Settings, string>;
  grills!: Table<Grill, string>;
  profiles!: Table<GrillProfile, string>;

  constructor(name = 'recipe-book') {
    super(name);
    this.version(1).stores({
      recipes: 'id, categoryId, createdAt, updatedAt, lastCookedAt',
      categories: 'id, order',
      settings: 'id',
    });
    // Stage 3: grills and grill profiles. Default data is added by ensureSeeded().
    this.version(2).stores({
      grills: 'id, order',
      profiles: 'id, grillId, tempC',
    });
  }
}

export const db = new RecipeDB();
