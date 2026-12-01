import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

const acceptDialogs = (page: Page) => page.on('dialog', (d) => d.accept());

async function noHorizontalOverflow(page: Page) {
  const { scroll, width } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    width: window.innerWidth,
  }));
  expect(scroll).toBeLessThanOrEqual(width);
}

test('home: RTL Hebrew layout with sample data, fits a 375px screen', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByRole('heading', { name: 'ספר המתכונים שלי' })).toBeVisible();
  await expect(page.locator('.tile')).toHaveCount(9);
  await expect(page.getByRole('heading', { name: 'מועדפים' })).toBeVisible();
  await expect(page.getByRole('link', { name: /בריסקט מעושן/ }).first()).toBeVisible();
  await noHorizontalOverflow(page);

  for (const path of ['/#/recipes', '/#/recipe/sample-pizza', '/#/recipe/sample-brisket/edit', '/#/new', '/#/settings', '/#/import', '/#/grill?t=180', '/#/grill/profile-low-smoke', '/#/grill/new', '/#/grills/new', '/#/grills/weber-spirit-310', '/#/recipe/sample-brisket/cook']) {
    await page.goto(path);
    await expect(page.locator('main')).toBeVisible();
    await noHorizontalOverflow(page);
  }
});

test('create a recipe with a step timer, temperature and burners, then find it', async ({ page }) => {
  await page.goto('/#/new');

  // Name is required.
  await page.getByRole('button', { name: 'שמירה' }).click();
  await expect(page.getByText('צריך לתת שם למתכון')).toBeVisible();

  await page.getByLabel('שם המתכון').fill('שיפודי פרגית');
  await page.getByLabel('קטגוריה').selectOption('grill');
  await page.getByRole('button', { name: /גריל גז/ }).click();

  await page.getByLabel('מצרך', { exact: true }).first().fill('פרגית');
  await page.getByLabel('כמות').first().fill('1½');
  await page.getByLabel('יחידה').first().fill('ק"ג');

  const step = page.locator('.step-edit').first();
  await step.getByRole('textbox', { name: 'שלב 1' }).fill('לצלות על אש ישירה ולהפוך פעם אחת');
  await step.getByRole('button', { name: /טיימר/ }).click();
  await step.getByRole('spinbutton', { name: 'טיימר – דקות' }).fill('12');
  await step.getByRole('button', { name: /טמפרטורה/ }).click();
  await step.getByRole('spinbutton', { name: /טמפרטורה/ }).fill('250');
  await step.getByRole('button', { name: /מצב מבערים/ }).click();
  for (let i = 0; i < 3; i++) await step.getByRole('button', { name: /מבער שמאל/ }).click();
  await expect(step.getByRole('button', { name: 'מבער שמאל: גבוה' })).toBeVisible();

  await page.getByRole('button', { name: 'שמירה' }).click();

  await expect(page).toHaveURL(/#\/recipe\//);
  await expect(page.getByRole('heading', { level: 1, name: 'שיפודי פרגית' })).toBeVisible();
  await expect(page.getByText('1½ ק"ג')).toBeVisible();
  await expect(page.getByText('12 דק\'')).toBeVisible();
  await expect(page.getByText('250°C')).toBeVisible();
  await expect(page.getByRole('img', { name: 'מבער שמאל: גבוה' })).toBeVisible();
  await expect(page.getByRole('img', { name: 'מבער ימין: כבוי' })).toBeVisible();

  // Find it by search from the home screen.
  await page.goto('/');
  await page.getByLabel('חיפוש מתכונים').fill('פרגית');
  await page.getByLabel('חיפוש מתכונים').press('Enter');
  await expect(page).toHaveURL(/#\/recipes\?q=/);
  await expect(page.getByRole('link', { name: /שיפודי פרגית/ })).toBeVisible();
  await expect(page.getByText('1 מתכונים')).toBeVisible();

  // …and by category tile.
  await page.goto('/');
  await page.locator('.tile', { hasText: 'גריל' }).click();
  await expect(page.getByRole('heading', { name: 'גריל' })).toBeVisible();
  await expect(page.getByRole('link', { name: /שיפודי פרגית/ })).toBeVisible();

  // Data survives a reload (IndexedDB).
  await page.reload();
  await expect(page.getByRole('link', { name: /שיפודי פרגית/ })).toBeVisible();
});

test('edit an existing recipe', async ({ page }) => {
  await page.goto('/#/recipe/sample-ribeye');
  await page.getByRole('link', { name: 'עריכה' }).click();
  await page.getByLabel('שם המתכון').fill('אנטריקוט צרוב');
  await page.getByRole('button', { name: 'שמירה' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'אנטריקוט צרוב' })).toBeVisible();
});

test('servings scale ingredient amounts', async ({ page }) => {
  await page.goto('/#/recipe/sample-brisket');
  await expect(page.getByTestId('servings')).toHaveText('8 מנות');
  await expect(page.getByText('3 ק"ג')).toBeVisible();
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'פחות מנות' }).click();
  await expect(page.getByTestId('servings')).toHaveText('4 מנות');
  await expect(page.getByText('1½ ק"ג')).toBeVisible();
  await expect(page.getByText('1 כף').first()).toBeVisible();
  await page.getByRole('button', { name: /חזרה ל־8 מנות/ }).click();
  await expect(page.getByText('3 ק"ג')).toBeVisible();
});

test('list filters and sorting', async ({ page }) => {
  await page.goto('/#/recipes');
  await expect(page.getByText('4 מתכונים')).toBeVisible();
  await page.getByLabel('קטגוריה').selectOption('sauces');
  await expect(page.getByText('1 מתכונים')).toBeVisible();
  await page.getByRole('button', { name: 'ניקוי סינון' }).click();
  await page.getByRole('button', { name: 'סינון נוסף' }).click();
  await page.getByLabel('ציוד').selectOption('gas-grill');
  await expect(page.getByText('2 מתכונים')).toBeVisible();
  await page.getByLabel('זמן כולל').selectOption('60');
  await expect(page.getByText('1 מתכונים')).toBeVisible();
  await expect(page.getByRole('link', { name: /פיצה מרגריטה/ })).toBeVisible();
});

test('backup: export, delete, import (replace) restores the data', async ({ page }) => {
  acceptDialogs(page);
  await page.goto('/#/settings');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'ייצוא גיבוי' }).click()]);
  expect(download.suggestedFilename()).toMatch(/^recipes-backup-\d{4}-\d{2}-\d{2}\.json$/);
  const path = await download.path();
  const json = JSON.parse(readFileSync(path, 'utf8'));
  expect(json.app).toBe('recipe-book');
  expect(json.recipes).toHaveLength(4);

  // Delete a recipe.
  await page.goto('/#/recipe/sample-pizza');
  await page.getByRole('button', { name: 'מחיקת המתכון' }).click();
  await expect(page.getByText('3 מתכונים')).toBeVisible();

  // Restore it.
  await page.goto('/#/settings');
  await page.getByTestId('import-file').setInputFiles(path);
  await expect(page.getByRole('heading', { name: 'ייבוא גיבוי' })).toBeVisible();
  await page.getByRole('button', { name: 'החלפת הכל' }).click();
  await expect(page.getByText('שוחזרו 4 מתכונים')).toBeVisible();
  await page.goto('/#/recipes');
  await expect(page.getByText('4 מתכונים', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: /פיצה מרגריטה/ })).toBeVisible();
});

test('import rejects a file that is not a backup', async ({ page }) => {
  await page.goto('/#/settings');
  await page.getByTestId('import-file').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"hello":1}') });
  await expect(page.getByText('הקובץ אינו גיבוי של ספר המתכונים.')).toBeVisible();
});

test('categories: add and rename in settings', async ({ page }) => {
  await page.goto('/#/settings');
  await page.getByLabel('קטגוריה חדשה').fill('עופות');
  await page.getByRole('button', { name: 'הוספה' }).first().click();
  await expect(page.getByLabel('שם הקטגוריה עופות')).toBeVisible();
  await page.getByLabel('שם הקטגוריה תוספות').fill('תוספות וסלטים');
  await page.getByLabel('שם הקטגוריה תוספות').blur();
  await page.goto('/');
  await expect(page.locator('.tile', { hasText: 'עופות' })).toBeVisible();
  await expect(page.locator('.tile', { hasText: 'תוספות וסלטים' })).toBeVisible();
});

test('works offline after the first visit (service worker)', async ({ page, context }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'ספר המתכונים שלי' })).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'ספר המתכונים שלי' })).toBeVisible();
  await page.goto('/#/recipe/sample-brisket');
  await expect(page.getByRole('heading', { level: 1, name: /בריסקט/ })).toBeVisible();
  await context.setOffline(false);
});

test('PWA manifest is installable', async ({ request }) => {
  const res = await request.get('/manifest.webmanifest');
  expect(res.ok()).toBe(true);
  const m = await res.json();
  expect(m.dir).toBe('rtl');
  expect(m.lang).toBe('he');
  expect(m.display).toBe('standalone');
  expect(m.icons.some((i: { sizes: string }) => i.sizes === '512x512')).toBe(true);
});
