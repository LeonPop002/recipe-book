export type EquipmentId = 'smoker' | 'gas-grill' | 'pan' | 'oven' | 'pot' | 'other';
/** Gas knob position, coolest to hottest. */
export type BurnerLevel = 'off' | 'low' | 'low-medium' | 'medium' | 'medium-high' | 'high';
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
  /** Default grill + sample grill profiles were added (stage 3). */
  grillsSeeded?: boolean;
  lastBackupAt: number | null;
}

/** A physical grill, e.g. Weber Spirit 310 with 3 burners. */
export interface Grill {
  id: string;
  name: string;
  /** One name per burner, from the cook's left to right. Its length is the burner count. */
  burnerNames: string[];
  order: number;
  createdAt: number;
  updatedAt: number;
}

export type LidState = 'closed' | 'open';
export type ThermoSpot = 'lid' | 'grate';
export type CookZone = 'direct' | 'indirect';

/** A burner setting and the temperature it actually gives (stage 3). */
export interface GrillProfile {
  id: string;
  grillId: string;
  name: string;
  /** One level per burner of the grill. */
  burners: BurnerLevel[];
  lid: LidState;
  /** Measured temperature, °C. */
  tempC: number | null;
  measuredAt: ThermoSpot;
  zone: CookZone;
  /** Index of the burner the food sits over, or null for "anywhere". */
  zoneSide: number | null;
  notes: string;
  createdAt: number;
  updatedAt: number;
}
