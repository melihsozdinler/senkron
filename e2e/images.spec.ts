import { expect, test, type Page } from '@playwright/test';

const editor = (page: Page) => page.getByRole('textbox', { name: 'Markdown editor' });
const tools = (page: Page) => page.getByRole('dialog', { name: 'Edit image' });
const photo = (page: Page) => page.locator('img.cm-md-image');

/** Opens a saved document and pastes a 200 × 100 picture: red on the left, blue on the right. */
async function pastePhoto(page: Page, name = 'Photo.png', type = 'image/png') {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open Folder' }).click();
  await page.getByRole('button', { name: 'Ideas.md', exact: true }).click();
  await editor(page).click();
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');

  await page.evaluate(
    async ({ name, type }) => {
      let file: File;
      if (type === 'image/svg+xml') {
        const svg =
          '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"><rect width="40" height="20" fill="teal"/></svg>';
        file = new File([svg], name, { type });
      } else {
        const canvas = document.createElement('canvas');
        canvas.width = 200;
        canvas.height = 100;
        const context = canvas.getContext('2d')!;
        context.fillStyle = '#ff0000';
        context.fillRect(0, 0, 100, 100);
        context.fillStyle = '#0000ff';
        context.fillRect(100, 0, 100, 100);
        const blob = await new Promise<Blob>((done) => canvas.toBlob((b) => done(b!), type));
        file = new File([blob], name, { type });
      }
      const data = new DataTransfer();
      data.items.add(file);
      document
        .querySelector('.cm-content')
        ?.dispatchEvent(
          new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })
        );
    },
    { name, type }
  );
  await expect(photo(page)).toBeVisible();
  // Leave the line, so the image stands in for its Markdown.
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await page.keyboard.type('after');
}

async function openTools(page: Page) {
  await photo(page).hover();
  await page.getByRole('button', { name: 'Edit image' }).click();
  await expect(tools(page).getByTestId('crop-frame')).toBeVisible();
}

const stored = (page: Page) =>
  page.evaluate(() => [...(window.__senkronFake?.binaries.keys() ?? [])]);

const storedSize = (page: Page, path: string) =>
  page.evaluate((path) => window.__senkronFake?.binaries.get(path)?.length ?? -1, path);

/** The colour of one pixel of a stored image, and the size of the image. */
const inspect = (page: Page, path: string, x: number, y: number) =>
  page.evaluate(
    async ({ path, x, y }) => {
      const bytes = window.__senkronFake!.binaries.get(path)!;
      const bitmap = await createImageBitmap(new Blob([bytes as BlobPart]));
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const context = canvas.getContext('2d')!;
      context.drawImage(bitmap, 0, 0);
      const [r, g, b] = context.getImageData(x, y, 1, 1).data;
      return { width: bitmap.width, height: bitmap.height, r, g, b };
    },
    { path, x, y }
  );

const group = (page: Page, name: string) => tools(page).getByRole('group', { name });

async function type(page: Page, groupName: string, label: string, value: string) {
  const field = group(page, groupName).getByLabel(label);
  await field.fill(value);
  await field.press('Tab');
}

test('an image is resized and converted into a copy, and the document points at it', async ({
  page
}) => {
  await pastePhoto(page);
  const original = await storedSize(page, '/demo/notes/assets/Photo.png');
  await openTools(page);
  await expect(tools(page).getByTestId('image-original')).toContainText('Original: 200 × 100');

  await type(page, 'Size', 'Width', '100');
  await expect(group(page, 'Size').getByLabel('Height')).toHaveValue('50');
  await tools(page).getByRole('combobox', { name: 'Format' }).selectOption('jpeg');
  await expect(tools(page).getByRole('slider', { name: 'Quality' })).toBeVisible();
  await expect(tools(page).getByTestId('image-result')).toContainText(/New: 100 × 50, \d/);
  await tools(page).getByRole('button', { name: 'Save a copy' }).click();
  await expect(tools(page)).toBeHidden();

  expect(await stored(page)).toEqual([
    '/demo/notes/assets/Photo.png',
    '/demo/notes/assets/Photo.jpg'
  ]);
  expect(await storedSize(page, '/demo/notes/assets/Photo.png')).toBe(original);
  const copy = await inspect(page, '/demo/notes/assets/Photo.jpg', 10, 10);
  expect(copy).toMatchObject({ width: 100, height: 50 });
  expect(copy.r).toBeGreaterThan(200);
  expect(copy.b).toBeLessThan(60);

  await expect(photo(page)).toHaveJSProperty('naturalWidth', 100);
  await page.getByRole('button', { name: 'Source' }).click();
  await expect(editor(page)).toContainText('![Photo](assets/Photo.jpg)');

  // One undo brings the original back into the document.
  await editor(page).click();
  await page.keyboard.press('ControlOrMeta+z');
  await expect(editor(page)).toContainText('![Photo](assets/Photo.png)');
});

test('an image is cropped with numbers', async ({ page }) => {
  await pastePhoto(page);
  await openTools(page);
  await type(page, 'Crop', 'Left', '100');
  await expect(group(page, 'Crop').getByLabel('Width')).toHaveValue('100');
  await type(page, 'Crop', 'Height', '40');
  await expect(group(page, 'Size').getByLabel('Width')).toHaveValue('100');
  await expect(group(page, 'Size').getByLabel('Height')).toHaveValue('40');
  await tools(page).getByRole('button', { name: 'Save a copy' }).click();
  await expect(tools(page)).toBeHidden();

  // Only the blue half is left.
  const copy = await inspect(page, '/demo/notes/assets/Photo-2.png', 2, 2);
  expect(copy).toEqual({ width: 100, height: 40, r: 0, g: 0, b: 255 });
  await expect(photo(page)).toHaveJSProperty('naturalWidth', 100);
});

test('the crop frame is dragged with the mouse', async ({ page }) => {
  await pastePhoto(page);
  await openTools(page);
  const frame = tools(page).getByTestId('crop-frame');
  const box = (await frame.boundingBox())!;

  // Pull the right edge to the middle, then move the frame to the right edge.
  const handle = (await tools(page).getByTestId('crop-e').boundingBox())!;
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 4 });
  await page.mouse.up();
  const width = Number(await group(page, 'Crop').getByLabel('Width').inputValue());
  expect(width).toBeGreaterThan(95);
  expect(width).toBeLessThan(105);

  await page.mouse.move(box.x + box.width / 4, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width, box.y + box.height / 2, { steps: 4 });
  await page.mouse.up();
  await expect(group(page, 'Crop').getByLabel('Left')).toHaveValue(String(200 - width));
  await expect(tools(page)).toBeVisible();

  await tools(page).getByRole('button', { name: 'Reset crop' }).click();
  await expect(group(page, 'Crop').getByLabel('Width')).toHaveValue('200');
});

test('closing the tools changes nothing', async ({ page }) => {
  await pastePhoto(page);
  await openTools(page);
  await type(page, 'Size', 'Width', '20');
  await page.keyboard.press('Escape');
  await expect(tools(page)).toBeHidden();
  expect(await stored(page)).toEqual(['/demo/notes/assets/Photo.png']);
  await expect(photo(page)).toHaveJSProperty('naturalWidth', 200);
});

test('only formats this browser can write are offered', async ({ page, browserName }) => {
  await pastePhoto(page);
  await openTools(page);
  const offered = await tools(page)
    .getByRole('combobox', { name: 'Format' })
    .locator('option')
    .allTextContents();
  expect(offered.slice(0, 2)).toEqual(['PNG', 'JPEG']);
  test.info().annotations.push({ type: 'formats', description: `${browserName}: ${offered}` });
  for (const name of offered) {
    const format = name.toLowerCase();
    await tools(page).getByRole('combobox', { name: 'Format' }).selectOption(format);
    await expect(tools(page).getByTestId('image-result')).toContainText(/New: 200 × 100, \d/);
  }
});

test('a vector image has no tools', async ({ page }) => {
  await pastePhoto(page, 'Logo.svg', 'image/svg+xml');
  await photo(page).hover();
  await expect(page.getByRole('button', { name: 'Edit image' })).toHaveCount(0);
});

test('an image written into the document itself has no tools', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open Folder' }).click();
  await page.getByRole('button', { name: 'Preview.md', exact: true }).click();
  const inline = page.getByRole('img', { name: 'Blue box' });
  await expect(inline).toBeVisible();
  await inline.hover();
  await expect(page.getByRole('button', { name: 'Edit image' })).toHaveCount(0);
});
