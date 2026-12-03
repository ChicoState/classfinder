import { expect, test } from '@playwright/test';

test('building directions support floor changes and a same-node route', async ({
  page
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/#/buildings/oconnell');
  await expect(
    page.getByRole('heading', { name: "O'Connell Technology Center" })
  ).toBeVisible();
  await expect(page.locator('.route-line')).toBeVisible();
  await page.getByRole('tab', { name: 'Floor 4', exact: true }).click();
  await expect(
    page.getByRole('tab', { name: 'Floor 4', exact: true })
  ).toHaveAttribute('aria-selected', 'true');
  await expect(
    page.getByRole('img', { name: "O'Connell Technology Center, floor 4" })
  ).toBeVisible();
  await page.getByRole('tab', { name: 'Floor 1', exact: true }).click();
  await page.getByRole('button', { name: 'Change to' }).click();
  await page
    .getByRole('button', { name: 'Go to room 114', exact: true })
    .click();
  await expect(page.locator('.route-line')).toBeVisible();
  await page.getByRole('button', { name: 'Change from' }).click();
  await page
    .getByRole('button', { name: 'Start at room 114', exact: true })
    .click();
  await expect(page.locator('.route-line')).toHaveCount(0);
  await expect(page.getByRole('status')).toHaveText('You are already there.');
  expect(errors).toEqual([]);
});

test('unknown buildings show a recoverable message', async ({ page }) => {
  // Campus tiles are external decoration; checks must work without their service.
  await page.route('https://tile.openstreetmap.org/**', (route) =>
    route.abort()
  );
  await page.goto('/#/buildings/unknown-building');
  await expect(
    page.getByRole('heading', { name: 'Building unavailable' })
  ).toBeVisible();
  await page.getByRole('link', { name: 'Back to campus map' }).click();
  await expect(page.getByText(/Find your way to class/)).toBeVisible();
});

test('search a class, pick a start inside Holt on the map, step through', async ({
  page
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('https://tile.openstreetmap.org/**', (route) =>
    route.abort()
  );
  await page.goto('/');
  // The map picks the start: clicking Holt swaps the map frame to its floors.
  await page.locator('.leaflet-marker-icon[title="Holt Hall"]').click();
  await expect(page.getByText(/Click the room in Holt Hall/)).toBeVisible();
  await page.getByRole('tab', { name: 'Floor 2', exact: true }).click();
  await page
    .getByRole('button', { name: 'Start at room 201', exact: true })
    .click();
  await expect(page.getByText('Holt Hall 201')).toBeVisible();
  await expect(page.locator('.campus-map-canvas')).toBeVisible();

  await page.getByLabel('To', { exact: true }).fill('csci');
  await page
    .getByRole('list', { name: 'To matches' })
    .getByRole('button', { name: /Ayres Hall/ })
    .first()
    .click();
  await expect(page.getByText(/^Outdoor walk:/)).toBeVisible();
  await expect(
    page.getByRole('heading', { name: /^1\. Leave Holt/ })
  ).toBeVisible();

  const holt = page.locator(
    'section[aria-labelledby="departure-title"] svg.floor-plan'
  );
  await expect(holt.locator('image')).toHaveAttribute(
    'href',
    /floor-2-[NESW].*\.svg/
  );
  await page.getByRole('button', { name: 'Start ▶' }).click();
  await expect(page.getByText(/^Step 1 of \d+:/)).toBeVisible();
  await expect(holt.locator('.route-focus')).toBeVisible();
  await page.getByRole('button', { name: 'Face north' }).click();
  await expect(
    page.getByRole('button', { name: 'Face north' })
  ).toHaveAttribute('aria-pressed', 'true');

  // A spot on campus as the start.
  await page.getByRole('button', { name: 'Change from' }).click();
  await page
    .locator('.campus-map-canvas')
    .click({ position: { x: 300, y: 30 } });
  await expect(page.getByText(/^Spot (near|on)/)).toBeVisible();
  await expect(page.getByRole('heading', { name: /^1\. Leave/ })).toHaveCount(
    0
  );
  expect(errors).toEqual([]);
});
