import { expect, test, type Page } from '@playwright/test';

const SIDECAR = '/demo/Welcome.md.notes.json';
const line = (page: Page, text: string) => page.locator('.cm-line', { hasText: text });
const box = (page: Page) => page.getByRole('textbox', { name: 'Write a note…' });
const cards = (page: Page) => page.getByRole('tabpanel').getByRole('listitem');
const stored = (page: Page) =>
  page.evaluate((path) => {
    const raw = window.__senkronFake!.files.get(path);
    return raw === undefined ? null : JSON.parse(raw).notes;
  }, SIDECAR);

async function openWelcome(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open Folder' }).click();
  await page.getByRole('button', { name: 'Welcome.md', exact: true }).click();
  await expect(line(page, 'This is the browser preview')).toBeVisible();
}

/** Selects the first word of the paragraph, "This". */
async function selectThis(page: Page) {
  await line(page, 'This is the browser preview').click();
  await page.keyboard.press('Home');
  for (let i = 0; i < 4; i++) await page.keyboard.press('Shift+ArrowRight');
}

test('a comment marks its text, follows it through edits and is kept beside the document', async ({
  page
}) => {
  await openWelcome(page);
  await selectThis(page);
  await page.keyboard.press('ControlOrMeta+Shift+N');
  await expect(box(page)).toBeFocused();
  await expect(page.getByTestId('note-selection')).toHaveText('This');

  await box(page).fill('Which preview?');
  await page.getByRole('button', { name: 'Comment on selection' }).click();
  await expect(page.locator('.cm-note')).toHaveText('This');
  await expect(cards(page)).toHaveCount(1);
  await expect(page.getByTestId('notes-count')).toHaveText('1');
  await expect.poll(() => stored(page)).toHaveLength(1);
  expect((await stored(page))[0]).toMatchObject({
    text: 'Which preview?',
    anchor: { from: 22, to: 26, quote: 'This' }
  });
  // The Markdown is left as it was.
  expect(await page.evaluate(() => window.__senkronFake!.files.get('/demo/Welcome.md'))).toContain(
    '# Welcome to Senkron\n\nThis is'
  );

  // Text written before the comment pushes it along; the file hears of it on save.
  await page.locator('.cm-line').first().click();
  await page.keyboard.press('End');
  await page.keyboard.type('!!');
  await expect(page.locator('.cm-note')).toHaveText('This');
  await page.keyboard.press('ControlOrMeta+s');
  await expect.poll(async () => (await stored(page))[0].anchor.from).toBe(24);

  // The card lights up while the cursor is in the comment, and leads back to it.
  await expect(cards(page).first()).not.toHaveClass(/active/);
  await page.getByRole('tabpanel').getByRole('button', { name: 'This', exact: true }).click();
  await expect(cards(page).first()).toHaveClass(/active/);
  expect(await page.evaluate(() => window.getSelection()?.toString())).toBe('This');

  // Another document has no notes; coming back brings them up again.
  await page.getByRole('tab', { name: 'Files' }).click();
  await expect(page.getByRole('tree')).not.toContainText('notes.json');
  await page.getByRole('button', { name: 'Preview.md', exact: true }).click();
  await expect(line(page, 'Live preview')).toBeVisible();
  await expect(page.locator('.cm-note')).toHaveCount(0);
  await expect(page.getByTestId('notes-count')).toHaveCount(0);
  await page.getByRole('button', { name: 'Welcome.md', exact: true }).click();
  await expect(page.locator('.cm-note')).toHaveText('This');

  // Deleting the commented text keeps the comment, without a place.
  await page.getByRole('tab', { name: 'Notes' }).click();
  await page.getByRole('tabpanel').getByRole('button', { name: 'This', exact: true }).click();
  await page.keyboard.press('Backspace');
  await expect(page.locator('.cm-note')).toHaveCount(0);
  await expect(cards(page).first()).toContainText(
    'The commented text is no longer in the document'
  );
  await expect(cards(page).first()).toContainText('Which preview?');
});

test('the mark is there in the Markdown source as well', async ({ page }) => {
  await openWelcome(page);
  await selectThis(page);
  await page.getByRole('tab', { name: 'Notes' }).click();
  await box(page).fill('Here');
  await page.getByRole('button', { name: 'Comment on selection' }).click();
  await expect(page.locator('.cm-note')).toHaveText('This');
  await page.keyboard.press('ControlOrMeta+e');
  await expect(page.locator('.cm-note')).toHaveText('This');
});

test('a note about the whole document is written, changed and deleted', async ({ page }) => {
  await openWelcome(page);
  await page.getByRole('tab', { name: 'Notes' }).click();
  await expect(page.getByText('No notes yet')).toBeVisible();

  await box(page).fill('Shorten the intro');
  await box(page).press('ControlOrMeta+Enter');
  await expect(cards(page)).toHaveText(/Shorten the intro/);
  await expect(page.locator('.cm-note')).toHaveCount(0);
  await expect.poll(async () => (await stored(page))?.[0]?.anchor).toBeNull();

  await cards(page).getByRole('button', { name: 'Edit' }).click();
  await cards(page).getByRole('textbox', { name: 'Edit' }).fill('Shorten the intro a lot');
  await cards(page).getByRole('button', { name: 'Save' }).click();
  await expect.poll(async () => (await stored(page))?.[0]?.text).toBe('Shorten the intro a lot');

  page.once('dialog', (dialog) => void dialog.dismiss());
  await cards(page).getByRole('button', { name: 'Delete' }).click();
  await expect(cards(page)).toHaveCount(1);

  page.once('dialog', (dialog) => void dialog.accept());
  await cards(page).getByRole('button', { name: 'Delete' }).click();
  await expect(cards(page)).toHaveCount(0);
  // Without notes there is no notes file either.
  await expect.poll(() => stored(page)).toBeNull();
});
