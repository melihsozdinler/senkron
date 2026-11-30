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
    /Word belgesi/,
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

    await page.getByRole('combobox', { name: 'Dil' }).selectOption('en');
    await expect(page.getByRole('button', { name: 'Save' })).toBeVisible();
  });
});

test('a right-to-left language mirrors the interface but not the document', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Language' }).selectOption('ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');

  // The toolbar now starts at the right edge.
  const viewport = page.viewportSize()!;
  const first = await page.locator('header button').first().boundingBox();
  expect(first!.x).toBeGreaterThan(viewport.width / 2);

  await page.locator('main button').first().click();
  const editor = page.getByRole('textbox', { name: 'Markdown editor' });
  await editor.click();
  await page.keyboard.type('Hello');
  await page.keyboard.press('Enter');
  await page.keyboard.type('مرحبا');
  const lines = editor.locator('.cm-line');
  const latin = await lines.nth(0).evaluate((line) => {
    const range = document.createRange();
    range.selectNodeContents(line);
    return range.getBoundingClientRect().x - line.getBoundingClientRect().x;
  });
  const arabic = await lines.nth(1).evaluate((line) => {
    const range = document.createRange();
    range.selectNodeContents(line);
    return line.getBoundingClientRect().right - range.getBoundingClientRect().right;
  });
  // Latin text hugs the left of its line, Arabic text the right.
  expect(latin).toBeLessThan(40);
  expect(arabic).toBeLessThan(40);

  await page.getByTestId('language').selectOption('en');
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
});

test('every language can be chosen', async ({ page }) => {
  await page.goto('/');
  const picker = page.getByTestId('language');
  await expect(picker.locator('option')).toHaveCount(40);
  const codes = await picker.locator('option').evaluateAll((options) =>
    options.map((option) => (option as HTMLOptionElement).value)
  );
  expect(codes).toHaveLength(40);
  for (const code of codes) {
    await picker.selectOption(code);
    await expect(page.locator('html')).toHaveAttribute('lang', code);
    await expect(page.locator('header')).not.toContainText('{');
  }
});
