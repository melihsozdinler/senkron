import { expect, test, type Page } from '@playwright/test';

const editor = (page: Page) => page.getByRole('textbox', { name: 'Markdown editor' });
const tree = (page: Page) => page.getByRole('tree');
const file = (page: Page, name: string) => tree(page).getByRole('button', { name, exact: true });
const files = (page: Page) => page.evaluate(() => [...window.__senkronFake!.files.keys()].sort());

async function openFolder(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open Folder' }).click();
  await expect(file(page, 'Welcome.md')).toBeVisible();
}

/** Opens the menu of a file or folder with its button, which shows on hover. */
async function act(page: Page, entry: string, action: string) {
  await tree(page).getByText(entry, { exact: true }).hover();
  await page.getByRole('button', { name: `Actions for ${entry}` }).click();
  await page.getByRole('menuitem', { name: action }).click();
}

async function name(page: Page, title: string, value: string, button: string) {
  const dialog = page.getByRole('dialog', { name: title });
  await dialog.getByRole('textbox').fill(value);
  await dialog.getByRole('button', { name: button }).click();
  await expect(dialog).toBeHidden();
}

test('a document is created in the folder, written and saved', async ({ page }) => {
  await openFolder(page);
  await page.getByRole('button', { name: 'New file' }).click();
  await name(page, 'New file', 'Plan', 'Create');
  await expect(file(page, 'Plan.md')).toHaveClass(/active/);

  await editor(page).click();
  await page.keyboard.type('# Plan');
  await page.keyboard.press('ControlOrMeta+s');
  await expect
    .poll(() => page.evaluate(() => window.__senkronFake!.files.get('/demo/Plan.md')))
    .toBe('# Plan');
});

test('a folder is created and a document is put inside it', async ({ page }) => {
  await openFolder(page);
  await page.getByRole('button', { name: 'New folder' }).click();
  await name(page, 'New folder', 'drafts', 'Create');
  await expect(tree(page).getByText('drafts', { exact: true })).toBeVisible();

  await act(page, 'drafts', 'New file');
  await name(page, 'New file', 'one', 'Create');
  await expect(file(page, 'one.md')).toHaveClass(/active/);
  expect(await files(page)).toContain('/demo/drafts/one.md');
});

test('the open document keeps its text when it is renamed', async ({ page }) => {
  await openFolder(page);
  await file(page, 'Ideas.md').click();
  await editor(page).click();
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.type('\n3. Rename files');

  await act(page, 'Ideas.md', 'Rename');
  const dialog = page.getByRole('dialog', { name: 'Rename' });
  await expect(dialog.getByRole('textbox')).toHaveValue('Ideas.md');
  // The name is selected and the extension is not, so typing replaces only the name.
  await page.keyboard.type('Thoughts');
  await page.keyboard.press('Enter');
  await expect(dialog).toBeHidden();

  await expect(file(page, 'Thoughts.md')).toHaveClass(/active/);
  await expect(file(page, 'Ideas.md')).toHaveCount(0);
  await expect(editor(page)).toContainText('3. Rename files');
  await page.keyboard.press('ControlOrMeta+s');
  await expect
    .poll(() => page.evaluate(() => window.__senkronFake!.files.get('/demo/notes/Thoughts.md')))
    .toContain('3. Rename files');
  expect(await files(page)).not.toContain('/demo/notes/Ideas.md');
});

test('a folder is renamed with everything in it', async ({ page }) => {
  await openFolder(page);
  // The row of the folder takes the focus, as it does when tabbing through the tree.
  await tree(page).locator('summary', { hasText: 'notes' }).focus();
  await page.keyboard.press('F2');
  await name(page, 'Rename', 'archive', 'Rename');
  await expect(tree(page).getByText('archive', { exact: true })).toBeVisible();
  expect(await files(page)).toEqual(
    expect.arrayContaining(['/demo/archive/Ideas.md', '/demo/archive/Windows.md'])
  );
});

test('a name that is taken is refused', async ({ page }) => {
  await openFolder(page);
  await act(page, 'Rich.md', 'Rename');
  await name(page, 'Rename', 'Welcome', 'Rename');
  await expect(page.getByRole('alert')).toContainText('/demo/Welcome.md already exists');
  await expect(file(page, 'Rich.md')).toBeVisible();
});

test('a document goes to the trash from a right click, after asking', async ({ page }) => {
  await openFolder(page);
  await file(page, 'Rich.md').click();
  await expect(editor(page)).toBeVisible();

  const questions: string[] = [];
  let answer = false;
  page.on('dialog', (dialog) => {
    questions.push(dialog.message());
    void (answer ? dialog.accept() : dialog.dismiss());
  });

  await file(page, 'Rich.md').click({ button: 'right' });
  const menu = page.getByRole('menu', { name: 'Actions for Rich.md' });
  await expect(menu.getByRole('menuitem', { name: 'Rename' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();

  await file(page, 'Rich.md').click({ button: 'right' });
  await menu.getByRole('menuitem', { name: 'Move to trash' }).click();
  await expect.poll(() => questions).toEqual(['Move “Rich.md” to the trash?']);
  await expect(file(page, 'Rich.md')).toBeVisible();

  answer = true;
  await file(page, 'Rich.md').click({ button: 'right' });
  await menu.getByRole('menuitem', { name: 'Move to trash' }).click();
  await expect(file(page, 'Rich.md')).toHaveCount(0);
  await expect(editor(page)).toHaveCount(0);
  expect(await page.evaluate(() => window.__senkronFake!.trashed)).toEqual(['/demo/Rich.md']);
});

test('folders close and open, and files line up under them', async ({ page }) => {
  await openFolder(page);
  const notes = tree(page).getByRole('treeitem').filter({ hasText: 'notes' }).first();
  const row = tree(page).getByText('notes', { exact: true });
  await expect(notes).toHaveAttribute('aria-expanded', 'true');
  await expect(file(page, 'Ideas.md')).toBeVisible();

  // A file inside the folder is drawn further in than a file beside it.
  const inside = await file(page, 'Ideas.md').locator('.name').boundingBox();
  const beside = await file(page, 'Welcome.md').locator('.name').boundingBox();
  const folder = await row.boundingBox();
  expect(inside!.x).toBeGreaterThan(beside!.x + 8);
  expect(beside!.x).toBeCloseTo(folder!.x, 0);

  await row.click();
  await expect(notes).toHaveAttribute('aria-expanded', 'false');
  await expect(file(page, 'Ideas.md')).toBeHidden();
  await expect(file(page, 'Welcome.md')).toBeVisible();

  // Listing the folder again leaves it closed.
  await act(page, 'Welcome.md', 'Rename');
  await page.getByRole('dialog').getByRole('textbox').fill('Hello');
  await page.keyboard.press('Enter');
  await expect(file(page, 'Hello.md')).toBeVisible();
  await expect(notes).toHaveAttribute('aria-expanded', 'false');

  await row.click();
  await expect(file(page, 'Ideas.md')).toBeVisible();
});
