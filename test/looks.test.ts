import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEMO_SONGS, demoSong } from '../src/song/open.ts';
import { scoreOf } from '../src/song/score.ts';
import { LOOKS } from '../src/looks/index.ts';
import { FLOATS, MAX_SHAPES, Painter } from '../src/draw/painter.ts';
import { Frame, longestOf } from '../src/draw/frame.ts';
import { PALETTES, colorsOf } from '../src/draw/color.ts';

const scores = DEMO_SONGS.map(song => scoreOf(demoSong(song.id))), VIEWS = [{ w: 16 / 9, h: 1 }, { w: 1, h: 16 / 9 }, { w: 1, h: 1 }];
for (const look of LOOKS) test(`${look.name} draws every song, at any shape, the same way twice`, () => {
  assert.ok(PALETTES.some(palette => palette.id === look.palette), 'its palette exists');
  let most = 0, slowest = 0;
  for (const score of scores) for (const view of VIEWS) for (const part of [0, 0.1, 0.37, 0.71, 0.98, 1.02]) {
    const longest = longestOf(score), once = new Painter(), again = new Painter(), colors = colorsOf(PALETTES[0]);
    const began = performance.now();
    once.begin(); look.paint(once, new Frame(score, score.seconds * part, view, colors, longest));
    slowest = Math.max(slowest, performance.now() - began);
    // Another moment in between, as when someone jumps about: it must leave no mark on this one.
    again.begin(); look.paint(again, new Frame(score, score.seconds * 0.5, view, colors, longest));
    again.begin(); look.paint(again, new Frame(score, score.seconds * part, view, colors, longest));
    assert.equal(once.count, again.count);
    assert.ok(once.count < MAX_SHAPES, 'no shape is dropped');
    most = Math.max(most, once.count);
    for (let at = 0; at < once.count * FLOATS; at++) if (once.data[at] !== again.data[at] || !Number.isFinite(once.data[at])) assert.fail(`${score.title} at ${part}: number ${at} is ${once.data[at]} then ${again.data[at]}`);
  }
  assert.ok(most > 20);
  console.log(`# ${look.name}: at most ${most} shapes, slowest frame ${slowest.toFixed(1)} ms`);
});

test('the night road turns the other way with every scene, and the turn is seen coming', async () => {
  const { roadOf } = await import('../src/looks/drive');
  const bars = Array.from({ length: 13 }, (_, index) => index * 2), section = (start: number, end: number) => ({ start, end, name: '', sceneId: '', index: 0, bars: 4 });
  const song = { seconds: 24, bars, sections: [section(0, 8), section(8, 16), section(16, 24)] } as any, road = roadOf(song), at = (time: number, of = road) => of.turn[Math.round(time * 10)];
  assert.ok(at(3) * at(11) < 0 && at(11) * at(19) < 0); assert.ok(Math.abs(at(10)) > 0.02);
  for (let index = 1; index < road.turn.length; index++) assert.ok(Math.abs(road.turn[index] - road.turn[index - 1]) < 0.016, 'no jolt');
  // Played live, a scene that has just begun must not bend road that is already in sight.
  const live = roadOf({ ...song, live: true }), before = roadOf({ ...song, seconds: 9, sections: [section(0, 8)], live: true });
  for (let time = 8; time < 13; time += 0.5) assert.ok(Math.abs(at(time, live) - at(time, before)) < 1e-6);
});

test('every look keeps changing: each setting comes round before any comes twice, and never one straight after itself', async () => {
  const { chaptersOf, kindOf } = await import('../src/draw/frame.ts');
  for (const count of [3, 5, 6]) { const kinds = Array.from({ length: 200 }, (_, number) => kindOf(number, count)); assert.equal(kinds[0], 0); for (let block = 0; block + count <= 200; block += count) assert.equal(new Set(kinds.slice(block, block + count)).size, count); for (let at = 1; at < 200; at++) assert.notEqual(kinds[at], kinds[at - 1], `${count} at ${at}`); }
  for (const look of LOOKS) if (look.id !== 'cutouts') assert.ok((look.modes ?? 1) >= 5, look.id);
  for (const score of scores) { const starts = chaptersOf(score); assert.equal(starts[0], 0); for (let at = 1; at < starts.length; at++) assert.ok(starts[at] - starts[at - 1] > 3.4); assert.ok(starts.length === 1 || starts.every((start, at) => (starts[at + 1] ?? score.seconds) - start < 45), score.title); }
  const { ownOf } = await import('../src/draw/frame.ts'); assert.ok(new Set(scores.map(score => Array.from({ length: 10 }, (_, number) => kindOf(number, 5, ownOf(score))).join())).size > scores.length / 2, 'songs have orders of their own');
  // Played live there are no scenes, and it changes all the same.
  const live = { ...scores[0], sections: [], live: true }; assert.ok(chaptersOf(live).length > 3);
});
test('the camera never sees past the edge, nothing jumps between one picture and the next, and softer flashes move it less', async () => {
  const { STRAIGHT, CLEAR, within } = await import('../src/draw/lens.ts'), { chaptersOf } = await import('../src/draw/frame.ts'), score = scores.reduce((most, one) => (one.seconds > most.seconds ? one : most)), longest = longestOf(score), colors = colorsOf(PALETTES[0]);
  let still = 0, lively = 0;
  for (const look of LOOKS) for (const view of VIEWS) for (const calm of [false, true]) for (const chapter of chaptersOf(score)) for (const at of [-0.02, 0.02, 1, 2.5]) {
    const time = Math.max(0, chapter + at), frame = (when: number) => new Frame(score, when, view, colors, longest, calm), now = frame(time), next = frame(time + 1 / 60), camera = within({ ...STRAIGHT, ...look.camera?.(now) }, view), later = within({ ...STRAIGHT, ...look.camera?.(next) }, view), lens = { ...CLEAR, ...look.lens?.(now) }, after = { ...CLEAR, ...look.lens?.(next) };
    for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const c = Math.cos(camera.turn) / camera.zoom, s = Math.sin(camera.turn) / camera.zoom, x = sx * view.w, y = sy * view.h; assert.ok(Math.abs(c * x + s * y + camera.x) <= view.w + 1e-6 && Math.abs(c * y - s * x + camera.y) <= view.h + 1e-6, `${look.id} sees past the edge`); }
    // A kick may push it; nothing else may move it far in a sixtieth of a second.
    assert.ok(Math.abs(camera.zoom - later.zoom) < 0.12 && Math.abs(camera.turn - later.turn) < 0.04 && Math.hypot(camera.x - later.x, camera.y - later.y) < 0.08, `${look.id} at ${time}: ${JSON.stringify([camera, later])}`);
    assert.ok(Math.abs(lens.hue - after.hue) < 0.08 && Math.abs(lens.fold - after.fold) < 0.08 && Math.abs(lens.echo - after.echo) < 0.08 && Math.abs(lens.swirl - after.swirl) < 0.1 && (lens.folds === after.folds || Math.min(lens.fold, after.fold) < 0.02), `${look.id}'s glass jumps at ${time}`);
    for (const value of [...Object.values(lens).flat(), ...Object.values(camera)]) assert.ok(Number.isFinite(value));
    if (calm) still += lens.split + lens.shock; else lively += lens.split + lens.shock;
  }
  assert.equal(still, 0); assert.ok(lively > 0);
});
test('the car goes faster where the music is busier, and never backwards', async () => {
  const { roadOf } = await import('../src/looks/drive'); for (const score of scores) { const { pace, gone } = roadOf(score, true); for (let at = 1; at < pace.length; at++) { assert.ok(gone[at] > gone[at - 1]); assert.ok(pace[at] >= 2.09 && pace[at] < 4.8); } } assert.ok(scores.some(score => { const { pace } = roadOf(score, true); return Math.max(...pace) - Math.min(...pace) > 0.8; }));
});
