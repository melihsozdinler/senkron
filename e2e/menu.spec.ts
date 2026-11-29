import { expect, test } from '@playwright/test';

test('the menu opens recent documents and copies the source', async ({ page, browserName }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open Folder', exact: true }).click();
  const tree = page.getByRole('navigation');
  const editor = page.getByRole('textbox', { name: 'Markdown editor' });
  await tree.getByRole('button', { name: 'Welcome.md' }).click();
  await expect(editor).toContainText('Welcome to Senkron');
  await tree.getByRole('button', { name: 'Preview.md' }).click();
  await expect(editor).toContainText('Live preview');

  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  const menu = page.getByRole('menu', { name: 'Menu' });
  await expect(menu.getByRole('group', { name: 'Recent documents' }).getByRole('menuitem')).toHaveText([
    /Welcome\.md/
  ]);
  await page.screenshot({ path: '/private/tmp/claude-501/-Users-durusozdinler-self-projects-github-senkron/dd1dbdc0-5246-40ef-b7bd-2d97d6694401/scratchpad/menu.png' });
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

test('zooming scales the whole window without breaking the layout or the editor', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Blank document' }).click();
  const editor = page.getByRole('textbox', { name: 'Markdown editor' });
  await page.getByRole('button', { name: 'Source' }).click();
  await editor.click();
  await page.keyboard.type('abcdefghij');
  const viewport = page.viewportSize()!;
  const save = page.getByRole('button', { name: 'Save', exact: true });
  const status = page.locator('footer');
  const before = await save.boundingBox();

  for (const [keys, label, factor] of [
    ['ControlOrMeta+Equal', '110%', 1.1],
    ['ControlOrMeta+Equal', '125%', 1.25],
    ['ControlOrMeta+Equal', '150%', 1.5]
  ] as const) {
    await page.keyboard.press(keys);
    await expect(page.getByTestId('zoom').locator('option:checked')).toHaveText(label);
    const box = await save.boundingBox();
    expect(Math.abs(box!.height - before!.height * factor)).toBeLessThan(2);
    // The window is still exactly filled: toolbar ends at the right edge, status bar at the bottom.
    expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width);
    const bar = await status.boundingBox();
    expect(Math.abs(bar!.y + bar!.height - viewport.height)).toBeLessThan(2);
    expect(Math.abs(bar!.width - viewport.width)).toBeLessThan(2);
  }

  // Clicking in the enlarged text still lands on the character under the pointer.
  const line = await editor.locator('.cm-line').first().evaluate((element) => {
    const range = document.createRange();
    range.setStart(element.firstChild!, 5);
    range.setEnd(element.firstChild!, 5);
    const rect = range.getBoundingClientRect();
    return { x: rect.x, y: rect.y + rect.height / 2 };
  });
  await page.mouse.click(line.x + 1, line.y);
  await page.keyboard.type('|');
  await expect(editor.locator('.cm-line').first()).toHaveText('abcde|fghij');
  await page.screenshot({ path: '/private/tmp/claude-501/-Users-durusozdinler-self-projects-github-senkron/dd1dbdc0-5246-40ef-b7bd-2d97d6694401/scratchpad/zoom.png' });

  await page.reload();
  await expect(page.getByTestId('zoom').locator('option:checked')).toHaveText('150%');
  await page.keyboard.press('ControlOrMeta+Minus');
  await expect(page.getByTestId('zoom').locator('option:checked')).toHaveText('125%');
  await page.keyboard.press('ControlOrMeta+0');
  await expect(page.getByTestId('zoom').locator('option:checked')).toHaveText('100%');
  await page.getByTestId('zoom').selectOption({ label: '75%' });
  const small = await save.boundingBox();
  expect(Math.abs(small!.height - before!.height * 0.75)).toBeLessThan(2);
});
