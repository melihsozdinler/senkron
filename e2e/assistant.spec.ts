import { expect, test, type Page } from '@playwright/test';

const line = (page: Page, text: string) => page.locator('.cm-line', { hasText: text });
const box = (page: Page) => page.getByRole('textbox', { name: 'Message the assistant…' });

async function openWelcome(page: Page) {
  await page.goto('/');
  await page.waitForFunction(() => window.__senkronFake !== undefined);
  await page.getByRole('button', { name: 'Open Folder' }).click();
  await page.getByRole('button', { name: 'Welcome.md', exact: true }).click();
  await expect(line(page, 'This is the browser preview')).toBeVisible();
}

test('the assistant is off until asked for, and says when Claude Code is missing', async ({
  page
}) => {
  await openWelcome(page);
  await page.getByRole('tab', { name: 'Assistant' }).click();
  await expect(page.getByText(/are sent to Anthropic by Claude Code/)).toBeVisible();
  await expect(box(page)).toHaveCount(0);

  // The browser preview has no Claude Code to run.
  await page.getByRole('button', { name: 'Turn on the assistant' }).click();
  await expect(page.getByRole('alert')).toContainText('Claude Code was not found');
  await page.getByRole('button', { name: 'Turn off the assistant' }).click();
  await expect(page.getByRole('button', { name: 'Turn on the assistant' })).toBeVisible();
});

test('a question saves the document, and the assistant’s change shows in the editor', async ({
  page
}) => {
  await openWelcome(page);
  // Stands in for Claude Code: it changes the open document and makes a new one.
  await page.evaluate(() => {
    const fake = window.__senkronFake!;
    fake.assistant = ({ folder, prompt }, platform) => {
      const path = `${folder}/Welcome.md`;
      const before = platform.files.get(path) ?? '';
      platform.files.set(path, before.replace('Welcome to Senkron', 'Hello from the assistant'));
      platform.files.set(`${folder}/Asked.md`, `${prompt}\n\n${before}`);
      return { text: 'I changed the title.', session: 'abc-12345' };
    };
  });
  await page.getByRole('tab', { name: 'Assistant' }).click();
  await page.getByRole('button', { name: 'Turn on the assistant' }).click();

  // Something unsaved in the editor is part of what the assistant works on.
  await line(page, 'This is the browser preview').click();
  await page.keyboard.press('End');
  await page.keyboard.type(' Typed just now.');
  await box(page).fill('Give it a friendlier title');
  await box(page).press('Enter');

  const log = page.getByRole('log', { name: 'Conversation' });
  await expect(log).toContainText('Give it a friendlier title');
  await expect(log).toContainText('I changed the title.');
  await expect(line(page, 'Hello from the assistant')).toBeVisible();
  await expect(line(page, 'Typed just now.')).toBeVisible();
  const asked = await page.evaluate(() => window.__senkronFake!.files.get('/demo/Asked.md'));
  expect(asked).toContain('The document open in the editor is "Welcome.md".');
  expect(asked).toContain('Typed just now.');

  // The new file is among the files, and the old text is in the version history.
  await page.getByRole('tab', { name: 'Files' }).click();
  await expect(page.getByRole('button', { name: 'Asked.md', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Version history…' }).click();
  const history = page.getByRole('dialog', { name: 'Version history' });
  await expect(history.getByRole('listitem')).toHaveCount(2);
  // The newest version is the text as it was handed to the assistant.
  await history.getByRole('listitem').first().getByRole('button').click();
  await page.getByRole('button', { name: 'Restore this version' }).click();
  await expect(line(page, 'Welcome to Senkron')).toBeVisible();
  await expect(line(page, 'Typed just now.')).toBeVisible();
});
