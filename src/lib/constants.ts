import type { BurnerLevel, EquipmentId, SourceType } from './types';

export const EQUIPMENT: { id: EquipmentId; label: string; icon: string }[] = [
  { id: 'smoker', label: 'מעשנה', icon: '💨' },
  { id: 'gas-grill', label: 'גריל גז', icon: '🔥' },
  { id: 'pan', label: 'מחבת', icon: '🍳' },
  { id: 'oven', label: 'תנור', icon: '♨️' },
  { id: 'pot', label: 'סיר', icon: '🍲' },
  { id: 'other', label: 'אחר', icon: '🍴' },
];

export const equipmentLabel = (id: EquipmentId) => EQUIPMENT.find((e) => e.id === id)?.label ?? id;

export const BURNER_LEVELS: BurnerLevel[] = ['off', 'low', 'medium', 'high'];

export const BURNER_LABELS: Record<BurnerLevel, string> = {
  off: 'כבוי',
  low: 'נמוך',
  medium: 'בינוני',
  high: 'גבוה',
};

/** Weber Spirit 310 – burners from the cook's left to right. */
export const DEFAULT_BURNER_NAMES = ['שמאל', 'אמצע', 'ימין'];

export const SOURCE_LABELS: Record<SourceType, string> = {
  chatgpt: 'ChatGPT',
  claude: 'Claude',
  link: 'קישור',
  other: 'אחר',
};

export const DEFAULT_UNITS = [
  'גרם',
  'ק"ג',
  'מ"ל',
  'ליטר',
  'כוס',
  'כף',
  'כפית',
  'יחידה',
  'שן',
  'קורט',
  'חבילה',
  'פרוסה',
  'ענף',
];

/** Filter value for recipes without a category. */
export const UNCATEGORIZED = '__none';
