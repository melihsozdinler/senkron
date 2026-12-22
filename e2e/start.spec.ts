import { expect, test } from '@playwright/test';

test('the start page offers recent documents and workspaces', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Workspaces' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Suggested' })).toBeHidden();

  await page.getByRole('button', { name: 'Open Folder', exact: true }).click();
  const tree = page.getByRole('navigation');
  await tree.getByRole('button', { name: 'Welcome.md', exact: true }).click();
  const editor = page.getByRole('textbox', { name: 'Markdown editor' });
  await expect(editor).toContainText('Welcome to Senkron');
  await tree.getByRole('button', { name: 'Preview.md', exact: true }).click();
  await expect(editor).toContainText('Live preview');
  await tree.getByRole('button', { name: 'Welcome.md', exact: true }).click();
  await expect(editor).toContainText('Welcome to Senkron');

  await page.getByRole('button', { name: 'Start page' }).click();
  const suggested = page.locator('section', { has: page.getByRole('heading', { name: 'Suggested' }) });
  // Welcome.md was the last one open, and Preview.md is what was opened after it before.
  await expect(suggested.locator('button.recent')).toHaveText([/Preview\.md/, /Welcome\.md/]);
  await expect(page.locator('section', { has: page.getByRole('heading', { name: 'Workspaces' }) }).getByTitle('/demo')).toBeVisible();

  await suggested.locator('button.recent', { hasText: 'Preview.md' }).click();
  await expect(editor).toContainText('Live preview');

  // The history survives a restart.
  await page.reload();
  await expect(editor).toContainText('Live preview');
  await page.getByRole('button', { name: 'Start page' }).click();
  await expect(suggested.locator('button.recent').first()).toBeVisible();
});

test('recent documents can be taken off the list one by one or all at once', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open Folder', exact: true }).click();
  const tree = page.getByRole('navigation');
  const editor = page.getByRole('textbox', { name: 'Markdown editor' });
  await tree.getByRole('button', { name: 'Welcome.md', exact: true }).click();
  await expect(editor).toContainText('Welcome to Senkron');
  await tree.getByRole('button', { name: 'Preview.md', exact: true }).click();
  await expect(editor).toContainText('Live preview');
  await page.getByRole('button', { name: 'Start page' }).click();

  const documents = page.locator('section', { has: page.getByRole('heading', { name: 'Suggested' }) });
  await expect(documents.locator('button.recent')).toHaveCount(2);
  await documents.getByRole('button', { name: 'Remove from the list: Preview.md' }).click();
  await expect(documents.locator('button.recent')).toHaveText([/Welcome\.md/]);

  await page.getByRole('button', { name: 'Clear recent documents' }).click();
  await expect(page.getByRole('heading', { name: 'Suggested' })).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Recent documents' })).toBeHidden();
  // The files themselves are untouched, and the list stays empty after a restart.
  expect(await page.evaluate(() => window.__senkronFake!.files.has('/demo/Preview.md'))).toBe(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Workspaces' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Suggested' })).toBeHidden();
});

test('a new workspace is a folder ready to write in', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'New workspace…' }).click();
  const name = page.getByRole('textbox', { name: 'Workspace name' });
  await expect(name).toBeFocused();
  await name.fill('My Book');
  await name.press('Enter');

  const editor = page.getByRole('textbox', { name: 'Markdown editor' });
  await expect(editor).toBeFocused();
  await expect(page.getByRole('heading', { name: 'My Book' })).toBeVisible();
  await page.keyboard.type('# Chapter one');
  await page.keyboard.press('ControlOrMeta+s');
  await expect(page.getByRole('navigation').getByRole('button', { name: 'Untitled.md', exact: true })).toBeVisible();
  expect(await page.evaluate(() => [...window.__senkronFake!.folders])).toEqual(['/demo/My Book']);

  // Two workspaces now: the sidebar can switch between them.
  await page.getByRole('button', { name: 'Open Folder', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'demo' })).toBeVisible();
  await page.getByRole('combobox', { name: 'Workspaces' }).selectOption({ label: 'My Book' });
  await expect(page.getByRole('heading', { name: 'My Book' })).toBeVisible();
});
