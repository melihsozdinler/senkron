import { expect, test, type Page } from '@playwright/test';

const editor = (page: Page) => page.getByRole('textbox', { name: 'Markdown editor' });
const tree = (page: Page) => page.getByRole('tree');
const file = (page: Page, name: string) => tree(page).getByRole('button', { name, exact: true });
const viewer = (page: Page) => page.getByTestId('viewer');
const shows = (page: Page, name: string) =>
  page.getByRole('group', { name: 'What the file list shows' }).getByRole('button', { name });

/** Puts two pictures and a text file beside the documents of the preview, then opens the folder. */
async function openFolder(page: Page) {
  await page.goto('/');
  // The preview's files exist once the app has started.
  await expect(page.getByRole('button', { name: 'Open Folder' })).toBeVisible();
  await page.evaluate(async () => {
    const picture = async (colour: string) => {
      const canvas = document.createElement('canvas');
      canvas.width = 300;
      canvas.height = 150;
      const context = canvas.getContext('2d')!;
      context.fillStyle = colour;
      context.fillRect(0, 0, 300, 150);
      const blob = await new Promise<Blob>((done) => canvas.toBlob((b) => done(b!), 'image/png'));
      return new Uint8Array(await blob.arrayBuffer());
    };
    const fake = window.__senkronFake!;
    fake.binaries.set('/demo/pictures/Red.png', await picture('#ff0000'));
    fake.binaries.set('/demo/pictures/Teal.png', await picture('#008080'));
    fake.files.set('/demo/data.csv', 'name,qty\npen,2\n');
  });
  await page.getByRole('button', { name: 'Open Folder' }).click();
  await expect(file(page, 'Welcome.md')).toBeVisible();
}

test('the file list shows documents until media or all files are asked for', async ({ page }) => {
  await openFolder(page);
  await expect(file(page, 'Red.png')).toHaveCount(0);

  await shows(page, 'Media').click();
  await expect(file(page, 'Red.png')).toBeVisible();
  await expect(file(page, 'Welcome.md')).toHaveCount(0);
  await expect(file(page, 'data.csv')).toHaveCount(0);

  await shows(page, 'All files').click();
  await expect(file(page, 'data.csv')).toBeVisible();
  await expect(file(page, 'Welcome.md')).toBeVisible();

  // The choice outlives the session.
  await page.reload();
  await expect(shows(page, 'All files')).toHaveAttribute('aria-pressed', 'true');
});

test('a picture is drawn in place of the document, which waits behind it', async ({ page }) => {
  await openFolder(page);
  await file(page, 'Welcome.md').click();
  await editor(page).click();
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.type('Unsaved words.');

  await shows(page, 'Media').click();
  await file(page, 'Red.png').click();
  const picture = viewer(page).getByRole('img', { name: 'Red.png' });
  await expect(picture).toBeVisible();
  await expect(editor(page)).toBeHidden();
  // It really was decoded, and it fits the window.
  expect(await picture.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(300);
  await expect(page.getByTestId('viewer-place')).toHaveText('1 / 2');

  await page.keyboard.press('ArrowRight');
  await expect(viewer(page).getByRole('img', { name: 'Teal.png' })).toBeVisible();
  await expect(file(page, 'Teal.png')).toHaveClass(/active/);
  await page.keyboard.press('ArrowLeft');
  await expect(picture).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(viewer(page)).toBeHidden();
  await expect(editor(page)).toBeVisible();
  await expect(editor(page)).toContainText('Unsaved words.');
  await expect(page.getByTestId('doc-state')).toHaveText('Unsaved changes');
});

test('a text file is read, and a renamed picture keeps its extension', async ({ page }) => {
  await openFolder(page);
  await shows(page, 'All files').click();
  await file(page, 'data.csv').click();
  await expect(viewer(page)).toContainText('pen,2');

  await file(page, 'Red.png').click();
  await tree(page).getByText('Red.png', { exact: true }).hover();
  await page.getByRole('button', { name: 'Actions for Red.png' }).click();
  await page.getByRole('menuitem', { name: 'Rename' }).click();
  const dialog = page.getByRole('dialog', { name: 'Rename' });
  await dialog.getByRole('textbox').fill('Sunset');
  await dialog.getByRole('button', { name: 'Rename' }).click();
  await expect(file(page, 'Sunset.png')).toBeVisible();
  await expect(viewer(page).getByRole('heading', { name: 'Sunset.png' })).toBeVisible();
  await expect(viewer(page).getByRole('img', { name: 'Sunset.png' })).toBeVisible();
});
