import { expect, test } from '@playwright/test';

test('profiles screen: sample profiles and "which setting for X°C?"', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('navigation', { name: 'ניווט ראשי' }).getByRole('link', { name: 'גריל' }).click();
  await expect(page.getByRole('heading', { name: 'פרופילי גריל' })).toBeVisible();
  await expect(page.locator('.profile-card')).toHaveCount(3);

  await page.getByLabel('טמפרטורה רצויה').fill('175');
  const result = page.locator('.finder-result');
  await expect(result.getByRole('link', { name: /צלייה עקיפה בינונית/ })).toBeVisible();
  await expect(result.getByText('5° מעל', { exact: true })).toBeVisible();
  await expect(result.getByRole('img', { name: 'מבער שמאל: בינוני' })).toBeVisible();
  await expect(result.getByRole('img', { name: 'מבער אמצע: כבוי' })).toBeVisible();
  await expect(result.locator('.finder-more li')).toHaveCount(2);

  // Opening the profile and going back keeps the answer.
  await result.getByRole('link', { name: /צלייה עקיפה בינונית/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'צלייה עקיפה בינונית' })).toBeVisible();
  await expect(page.getByText('עקיף, מעל אמצע')).toBeVisible();
  await page.goBack();
  await expect(page.getByLabel('טמפרטורה רצויה')).toHaveValue('175');

  await page.getByLabel('טמפרטורה רצויה').fill('110');
  await expect(result.getByText('בדיוק', { exact: true })).toBeVisible();
  await expect(result.getByRole('link', { name: /עישון נמוך – עקיף/ })).toBeVisible();
});

test('create a profile, then find it by temperature', async ({ page }) => {
  await page.goto('/#/grill');
  await page.getByRole('link', { name: 'פרופיל חדש' }).click();
  await page.getByRole('button', { name: 'שמירה' }).click();
  await expect(page.getByText('צריך לתת שם לפרופיל')).toBeVisible();

  await page.getByLabel('שם הפרופיל').fill('כנפיים – עקיף חזק');
  // Each tap moves one step: כבוי → נמוך → נמוך-בינוני → בינוני → בינוני-גבוה → גבוה.
  for (const level of ['כבוי', 'נמוך', 'נמוך-בינוני', 'בינוני', 'בינוני-גבוה']) {
    await page.getByRole('button', { name: `מבער שמאל: ${level}`, exact: true }).click();
  }
  await page.getByRole('button', { name: 'מבער אמצע: כבוי' }).click(); // → נמוך
  await page.getByRole('button', { name: 'מבער אמצע: נמוך', exact: true }).click(); // → נמוך-בינוני
  await page.getByLabel('טמפרטורה שנמדדה').fill('210');
  await page.getByRole('radio', { name: 'מדחום על הרשת' }).click();
  await page.getByRole('radio', { name: 'עקיף' }).click();
  await page.getByRole('radiogroup', { name: 'מעל איזה מבער' }).getByRole('radio', { name: 'ימין' }).click();
  await page.getByLabel('הערות').fill('בלי רוח');
  await page.getByRole('button', { name: 'שמירה' }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'כנפיים – עקיף חזק' })).toBeVisible();
  await expect(page.getByRole('img', { name: 'מבער שמאל: גבוה' })).toBeVisible();
  await expect(page.getByRole('img', { name: 'מבער אמצע: נמוך-בינוני' })).toBeVisible();
  await expect(page.getByRole('img', { name: 'מבער ימין: כבוי' })).toBeVisible();
  await expect(page.getByText('210°C')).toBeVisible();
  await expect(page.getByText('לפי מדחום על הרשת')).toBeVisible();
  await expect(page.getByText('עקיף, מעל ימין')).toBeVisible();
  await expect(page.getByText('בלי רוח')).toBeVisible();

  await page.goto('/#/grill?t=205');
  await expect(page.locator('.finder-result').getByRole('link', { name: /כנפיים – עקיף חזק/ })).toBeVisible();
  await expect(page.locator('.profile-card')).toHaveCount(4);
});

test('link a recipe step to a profile and see it in the recipe and on the profile', async ({ page }) => {
  await page.goto('/#/new');
  await page.getByLabel('שם המתכון').fill('עוף שלם בגריל');
  const step = page.locator('.step-edit').first();
  await step.getByRole('textbox', { name: 'שלב 1' }).fill('לצלות עם מכסה סגור עד 74 מעלות בפנים');
  await step.getByRole('button', { name: /\+ פרופיל גריל/ }).click();
  await step.getByRole('combobox', { name: 'פרופיל גריל לשלב 1' }).selectOption({ label: 'צלייה עקיפה בינונית · 180°C' });
  // Linked: the profile's burners are shown, the step's own burner editor is hidden.
  await expect(step.getByRole('img', { name: 'מבער שמאל: בינוני' })).toBeVisible();
  await expect(step.getByRole('button', { name: /מצב מבערים/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'שמירה' }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'עוף שלם בגריל' })).toBeVisible();
  const viewStep = page.locator('.step').first();
  await expect(viewStep.getByRole('img', { name: 'מבער ימין: בינוני' })).toBeVisible();
  await viewStep.getByRole('link', { name: /צלייה עקיפה בינונית/ }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'צלייה עקיפה בינונית' })).toBeVisible();
  await expect(page.getByRole('link', { name: /עוף שלם בגריל/ })).toBeVisible();
});

test('the editor suggests a profile from the burners or the temperature', async ({ page }) => {
  await page.goto('/#/new');
  await page.getByLabel('שם המתכון').fill('בדיקה');
  const step = page.locator('.step-edit').first();
  await step.getByRole('textbox', { name: 'שלב 1' }).fill('לעשן');

  // Burners equal to a profile → "כמו בפרופיל".
  await step.getByRole('button', { name: /מצב מבערים/ }).click();
  await step.getByRole('button', { name: 'מבער שמאל: כבוי' }).click();
  await step.getByRole('button', { name: /כמו בפרופיל: עישון נמוך – עקיף/ }).click();
  await expect(step.getByRole('combobox', { name: 'פרופיל גריל לשלב 1' })).toHaveValue('profile-low-smoke');

  // Unlinking keeps the burners.
  await step.getByRole('button', { name: 'הסרה' }).click();
  await expect(step.getByRole('button', { name: 'מבער שמאל: נמוך' })).toBeVisible();

  // Temperature only → the closest profile within 15°.
  await page.getByRole('button', { name: /שלב$/ }).click();
  const step2 = page.locator('.step-edit').nth(1);
  await step2.getByRole('textbox', { name: 'שלב 2' }).fill('לצרוב');
  await step2.getByRole('button', { name: /טמפרטורה/ }).click();
  await step2.getByRole('spinbutton', { name: /טמפרטורה/ }).fill('280');
  await step2.getByRole('button', { name: /ל־280°C: חום מרבי/ }).click();
  await expect(step2.getByRole('combobox', { name: 'פרופיל גריל לשלב 2' })).toHaveValue('profile-direct-high');
  await step2.getByRole('spinbutton', { name: /טמפרטורה/ }).fill('500');
  await expect(step2.getByRole('img', { name: 'מבער אמצע: גבוה' })).toBeVisible();
});

test('a recipe linked to a profile shows it; deleting the profile keeps the burners', async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  await page.goto('/#/recipe/sample-brisket');
  await expect(page.getByRole('heading', { name: 'פרופיל גריל' })).toBeVisible();
  await expect(page.getByRole('link', { name: /עישון נמוך – עקיף/ }).first()).toBeVisible();

  await page.goto('/#/grill/profile-low-smoke');
  await expect(page.getByRole('link', { name: /בריסקט מעושן/ })).toBeVisible();
  await page.getByRole('button', { name: 'מחיקת הפרופיל' }).click();
  await expect(page).toHaveURL(/#\/grill$/);
  await expect(page.locator('.profile-card')).toHaveCount(2);

  await page.goto('/#/recipe/sample-brisket');
  await expect(page.getByRole('heading', { name: 'מצב מבערים' })).toBeVisible();
  await expect(page.getByRole('img', { name: 'מבער שמאל: נמוך' }).first()).toBeVisible();
  await expect(page.getByRole('link', { name: /עישון נמוך/ })).toHaveCount(0);
});

test('a second grill with 4 burners', async ({ page }) => {
  await page.goto('/#/grill');
  await page.getByRole('link', { name: 'גריל נוסף' }).click();
  await page.getByLabel('שם הגריל').fill('גריל גדול');
  await page.getByRole('button', { name: 'יותר מבערים' }).click();
  await expect(page.getByTestId('burner-count')).toHaveText('4');
  await page.getByLabel('שם מבער 1').fill('קצה');
  await page.getByRole('button', { name: 'שמירה' }).click();

  await expect(page.getByRole('heading', { name: 'גריל גדול' })).toBeVisible();
  await page.getByRole('link', { name: '+ פרופיל' }).nth(1).click();
  await page.getByLabel('שם הפרופיל').fill('ארבעה בינוני');
  await expect(page.locator('.burner')).toHaveCount(4);
  await page.getByRole('button', { name: 'מבער קצה: כבוי' }).click();
  await page.getByLabel('טמפרטורה שנמדדה').fill('175');
  await page.getByRole('button', { name: 'שמירה' }).click();
  await expect(page.getByText('גריל גדול')).toBeVisible();
  await expect(page.getByRole('img', { name: 'מבער קצה: נמוך' })).toBeVisible();

  // The finder can be limited to one grill.
  await page.goto('/#/grill?t=178');
  await expect(page.locator('.finder-result').getByRole('link', { name: /ארבעה בינוני/ })).toBeVisible();
  await page.getByRole('radio', { name: 'Weber Spirit 310' }).click();
  await expect(page.locator('.finder-result').getByRole('link', { name: /צלייה עקיפה בינונית/ })).toBeVisible();
});

test('imported text links steps to profiles by name', async ({ page }) => {
  await page.goto('/#/import');
  await page
    .getByLabel('טקסט המתכון')
    .fill('# צלעות\n## מצרכים\n- 1 ק"ג צלעות\n## שלבים\n1. לעשן [פרופיל: עישון נמוך] [טיימר: 3 שעות]\n2. לסיים [פרופיל: קמאדו]');
  await page.getByRole('button', { name: 'פענוח ובדיקה' }).click();
  await expect(page.getByText('פרופיל הגריל "קמאדו" לא קיים אצלך.')).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'פרופיל גריל לשלב 1' })).toHaveValue('profile-low-smoke');
  await page.getByRole('button', { name: 'שמירה' }).click();
  await expect(page.locator('.step').first().getByRole('link', { name: /עישון נמוך – עקיף/ })).toBeVisible();
});
