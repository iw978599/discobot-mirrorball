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
  for (let index = 1; index < road.turn.length; index++) assert.ok(Math.abs(road.turn[index] - road.turn[index - 1]) < 0.012, 'no jolt');
  // Played live, a scene that has just begun must not bend road that is already in sight.
  const live = roadOf({ ...song, live: true }), before = roadOf({ ...song, seconds: 9, sections: [section(0, 8)], live: true });
  for (let time = 8; time < 13; time += 0.5) assert.ok(Math.abs(at(time, live) - at(time, before)) < 1e-6);
});
