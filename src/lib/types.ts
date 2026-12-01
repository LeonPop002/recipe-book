export type EquipmentId = 'smoker' | 'gas-grill' | 'pan' | 'oven' | 'pot' | 'other';
export type BurnerLevel = 'off' | 'low' | 'medium' | 'high';
export type SourceType = 'chatgpt' | 'claude' | 'link' | 'other';

export interface Ingredient {
  id: string;
  qty: number | null;
  unit: string;
  name: string;
  note: string;
}

export interface IngredientGroup {
  id: string;
  title: string;
  items: Ingredient[];
}

export interface Step {
  id: string;
  text: string;
  timerMin: number | null;
  tempC: number | null;
  burners: BurnerLevel[] | null;
  /** Linked grill profile (stage 3). */
  grillProfileId: string | null;
}

export interface CookLogEntry {
  id: string;
  /** ISO date (yyyy-mm-dd). */
  date: string;
  result: string;
  nextTime: string;
  rating: number | null;
}

export interface RecipeSource {
  type: SourceType;
  value: string;
}

export interface Recipe {
  id: string;
  name: string;
  /** Data URL (stage 5). */
  image: string | null;
  /** 0 = not rated, 1–5. */
  rating: number;
  favorite: boolean;
  categoryId: string | null;
  tags: string[];
  equipment: EquipmentId[];
  /** Linked grill profile (stage 3). */
  grillProfileId: string | null;
  tempC: number | null;
  burners: BurnerLevel[] | null;
  prepMin: number | null;
  cookMin: number | null;
  restMin: number | null;
  servings: number;
  ingredientGroups: IngredientGroup[];
  steps: Step[];
  notes: string;
  source: RecipeSource;
  cookLog: CookLogEntry[];
  createdAt: number;
  updatedAt: number;
  lastCookedAt: number | null;
}

export interface Category {
  id: string;
  name: string;
  icon: string;
  order: number;
  /** Keywords for auto-classification (stage 2). */
  keywords: string[];
}

export interface Settings {
  id: 'app';
  units: string[];
  seeded: boolean;
  lastBackupAt: number | null;
}
