import { expect, type Page, test } from '@playwright/test';

/** A fake Screen Wake Lock, counting requests (headless browsers don't keep a real one). */
async function fakeWakeLock(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __wakeRequests: number };
    w.__wakeRequests = 0;
    Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      value: {
        request: async () => {
          w.__wakeRequests++;
          const s = new EventTarget() as EventTarget & { released: boolean; release: () => Promise<void> };
          s.released = false;
          s.release = async () => {
            s.released = true;
            s.dispatchEvent(new Event('release'));
          };
          return s;
        },
      },
    });
  });
}

async function swipe(page: Page, direction: 'next' | 'prev') {
  const box = (await page.locator('.cook-body').boundingBox())!;
  const y = box.y + 120;
  const [from, to] = direction === 'next' ? [box.x + 40, box.x + box.width - 40] : [box.x + box.width - 40, box.x + 40];
  await page.mouse.move(from, y);
  await page.mouse.down();
  await page.mouse.move(to, y + 5, { steps: 5 });
  await page.mouse.up();
}

const tray = (page: Page) => page.getByRole('list', { name: 'טיימרים' });

test('cook mode: one step per screen, swipe, the step heat, and the screen stays on', async ({ page }) => {
  await fakeWakeLock(page);
  await page.goto('/#/recipe/sample-brisket');
  await page.getByRole('link', { name: 'התחל לבשל' }).click();

  await expect(page).toHaveURL(/#\/recipe\/sample-brisket\/cook$/);
  await expect(page.getByRole('navigation', { name: 'ניווט ראשי' })).toHaveCount(0);
  await expect(page.getByTestId('wake-lock')).toHaveText('☀️ המסך דלוק');
  expect(await page.evaluate(() => (window as unknown as { __wakeRequests: number }).__wakeRequests)).toBeGreaterThan(0);

  await expect(page.getByRole('heading', { name: 'מצרכים (8 מנות)' })).toBeVisible();
  await expect(page.getByRole('button', { name: /הקודם/ })).toBeDisabled();

  await swipe(page, 'next');
  await expect(page.getByText('שלב 1 מתוך 5')).toBeVisible();
  await page.getByRole('button', { name: /הבא/ }).click();
  await page.keyboard.press('ArrowLeft'); // RTL: left = forward
  await expect(page.getByText('שלב 3 מתוך 5')).toBeVisible();
  await expect(page.locator('.cook-step-text')).toContainText('להנמיך את המבער');
  await expect(page.locator('.cook-temp')).toHaveText(/110°C/);
  await expect(page.getByRole('link', { name: /עישון נמוך – עקיף/ })).toBeVisible();
  await expect(page.getByRole('img', { name: 'מבער שמאל: נמוך' })).toBeVisible();

  await swipe(page, 'prev');
  await expect(page.getByText('שלב 2 מתוך 5')).toBeVisible();
  await expect(page.getByRole('img', { name: 'מבער שמאל: גבוה' })).toBeVisible();

  // Leaving and coming back resumes at the same step.
  await page.getByRole('button', { name: 'יציאה ממצב בישול' }).click();
  await expect(page).toHaveURL(/#\/recipe\/sample-brisket$/);
  await page.getByRole('link', { name: 'התחל לבשל' }).click();
  await expect(page.getByText('שלב 2 מתוך 5')).toBeVisible();
});

test('a step timer counts down, pauses, and rings when it ends', async ({ page }) => {
  await page.clock.install();
  await page.goto('/#/recipe/sample-brisket/cook');
  await page.getByRole('button', { name: /הבא/ }).click();
  await page.getByRole('button', { name: /הבא/ }).click();
  await page.getByRole('button', { name: "הפעלת טיימר 15 דק'" }).click();

  const timer = tray(page).getByRole('listitem', { name: 'טיימר בריסקט מעושן על גריל גז – שלב 2' });
  await expect(timer.getByRole('timer')).toHaveText('15:00');
  await expect(page.getByText(/טיימר: 15:00/)).toBeVisible();

  await page.clock.fastForward('05:00');
  await expect(timer.getByRole('timer')).toHaveText('10:00');

  await timer.getByRole('button', { name: 'השהיה' }).click();
  await page.clock.fastForward('03:00');
  await expect(timer.getByRole('timer')).toHaveText('10:00');
  await timer.getByRole('button', { name: 'המשך' }).click();
  await timer.getByRole('button', { name: "+1 דק'" }).click();
  await expect(timer.getByRole('timer')).toHaveText('11:00');

  // A second timer runs at the same time.
  await page.getByRole('button', { name: /הבא/ }).click();
  await page.getByRole('button', { name: 'הפעלת טיימר 4 שעות' }).click();
  await expect(tray(page).getByRole('listitem')).toHaveCount(2);

  await page.clock.fastForward('11:00');
  await expect(timer.getByRole('timer')).toHaveText('⏰ הסתיים!');
  await expect(timer).toHaveClass(/timer-done/);
  await expect(tray(page).getByRole('listitem').first()).toHaveAccessibleName(/שלב 2/); // finished first
  await timer.getByRole('button', { name: 'עצירה' }).click();
  await expect(tray(page).getByRole('listitem')).toHaveCount(1);
  await expect(tray(page).getByRole('timer')).toHaveText('3:49:00');
});

test('timers keep running outside cook mode and after a reload', async ({ page }) => {
  await page.clock.install();
  await page.goto('/#/recipe/sample-ribeye/cook');
  await page.getByRole('button', { name: /הבא/ }).click();
  await page.getByRole('button', { name: /הבא/ }).click();
  await page.getByRole('button', { name: "הפעלת טיימר 5 דק'" }).click();

  await page.goto('/#/');
  const dock = page.locator('.timer-dock');
  await expect(dock).toContainText('אנטריקוט במחבת ברזל – שלב 2');
  await expect(dock).toContainText('5:00');

  await page.clock.fastForward('01:00');
  await page.reload();
  await expect(dock).toContainText('4:00');

  await page.clock.fastForward('04:00');
  await expect(dock).toContainText('הסתיים!');
  await expect(dock).toHaveClass(/ringing/);
  await dock.getByRole('link').click();
  await expect(page).toHaveURL(/#\/recipe\/sample-ribeye\/cook$/);
  await tray(page).getByRole('button', { name: 'עצירה' }).click();
  await page.goto('/#/');
  await expect(dock).toHaveCount(0);
});

test('finishing adds an entry to the cook log', async ({ page }) => {
  await page.goto('/#/recipe/sample-ribeye');
  await page.getByRole('button', { name: 'פחות מנות' }).click();
  await page.getByRole('link', { name: 'התחל לבשל' }).click();
  // Cook mode uses the servings chosen on the recipe page.
  await expect(page.getByRole('heading', { name: 'מצרכים (1 מנות)' })).toBeVisible();
  await expect(page.locator('.cook-ingredients').getByText('1 יחידה', { exact: true })).toBeVisible();

  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: /הבא/ }).click();
  await page.getByRole('button', { name: /סיום/ }).click();
  await expect(page.getByRole('heading', { name: 'בתיאבון! 🎉' })).toBeVisible();
  await page.getByRole('button', { name: 'דירוג 4' }).click();
  await page.getByLabel('הערות על התוצאה').fill('קרום מושלם');
  await page.getByLabel('מה לשנות בפעם הבאה').fill('פחות מלח');
  await page.getByRole('button', { name: 'שמירה ביומן' }).click();

  await expect(page).toHaveURL(/#\/recipe\/sample-ribeye$/);
  await expect(page.getByText('נשמר ביומן ההכנות')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'יומן הכנות' })).toBeVisible();
  await expect(page.getByText('קרום מושלם')).toBeVisible();
  await expect(page.getByText('בפעם הבאה: פחות מלח')).toBeVisible();

  // Starting again begins at the first screen.
  await page.getByRole('link', { name: 'התחל לבשל' }).click();
  await expect(page.getByRole('heading', { name: /מצרכים/ })).toBeVisible();

  await page.goto('/#/');
  const cooked = page.locator('.section', { has: page.getByRole('heading', { name: 'הוכנו לאחרונה' }) });
  await expect(cooked.getByRole('link', { name: /אנטריקוט/ })).toBeVisible();
});
