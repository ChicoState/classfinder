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

test('generated directions show both building maps before clicking the building', async ({
  page
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await choose(page, 'From', 'oconnell 208', /Technology Center 208,/);
  await choose(page, 'To', 'langdon 206', /Engineering Center 206,/);
  await expect(page.getByRole('status')).toContainText('Outdoor walk:');
  await expect(
    page.locator('.leaflet-overlay-pane path').first()
  ).toBeVisible();
  await expect(
    page.getByRole('img', {
      name: "O'Connell Technology Center, floor 2",
      exact: true
    })
  ).toBeVisible();
  await expect(
    page.getByRole('img', {
      name: 'Langdon Engineering Center, floor 1',
      exact: true
    })
  ).toBeVisible();
  await page
    .getByRole('button', { name: /Continue indoors at Langdon/ })
    .click();
  await expect(
    page.getByRole('heading', { name: /3\. Langdon/ })
  ).toBeFocused();
  await expect(
    page.getByRole('img', {
      name: 'Langdon Engineering Center, floor 1',
      exact: true
    })
  ).toBeVisible();
  await page.getByRole('tab', { name: 'Floor 2', exact: true }).last().click();
  await expect(
    page.getByRole('img', {
      name: 'Langdon Engineering Center, floor 2',
      exact: true
    })
  ).toBeVisible();
  await page.screenshot({
    path: test.info().outputPath('both-plain-maps.png'),
    fullPage: true
  });
  await page.getByRole('button', { name: 'Change to' }).click();
  await expect(page.getByLabel('To', { exact: true })).toHaveValue('');
  await expect(
    page.getByRole('heading', { name: 'Your directions', exact: true })
  ).toHaveCount(0);
  await page.screenshot({
    path: test.info().outputPath('desktop-indoor.png'),
    fullPage: true
  });
  expect(errors).toEqual([]);
});

test('mobile same-building route opens on the starting floor without an outdoor handoff', async ({
  page
}) => {
  await page.setViewportSize({ width: 320, height: 812 });
  await page.goto('/');
  await choose(page, 'From', 'oconnell 208', /Technology Center 208,/);
  await choose(page, 'To', 'oconnell 114', /Technology Center 114,/);
  await expect(page.getByRole('status')).toContainText('same building');
  await expect(
    page.getByRole('img', {
      name: "O'Connell Technology Center, floor 2",
      exact: true
    })
  ).toBeVisible();
  await page.screenshot({
    path: test.info().outputPath('mobile-indoor.png'),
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
