import { expect, test, type Page } from '@playwright/test';

const editor = (page: Page) => page.getByRole('textbox', { name: 'Markdown editor' });
const tree = (page: Page) => page.getByRole('tree');
const file = (page: Page, name: string) => tree(page).getByRole('button', { name, exact: true });
const line = (page: Page, text: string) => page.locator('.cm-line', { hasText: text });
const stored = (page: Page, path: string) =>
  page.evaluate((p) => window.__senkronFake!.files.get(p) ?? null, path);

const INDEX = '# Index\n\nSee [the ideas](notes/Ideas.md) and [[Ideas]].\n\n#work #work/alpha\n';

/** Opens the demo folder with one more document that links to another and carries tags. */
async function openFolder(page: Page) {
  await page.goto('/');
  await page.waitForFunction(() => window.__senkronFake !== undefined);
  await page.evaluate((text) => window.__senkronFake!.files.set('/demo/Index.md', text), INDEX);
  await page.getByRole('button', { name: 'Open Folder' }).click();
  await expect(file(page, 'Index.md')).toBeVisible();
}

async function open(page: Page, name: string, text: string) {
  await file(page, name).click();
  await expect(line(page, text).first()).toBeVisible();
}

/** Puts the cursor on a new line at the end of the document. */
async function newLineAtEnd(page: Page) {
  await editor(page).click();
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
}

test('moving a document rewrites the links that lead to it', async ({ page }) => {
  await openFolder(page);
  await tree(page).getByText('Ideas.md', { exact: true }).hover();
  await page.getByRole('button', { name: 'Actions for Ideas.md' }).click();
  await page.getByRole('menuitem', { name: 'Move to…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Actions for Ideas.md' });
  await dialog.getByRole('combobox', { name: 'Folder to move it to' }).selectOption({
    label: 'demo'
  });
  await dialog.getByRole('button', { name: 'Move', exact: true }).click();
  await expect(dialog).toBeHidden();

  await expect.poll(() => stored(page, '/demo/Ideas.md')).toContain('# Ideas');
  expect(await stored(page, '/demo/notes/Ideas.md')).toBeNull();
  await expect
    .poll(() => stored(page, '/demo/Index.md'))
    .toBe(INDEX.replace('notes/Ideas.md', 'Ideas.md'));
});

test('a document is dragged into a folder', async ({ page }) => {
  await openFolder(page);
  await tree(page)
    .getByText('Welcome.md', { exact: true })
    .dragTo(tree(page).getByText('notes', { exact: true }));
  await expect.poll(() => stored(page, '/demo/notes/Welcome.md')).toContain('Welcome to Senkron');
  expect(await stored(page, '/demo/Welcome.md')).toBeNull();
});

test('a document link is suggested, followed and listed where it leads', async ({ page }) => {
  await openFolder(page);
  await open(page, 'Welcome.md', 'This is the browser preview');
  await newLineAtEnd(page);
  await page.keyboard.type('[[Ide');
  await expect(page.locator('.cm-tooltip-autocomplete')).toContainText('Ideas');
  // The editor ignores Enter for a moment after the list opens, so a slip does not pick an entry.
  await page.waitForTimeout(200);
  await page.keyboard.press('Enter');
  await page.keyboard.press('ControlOrMeta+s');
  await expect.poll(() => stored(page, '/demo/Welcome.md')).toMatch(/\[\[Ideas\]\]\n?$/);

  // Away from its line the link shows as its name; a click with the modifier follows it.
  await line(page, 'This is the browser preview').click();
  const link = page.locator('.cm-md-wikilink');
  await expect(link).toHaveText('Ideas');
  await link.click({ modifiers: ['ControlOrMeta'] });
  await expect(file(page, 'Ideas.md')).toHaveClass(/active/);
  await expect(line(page, 'Export to PDF')).toBeVisible();

  await page.getByRole('tab', { name: 'Outline' }).click();
  const linked = page.getByRole('region', { name: 'Linked from' });
  await expect(linked.getByRole('button')).toHaveText([/Index\.md/, /Welcome\.md/]);
  await linked.getByRole('button', { name: /Index\.md/ }).click();
  await expect(line(page, 'Index').first()).toBeVisible();
});

test('a tag narrows the files to its documents', async ({ page }) => {
  await openFolder(page);
  const tags = page.getByRole('group', { name: 'Tags' });
  await expect(tags.getByRole('button')).toHaveText([/#work\s*1/, /#work\/alpha\s*1/]);
  await tags.getByRole('button', { name: /#work\s*1/ }).click();
  await expect(file(page, 'Index.md')).toBeVisible();
  await expect(file(page, 'Welcome.md')).toBeHidden();
  await tags.getByRole('button', { name: /#work\s*1/ }).click();
  await expect(file(page, 'Welcome.md')).toBeVisible();

  // The tag is marked in the text.
  await open(page, 'Index.md', 'See');
  await expect(page.locator('.cm-md-tag').first()).toHaveText('#work');
});

test('a table is started and filled in with the keyboard and its toolbar', async ({ page }) => {
  await openFolder(page);
  await open(page, 'Ideas.md', 'Export to PDF');
  await newLineAtEnd(page);
  await page.keyboard.press('ControlOrMeta+Alt+t');
  await page.keyboard.type('Name');
  await page.keyboard.press('Tab');
  await page.keyboard.type('Qty');
  await page.keyboard.press('Tab');
  await page.keyboard.type('Pen');
  await page.keyboard.press('Tab');
  await page.keyboard.type('2');
  // Enter in the last row starts another one.
  await page.keyboard.press('Enter');
  await page.keyboard.type('Ink');

  const tools = page.getByRole('toolbar', { name: 'Table' });
  await expect(tools).toBeVisible();
  await tools.getByRole('button', { name: 'Insert column to the right' }).click();
  await tools.getByRole('button', { name: 'Align column right' }).click();
  await page.keyboard.press('ControlOrMeta+s');
  await expect.poll(() => stored(page, '/demo/notes/Ideas.md')).toContain('Ink');
  const table = ((await stored(page, '/demo/notes/Ideas.md')) ?? '')
    .split('\n')
    .filter((row) => row.startsWith('|'))
    .map((row) =>
      row
        .split('|')
        .slice(1, -1)
        .map((cell) => cell.trim())
    );
  expect(table.map((row) => row.length)).toEqual([3, 3, 3, 3]);
  expect(table[0].filter(Boolean)).toEqual(['Name', 'Qty']);
  expect(table[2].filter(Boolean)).toEqual(['Pen', '2']);
  expect(table[3].filter(Boolean)).toEqual(['Ink']);
  expect(table[1].some((cell) => /^-+:$/.test(cell))).toBe(true);
});

test('an earlier version of a document is compared and put back', async ({ page }) => {
  await openFolder(page);
  await open(page, 'Welcome.md', 'This is the browser preview');
  const original = await stored(page, '/demo/Welcome.md');
  await newLineAtEnd(page);
  await page.keyboard.type('A new last line');
  await page.keyboard.press('ControlOrMeta+s');
  await expect.poll(() => stored(page, '/demo/Welcome.md')).toContain('A new last line');

  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Version history…' }).click();
  const history = page.getByRole('dialog', { name: 'Version history' });
  await expect(history.getByRole('listitem')).toHaveCount(2);
  // The oldest one is the document as it was opened.
  await history.getByRole('listitem').last().getByRole('button').click();
  await page.getByRole('button', { name: 'Restore this version' }).click();
  await expect(page.getByRole('status')).toHaveText('Version restored. Save to keep it.');
  await expect(editor(page)).not.toContainText('A new last line');
  await page.keyboard.press('ControlOrMeta+s');
  await expect.poll(() => stored(page, '/demo/Welcome.md')).toBe(original);

  // The versions can be thrown away; the document stays as it is.
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Version history…' }).click();
  await expect(history.getByRole('listitem')).not.toHaveCount(0);
  page.once('dialog', (dialog) => dialog.accept());
  await history.getByRole('button', { name: 'Delete all versions' }).click();
  await expect(history.getByText(/No earlier versions yet/)).toBeVisible();
  await expect(history.getByRole('button', { name: 'Delete all versions' })).toBeHidden();
  expect(await stored(page, '/demo/Welcome.md')).toBe(original);
});

/** Comments on the first word of the welcome document, "This". */
async function commentOnThis(page: Page) {
  await open(page, 'Welcome.md', 'This is the browser preview');
  await line(page, 'This is the browser preview').click();
  await page.keyboard.press('Home');
  for (let i = 0; i < 4; i++) await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('ControlOrMeta+Shift+N');
  await page.getByRole('textbox', { name: 'Write a note…' }).fill('Which preview?');
  await page.getByRole('button', { name: 'Comment on selection' }).click();
  await expect(page.locator('.cm-note')).toHaveText('This');
}

test('notes go into an export when asked for', async ({ page }) => {
  await openFolder(page);
  await commentOnThis(page);
  await page.getByRole('button', { name: 'Export' }).click();
  await page.getByRole('menuitemcheckbox', { name: /Include notes and comments/ }).click();
  await page.getByRole('menuitem', { name: /HTML file/ }).click();
  await expect
    .poll(() => stored(page, '/demo/Welcome.html'))
    .toContain('<mark class="note">This</mark>');
  const html = (await stored(page, '/demo/Welcome.html')) ?? '';
  expect(html).toContain('<section class="notes">');
  expect(html).toContain('Which preview?');

  await page.getByRole('button', { name: 'Export' }).click();
  await page.getByRole('menuitem', { name: /Word document/ }).click();
  await expect
    .poll(() => page.evaluate(() => window.__senkronFake!.binaries.has('/demo/Welcome.docx')))
    .toBe(true);
});

test('a comment is resolved, and the notes of the folder are listed together', async ({ page }) => {
  await openFolder(page);
  await commentOnThis(page);
  const panel = page.getByRole('tabpanel');

  await panel.getByRole('button', { name: 'All documents' }).click();
  const welcome = panel.getByRole('region', { name: 'Welcome.md' });
  await expect(welcome).toContainText('Which preview?');

  // From another document, the note leads back to its text.
  await page.getByRole('tab', { name: 'Files' }).click();
  await open(page, 'Index.md', 'See');
  await page.getByRole('tab', { name: 'Notes' }).click();
  await welcome.getByRole('button', { name: /Which preview/ }).click();
  await expect(line(page, 'This is the browser preview')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.getSelection()?.toString())).toBe('This');

  await panel.getByRole('button', { name: 'This document' }).click();
  await panel.getByRole('button', { name: 'Mark as resolved' }).click();
  await expect(page.locator('.cm-note-resolved')).toHaveText('This');
  await expect(page.getByTestId('notes-count')).toHaveCount(0);
  await expect(panel.getByText('Which preview?')).toBeHidden();
  await expect
    .poll(async () => JSON.parse((await stored(page, '/demo/Welcome.md.notes.json')) ?? '{}').notes)
    .toMatchObject([{ resolved: true }]);

  await panel.getByRole('checkbox', { name: 'Show resolved (1)' }).check();
  await panel.getByRole('button', { name: 'Reopen' }).click();
  await expect(page.locator('.cm-note-resolved')).toHaveCount(0);
  await expect(page.getByTestId('notes-count')).toHaveText('1');
});
