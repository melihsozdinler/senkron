import { expect, test, type Page } from '@playwright/test';

const editor = (page: Page) => page.getByRole('textbox', { name: 'Markdown editor' });
const state = (page: Page) => page.getByTestId('doc-state');

/** Reads a file from the in-memory platform the browser preview runs on. */
const savedFile = (page: Page, path: string) =>
  page.evaluate((p) => window.__senkronFake?.files.get(p) ?? null, path);

async function openDemoFile(page: Page, name: string) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open Folder' }).click();
  await page.getByRole('button', { name, exact: true }).click();
  await expect(page.getByTestId('doc-name')).toContainText(name);
}

test('opens a folder and shows a file in the editor', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Open a Markdown file or start a new one.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save' })).toBeDisabled();

  await page.getByRole('button', { name: 'Open Folder' }).click();
  await expect(page.getByRole('heading', { name: 'demo' })).toBeVisible();
  await expect(page.getByText('5 Markdown files')).toBeVisible();

  await page.getByRole('button', { name: 'Welcome.md', exact: true }).click();
  await expect(editor(page)).toContainText('Welcome to Senkron');
  await expect(state(page)).toHaveText('Saved');
  await expect(page).toHaveTitle('Welcome.md — Senkron');
});

test('typing marks the document unsaved and the shortcut saves it', async ({ page }) => {
  await openDemoFile(page, 'Ideas.md');

  await editor(page).click();
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.type('3. Ship it');
  await expect(state(page)).toHaveText('Unsaved changes');
  await expect(page).toHaveTitle('● Ideas.md — Senkron');

  await page.keyboard.press('ControlOrMeta+s');
  await expect(state(page)).toHaveText('Saved');
  expect(await savedFile(page, '/demo/notes/Ideas.md')).toBe(
    '# Ideas\n\n1. Export to PDF\n2. Image tools\n3. Ship it'
  );
});

test('undo returns the document to its saved state', async ({ page }) => {
  await openDemoFile(page, 'Ideas.md');
  await editor(page).click();
  await page.keyboard.type('x');
  await expect(state(page)).toHaveText('Unsaved changes');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(state(page)).toHaveText('Saved');
});

test('a CRLF file keeps its line endings after an edit', async ({ page }) => {
  await openDemoFile(page, 'Windows.md');
  await expect(page.getByTestId('doc-format')).toHaveText('UTF-8 · CRLF');

  await editor(page).click();
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.type('More.');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(state(page)).toHaveText('Saved');

  expect(await savedFile(page, '/demo/notes/Windows.md')).toBe(
    '# CRLF file\r\n\r\nThis file uses Windows line endings.\r\nMore.'
  );
});

test('switching files with unsaved changes asks first', async ({ page }) => {
  await openDemoFile(page, 'Ideas.md');
  await editor(page).click();
  await page.keyboard.type('draft ');

  page.once('dialog', (dialog) => dialog.dismiss());
  await page.getByRole('button', { name: 'Welcome.md', exact: true }).click();
  await expect(page.getByTestId('doc-name')).toContainText('Ideas.md');
  await expect(editor(page)).toContainText('draft');

  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Welcome.md', exact: true }).click();
  await expect(page.getByTestId('doc-name')).toContainText('Welcome.md');
  await expect(editor(page)).toContainText('Welcome to Senkron');
  expect(await savedFile(page, '/demo/notes/Ideas.md')).not.toContain('draft');
});

test('a new document is saved into the open folder and appears in the sidebar', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open Folder' }).click();
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await expect(page.getByTestId('doc-name')).toContainText('Untitled.md');

  await editor(page).click();
  await page.keyboard.type('# Fresh');
  await page.getByRole('button', { name: 'Save' }).click();

  await expect(state(page)).toHaveText('Saved');
  await expect(page.getByRole('button', { name: 'Untitled.md', exact: true })).toBeVisible();
  expect(await savedFile(page, '/demo/Untitled.md')).toBe('# Fresh');
});
