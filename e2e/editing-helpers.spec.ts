import { expect, test, type Page } from '@playwright/test';

const editor = (page: Page) => page.getByRole('textbox', { name: 'Markdown editor' });

async function sourceDocument(page: Page, text = '') {
  await page.goto('/');
  await page.getByRole('button', { name: 'Blank document' }).click();
  await page.getByRole('button', { name: 'Source' }).click();
  await editor(page).click();
  if (text) await page.keyboard.insertText(text);
}

const lines = (page: Page) => page.locator('.cm-line').allInnerTexts();

test('find highlights matches and steps through them', async ({ page }) => {
  await sourceDocument(page, 'apple banana apple\ncherry apple');
  await page.keyboard.press('ControlOrMeta+f');
  const find = page.getByRole('textbox', { name: 'Find' });
  await expect(find).toBeFocused();
  await find.pressSequentially('apple');
  await expect(page.locator('.cm-searchMatch')).toHaveCount(3);
  await find.press('Enter');
  await find.press('Enter');
  await expect(page.locator('.cm-searchMatch-selected')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(find).toBeHidden();
});

test('replace all changes every match and marks the document unsaved', async ({ page }) => {
  await sourceDocument(page, 'apple banana apple\ncherry apple');
  await page.keyboard.press('ControlOrMeta+f');
  await page.getByRole('textbox', { name: 'Find' }).pressSequentially('apple');
  await page.getByRole('textbox', { name: 'Replace' }).pressSequentially('kiwi');
  await page.getByRole('button', { name: 'replace all' }).click();
  expect(await lines(page)).toEqual(['kiwi banana kiwi', 'cherry kiwi']);
  await expect(page.getByTestId('doc-state')).toHaveText('Unsaved changes');
});

test('find reveals a match hidden by the live preview', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Blank document' }).click();
  await editor(page).click();
  await page.keyboard.insertText('intro\n\nsee [the docs](https://example.com/guide) here\n\nend');
  await expect(page.locator('.cm-line', { hasText: 'see the docs here' })).toBeVisible();
  await page.keyboard.press('ControlOrMeta+f');
  await page.getByRole('textbox', { name: 'Find' }).pressSequentially('example.com');
  await page.getByRole('textbox', { name: 'Find' }).press('Enter');
  await expect(page.locator('.cm-line', { hasText: 'example.com/guide' })).toBeVisible();
});

test('the find panel is translated', async ({ page }) => {
  await sourceDocument(page, 'text');
  await page.getByRole('combobox', { name: 'Language' }).selectOption('tr');
  await editor(page).click();
  await page.keyboard.press('ControlOrMeta+f');
  await expect(page.getByRole('textbox', { name: 'Bul' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'tümünü değiştir' })).toBeVisible();
});

test('pasting an address over selected text makes a link', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'Clipboard permissions can only be granted in Chromium');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await sourceDocument(page, 'read the docs');
  await page.evaluate(() => navigator.clipboard.writeText('https://example.com'));
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('ControlOrMeta+v');
  expect(await lines(page)).toEqual(['[read the docs](https://example.com)']);

  // With nothing selected the address is pasted as it is.
  await page.keyboard.press('Enter');
  await page.keyboard.press('ControlOrMeta+v');
  expect(await lines(page)).toEqual(['[read the docs](https://example.com)', 'https://example.com']);
});

test('lists continue on Enter and nest with Tab', async ({ page }) => {
  await sourceDocument(page);
  await page.keyboard.type('- one');
  await page.keyboard.press('Enter');
  await page.keyboard.type('two');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await page.keyboard.type('three');
  expect(await lines(page)).toEqual(['- one', '  - two', '  - three']);

  await page.keyboard.press('Shift+Tab');
  expect(await lines(page)).toEqual(['- one', '  - two', '- three']);
  await expect(editor(page)).toBeFocused();
});

test('brackets and quotes are closed automatically', async ({ page }) => {
  await sourceDocument(page);
  await page.keyboard.type('a (b');
  expect(await lines(page)).toEqual(['a (b)']);
  await page.keyboard.press('End');
  await page.keyboard.type(" don't [x");
  expect(await lines(page)).toEqual(["a (b) don't [x]"]);
});
