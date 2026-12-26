import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';

// Not a check: a walk that photographs every look and the page itself, to be looked at (PICTURES=1).
test.skip(!process.env.PICTURES, 'only when asked');
const LOOKS = (process.env.PICTURES_OF || 'mirrorball,garden,record,drive,cutouts,bulbs,silk,lanterns').split(',');
const PLACES: Array<[string, number]> = [['silver-satellite', 62.4], ['cathedral', 41.3], ['velvet-filter', 47.9]];

test('pictures of the looks', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop');
  test.setTimeout(900_000);
  mkdirSync('test-results/pictures', { recursive: true });
  for (const look of LOOKS) for (const [demo, at] of [...PLACES, ...(look === 'drive' ? [['paper-clicks', 34.2], ['paper-clicks', 66.1], ['paper-clicks', 97.4], ['paper-clicks', 124.1]] as typeof PLACES : [])]) for (const shape of demo === 'cathedral' ? ['wide', 'tall'] : ['wide']) {
    await page.goto('about:blank');
    await page.goto(`./#demo=${demo}&look=${look}&shape=${shape}`);
    await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
    if (!page.url().includes(`look=${look}`)) break;
    const shot = await page.evaluate(({ at, shape }) => (window as any).mirrorball.still(at, shape === 'tall' ? 540 : 1280, shape === 'tall' ? 960 : 720), { at, shape });
    const { writeFileSync } = await import('node:fs');
    writeFileSync(`test-results/pictures/${look}-${demo}-${Math.round(at)}-${shape}.png`, Buffer.from(shot.split(',')[1], 'base64'));
  }
});
// One song through every setting of each look, two moments of each a little apart, to see what moves.
test('looks in every setting', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop');
  test.setTimeout(900_000);
  mkdirSync('test-results/pictures', { recursive: true });
  for (const look of LOOKS) {
    await page.goto('about:blank'); await page.goto(`./#demo=paper-clicks&look=${look}`); await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
    const times: number[] = await page.evaluate(count => (window as any).mirrorball.settings(count), look === 'drive' ? 6 : 5);
    for (const [kind, time] of times.entries()) if (time) for (const [name, later] of [['a', 0], ['b', 0.6]] as const) {
      const shot = await page.evaluate(at => (window as any).mirrorball.still(at, 960, 540), time + later), { writeFileSync } = await import('node:fs');
      writeFileSync(`test-results/pictures/set-${look}-${kind}${name}.png`, Buffer.from(shot.split(',')[1], 'base64'));
    }
  }
});
test('pictures of the page', async ({ page }, info) => {
  test.setTimeout(300_000);
  mkdirSync('test-results/pictures', { recursive: true });
  await page.goto('./#demo=silver-satellite&look=mirrorball');
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
  await page.waitForTimeout(6000);
  for (const tab of ['Look', 'Song', 'Words', 'Video']) {
    await page.getByRole('tab', { name: tab }).click();
    await page.waitForTimeout(500);
    await page.screenshot({ path: `test-results/pictures/page-${info.project.name}-${tab.toLowerCase()}.png` });
  }
});
