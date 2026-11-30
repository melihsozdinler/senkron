import { expect, test, type Page } from '@playwright/test';

const editor = (page: Page) => page.getByRole('textbox', { name: 'Markdown editor' });

async function openRich(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open Folder' }).click();
  await page.getByRole('button', { name: 'Rich.md', exact: true }).click();
  await expect(editor(page)).toContainText('The end.');
}

const chooseExport = async (page: Page, item: RegExp) => {
  await page.getByRole('button', { name: 'Export' }).click();
  await page.getByRole('menuitem', { name: item }).click();
};

const savedFile = (page: Page, path: string) =>
  page.evaluate((p) => window.__senkronFake?.files.get(p) ?? null, path);

test('exports one self-contained HTML file that renders on its own', async ({ page, context }) => {
  await openRich(page);
  await chooseExport(page, /HTML file/);
  await expect(page.getByRole('status')).toHaveText('Exported Rich.html', { timeout: 20_000 });

  const html = await savedFile(page, '/demo/Rich.html');
  expect(html).not.toBeNull();
  expect(html).not.toContain('<script');

  // Open the exported file in a page that may not load anything else.
  const viewer = await context.newPage();
  const requests: string[] = [];
  viewer.on('request', (request) => requests.push(request.url()));
  await viewer.setContent(html ?? '');
  await expect(viewer).toHaveTitle('Math, tables and diagrams');
  await expect(viewer.getByRole('heading', { level: 1 })).toHaveText('Math, tables and diagrams');
  await expect(viewer.locator('math')).toHaveCount(2);
  await expect(viewer.getByRole('table')).toBeVisible();
  await expect(viewer.locator('td strong')).toHaveText('Pen');
  await expect(viewer.locator('figure.diagram svg')).toBeVisible();
  await expect(viewer.locator('figure.diagram')).toContainText('Review');
  expect(requests.filter((url) => !url.startsWith('about:') && !url.startsWith('data:'))).toEqual([]);
});

test('embeds images in the exported HTML', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open Folder' }).click();
  await page.getByRole('button', { name: 'Preview.md', exact: true }).click();
  await chooseExport(page, /HTML file/);
  await expect(page.getByRole('status')).toHaveText('Exported Preview.html');
  const html = (await savedFile(page, '/demo/Preview.html')) ?? '';
  expect(html).toMatch(/<img src="data:image\/svg\+xml;base64,[^"]+" alt="Blue box">/);
  expect(html).toContain('<input type="checkbox" checked disabled>');
});

test('exports plain text', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open Folder' }).click();
  await page.getByRole('button', { name: 'Ideas.md', exact: true }).click();
  await chooseExport(page, /Plain text/);
  await expect(page.getByRole('status')).toHaveText('Exported Ideas.txt');
  expect(await savedFile(page, '/demo/notes/Ideas.txt')).toBe(
    'Ideas\n\n1. Export to PDF\n2. Image tools\n'
  );
});

test('prints the rendered document instead of the app', async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { printCalls: number }).printCalls = 0;
    window.print = () => void (window as unknown as { printCalls: number }).printCalls++;
  });
  await openRich(page);
  await chooseExport(page, /PDF or print/);
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { printCalls: number }).printCalls), {
      timeout: 20_000
    })
    .toBe(1);

  const printed = page.locator('#print-root');
  await expect(printed).toBeHidden();
  await page.emulateMedia({ media: 'print' });
  await expect(printed).toBeVisible();
  await expect(printed.getByRole('heading', { level: 1 })).toHaveText('Math, tables and diagrams');
  await expect(printed.locator('figure.diagram svg')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save' })).toBeHidden();
  await expect(editor(page)).toBeHidden();
});

test('the printed document becomes a real PDF', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Only Chromium can write a PDF from a test');
  await page.addInitScript(() => {
    window.print = () => {};
  });
  await openRich(page);
  await chooseExport(page, /PDF or print/);
  await expect(page.locator('#print-root h1')).toHaveCount(1, { timeout: 20_000 });
  const pdf = await page.pdf({ format: 'A4' });
  expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
  expect(pdf.length).toBeGreaterThan(5_000);
});

test('copies the document as rich text', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'Clipboard permissions can only be granted in Chromium');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await page.getByRole('button', { name: 'Open Folder' }).click();
  await page.getByRole('button', { name: 'Ideas.md', exact: true }).click();
  await chooseExport(page, /Copy as rich text/);
  await expect(page.getByRole('status')).toHaveText('Copied as rich text');

  const clipboard = await page.evaluate(async () => {
    const [item] = await navigator.clipboard.read();
    return {
      html: await (await item.getType('text/html')).text(),
      text: await (await item.getType('text/plain')).text()
    };
  });
  expect(clipboard.html).toContain('<h1>Ideas</h1>');
  expect(clipboard.text).toContain('1. Export to PDF');
});

test('the export menu is unavailable until a document is open', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Export' })).toBeDisabled();
  await page.getByRole('button', { name: 'Blank document' }).click();
  await page.getByRole('button', { name: 'Export' }).click();
  await expect(page.getByRole('menuitem')).toHaveCount(4);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toBeHidden();
});
