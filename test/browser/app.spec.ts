import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

const opened = async (page: Page, hash = '') => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(String(error)));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto(`./${hash}`);
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
  return errors;
};
const status = (page: Page) => page.getByRole('status');

test('opens on a song and draws it, asking no other site for anything', async ({ page }) => {
  const outside: string[] = [];
  page.on('request', request => { if (!/^(http:\/\/127\.0\.0\.1:4180|data:|blob:)/.test(request.url())) outside.push(request.url()); });
  const errors = await opened(page);
  await expect(page.getByRole('heading', { name: 'Mirrorball' })).toBeVisible();
  await page.getByRole('tab', { name: 'Song' }).click();
  await expect(page.getByRole('heading', { name: 'Silver Satellite' })).toBeVisible();
  // The picture is not one flat colour.
  const colours = await page.locator('.picture').evaluate((canvas: HTMLCanvasElement) => {
    const small = document.createElement('canvas'); small.width = small.height = 24;
    const c = small.getContext('2d')!; c.drawImage(canvas, 0, 0, 24, 24);
    const data = c.getImageData(0, 0, 24, 24).data, seen = new Set<number>();
    for (let at = 0; at < data.length; at += 4) seen.add(data[at] >> 4 << 8 | data[at + 1] >> 4 << 4 | data[at + 2] >> 4);
    return seen.size;
  });
  expect(colours).toBeGreaterThan(8);
  expect(outside).toEqual([]);
  expect(errors).toEqual([]);
});

test('every look draws without an error, and the address remembers the choice', async ({ page }) => {
  const errors = await opened(page);
  for (const name of ['Garden', 'Pressed', 'Night drive', 'Cut paper', 'Bulb sign', 'Lanterns', 'Silk', 'Mirror ball']) {
    await page.getByRole('button', { name, exact: true }).click();
    await expect(page.getByRole('button', { name, exact: true })).toHaveAttribute('aria-pressed', 'true');
    await page.waitForTimeout(400);
  }
  await page.getByRole('button', { name: 'Garden', exact: true }).click();
  expect(page.url()).toContain('look=garden');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Garden', exact: true })).toHaveAttribute('aria-pressed', 'true');
  expect(errors).toEqual([]);
});

test('plays the song with its sound', async ({ page }) => {
  test.slow();
  const errors = await opened(page, '#demo=paper-clicks');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible({ timeout: 90_000 });
  await expect(page.locator('.time')).toContainText('0:02', { timeout: 30_000 });
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  const at = await page.locator('.time').textContent();
  await page.waitForTimeout(1200);
  expect(await page.locator('.time').textContent()).toBe(at);
  expect(errors).toEqual([]);
});

test('opens a project file, a published song and says what is wrong with a bad link', async ({ page }) => {
  await opened(page);
  await page.getByRole('tab', { name: 'Song' }).click();
  const { project } = JSON.parse(readFileSync('test/browser/made/song.json', 'utf8'));
  project.name = 'From a file <b>';
  await page.locator('#file').setInputFiles({ name: 'song.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'discobot-project', formatVersion: 1, project })) });
  await expect(page.getByRole('heading', { name: 'From a file <b>' })).toBeVisible();

  await page.route('**/songs/abcde12345', route => route.fulfill({ json: { title: 'Published', author: 'someone', updatedAt: 1, project: { format: 'discobot-project', formatVersion: 1, project: { ...project, name: 'Published' } } } }));
  await page.getByLabel('Link to a Discobot song').fill('https://iw978599.github.io/discobot/#s=abcde12345');
  await page.getByRole('button', { name: 'Open', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Published', exact: true })).toBeVisible();
  await expect(page.getByText('By someone.')).toBeVisible();
  expect(page.url()).toContain('#s=abcde12345');

  await page.getByLabel('Link to a Discobot song').fill('https://example.com/');
  await page.getByRole('button', { name: 'Open', exact: true }).click();
  await expect(status(page)).toContainText('That is not a link to a song');
  await expect(page.getByRole('heading', { name: 'Published', exact: true })).toBeVisible();
});

test('takes a finished mix from another tab, with its own sound', async ({ page, context }) => {
  const id = '0123456789abcdef', other = await context.newPage();
  await other.goto('./icon.svg');
  await other.evaluate(id => {
    // Two seconds of a tone as a WAV: any sound a browser can read will do.
    const rate = 44100, count = rate * 2, data = new DataView(new ArrayBuffer(44 + count * 2)), text = (at: number, word: string) => [...word].forEach((letter, index) => data.setUint8(at + index, letter.charCodeAt(0)));
    text(0, 'RIFF'); data.setUint32(4, 36 + count * 2, true); text(8, 'WAVEfmt '); data.setUint32(16, 16, true); data.setUint16(20, 1, true); data.setUint16(22, 1, true); data.setUint32(24, rate, true); data.setUint32(28, rate * 2, true); data.setUint16(32, 2, true); data.setUint16(34, 16, true); text(36, 'data'); data.setUint32(40, count * 2, true);
    for (let index = 0; index < count; index++) data.setInt16(44 + index * 2, Math.sin(index / 20) * 9000, true);
    const channel = new BroadcastChannel(`mirrorball-mix-${id}`);
    channel.onmessage = ({ data: message }) => { if (message.type === 'ready') channel.postMessage({ type: 'mix', sound: new Blob([data.buffer]), score: { title: 'Two Songs', seconds: 2, tempo: 120, lanes: [{ name: 'Bass', low: 40, high: 50, count: 1 }], notes: [{ start: 0, end: 1, midi: 45, lane: 0, velocity: 1 }], hits: [], bars: [0, 2], beats: [0, 0.5, 1, 1.5], sections: [{ start: 0, name: 'First' }, { start: 1, name: 'Second' }] } }); };
  }, id);
  const errors = await opened(page, `#mix=${id}`);
  await page.getByRole('tab', { name: 'Song' }).click();
  await expect(page.getByRole('heading', { name: 'Two Songs' })).toBeVisible();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});
