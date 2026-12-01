import Dexie, { type Table } from 'dexie';
import type { Category, Recipe, Settings } from '../lib/types';

export class RecipeDB extends Dexie {
  recipes!: Table<Recipe, string>;
  categories!: Table<Category, string>;
  settings!: Table<Settings, string>;

  constructor(name = 'recipe-book') {
    super(name);
    this.version(1).stores({
      recipes: 'id, categoryId, createdAt, updatedAt, lastCookedAt',
      categories: 'id, order',
      settings: 'id',
    });
  }
}

export const db = new RecipeDB();
