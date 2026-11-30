import { expect, test } from '@playwright/test';

test('the menu opens recent documents and copies the source', async ({ page, browserName }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open Folder', exact: true }).click();
  const tree = page.getByRole('navigation');
  const editor = page.getByRole('textbox', { name: 'Markdown editor' });
  await tree.getByRole('button', { name: 'Welcome.md', exact: true }).click();
  await expect(editor).toContainText('Welcome to Senkron');
  await tree.getByRole('button', { name: 'Preview.md', exact: true }).click();
  await expect(editor).toContainText('Live preview');

  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  const menu = page.getByRole('menu', { name: 'Menu' });
  await expect(menu.getByRole('group', { name: 'Recent documents' }).getByRole('menuitem')).toHaveText([
    /Welcome\.md/
  ]);
  await menu.getByRole('menuitem', { name: /Welcome\.md/ }).click();
  await expect(menu).toBeHidden();
  await expect(editor).toContainText('Welcome to Senkron');

  test.skip(browserName !== 'chromium', 'reading the clipboard needs Chromium permissions');
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await menu.getByRole('menuitem', { name: 'Copy Markdown source' }).click();
  await expect(page.getByRole('status')).toHaveText('Markdown copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('# Welcome to Senkron');
});

test('zooming enlarges the document and leaves the interface alone', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Blank document' }).click();
  const editor = page.getByRole('textbox', { name: 'Markdown editor' });
  await page.getByRole('button', { name: 'Source' }).click();
  await editor.click();
  await page.keyboard.type('abcdefghij');
  const viewport = page.viewportSize()!;
  const save = page.getByRole('button', { name: 'Save', exact: true });
  const line = editor.locator('.cm-line').first();
  const zoom = page.getByTestId('zoom').locator('option:checked');
  const toolbar = await save.boundingBox();
  const text = await line.boundingBox();

  for (const [label, factor] of [['110%', 1.1], ['125%', 1.25], ['150%', 1.5]] as const) {
    await page.keyboard.press('ControlOrMeta+Equal');
    await expect(zoom).toHaveText(label);
    const box = await line.boundingBox();
    expect(Math.abs(box!.height - text!.height * factor)).toBeLessThan(2);
    // The toolbar is as it was, and the document still fills exactly its part of the window.
    expect(await save.boundingBox()).toEqual(toolbar);
    const area = await page.locator('main').boundingBox();
    const inner = await page.locator('.document').boundingBox();
    expect(Math.abs(inner!.width - area!.width)).toBeLessThan(2);
    expect(Math.abs(inner!.height - area!.height)).toBeLessThan(2);
    expect(area!.x + area!.width).toBeLessThanOrEqual(viewport.width + 1);
  }

  // Clicking in the enlarged text still lands on the character under the pointer.
  const point = await line.evaluate((element) => {
    const range = document.createRange();
    range.setStart(element.firstChild!, 5);
    range.setEnd(element.firstChild!, 5);
    const rect = range.getBoundingClientRect();
    return { x: rect.x, y: rect.y + rect.height / 2 };
  });
  await page.mouse.click(point.x + 1, point.y);
  await page.keyboard.type('|');
  await expect(line).toHaveText('abcde|fghij');

  await page.keyboard.press('ControlOrMeta+Minus');
  await expect(zoom).toHaveText('125%');
  await page.keyboard.press('ControlOrMeta+0');
  await expect(zoom).toHaveText('100%');
});

test('each document keeps its own zoom across a restart', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open Folder', exact: true }).click();
  const tree = page.getByRole('navigation');
  const editor = page.getByRole('textbox', { name: 'Markdown editor' });
  const zoom = page.getByTestId('zoom');
  const checked = zoom.locator('option:checked');

  await tree.getByRole('button', { name: 'Welcome.md', exact: true }).click();
  await expect(editor).toContainText('Welcome to Senkron');
  await zoom.selectOption({ label: '150%' });
  await tree.getByRole('button', { name: 'Preview.md', exact: true }).click();
  await expect(editor).toContainText('Live preview');
  await expect(checked).toHaveText('100%');
  await zoom.selectOption({ label: '75%' });

  await tree.getByRole('button', { name: 'Welcome.md', exact: true }).click();
  await expect(checked).toHaveText('150%');
  await page.reload();
  await expect(editor).toContainText('Welcome to Senkron');
  await expect(checked).toHaveText('150%');
  await tree.getByRole('button', { name: 'Preview.md', exact: true }).click();
  await expect(checked).toHaveText('75%');
});

test('the interface has its own size', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Blank document' }).click();
  const save = page.getByRole('button', { name: 'Save', exact: true });
  const before = await save.boundingBox();
  const viewport = page.viewportSize()!;

  await page.getByRole('button', { name: 'View', exact: true }).click();
  await page.getByTestId('ui-scale').selectOption({ label: '125%' });
  const after = await save.boundingBox();
  expect(Math.abs(after!.height - before!.height * 1.25)).toBeLessThan(2);
  expect(after!.x + after!.width).toBeLessThanOrEqual(viewport.width);
  const bar = await page.locator('footer').boundingBox();
  expect(Math.abs(bar!.y + bar!.height - viewport.height)).toBeLessThan(2);
  expect(Math.abs(bar!.width - viewport.width)).toBeLessThan(2);
  await expect(page.getByTestId('zoom').locator('option:checked')).toHaveText('100%');

  await page.reload();
  expect(Math.abs((await save.boundingBox())!.height - before!.height * 1.25)).toBeLessThan(2);
});
