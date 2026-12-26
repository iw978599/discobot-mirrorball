import { expect, test } from '@playwright/test';

// A stand-in for Discobot: a page that frames Mirrorball and speaks docs/GUEST_PROTOCOL.md to it.
const HOST = `<!DOCTYPE html><title>Host</title><body style="margin:0"><iframe src="/discobot-mirrorball/" width="900" height="520" style="border:0"></iframe><script>
  const frame = document.querySelector('iframe'), now = () => performance.timeOrigin + performance.now();
  window.heard = [];
  window.tell = message => frame.contentWindow.postMessage({ discobotGuest: 1, ...message }, location.origin);
  addEventListener('message', event => {
    if (event.source !== frame.contentWindow || event.data?.discobotGuest !== 1) return;
    heard.push(event.data);
    if (event.data.type !== 'ready') return;
    tell({ type: 'hello', name: 'Discobot', latencyMs: 120 });
    tell({ type: 'sources', sources: [{ id: 'synth:1', name: 'Lead', kind: 'synth' }, { id: 'drums', name: 'Drums', kind: 'drums' }, { id: 'drum:kick', name: 'Kick', kind: 'drum' }] });
  });
  window.play = () => {
    const start = now() + 200; let step = 0;
    tell({ type: 'transport', playing: true, bpm: 120, anchorWall: start, anchorBeat: 0 });
    setInterval(() => {
      while (start + step * 125 < now() + 300) {
        tell({ type: 'notes', source: 'synth:1', events: [{ kind: 'note', id: step, note: 48 + step * 5 % 24, velocity: 0.9, wall: start + step * 125, durationMs: 220 }] });
        if (step % 4 === 0) tell({ type: 'notes', source: 'drum:kick', events: [{ kind: 'drum', id: 'k' + step, drum: 'kick', velocity: 1, wall: start + step * 125 }] });
        step++;
      }
    }, 50);
  };
</script>`;
// How much of a picture is lit, on a coarse grid.
const light = (canvas: HTMLCanvasElement) => new Promise<number>(resolve => requestAnimationFrame(() => {
  const small = document.createElement('canvas'); small.width = small.height = 24;
  const c = small.getContext('2d')!; c.drawImage(canvas, 0, 0, 24, 24);
  resolve(c.getImageData(0, 0, 24, 24).data.reduce((sum, value, at) => sum + (at % 4 === 3 ? 0 : value), 0));
}));

test('as a guest it listens to every voice, draws what is played, keeps its settings and opens a window', async ({ page, context }, testInfo) => {
  test.slow();
  const errors: string[] = [];
  context.on('weberror', error => errors.push(String(error.error())));
  await page.route('**/host.html', route => route.fulfill({ contentType: 'text/html', body: HOST }));
  await page.goto('./host.html');
  const heard = (type: string) => page.evaluate(wanted => (window as any).heard.filter((message: any) => message.type === wanted), type);
  await expect.poll(async () => (await heard('selectNotes')).length).toBeGreaterThan(0);
  expect((await heard('ready'))[0].features).toEqual(['transport', 'state', 'notes']);
  expect((await heard('selectNotes'))[0].sources).toEqual([{ id: 'synth:1', mode: 'listen' }, { id: 'drum:kick', mode: 'listen' }]);

  const guest = page.frameLocator('iframe');
  await expect(guest.getByText('Waiting for Discobot')).toHaveCount(0);
  await guest.getByRole('button', { name: 'Bulb sign', exact: true }).click();
  await expect.poll(async () => (await heard('stateChanged')).length).toBeGreaterThan(0);
  await page.evaluate(() => (window as any).tell({ type: 'getState', id: 'a' }));
  await expect.poll(async () => (await heard('state'))[0]?.state).toEqual({ look: 'bulbs', colours: null });

  const popup = context.waitForEvent('page');
  await guest.getByRole('button', { name: 'Open in a Window', exact: true }).click();
  const screen = await popup;
  await expect(screen.locator('html')).toHaveAttribute('data-ready', 'true');
  const quiet = await screen.locator('.picture').evaluate(light);
  await page.evaluate(() => (window as any).play());
  await expect.poll(() => screen.locator('.picture').evaluate(light), { timeout: 20_000 }).toBeGreaterThan(quiet * 1.05);
  await page.waitForTimeout(3000);
  await page.screenshot({ path: testInfo.outputPath('live-frame.png') });
  await screen.screenshot({ path: testInfo.outputPath('live-screen.png') });

  // Settings that come from Discobot, as when a scene is opened, reach both.
  await page.evaluate(() => (window as any).tell({ type: 'setState', state: { look: 'silk', colours: 'nonsense' } }));
  await expect(guest.getByRole('button', { name: 'Silk', exact: true })).toHaveAttribute('aria-pressed', 'true');
  expect(errors).toEqual([]);
});
