import { DEFAULT_UNITS } from '../lib/constants';
import { newGroup, newIngredient, newRecipe, newStep } from '../lib/model';
import type { Category, Ingredient, Recipe, Settings } from '../lib/types';

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'smoker', name: 'מעשנה', icon: '💨', order: 0, keywords: ['מעשנה', 'עישון', 'מעושן', 'brisket', 'בריסקט', 'pulled', 'אסאדו', 'צלעות', 'ribs', 'שבבי עץ', 'low and slow'] },
  { id: 'grill', name: 'גריל', icon: '🔥', order: 1, keywords: ['גריל', 'על האש', 'שיפוד', 'שיפודים', 'קבב', 'המבורגר', 'פרגית', 'bbq'] },
  { id: 'pan', name: 'מחבת', icon: '🍳', order: 2, keywords: ['מחבת', 'צריבה', 'מטוגן', 'טיגון', 'שקשוקה', 'סטייק'] },
  { id: 'oven', name: 'תנור', icon: '♨️', order: 3, keywords: ['תנור', 'אפייה', 'צלוי', 'בתנור', 'קדירה'] },
  { id: 'sauces', name: 'רטבים ומרינדות', icon: '🥫', order: 4, keywords: ['רוטב', 'מרינדה', 'ראב', 'rub', 'שפשוף', 'צ׳ימיצ׳ורי', 'איולי', 'ברביקיו', 'מיונז'] },
  { id: 'pizza', name: 'פיצה ובצקים', icon: '🍕', order: 5, keywords: ['פיצה', 'בצק', 'מוצרלה', 'פוקאצ׳ה', 'לחם', 'קמח 00', 'שמרים', 'מחמצת'] },
  { id: 'sides', name: 'תוספות', icon: '🥗', order: 6, keywords: ['סלט', 'תוספת', 'תפוחי אדמה', 'אורז', 'ירקות', 'צ׳יפס'] },
  { id: 'desserts', name: 'קינוחים', icon: '🍰', order: 7, keywords: ['קינוח', 'עוגה', 'שוקולד', 'עוגיות', 'גלידה'] },
  { id: 'other', name: 'אחר', icon: '🍽️', order: 8, keywords: [] },
];

export const DEFAULT_SETTINGS: Settings = { id: 'app', units: DEFAULT_UNITS, seeded: false, lastBackupAt: null };

const ing = (qty: number | null, unit: string, name: string, note = ''): Ingredient => newIngredient({ qty, unit, name, note });

const DAY = 24 * 60 * 60 * 1000;

export function sampleRecipes(now = Date.now()): Recipe[] {
  return [
    newRecipe({
      id: 'sample-brisket',
      name: 'בריסקט מעושן על גריל גז',
      rating: 5,
      favorite: true,
      categoryId: 'smoker',
      tags: ['בקר', 'ארוחת שישי', 'low & slow'],
      equipment: ['gas-grill', 'smoker'],
      tempC: 110,
      burners: ['low', 'off', 'off'],
      prepMin: 30,
      cookMin: 480,
      restMin: 60,
      servings: 8,
      ingredientGroups: [
        newGroup('לשפשוף', [ing(2, 'כף', 'מלח גס'), ing(2, 'כף', 'פלפל שחור גרוס'), ing(1, 'כף', 'אבקת שום')]),
        newGroup('בשר', [ing(3, 'ק"ג', 'בריסקט', 'עם שכבת שומן של כחצי ס"מ')]),
        newGroup('לעישון', [ing(2, 'כוס', 'שבבי עץ', 'היקורי או אלון, להשרות 30 דק\'')]),
      ],
      steps: [
        newStep({ text: 'לשפשף את הבשר בתערובת ולהשאיר בצד בזמן שהגריל מתחמם.' }),
        newStep({ text: 'למלא את מגש העישון בשבבים ולשים אותו מעל המבער השמאלי. לחמם את הגריל עם מכסה סגור.', burners: ['high', 'off', 'off'], timerMin: 15 }),
        newStep({ text: 'כשיש עשן, להנמיך את המבער ולהעביר את הבשר לצד העקיף (ימין), שומן למעלה. לעשן עם מכסה סגור.', burners: ['low', 'off', 'off'], tempC: 110, timerMin: 240 }),
        newStep({ text: 'לעטוף בנייר אפייה (נייר קצבים) ולהמשיך עד שהבשר רך כמו חמאה, בערך 95°C בפנים.', tempC: 110, timerMin: 240 }),
        newStep({ text: 'להוציא, לעטוף במגבת ולהניח בצידנית למנוחה. לפרוס נגד הסיבים.', timerMin: 60 }),
      ],
      notes: 'ברוח חזקה הגריל מאבד חום – לבדוק את המדחום כל שעה. להוסיף שבבים אחרי שעתיים.',
      source: { type: 'claude', value: '' },
      cookLog: [
        { id: 'sample-log-1', date: new Date(now - 10 * DAY).toISOString().slice(0, 10), result: 'יצא עסיסי, קרום מעולה', nextTime: 'לעטוף קצת יותר מוקדם', rating: 5 },
      ],
      createdAt: now - 30 * DAY,
      updatedAt: now - 10 * DAY,
      lastCookedAt: now - 10 * DAY,
    }),
    newRecipe({
      id: 'sample-ribeye',
      name: 'אנטריקוט במחבת ברזל',
      rating: 4,
      favorite: true,
      categoryId: 'pan',
      tags: ['בקר', 'מהיר'],
      equipment: ['pan'],
      prepMin: 10,
      cookMin: 10,
      restMin: 5,
      servings: 2,
      ingredientGroups: [
        newGroup('', [
          ing(2, 'יחידה', 'סטייק אנטריקוט', 'בעובי 3 ס"מ, 40 דק\' מחוץ למקרר'),
          ing(1, 'כף', 'שמן קנולה'),
          ing(2, 'כף', 'חמאה'),
          ing(3, 'שן', 'שום', 'מעוך'),
          ing(2, 'ענף', 'טימין'),
          ing(null, '', 'מלח גס ופלפל שחור'),
        ]),
      ],
      steps: [
        newStep({ text: 'לייבש את הסטייקים היטב במגבת נייר ולתבל בנדיבות במלח ופלפל.' }),
        newStep({ text: 'לחמם מחבת ברזל על אש גבוהה עד שמתחיל לעלות עשן, ואז להוסיף את השמן.', timerMin: 5 }),
        newStep({ text: 'לצרוב צד ראשון בלי להזיז.', timerMin: 2 }),
        newStep({ text: 'להפוך, להוסיף חמאה, שום וטימין, ולהזליף חמאה על הבשר בכף.', timerMin: 2 }),
        newStep({ text: 'להוציא לקרש ולתת לנוח לפני פריסה.', timerMin: 5 }),
      ],
      notes: 'למדיום רייר: 52°C בפנים.',
      source: { type: 'chatgpt', value: '' },
      createdAt: now - 20 * DAY,
      updatedAt: now - 20 * DAY,
    }),
    newRecipe({
      id: 'sample-bbq-sauce',
      name: 'רוטב ברביקיו מעושן',
      rating: 4,
      categoryId: 'sauces',
      tags: ['רוטב', 'צמחוני'],
      equipment: ['pot'],
      prepMin: 10,
      cookMin: 25,
      servings: 10,
      ingredientGroups: [
        newGroup('', [
          ing(1, 'כוס', 'קטשופ'),
          ing(0.5, 'כוס', 'סוכר חום'),
          ing(0.25, 'כוס', 'חומץ תפוחים'),
          ing(2, 'כף', 'רוטב ווסטרשייר'),
          ing(1, 'כף', 'פפריקה מעושנת'),
          ing(1, 'כפית', 'אבקת שום'),
          ing(1, 'כפית', 'חרדל דיז\'ון'),
          ing(0.5, 'כפית', 'פלפל שחור'),
        ]),
      ],
      steps: [
        newStep({ text: 'לערבב את כל המצרכים בסיר קטן.' }),
        newStep({ text: 'להביא לרתיחה עדינה ולבשל על אש נמוכה, תוך ערבוב מדי פעם, עד שהרוטב מסמיך.', timerMin: 25 }),
        newStep({ text: 'לקרר ולהעביר לצנצנת. נשמר שבועיים במקרר.' }),
      ],
      source: { type: 'claude', value: '' },
      createdAt: now - 15 * DAY,
      updatedAt: now - 15 * DAY,
    }),
    newRecipe({
      id: 'sample-pizza',
      name: 'פיצה מרגריטה על אבן בגריל גז',
      rating: 5,
      categoryId: 'pizza',
      tags: ['פיצה', 'צמחוני', 'ארוחת שישי'],
      equipment: ['gas-grill'],
      tempC: 300,
      burners: ['high', 'high', 'high'],
      prepMin: 30,
      cookMin: 20,
      servings: 4,
      ingredientGroups: [
        newGroup('לבצק', [
          ing(500, 'גרם', 'קמח 00'),
          ing(325, 'מ"ל', 'מים קרים'),
          ing(10, 'גרם', 'מלח'),
          ing(3, 'גרם', 'שמרים יבשים'),
        ]),
        newGroup('לרוטב', [ing(400, 'גרם', 'עגבניות מרוסקות'), ing(1, 'כפית', 'מלח'), ing(1, 'כף', 'שמן זית')]),
        newGroup('לתוספות', [ing(250, 'גרם', 'מוצרלה טרייה', 'קרועה לחתיכות'), ing(null, '', 'עלי בזיליקום')]),
      ],
      steps: [
        newStep({ text: 'לערבב קמח, שמרים ומים, להוסיף מלח וללוש עד לבצק חלק.', timerMin: 10 }),
        newStep({ text: 'לחלק ל־4 כדורים ולהתפיח במקרר בקופסה סגורה.', timerMin: 1440 }),
        newStep({ text: 'להוציא את הכדורים מהמקרר שעתיים לפני האפייה.', timerMin: 120 }),
        newStep({ text: 'לשים אבן פיצה על הרשת ולחמם את הגריל עם מכסה סגור.', burners: ['high', 'high', 'high'], tempC: 300, timerMin: 30 }),
        newStep({ text: 'לפתוח בצק, למרוח רוטב, לפזר מוצרלה ולהחליק על האבן. לאפות עם מכסה סגור, לסובב באמצע.', burners: ['high', 'medium', 'high'], tempC: 300, timerMin: 4 }),
        newStep({ text: 'להוציא, להוסיף בזיליקום ושמן זית.' }),
      ],
      notes: 'אם התחתית נשרפת לפני שהגבינה נמסה – להנמיך את המבער האמצעי.',
      source: { type: 'link', value: 'https://www.seriouseats.com/' },
      createdAt: now - 5 * DAY,
      updatedAt: now - 5 * DAY,
    }),
  ];
}
