import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LiveSong } from '../src/live/liveSong.ts';
import { LOOKS } from '../src/looks/index.ts';
import { Painter, FLOATS } from '../src/draw/painter.ts';
import { Frame, longestOf } from '../src/draw/frame.ts';
import { PALETTES, colorsOf } from '../src/draw/color.ts';

const WALL = 1_800_000_000_000;
const playing = () => {
  const song = new LiveSong();
  song.sources([{ id: 'drums', name: 'Drums', kind: 'drums' }, { id: 'synth:2', name: 'Bass', kind: 'synth' }, { id: 'synth:1', name: 'Lead', kind: 'synth' }, { id: 'drum:kick', name: 'Kick', kind: 'drum' }]);
  song.transport({ playing: true, bpm: 120, anchorWall: WALL, anchorBeat: 0 });
  return song;
};
test('notes are put where they will be heard, in their lanes', () => {
  const song = playing();
  song.events('synth:2', [{ kind: 'note', id: 1, note: 40, velocity: 0.8, wall: WALL + 1000, durationMs: 500 }]);
  song.events('drum:kick', [{ kind: 'drum', id: 2, drum: 'kick', velocity: 1, wall: WALL + 500 }]);
  const score = song.score(song.at(WALL + 900));
  assert.deepEqual(score.lanes.map(lane => lane.name), ['Lead', 'Bass']);
  assert.deepEqual([score.notes[0].start, score.notes[0].end, score.notes[0].lane], [1, 1.5, 1]);
  assert.equal(score.hits[0].family, 'kick');
  assert.ok(Math.abs(score.beats[4] - 2) < 1e-9);
});
test('a held key lasts until it is let go, and a change of tempo moves only what follows', () => {
  const song = playing();
  song.events('synth:1', [{ kind: 'on', id: 5, note: 60, velocity: 1, wall: WALL + 100 }]);
  assert.ok(song.score(0.2).notes[0].end > 20);
  song.events('synth:1', [{ kind: 'off', id: 5, wall: WALL + 700 }]);
  assert.ok(Math.abs(song.score(0.8).notes[0].end - 0.7) < 1e-9);
  song.transport({ playing: true, bpm: 60, anchorWall: WALL + 2000, anchorBeat: 4 });
  const beats = song.score(2).beats;
  assert.deepEqual(beats.slice(2, 7).map(beat => Math.round(beat * 1000) / 1000), [1, 1.5, 2, 3, 4]);
});
test('stopping drops what was sent ahead, and the picture comes to rest', () => {
  const song = playing();
  song.events('synth:1', [{ kind: 'note', id: 1, note: 60, velocity: 1, wall: WALL + 100, durationMs: 4000 }, { kind: 'note', id: 2, note: 62, velocity: 1, wall: WALL + 3000, durationMs: 100 }]);
  song.stop(null, WALL + 1000);
  song.transport({ playing: false }, WALL + 1000);
  const score = song.score(1);
  assert.deepEqual(score.notes.map(note => [note.start, note.end]), [[0.1, 1]]);
  assert.equal(song.at(WALL + 60_000), song.at(WALL + 90_000));
});
test('nonsense from the other side of the frame changes nothing', () => {
  const song = playing();
  song.events('synth:1', 'no'); song.events('synth:1', [null, { kind: 'note' }, { kind: 'note', wall: NaN, note: 5 }, { kind: 'note', wall: WALL, note: 'C4' }, { kind: 'drum', wall: Infinity }]);
  song.sources({ length: 4 }); song.transport({ playing: true, bpm: 'fast' });
  assert.equal(song.score(1).notes.length, 0);
});
test('every look draws live music, long after it began, with nothing out of place', () => {
  const song = playing();
  for (let step = 0; step < 4800; step++) {
    song.events('synth:1', [{ kind: 'note', id: step, note: 50 + step * 7 % 30, velocity: 0.8, wall: WALL + step * 125, durationMs: 200 }]);
    if (step % 4 === 0) song.events('drum:kick', [{ kind: 'drum', id: 9000 + step, drum: 'kick', velocity: 1, wall: WALL + step * 125 }]);
    if (step % 200 === 0) song.score(step * 0.125);
  }
  const score = song.score(598);
  assert.ok(score.notes.length < 1800, 'old notes are let go');
  for (const look of LOOKS) for (const time of [0, 598]) {
    const painter = new Painter();
    look.paint(painter, new Frame(score, time, { w: 1.6, h: 1 }, colorsOf(PALETTES[0]), longestOf(score)));
    if (time) assert.ok(painter.count > 20, look.name);
    for (let at = 0; at < painter.count * FLOATS; at++) assert.ok(Number.isFinite(painter.data[at]), look.name);
  }
  const empty = new LiveSong().score(0);
  for (const look of LOOKS) look.paint(new Painter(), new Frame(empty, 0, { w: 1.6, h: 1 }, colorsOf(PALETTES[0]), 0));
});
