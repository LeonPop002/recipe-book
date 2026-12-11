import { describe, expect, it } from 'vitest';
import { DEFAULT_CATEGORIES } from '../../src/db/seed';
import {
  AI_PROMPT,
  IMPORT_TEMPLATE,
  parseBurnerLevel,
  parseBurners,
  parseEquipment,
  parseIngredientLine,
  parseRecipeText,
  parseTemperature,
} from '../../src/lib/parser';
import { parseDuration } from '../../src/lib/time';

const ctx = { categories: DEFAULT_CATEGORIES, units: [] as string[] };

describe('parseDuration', () => {
  it.each([
    ["30 דק'", 30],
    ['30 דקות', 30],
    ['8 שעות', 480],
    ['1 שעה', 60],
    ['שעה', 60],
    ['שעתיים', 120],
    ['שעה וחצי', 90],
    ['2 שעות וחצי', 150],
    ['חצי שעה', 30],
    ['רבע שעה', 15],
    ['1:30', 90],
    ['1.5 שעות', 90],
    ['שעה ו-20 דקות', 80],
    ['3-4 שעות', 180],
    ['24 שעות', 1440],
    ['יומיים', 2880],
    ['45 minutes', 45],
    ['1 hr 30 min', 90],
    ['2 hours', 120],
    ['45', 45],
    ["15 ד'", 15],
  ])('%s → %d', (input, expected) => {
    expect(parseDuration(input)).toBe(expected);
  });

  it.each(['', 'לפי הצורך', null])('returns null for %s', (input) => {
    expect(parseDuration(input as string)).toBeNull();
  });
});

describe('parseTemperature', () => {
  it.each([
    ['110', 110],
    ['110°C', 110],
    ['230 מעלות', 230],
    ['225F', 107],
    ['450 °F', 232],
    ['250 מעלות פרנהייט', 121],
  ])('%s → %d', (input, expected) => {
    expect(parseTemperature(input)).toBe(expected);
  });

  it('returns null without a number', () => {
    expect(parseTemperature('חם')).toBeNull();
  });
});

describe('in-between burner levels', () => {
  it.each([
    ['נמוך-בינוני', 'low-medium'],
    ['נמוך בינוני', 'low-medium'],
    ['בינוני־נמוך', 'low-medium'],
    ['נמוכה - בינונית', 'low-medium'],
    ['medium-low', 'low-medium'],
    ['low/med', 'low-medium'],
    ['בינוני-גבוה', 'medium-high'],
    ['גבוה–בינוני', 'medium-high'],
    ['medium high', 'medium-high'],
    ['בינוני', 'medium'],
    ['נמוך-גבוה', null],
  ])('%s → %s', (word, level) => expect(parseBurnerLevel(word)).toBe(level));

  it('in a burners line, with any separator', () => {
    expect(parseBurners('שמאל=נמוך-בינוני, אמצע=כבוי, ימין=בינוני-גבוה')).toEqual(['low-medium', 'off', 'medium-high']);
    expect(parseBurners('שמאל: בינוני גבוה, ימין נמוך-בינוני')).toEqual(['medium-high', 'off', 'low-medium']);
    expect(parseBurners('מבער שמאל בינוני-גבוה')).toEqual(['medium-high', 'off', 'off']);
    expect(parseBurners('הכל=נמוך בינוני')).toEqual(['low-medium', 'low-medium', 'low-medium']);
    expect(parseBurners('left=medium-high, right=low')).toEqual(['medium-high', 'off', 'low']);
  });

  it('the AI prompt lists all six levels', () => {
    expect(AI_PROMPT).toContain('כבוי/נמוך/נמוך-בינוני/בינוני/בינוני-גבוה/גבוה');
  });
});

describe('parseBurners', () => {
  it('parses the documented format', () => {
    expect(parseBurners('שמאל=נמוך, אמצע=כבוי, ימין=כבוי')).toEqual(['low', 'off', 'off']);
  });

  it('accepts colons, spaces, feminine forms and English', () => {
    expect(parseBurners('שמאל: גבוהה, ימין בינונית')).toEqual(['high', 'off', 'medium']);
    expect(parseBurners('left=high, middle=low, right=off')).toEqual(['high', 'low', 'off']);
    expect(parseBurners('מבער שמאל=בינוני')).toEqual(['medium', 'off', 'off']);
  });

  it('supports "all burners"', () => {
    expect(parseBurners('הכל=גבוה')).toEqual(['high', 'high', 'high']);
  });

  it('returns null when nothing is recognised', () => {
    expect(parseBurners('חזק מאוד')).toBeNull();
  });
});

describe('parseEquipment', () => {
  it.each([
    ['גריל גז', ['gas-grill']],
    ['מעשנה', ['smoker']],
    ['גריל גז, מחבת', ['gas-grill', 'pan']],
    ['גריל ומחבת', ['gas-grill', 'pan']],
    ['תנור / סיר', ['oven', 'pot']],
    ['קמאדו', ['other']],
  ])('%s', (input, expected) => {
    expect(parseEquipment(input)).toEqual(expected);
  });
});

describe('parseIngredientLine', () => {
  const p = (s: string) => {
    const { qty, unit, name, note } = parseIngredientLine(s);
    return { qty, unit, name, note };
  };

  it.each([
    ['- 2 כף מלח גס', { qty: 2, unit: 'כף', name: 'מלח גס', note: '' }],
    ['- 3 ק"ג בריסקט', { qty: 3, unit: 'ק"ג', name: 'בריסקט', note: '' }],
    ['3 ק״ג בריסקט', { qty: 3, unit: 'ק"ג', name: 'בריסקט', note: '' }],
    ['2 כפות פפריקה', { qty: 2, unit: 'כף', name: 'פפריקה', note: '' }],
    ['½ כוס סוכר חום', { qty: 0.5, unit: 'כוס', name: 'סוכר חום', note: '' }],
    ['1 1/2 כוסות קמח', { qty: 1.5, unit: 'כוס', name: 'קמח', note: '' }],
    ['3 שיני שום (מעוכות)', { qty: 3, unit: 'שן', name: 'שום', note: 'מעוכות' }],
    ['500g קמח 00', { qty: 500, unit: 'גרם', name: 'קמח 00', note: '' }],
    ['2 tbsp olive oil', { qty: 2, unit: 'כף', name: 'olive oil', note: '' }],
    ['2 ביצים', { qty: 2, unit: '', name: 'ביצים', note: '' }],
    ['מלח ופלפל לפי הטעם', { qty: null, unit: '', name: 'מלח ופלפל לפי הטעם', note: '' }],
    ['קורט מלח', { qty: null, unit: 'קורט', name: 'מלח', note: '' }],
    ['חצי כוס מים', { qty: 0.5, unit: 'כוס', name: 'מים', note: '' }],
    ['1 בצל גדול, קצוץ דק', { qty: 1, unit: '', name: 'בצל גדול', note: 'קצוץ דק' }],
    ['* 250 גרם מוצרלה טרייה, קרועה (או בופאלו)', { qty: 250, unit: 'גרם', name: 'מוצרלה טרייה', note: 'קרועה, או בופאלו' }],
    ['**2** כף שמן', { qty: 2, unit: 'כף', name: 'שמן', note: '' }],
    ['2-3 שיני שום', { qty: 2, unit: 'שן', name: 'שום', note: '' }],
  ])('%s', (line, expected) => {
    expect(p(line)).toEqual(expected);
  });

  it('matches custom units from settings', () => {
    expect(parseIngredientLine('2 מקלות קינמון', ['מקלות']).unit).toBe('מקלות');
  });
});

describe('parseRecipeText – documented format (SPEC example)', () => {
  const { recipe, warnings, autoCategory } = parseRecipeText(IMPORT_TEMPLATE.replace('שם המתכון', 'בריסקט מעושן'), ctx);

  it('reads the header fields', () => {
    expect(recipe.name).toBe('בריסקט מעושן');
    expect(recipe.categoryId).toBe('smoker');
    expect(autoCategory).toBeNull();
    expect(recipe.tags).toEqual(['בקר', 'ארוחת שישי']);
    expect(recipe.equipment).toEqual(['gas-grill']);
    expect(recipe.tempC).toBe(110);
    expect(recipe.burners).toEqual(['low', 'off', 'off']);
    expect(recipe.prepMin).toBe(30);
    expect(recipe.cookMin).toBe(480);
    expect(recipe.restMin).toBe(60);
    expect(recipe.servings).toBe(8);
    expect(warnings).toEqual([]);
  });

  it('reads ingredient groups', () => {
    expect(recipe.ingredientGroups.map((g) => g.title)).toEqual(['לשפשוף', 'בשר']);
    expect(recipe.ingredientGroups[0].items.map((i) => [i.qty, i.unit, i.name])).toEqual([
      [2, 'כף', 'מלח גס'],
      [2, 'כף', 'פלפל שחור גרוס'],
    ]);
    expect(recipe.ingredientGroups[1].items[0]).toMatchObject({ qty: 3, unit: 'ק"ג', name: 'בריסקט' });
  });

  it('reads steps with inline timer, temperature and burners', () => {
    expect(recipe.steps).toHaveLength(4);
    expect(recipe.steps[0]).toMatchObject({ text: 'לשפשף את הבשר בתערובת ולהשאיר בצד.', timerMin: null, tempC: null, burners: null });
    expect(recipe.steps[1]).toMatchObject({ text: 'לחמם את הגריל', timerMin: 15, burners: ['high', 'off', 'off'] });
    expect(recipe.steps[2]).toMatchObject({ text: 'להעביר לצד העקיף ולעשן', tempC: 110, timerMin: 240 });
    expect(recipe.steps[3]).toMatchObject({ timerMin: 240, tempC: null });
  });

  it('reads notes', () => {
    expect(recipe.notes).toBe('טקסט חופשי');
  });
});

describe('parseRecipeText – free text from a chat', () => {
  const chat = `בטח! הנה מתכון מעולה:

### פיצה נפוליטנית ביתית

**זמן הכנה:** 20 דקות
**מנות:** 4 פיצות

**מצרכים לבצק:**
* 500 גרם קמח 00
* 325 מ"ל מים
* 10 גרם מלח

**לרוטב:**
* 400 גרם עגבניות מרוסקות
* קורט מלח

**אופן ההכנה:**
1. ללוש את הבצק 10 דקות עד שהוא חלק.
   אם הוא דביק, להוסיף מעט קמח.
2. להתפיח 24 שעות במקרר.
3. לחמם תנור ל-250 מעלות עם אבן אפייה, בערך 45 דקות.
4. לאפות 6-7 דקות.

טיפים:
- אפשר להוסיף בזיליקום בסוף.`;

  const { recipe, warnings, autoCategory } = parseRecipeText(chat, { ...ctx, defaultSource: 'chatgpt' });

  it('skips the chat preamble and finds the title', () => {
    expect(recipe.name).toBe('פיצה נפוליטנית ביתית');
  });

  it('reads bold fields', () => {
    expect(recipe.prepMin).toBe(20);
    expect(recipe.servings).toBe(4);
  });

  it('reads groups from "מצרכים לבצק:" and bold sub-headings', () => {
    expect(recipe.ingredientGroups.map((g) => g.title)).toEqual(['לבצק', 'לרוטב']);
    expect(recipe.ingredientGroups[0].items).toHaveLength(3);
    expect(recipe.ingredientGroups[1].items[1]).toMatchObject({ unit: 'קורט', name: 'מלח' });
  });

  it('joins continuation lines and detects timers/temperatures in the text', () => {
    expect(recipe.steps).toHaveLength(4);
    expect(recipe.steps[0].text).toBe('ללוש את הבצק 10 דקות עד שהוא חלק. אם הוא דביק, להוסיף מעט קמח.');
    expect(recipe.steps[0].timerMin).toBe(10);
    expect(recipe.steps[1].timerMin).toBe(1440);
    expect(recipe.steps[2]).toMatchObject({ tempC: 250, timerMin: 45 });
    expect(recipe.steps[3].timerMin).toBe(6);
  });

  it('collects notes, uses the default source and auto-classifies', () => {
    expect(recipe.notes).toContain('בזיליקום');
    expect(recipe.source.type).toBe('chatgpt');
    expect(recipe.categoryId).toBe('pizza');
    expect(autoCategory?.matched).toEqual(expect.arrayContaining(['פיצה', 'בצק']));
    expect(warnings).toEqual([]);
  });
});

describe('parseRecipeText – edge cases', () => {
  it('warns about what is missing', () => {
    const { warnings } = parseRecipeText('סתם טקסט', ctx);
    expect(warnings).toEqual(['לא זוהו מצרכים.', 'לא זוהו שלבים.']);
    expect(parseRecipeText('', ctx).warnings).toContain('לא נמצא שם למתכון.');
  });

  it('warns about an unknown category and falls back to classification', () => {
    const { recipe, warnings } = parseRecipeText('# סטייק\nקטגוריה: בשרים\n## מצרכים\n- סטייק\n## שלבים\n1. לצרוב במחבת', ctx);
    expect(warnings).toContain('הקטגוריה "בשרים" לא קיימת אצלך.');
    expect(recipe.categoryId).toBe('pan');
  });

  it('matches a partial category name and a source line', () => {
    const { recipe } = parseRecipeText('# רוטב\nקטגוריה: רטבים\nמקור: https://example.com/x', ctx);
    expect(recipe.categoryId).toBe('sauces');
    expect(recipe.source).toEqual({ type: 'link', value: 'https://example.com/x' });
  });

  it('uses "זמן כולל" when no other time is given', () => {
    expect(parseRecipeText('# x\nזמן כולל: 40 דקות', ctx).recipe.cookMin).toBe(40);
  });

  it('English headings work too', () => {
    const { recipe } = parseRecipeText('Burger\n\nIngredients\n- 500 g ground beef\n\nInstructions\n1. Grill for 4 minutes per side', ctx);
    expect(recipe.name).toBe('Burger');
    expect(recipe.ingredientGroups[0].items[0]).toMatchObject({ qty: 500, unit: 'גרם', name: 'ground beef' });
    expect(recipe.steps[0].timerMin).toBe(4);
  });

  it('does not take internal meat temperature as the cooking temperature', () => {
    const { recipe } = parseRecipeText('# x\n## שלבים\n1. לצלות עד 54 מעלות בפנים', ctx);
    expect(recipe.steps[0].tempC).toBeNull();
  });
});
