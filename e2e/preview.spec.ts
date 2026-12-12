import { expect, test, type Page } from '@playwright/test';

const editor = (page: Page) => page.getByRole('textbox', { name: 'Markdown editor' });
const line = (page: Page, text: string) => page.locator('.cm-line', { hasText: text });

/** Opens the demo preview file and parks the cursor on the quote line. */
async function openPreview(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open Folder' }).click();
  await page.getByRole('button', { name: 'Preview.md', exact: true }).click();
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

test('web images are fetched only when asked for', async ({ page }) => {
  const requests: string[] = [];
  const picture =
    '<svg xmlns="http://www.w3.org/2000/svg" width="60" height="20"><rect width="60" height="20" fill="#2f5fd0"/></svg>';
  await page.route(/https:\/\/(images\.example\.com|other\.example\.net)\//, (route) => {
    requests.push(route.request().url());
    return route.fulfill({ contentType: 'image/svg+xml', body: picture });
  });

  await page.goto('/');
  await page.getByRole('button', { name: 'Blank document' }).click();
  await editor(page).click();
  await page.keyboard.type('![One](https://images.example.com/one.svg)');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await page.keyboard.type('![Two](https://images.example.com/two.svg)');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await page.keyboard.type('end');

  const ask = editor(page).getByRole('button', { name: 'Load image from images.example.com' });
  await expect(ask).toHaveCount(2);
  await expect(editor(page).locator('img.cm-md-image')).toHaveCount(0);
  expect(requests).toEqual([]);

  // One answer covers every image from that server.
  await ask.first().click();
  await expect(editor(page).locator('img.cm-md-image')).toHaveCount(2);
  await expect(ask).toHaveCount(0);
  expect(requests.sort()).toEqual([
    'https://images.example.com/one.svg',
    'https://images.example.com/two.svg'
  ]);

  // The comparison view shows the description and fetches nothing, whatever the server.
  await page.keyboard.type(' ![Three](https://other.example.net/three.svg)');
  await page.getByRole('button', { name: 'Compare', exact: true }).click();
  const diff = page.getByRole('dialog', { name: 'Compare' });
  await diff.getByRole('button', { name: 'With another file…' }).click();
  await diff.getByRole('button', { name: 'Preview' }).click();
  await expect(diff.locator('.remote-image')).toHaveText(['One', 'Two', 'Three']);
  expect(requests).toHaveLength(2);
});

test('a code block is copied with its button, without its fences', async ({
  page,
  context,
  browserName
}) => {
  // Chromium asks for permission before a page may write to the clipboard.
  if (browserName === 'chromium') await context.grantPermissions(['clipboard-write']);
  await page.goto('/');
  await page.getByRole('button', { name: 'Blank document' }).click();
  await editor(page).click();
  await page.keyboard.insertText('Intro\n\n```js\nlet a = 1;\n  let b = 2;\n```\n\nAfter');

  const copy = page.getByRole('button', { name: 'Copy', exact: true });
  await expect(copy).toHaveCount(1);
  // The button sits inside the block, at the end of its first line.
  const block = await page.locator('.cm-md-codeblock').first().boundingBox();
  const button = await copy.boundingBox();
  expect(button!.y).toBeGreaterThanOrEqual(block!.y);
  expect(button!.x + button!.width).toBeLessThanOrEqual(block!.x + block!.width);
  expect(button!.x).toBeGreaterThan(block!.x + block!.width / 2);

  await copy.click();
  await expect(copy).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Copied', exact: true })).toBeVisible();
  expect(await page.evaluate(() => window.__senkronFake?.clipboard)).toEqual({
    html: null,
    text: 'let a = 1;\n  let b = 2;'
  });
  // Pressing it neither moves the cursor nor changes the text.
  await page.keyboard.insertText('!');
  await expect(line(page, 'After')).toHaveText('After!');
  await expect(copy).toBeVisible({ timeout: 5_000 });

  await page.getByRole('button', { name: 'Source' }).click();
  await expect(copy).toHaveCount(0);
});

test('a selection stays visible inside code', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Blank document' }).click();
  await editor(page).click();
  await page.keyboard.insertText('Some `inline` code\n\n```\nfirst\nsecond\n```\n\nAfter');
  await page.keyboard.press('ControlOrMeta+a');
  await expect(page.locator('.cm-selectionBackground').first()).toBeVisible();

  // The selection is drawn under the text, so what lies over it must let it through.
  const alpha = (selector: string) =>
    page
      .locator(selector)
      .first()
      .evaluate((element) => {
        const colour = getComputedStyle(element).backgroundColor;
        const parts = colour.match(/[\d.]+/g) ?? [];
        return parts.length === 4 ? Number(parts[3]) : 1;
      });
  expect(await alpha('.cm-md-codeblock')).toBeLessThan(0.2);
  expect(await alpha('.cm-md-code')).toBeLessThan(0.2);
  expect(await alpha('.cm-md-codeblock')).toBeGreaterThan(0);
});

test('code fences are hidden until the block is edited', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Blank document' }).click();
  await editor(page).click();
  await page.keyboard.insertText('Intro\n\n```js\nlet a = 1;\n```\n\nAfter');

  const lines = page.locator('.cm-md-codeblock');
  await expect(lines).toHaveText(['jsCopy', 'let a = 1;', '']);
  await expect(page.locator('.cm-md-code-info')).toHaveText('js');
  // The closing line stays as a thin edge of the block.
  const code = await lines.nth(1).boundingBox();
  const end = await lines.nth(2).boundingBox();
  expect(end!.height).toBeGreaterThan(4);
  expect(end!.height).toBeLessThan(code!.height * 0.8);

  await line(page, 'let a = 1;').click();
  await expect(lines).toHaveText(['```jsCopy', 'let a = 1;', '```']);
  await line(page, 'After').click();
  await expect(lines).toHaveText(['jsCopy', 'let a = 1;', '']);
});

test('a selection does not reach past the code block it is in', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Blank document' }).click();
  await editor(page).click();
  await page.keyboard.insertText('Intro\n\n```\none\ntwo\nthree\n```\n\nAfter');
  await line(page, 'one').click();
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('Shift+ArrowDown');

  const block = await page.locator('.cm-md-codeblock').first().boundingBox();
  const drawn = page.locator('.cm-selectionBackground');
  await expect(drawn.first()).toBeVisible();
  for (const part of await drawn.all()) {
    const box = await part.boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(block!.x - 0.5);
    expect(box!.x + box!.width).toBeLessThanOrEqual(block!.x + block!.width + 0.5);
  }
});
