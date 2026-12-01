import { expect, test } from '@playwright/test';

const SPEC_SAMPLE = `# בריסקט מעושן
קטגוריה: מעשנה
תגיות: בקר, ארוחת שישי
ציוד: גריל גז
טמפרטורה: 110
מבערים: שמאל=נמוך, אמצע=כבוי, ימין=כבוי
זמן הכנה: 30 דק'
זמן בישול: 8 שעות
זמן מנוחה: 1 שעה
מנות: 8

## מצרכים
### לשפשוף
- 2 כף מלח גס
- 2 כף פלפל שחור גרוס
### בשר
- 3 ק"ג בריסקט

## שלבים
1. לשפשף את הבשר בתערובת ולהשאיר בצד.
2. לחמם את הגריל [מבערים: שמאל=גבוה, אמצע=כבוי, ימין=כבוי] [טיימר: 15 דק']
3. להעביר לצד העקיף ולעשן [טמפרטורה: 110] [טיימר: 4 שעות]
4. לעטוף בנייר אפייה ולהמשיך [טיימר: 4 שעות]

## הערות
טקסט חופשי`;

test('import the documented chat format, review and save', async ({ page }) => {
  await page.goto('/#/import');
  await page.getByLabel('טקסט המתכון').fill(SPEC_SAMPLE);
  await page.getByRole('radio', { name: 'Claude' }).click();
  await page.getByRole('button', { name: 'פענוח ובדיקה' }).click();

  // Review screen = the edit form, prefilled.
  await expect(page).toHaveURL(/#\/new$/);
  await expect(page.getByText('המתכון פוענח מטקסט.')).toBeVisible();
  await expect(page.locator('.warnings')).toHaveCount(0);
  await expect(page.getByLabel('שם המתכון')).toHaveValue('בריסקט מעושן');
  await expect(page.getByLabel('קטגוריה')).toHaveValue('smoker');
  await expect(page.getByTestId('total-time')).toContainText("9 שעות ו־30 דק'");
  await expect(page.getByLabel('שם הקבוצה')).toHaveCount(2);
  await expect(page.getByLabel('שם הקבוצה').first()).toHaveValue('לשפשוף');
  await expect(page.getByRole('textbox', { name: 'שלב 2' })).toHaveValue('לחמם את הגריל');

  await page.getByRole('button', { name: 'שמירה' }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'בריסקט מעושן' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'לשפשוף' })).toBeVisible();
  await expect(page.getByText('3 ק"ג')).toBeVisible();
  await expect(page.locator('.step').nth(1).getByRole('img', { name: 'מבער שמאל: גבוה' })).toBeVisible();
  await expect(page.locator('.step').nth(1).getByText("15 דק'")).toBeVisible();
  await expect(page.locator('.step').nth(2).getByText('110°C')).toBeVisible();
  await expect(page.getByText('מקור: Claude')).toBeVisible();
  await expect(page.getByText('טקסט חופשי')).toBeVisible();
});

test('free text: auto-classifies and lists what could not be found', async ({ page }) => {
  await page.goto('/#/import');
  await page.getByLabel('טקסט המתכון').fill('פיצה עם מוצרלה\nמשהו שכתבתי בלי מבנה');
  await page.getByRole('button', { name: 'פענוח ובדיקה' }).click();
  await expect(page.getByText('לא זוהו מצרכים.')).toBeVisible();
  await expect(page.getByText('לא זוהו שלבים.')).toBeVisible();
  await expect(page.getByLabel('קטגוריה')).toHaveValue('pizza');
  await expect(page.getByText(/נבחרה אוטומטית לפי: .*פיצה/)).toBeVisible();

  // Leaving an unsaved import asks first.
  let asked = false;
  page.once('dialog', (d) => {
    asked = true;
    d.dismiss();
  });
  await page.getByRole('button', { name: 'ביטול' }).click();
  expect(asked).toBe(true);
  await expect(page).toHaveURL(/#\/new$/);
});

test('empty text is not parsed', async ({ page }) => {
  await page.goto('/#/import');
  await page.getByRole('button', { name: 'פענוח ובדיקה' }).click();
  await expect(page.getByText('צריך להדביק טקסט של מתכון')).toBeVisible();
  await expect(page).toHaveURL(/#\/import$/);
});

test('manual recipe gets a category suggestion that can be applied', async ({ page }) => {
  await page.goto('/#/new');
  await expect(page.getByRole('button', { name: /הצעה:/ })).toHaveCount(0);
  await page.getByLabel('שם המתכון').fill('צלעות בעישון ארוך');
  const suggestion = page.getByRole('button', { name: /הצעה: .*מעשנה/ });
  await expect(suggestion).toBeVisible();
  await expect(page.getByText(/^לפי: .*עישון/)).toBeVisible();
  await expect(page.getByText(/^לפי: .*צלעות/)).toBeVisible();
  await suggestion.click();
  await expect(page.getByLabel('קטגוריה')).toHaveValue('smoker');
  await expect(suggestion).toHaveCount(0);
});

test('keywords edited in settings drive the suggestion', async ({ page }) => {
  await page.goto('/#/settings');
  await page.locator('.kw-cat summary', { hasText: 'תוספות' }).click();
  await page.getByLabel('מילת מפתח חדשה לתוספות').fill('חומוס');
  await page.getByRole('button', { name: 'הוספת מילת מפתח לתוספות' }).click();
  await expect(page.getByRole('button', { name: 'הסרת מילת המפתח חומוס' })).toBeVisible();

  await page.goto('/#/new');
  await page.getByLabel('שם המתכון').fill('חומוס ביתי');
  await expect(page.getByRole('button', { name: /הצעה: .*תוספות/ })).toBeVisible();
});

test('text shared from another app (PWA share target) opens the import screen', async ({ page }) => {
  await page.goto(`/?title=${encodeURIComponent('מתכון')}&text=${encodeURIComponent(SPEC_SAMPLE)}`);
  await expect(page).toHaveURL(/#\/import$/);
  await expect(page.getByLabel('טקסט המתכון')).toHaveValue(/בריסקט מעושן/);
  await expect(page.getByLabel('טקסט המתכון')).toHaveValue(/^מתכון\n# בריסקט/);
});

test('manifest declares the share target', async ({ request }) => {
  const m = await (await request.get('/manifest.webmanifest')).json();
  expect(m.share_target).toMatchObject({ method: 'GET', params: { text: 'text' } });
});
