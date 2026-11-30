import { expect, test, type Page } from '@playwright/test';

const editor = (page: Page) => page.getByRole('textbox', { name: 'Markdown editor' });
const docName = (page: Page) => page.getByTestId('doc-name');

async function openFolder(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open Folder' }).click();
  await expect(page.getByRole('heading', { name: 'demo' })).toBeVisible();
}

const viewOption = async (page: Page, name: RegExp) => {
  await page.getByRole('button', { name: 'View', exact: true }).click();
  await page.getByRole('menuitemcheckbox', { name }).click();
  await page.keyboard.press('Escape');
};

test('quick open finds a file by a few letters', async ({ page }) => {
  await openFolder(page);
  await page.keyboard.press('ControlOrMeta+p');
  const box = page.getByRole('combobox', { name: 'Go to file' });
  await expect(box).toBeFocused();
  await expect(page.getByRole('listbox').getByRole('option')).toHaveCount(5);

  await box.pressSequentially('idea');
  await expect(page.getByRole('listbox').getByRole('option')).toHaveText([/Ideas\.md/]);
  await box.press('Enter');
  await expect(docName(page)).toContainText('Ideas.md');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(editor(page)).toBeFocused();

  // The file just opened is offered first next time.
  await page.keyboard.press('ControlOrMeta+p');
  await expect(page.getByRole('listbox').getByRole('option').first()).toContainText('Ideas.md');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
});

test('the outline lists headings, follows the cursor and jumps on click', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Blank document' }).click();
  await editor(page).click();
  const filler = Array.from({ length: 60 }, (_, i) => `line ${i}`).join('\n\n');
  await page.keyboard.insertText(`# First\n\n${filler}\n\n## Second part\n\n${filler}\n\n# Third`);

  await page.getByRole('tab', { name: 'Outline' }).click();
  const files = page.getByRole('navigation', { name: 'Files' });
  await expect(files.getByRole('button')).toHaveText(['First', 'Second part', 'Third']);
  await expect(files.getByRole('button', { name: 'Third' })).toHaveAttribute('aria-current', 'location');

  await files.getByRole('button', { name: 'Second part' }).click();
  await expect(page.locator('.cm-line', { hasText: 'Second part' })).toBeInViewport();
  await expect(files.getByRole('button', { name: 'Second part' })).toHaveAttribute(
    'aria-current',
    'location'
  );
  await expect(editor(page)).toBeFocused();
});

test('folder search finds text in other files and opens the match', async ({ page }) => {
  await openFolder(page);
  await page.keyboard.press('ControlOrMeta+Shift+f');
  const box = page.getByRole('searchbox', { name: 'Search in folder' });
  await expect(box).toBeFocused();
  await box.pressSequentially('image tools');
  await expect(page.getByRole('status')).toHaveText('1 match');
  await expect(page.getByRole('heading', { name: 'Ideas.md', exact: true })).toBeVisible();

  await page.getByTitle('Ideas.md:4').click();
  await expect(docName(page)).toContainText('Ideas.md');
  await expect(editor(page)).toBeFocused();
  // The cursor is on the matching line, so live preview shows its source.
  await page.keyboard.type('X');
  await expect(page.locator('.cm-line', { hasText: 'XImage tools' })).toBeVisible();

  await box.fill('');
  await box.pressSequentially('zzzz');
  await expect(page.getByText('No results for “zzzz”.')).toBeVisible();
});

test('focus mode dims other lines and typewriter mode centres the cursor', async ({ page }) => {
  await openFolder(page);
  await page.getByRole('button', { name: 'Welcome.md', exact: true }).click();
  await editor(page).click();

  await viewOption(page, /Focus mode/);
  const opacity = (text: string) =>
    page.locator('.cm-line', { hasText: text }).evaluate((el) => getComputedStyle(el).opacity);
  await page.locator('.cm-line', { hasText: 'browser preview' }).click();
  await expect.poll(() => opacity('browser preview')).toBe('1');
  await expect.poll(() => opacity('Welcome to Senkron')).toBe('0.35');

  await viewOption(page, /Typewriter mode/);
  await page.locator('.cm-line', { hasText: 'browser preview' }).click();
  await page.keyboard.press('End');
  await page.keyboard.type(' more');
  const box = await page.locator('.cm-line', { hasText: 'browser preview' }).boundingBox();
  const height = page.viewportSize()?.height ?? 0;
  expect(Math.abs((box?.y ?? 0) + (box?.height ?? 0) / 2 - height / 2)).toBeLessThan(height * 0.2);
});

test('auto-save writes the file shortly after typing stops', async ({ page }) => {
  await openFolder(page);
  await page.getByRole('button', { name: 'Ideas.md', exact: true }).click();
  await viewOption(page, /Auto-save/);
  await editor(page).click();
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.type('3. Autosaved');
  await expect(page.getByTestId('doc-state')).toHaveText('Unsaved changes');
  await expect(page.getByTestId('doc-state')).toHaveText('Saved', { timeout: 5000 });
  const saved = await page.evaluate(() => window.__senkronFake?.files.get('/demo/notes/Ideas.md'));
  expect(saved).toContain('3. Autosaved');
});

test('the last file and cursor position come back after a reload', async ({ page }) => {
  await openFolder(page);
  await page.getByRole('button', { name: 'Ideas.md', exact: true }).click();
  await page.locator('.cm-line', { hasText: 'Image tools' }).click();
  await page.keyboard.press('Home');
  // Give the app a moment to note where the cursor rests.
  await page.waitForTimeout(700);

  await page.reload();
  await expect(docName(page)).toContainText('Ideas.md');
  await expect(editor(page)).toBeFocused();
  await page.keyboard.type('HERE ');
  await expect(page.locator('.cm-line', { hasText: 'HERE 2. Image tools' })).toBeVisible();
});

test('a pasted image is stored in assets and shown in the document', async ({ page }) => {
  await openFolder(page);
  await page.getByRole('button', { name: 'Ideas.md', exact: true }).click();
  await editor(page).click();
  await page.keyboard.press('ControlOrMeta+End');

  await page.evaluate(() => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"><rect width="40" height="20" fill="teal"/></svg>';
    const data = new DataTransfer();
    data.items.add(new File([svg], 'Team Logo.svg', { type: 'image/svg+xml' }));
    document
      .querySelector('.cm-content')
      ?.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  });

  const image = page.getByRole('img', { name: 'Team-Logo' });
  await page.keyboard.press('Enter');
  await page.keyboard.type('after');
  await expect(image).toBeVisible();
  expect(await image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(40);

  const stored = await page.evaluate(() => [...(window.__senkronFake?.binaries.keys() ?? [])]);
  expect(stored).toEqual(['/demo/notes/assets/Team-Logo.svg']);
  await page.getByRole('button', { name: 'Source' }).click();
  await expect(editor(page)).toContainText('![Team-Logo](assets/Team-Logo.svg)');
});

test('adding an image to an unsaved document asks to save first', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Blank document' }).click();
  await editor(page).click();
  await page.evaluate(() => {
    const data = new DataTransfer();
    data.items.add(new File(['x'], 'a.png', { type: 'image/png' }));
    document
      .querySelector('.cm-content')
      ?.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await expect(page.getByRole('alert')).toHaveText(/Save the document before adding images\./);
});

test('a file changed by another program is reloaded when the window comes back', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open File', exact: true }).click();
  const editor = page.getByRole('textbox', { name: 'Markdown editor' });
  await expect(editor).toContainText('Welcome to Senkron');

  await page.evaluate(() => {
    window.__senkronFake!.files.set('/demo/Welcome.md', '# Synced from another device\n');
    window.dispatchEvent(new Event('focus'));
  });
  await expect(editor).toContainText('Synced from another device');
  await expect(page.getByRole('status')).toHaveText('Reloaded: the file changed on disk');

  // With unsaved text here, nothing is replaced and the conflict is shown.
  await editor.click();
  await page.keyboard.type('mine ');
  await page.evaluate(() => {
    window.__senkronFake!.files.set('/demo/Welcome.md', '# Changed again\n');
    window.dispatchEvent(new Event('focus'));
  });
  await expect(page.getByTestId('doc-conflict')).toHaveText('Changed on disk');
  await expect(editor).toContainText('mine');
});

test('comparing shows what changed since the file was saved', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open File', exact: true }).click();
  const editor = page.getByRole('textbox', { name: 'Markdown editor' });
  await expect(editor).toContainText('Welcome to Senkron');

  await page.getByRole('button', { name: 'Compare', exact: true }).click();
  const diff = page.getByRole('dialog', { name: 'Compare' });
  await expect(diff.getByText('No differences.')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(diff).toBeHidden();

  await editor.click();
  await page.keyboard.press('ControlOrMeta+ArrowDown');
  await page.keyboard.type('- A brand new item');
  await page.keyboard.press('ControlOrMeta+d');
  await expect(diff.getByTestId('diff-stats')).toHaveText('+1 −0');
  await expect(diff.locator('td[data-kind="added"]')).toHaveText('- A brand new item');
  // Side by side: the new line has nothing beside it on the old side.
  const added = await diff.locator('td[data-kind="added"]').boundingBox();
  const body = await diff.boundingBox();
  expect(added!.x).toBeGreaterThan(body!.x + body!.width / 2 - 60);

  await diff.getByRole('button', { name: 'Inline' }).click();
  await expect(diff.locator('tr[data-kind="added"] .text')).toHaveText('- A brand new item');
  await diff.getByRole('button', { name: 'Preview' }).click();
  // The whole list is one block, so it is shown as replaced.
  await expect(diff.locator('tr[data-kind="added"] li').last()).toHaveText('A brand new item');
  await expect(diff.locator('tr[data-kind="removed"] li').first()).toBeVisible();
  // The view covers the editor without replacing it: closing brings the text back as typed.
  await diff.getByRole('button', { name: 'Close comparison' }).click();
  await expect(editor).toContainText('A brand new item');
});
