import { expect, test } from '@playwright/test';

test('books Mini Play and reaches the confirmation page', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 25.285447, longitude: 51.53104 });

  await page.goto('/book');
  await page.getByRole('button', { name: /, Available$/ }).first().click();
  await page.getByRole('button', { name: 'See available packages' }).click();
  await page.getByRole('link', { name: /Mini Play/ }).click();

  await expect(page.getByRole('heading', { name: 'Choose your items' })).toBeVisible();
  await page.getByRole('button', { name: 'Continue to add-ons' }).click();
  await expect(page.getByRole('heading', { name: 'Add-ons', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Continue to details' }).click();
  await expect(page.getByRole('heading', { name: 'Party details' })).toBeVisible();

  await page.getByRole('textbox', { name: 'Full name' }).fill('Lina Haddad');
  await page.getByRole('textbox', { name: 'Phone number' }).fill('55551234');
  await page.getByRole('button', { name: 'Search or choose an area' }).click();
  await page.getByRole('searchbox', { name: 'Search delivery area' }).fill('Al Sadd');
  await page.getByRole('button', { name: 'Al Sadd', exact: true }).click();
  await page.getByRole('textbox', { name: 'Building No.' }).fill('8');
  await page.getByRole('textbox', { name: 'Zone' }).fill('54');
  await page.getByRole('textbox', { name: 'Street' }).fill('87');
  await page.getByRole('button', { name: 'Drop a delivery pin' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Delivery pin saved.' })).toBeVisible();

  await page.getByRole('button', { name: 'Review booking' }).click();
  await expect(page.getByRole('heading', { name: 'Review booking' })).toBeVisible();
  await page.getByRole('checkbox', { name: /customer policy/ }).check();
  await page.getByRole('button', { name: 'Pay now' }).click();
  await expect(page.getByRole('heading', { name: 'Pay Mini Splash' })).toBeVisible();
  await page.getByRole('button', { name: /^Pay / }).click();

  await expect(page).toHaveURL(/\/book\/mini\/done\/MS-/);
  await expect(page.getByRole('heading', { name: 'Booking confirmed' })).toBeVisible();
  await expect(page.getByText('Booking reference')).toBeVisible();
  await expect(page.getByText('Card online')).toBeVisible();
});
