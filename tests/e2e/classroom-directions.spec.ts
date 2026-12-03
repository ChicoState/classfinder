import { expect, test, type Page } from '@playwright/test';

async function choose(
  page: Page,
  field: 'From' | 'To',
  query: string,
  name: RegExp
) {
  await page.getByLabel(field, { exact: true }).fill(query);
  await page
    .getByRole('list', { name: `${field} matches` })
    .getByRole('button', { name })
    .first()
    .click();
}

test('directions page shows one step at a time in one orientation', async ({
  page
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await choose(page, 'From', 'oconnell 208', /Technology Center 208,/);
  await choose(page, 'To', 'langdon 206', /Engineering Center 206,/);
  await expect(page.getByRole('status')).toContainText(/About \d+ ft/);
  await expect(
    page.locator('.leaflet-overlay-pane path[stroke="#b82d24"]').first()
  ).toBeVisible();

  // Into the destination building and back out, inside the map window.
  await page
    .getByRole('button', { name: /Continue indoors at Langdon/ })
    .click();
  await expect(
    page.getByRole('img', {
      name: 'Langdon Engineering Center, floor 1',
      exact: true
    })
  ).toBeVisible();
  await page.getByRole('button', { name: '◀ Campus' }).click();
  await expect(page.locator('.campus-map-canvas')).toBeVisible();

  await page.getByRole('link', { name: 'Directions ▶' }).click();
  await expect(page.getByText(/^Step 1 of \d+$/)).toBeVisible();
  const map = page.locator('.trip-map-svg');
  await expect(map).toHaveCount(1);
  const facing = await map.getAttribute('data-facing');
  const steps = page
    .getByRole('navigation', { name: 'Steps' })
    .getByRole('button');
  const count = await steps.count();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByText(/^Step 2 of \d+$/)).toBeVisible();
  await steps.nth(count - 1).click();
  await expect(page.getByText(/arrive at Room 206\.$/)).toBeVisible();
  await expect(map).toHaveAttribute('data-facing', facing!);
  await page.screenshot({
    path: test.info().outputPath('directions-last-step.png'),
    fullPage: true
  });
  await page.getByRole('link', { name: '◀ Edit trip' }).click();
  await expect(page.getByText('Langdon Engineering Center 206')).toBeVisible();
  expect(errors).toEqual([]);
});

test('mobile directions fit the screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 812 });
  await page.goto('/#/directions?from=ocon-2-room-208&to=ocon-1-room-114');
  await expect(page.getByText(/^Step 1 of \d+$/)).toBeVisible();
  await expect(page.locator('.trip-map-svg')).toBeVisible();
  await page.screenshot({
    path: test.info().outputPath('mobile-directions.png'),
    fullPage: true
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth
    )
  ).toBe(true);
});

test('Holt uses the same plain map viewer as O’Connell', async ({ page }) => {
  await page.goto('/#/buildings/holt');
  await expect(
    page.getByRole('img', { name: 'Holt Hall, floor 1', exact: true })
  ).toBeVisible();
  await expect(page.locator('object, iframe, embed')).toHaveCount(0);
  await expect(page.locator('.floor-plan .route-line')).toBeVisible();
  await page.screenshot({
    path: test.info().outputPath('holt-plain-map.png'),
    fullPage: true
  });
});
