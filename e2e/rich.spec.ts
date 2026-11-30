import { expect, test, type Page } from '@playwright/test';

const editor = (page: Page) => page.getByRole('textbox', { name: 'Markdown editor' });
const line = (page: Page, text: string) => page.locator('.cm-line', { hasText: text });

/** Opens the demo file with math, a table and a diagram; cursor on the last line. */
async function openRich(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open Folder' }).click();
  await page.getByRole('button', { name: 'Rich.md', exact: true }).click();
  await expect(editor(page)).toContainText('The end.');
  // The diagram loads asynchronously and shifts the layout; wait for it before clicking.
  await expect(page.locator('.cm-md-mermaid svg')).toBeVisible({ timeout: 20_000 });
  await line(page, 'The end.').click();
}

test('renders inline and display math', async ({ page }) => {
  await openRich(page);
  await expect(page.locator('.cm-md-math .katex')).toHaveCount(2);
  await expect(page.locator('.cm-md-math-display .katex-display')).toBeVisible();
  await expect(line(page, 'Euler wrote')).not.toContainText('$');

  await line(page, 'Euler wrote').getByText('Euler').click();
  await page.keyboard.press('End');
  await page.keyboard.press('ArrowLeft');
  for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowLeft');
  await expect(line(page, 'Euler wrote')).toContainText('$e^{i\\pi} + 1 = 0$');
  // The rendered result stays visible next to the source being edited.
  await expect(line(page, 'Euler wrote').locator('.katex')).toBeVisible();
});

test('renders a table and shows its source when clicked', async ({ page }) => {
  await openRich(page);
  const table = page.getByRole('table');
  await expect(table).toBeVisible();
  await expect(table.getByRole('columnheader')).toHaveText(['Name', 'Qty']);
  await expect(table.getByRole('row')).toHaveCount(3);
  await expect(table.locator('td strong')).toHaveText('Pen');
  await expect(table.getByRole('cell', { name: '10' })).toHaveCSS('text-align', 'right');
  await expect(editor(page)).not.toContainText('|:-----|');

  await table.getByRole('cell', { name: 'Ink' }).click();
  await expect(page.getByRole('table')).toHaveCount(0);
  await expect(editor(page)).toContainText('|:-----|----:|');

  await line(page, 'The end.').click();
  await expect(page.getByRole('table')).toBeVisible();
});

test('renders a mermaid diagram and shows its source when clicked', async ({ page }) => {
  await openRich(page);
  const diagram = page.getByRole('img', { name: 'Diagram' });
  await expect(diagram.locator('svg')).toBeVisible({ timeout: 20_000 });
  await expect(diagram).toContainText('Review');
  await expect(editor(page)).not.toContainText('graph TD');

  await diagram.click();
  await expect(editor(page)).toContainText('graph TD');
  await expect(page.getByRole('img', { name: 'Diagram' })).toHaveCount(0);
});

test('reports a diagram that cannot be drawn', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await editor(page).click();
  await page.keyboard.insertText('```mermaid\nthis is not a diagram\n```\n\nafter');
  await expect(page.getByText(/Diagram error/)).toBeVisible({ timeout: 20_000 });
});

test('editing does not change untouched math, table or diagram source', async ({ page }) => {
  await openRich(page);
  const before = await page.evaluate(() => window.__senkronFake?.files.get('/demo/Rich.md'));
  await page.keyboard.press('End');
  await page.keyboard.type(' Really.');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByTestId('doc-state')).toHaveText('Saved');
  const after = await page.evaluate(() => window.__senkronFake?.files.get('/demo/Rich.md'));
  expect(after).toBe(before?.replace('The end.', 'The end. Really.'));
});
