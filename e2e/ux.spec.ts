import { expect, test, type Page } from '@playwright/test';

const editor = (page: Page) => page.getByRole('textbox', { name: 'Markdown editor' });

async function newDocument(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Blank document' }).click();
  await editor(page).click();
}

test('the welcome screen offers the main actions', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Senkron' })).toBeVisible();
  await page.getByRole('button', { name: 'Open a folder' }).click();
  await expect(page.getByRole('heading', { name: 'demo' })).toBeVisible();
  await page.getByRole('button', { name: 'Open a file' }).click();
  await expect(page.getByTestId('doc-name')).toContainText('Welcome.md');
});

test('headings are bold and larger than body text', async ({ page }) => {
  await newDocument(page);
  await page.keyboard.insertText('# Title\n\n## Section\n\nbody');
  const size = (text: string) =>
    page
      .locator('.cm-line', { hasText: text })
      .locator('span', { hasText: text })
      .last()
      .evaluate((el) => {
        const style = getComputedStyle(el);
        return { weight: style.fontWeight, px: parseFloat(style.fontSize) };
      });
  const title = await size('Title');
  const section = await size('Section');
  expect(title.weight).toBe('700');
  expect(section.weight).toBe('700');
  expect(title.px).toBeGreaterThan(section.px);
  expect(section.px).toBeGreaterThan(18);
});

test('formatting shortcuts wrap the selection', async ({ page }) => {
  await newDocument(page);
  await page.keyboard.type('hello');
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('ControlOrMeta+b');
  await page.getByRole('button', { name: 'Source' }).click();
  await expect(editor(page)).toHaveText('**hello**');

  await page.keyboard.press('ControlOrMeta+b');
  await expect(editor(page)).toHaveText('hello');
  await page.keyboard.press('ControlOrMeta+i');
  await expect(editor(page)).toHaveText('_hello_');
  await page.keyboard.press('ControlOrMeta+i');
  await page.keyboard.press('ControlOrMeta+k');
  await expect(editor(page)).toHaveText('[hello](url)');
});

test('the status bar counts words as you type', async ({ page }) => {
  await newDocument(page);
  await expect(page.getByTestId('doc-stats')).toHaveText('0 words · 0 characters');
  await page.keyboard.type('three short words');
  await expect(page.getByTestId('doc-stats')).toHaveText('3 words · 17 characters');
});

test('the sidebar can be hidden and filtered', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open Folder' }).click();
  const files = page.getByRole('navigation', { name: 'Files' });

  await page.getByRole('searchbox', { name: 'Filter files' }).fill('ideas');
  // The documents themselves, not the buttons that act on them.
  const documents = files.locator('button.file');
  await expect(documents).toHaveText(['Ideas.md']);
  await page.getByRole('searchbox', { name: 'Filter files' }).fill('');
  await expect(documents).toHaveCount(5);

  await page.getByRole('button', { name: 'Toggle sidebar' }).click();
  await expect(files).toBeHidden();
  await page.keyboard.press('ControlOrMeta+\\');
  await expect(files).toBeVisible();
});

test('the folder, mode and sidebar survive a reload', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open Folder' }).click();
  await expect(page.getByRole('heading', { name: 'demo' })).toBeVisible();
  await page.getByRole('button', { name: 'Source' }).click();

  await page.reload();
  await expect(page.getByRole('heading', { name: 'demo' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Source' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await expect(page.getByTitle('/demo', { exact: true }).last()).toBeVisible();
});

test('the sidebar is widened by dragging its edge, and stays so after a reload', async ({
  page
}) => {
  await page.goto('/');
  const sidebar = page.getByRole('navigation');
  const edge = page.getByRole('separator', { name: 'Resize sidebar' });
  const before = (await sidebar.boundingBox())!.width;
  const at = (await edge.boundingBox())!;
  await page.mouse.move(at.x + 3, 300);
  await page.mouse.down();
  await page.mouse.move(at.x + 123, 300, { steps: 4 });
  await page.mouse.up();
  await expect.poll(async () => (await sidebar.boundingBox())!.width).toBeGreaterThan(before + 100);
  const wide = (await sidebar.boundingBox())!.width;

  await page.reload();
  await expect.poll(async () => (await sidebar.boundingBox())!.width).toBeCloseTo(wide, 0);
  await edge.dblclick();
  await expect.poll(async () => (await sidebar.boundingBox())!.width).toBeCloseTo(before, 0);
});

test('toolbar buttons explain themselves with a tooltip and their shortcut', async ({
  page,
  browserName
}) => {
  await page.goto('/');
  const tip = page.getByRole('tooltip');
  await page.getByRole('button', { name: 'Toggle sidebar' }).hover();
  await expect(tip).toHaveText(/Toggle sidebar\s*(⌘|Ctrl\+)\\/);
  await page.mouse.move(600, 400);
  await expect(tip).toBeHidden();

  test.skip(browserName === 'webkit', 'WebKit does not move to buttons with Tab by default');
  await page.getByRole('button', { name: 'Menu', exact: true }).focus();
  await page.keyboard.press('Tab');
  await expect(tip).toHaveText(/Toggle sidebar/);
  await page.keyboard.press('Escape');
  await expect(tip).toBeHidden();
});
