import { expect, test } from '@playwright/test';

const tour = { name: 'A short tour of Senkron' };

test('a first launch walks through the tour once', async ({ page }) => {
  await page.goto('/?tour');
  const dialog = page.getByRole('dialog', tour);
  await expect(dialog.getByRole('heading')).toHaveText('Welcome to Senkron');
  await expect(dialog.getByRole('button', { name: 'Next' })).toBeFocused();

  await page.keyboard.press('Enter');
  await expect(dialog).toContainText('Step 2 of 6');
  await expect(dialog).toContainText(/(⌘E|Ctrl\+E) switches between the live preview/);
  await page.keyboard.press('ArrowRight');
  await expect(dialog.getByRole('heading')).toHaveText('Work in a folder');
  await dialog.getByRole('button', { name: 'Back' }).click();
  await expect(dialog).toContainText('Step 2 of 6');

  for (let step = 2; step < 6; step++) await dialog.getByRole('button', { name: 'Next' }).click();
  await expect(dialog.getByRole('heading')).toHaveText('Yours, and private');
  await dialog.getByRole('button', { name: 'Start writing' }).click();
  await expect(dialog).toBeHidden();

  await page.reload();
  await expect(page.getByRole('button', { name: 'Open Folder', exact: true })).toBeVisible();
  await expect(dialog).toBeHidden();
});

test('the tour can be skipped, and opened again from the menu in Turkish', async ({ page }) => {
  await page.goto('/?tour');
  const dialog = page.getByRole('dialog', tour);
  await dialog.getByRole('button', { name: 'Skip' }).click();
  await expect(dialog).toBeHidden();

  await page.getByRole('combobox', { name: 'Language' }).selectOption('tr');
  await page.getByRole('button', { name: 'Menü', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Tura çık' }).click();
  const turkish = page.getByRole('dialog', { name: 'Kısa bir Senkron turu' });
  await expect(turkish.getByRole('heading')).toHaveText("Senkron'a hoş geldiniz");
  await expect(turkish).toContainText('Adım 1 / 6');
  await page.keyboard.press('Escape');
  await expect(turkish).toBeHidden();
});
