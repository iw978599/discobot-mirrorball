import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

test('makes a video of the right size and length', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'once is enough: it is drawn on the processor here');
  test.setTimeout(600_000);
  await page.goto('./#demo=paper-clicks&look=cutouts&shape=square');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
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
