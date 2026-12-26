import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { demoSong } from '../../src/song/open';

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
  for (const name of ['Garden', 'Pressed', 'Night drive', 'Cut paper', 'Bulb sign', 'Mirror ball']) {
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
  const project = demoSong('cathedral');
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

test('makes a video of the right size and length', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'once is enough: it is drawn on the processor here');
  test.setTimeout(600_000);
  await opened(page, '#demo=paper-clicks&look=cutouts&shape=square');
  await page.getByRole('tab', { name: 'Video' }).click();
  await page.getByLabel('How much of the song').selectOption({ index: 1 });
  await page.getByLabel('Size').selectOption('720');
  await page.getByLabel('Smoothness').selectOption('30');
  const saved = page.waitForEvent('download', { timeout: 580_000 });
  await page.getByRole('button', { name: 'Make Video' }).click();
  const file = await saved, path = info.outputPath(file.suggestedFilename());
  await file.saveAs(path);
  const label = await page.locator('#part option').nth(1).textContent(), [from, to] = [...label!.matchAll(/(\d+):(\d\d)/g)].map(found => Number(found[1]) * 60 + Number(found[2]));
  const type = path.endsWith('mp4') ? 'video/mp4' : 'video/webm';
  const made = await page.evaluate(async ({ data, type }) => {
    const video = document.createElement('video');
    video.src = URL.createObjectURL(new Blob([Uint8Array.from(atob(data), c => c.charCodeAt(0))], { type }));
    await new Promise((resolve, reject) => { video.onloadedmetadata = resolve; video.onerror = () => reject(new Error(video.error?.message)); });
    const sound = await new OfflineAudioContext(2, 1, 48000).decodeAudioData(await (await fetch(video.src)).arrayBuffer());
    return { width: video.videoWidth, height: video.videoHeight, seconds: video.duration, loudest: sound.getChannelData(0).reduce((most, value) => Math.max(most, Math.abs(value)), 0) };
  }, { data: readFileSync(path).toString('base64'), type });
  console.log(file.suggestedFilename(), made);
  expect([made.width, made.height]).toEqual([720, 720]);
  expect(Math.abs(made.seconds - (to - from))).toBeLessThan(1.2);
  expect(made.loudest).toBeGreaterThan(0.05);
});
