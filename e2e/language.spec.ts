import { expect, test } from '@playwright/test';

test('switching the language translates the interface and survives a reload', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Save' })).toBeVisible();

  await page.getByRole('combobox', { name: 'Language' }).selectOption('tr');
  await expect(page.getByRole('button', { name: 'Kaydet' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Boş belge' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'tr');

  await page.reload();
  await expect(page.getByRole('button', { name: 'Kaydet' })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Dil' })).toHaveValue('tr');

  await page.getByRole('button', { name: 'Boş belge' }).click();
  await page.getByRole('textbox', { name: 'Markdown editor' }).click();
  await page.keyboard.type('iki kelime');
  await expect(page.getByTestId('doc-stats')).toHaveText('2 kelime · 10 karakter');
  await expect(page.getByTestId('doc-state')).toHaveText('Kaydedilmemiş değişiklikler');

  await page.getByRole('button', { name: 'Dışa aktar' }).click();
  await expect(page.getByRole('menuitem')).toHaveText([
    /HTML dosyası/,
    /PDF veya yazdır/,
    /Düz metin/,
    /Zengin metin olarak kopyala/
  ]);
});

test.describe('on a Turkish system', () => {
  test.use({ locale: 'tr-TR' });

  test('the interface starts in Turkish', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Kaydet' })).toBeVisible();
    await expect(page.getByText('Belge yok')).toBeVisible();
    await page.getByRole('button', { name: 'Klasör Aç', exact: true }).click();
    await expect(page.getByText('5 Markdown dosyası')).toBeVisible();
    await page.screenshot({ path: '/private/tmp/claude-501/-Users-durusozdinler-self-projects-github-senkron/dd1dbdc0-5246-40ef-b7bd-2d97d6694401/scratchpad/tr.png' });

    await page.getByRole('combobox', { name: 'Dil' }).selectOption('en');
    await expect(page.getByRole('button', { name: 'Save' })).toBeVisible();
  });
});
