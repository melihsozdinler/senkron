import { expect, test, type Page } from '@playwright/test';

const editor = (page: Page) => page.getByRole('textbox', { name: 'Markdown editor' });
const line = (page: Page, text: string) => page.locator('.cm-line', { hasText: text });

/** Opens the demo preview file and parks the cursor on the quote line. */
async function openPreview(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open Folder' }).click();
  await page.getByRole('button', { name: 'Preview.md' }).click();
  await expect(editor(page)).toContainText('Live preview');
  await line(page, 'A quote').click();
}

test('renders Markdown in place and hides the markup', async ({ page }) => {
  await openPreview(page);

  await expect(page.locator('.cm-line').first()).toHaveText('Live preview');
  await expect(line(page, 'Some italic')).toHaveText('Some italic, bold and code with a link.');
  await expect(page.locator('.cm-md-link')).toHaveText('link');
  await expect(page.locator('.cm-md-code')).toHaveText('code');
  await expect(page.locator('.cm-md-bullet')).toHaveCount(1);
  await expect(page.getByRole('separator')).toBeVisible();
});

test('shows the source of the element under the cursor', async ({ page }) => {
  await openPreview(page);

  await page.locator('.cm-line').first().click();
  await expect(page.locator('.cm-line').first()).toHaveText('# Live preview');
  // The quote line is no longer being edited, so its marker is hidden again.
  await expect(line(page, 'A quote')).toHaveText('A quote');

  await line(page, 'Some italic').getByText('bold').click();
  await expect(line(page, 'Some')).toContainText('**bold**');
  await expect(line(page, 'Some')).toContainText('Some italic,');
  await expect(page.locator('.cm-line').first()).toHaveText('Live preview');
});

test('clicking a task checkbox edits the document', async ({ page }) => {
  await openPreview(page);
  const boxes = page.getByRole('checkbox', { name: 'Task done' });
  await expect(boxes).toHaveCount(2);
  await expect(boxes.nth(0)).not.toBeChecked();
  await expect(boxes.nth(1)).toBeChecked();

  await boxes.nth(0).click();
  await expect(boxes.nth(0)).toBeChecked();
  await expect(page.getByTestId('doc-state')).toHaveText('Unsaved changes');

  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByTestId('doc-state')).toHaveText('Saved');
  const saved = await page.evaluate(() => window.__senkronFake?.files.get('/demo/Preview.md'));
  expect(saved).toContain('- [x] First task\n- [x] Finished task\n');

  await boxes.nth(1).click();
  await expect(boxes.nth(1)).not.toBeChecked();
});

test('shows images inline', async ({ page }) => {
  await openPreview(page);
  const image = page.getByRole('img', { name: 'Blue box' });
  await expect(image).toBeVisible();
  expect(await image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await expect(editor(page)).not.toContainText('data:image');
});

test('shows a placeholder for an image that cannot be loaded', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await editor(page).click();
  await page.keyboard.type('![Missing](nowhere.png)');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await page.keyboard.type('next');
  await expect(page.getByText('Image not found: Missing')).toBeVisible();
});

test('source mode shows the raw Markdown and the toggle switches back', async ({ page }) => {
  await openPreview(page);
  const toggle = page.getByRole('button', { name: 'Source' });

  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.cm-line').first()).toHaveText('# Live preview');
  await expect(line(page, 'First task')).toHaveText('- [ ] First task');
  await expect(page.getByRole('checkbox')).toHaveCount(0);
  await expect(editor(page)).toContainText('data:image');

  await page.keyboard.press('ControlOrMeta+e');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('checkbox')).toHaveCount(2);
});

test('typing Markdown renders it once the cursor leaves', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await editor(page).click();
  await page.keyboard.type('## Heading');
  await expect(page.locator('.cm-line').first()).toHaveText('## Heading');
  await page.keyboard.press('Enter');
  await page.keyboard.type('plain *soft* text');
  await page.keyboard.press('Enter');
  await expect(page.locator('.cm-line').first()).toHaveText('Heading');
  await expect(page.locator('.cm-line').nth(1)).toHaveText('plain soft text');

  const text = await page.evaluate(() => document.querySelector('.cm-content')?.textContent);
  expect(text).not.toContain('##');
});
