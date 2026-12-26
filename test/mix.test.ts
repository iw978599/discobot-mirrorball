import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mixId, readScore } from '../src/song/mix';
import { scoreOf } from '../src/song/score';
import { demoSong } from '../src/song/open';
import { LOOKS } from '../src/looks';

test('a mix is read as it was written', () => {
  const score = scoreOf(demoSong('velvet-filter')), read = readScore(JSON.parse(JSON.stringify(score)))!;
  assert.equal(read.notes.length, score.notes.length); assert.equal(read.hits.length, score.hits.length);
  assert.deepEqual(read.notes.map(note => [note.start, note.midi, note.lane]), score.notes.map(note => [note.start, note.midi, note.lane]));
  const near = (section: { name: string; start: number; end: number }) => [section.name, section.start.toFixed(6), section.end.toFixed(6)];
  assert.deepEqual(read.sections.map(near), score.sections.map(near));
  assert.equal(read.seconds, score.seconds);
});
test('what is not a mix is refused, and a broken one is made whole', () => {
  for (const bad of [null, 4, {}, { seconds: 'x' }, { seconds: 60 }, { seconds: 60, lanes: [{}], notes: [{ start: 3, end: 1, midi: 60, lane: 0 }] }]) assert.equal(readScore(bad), null);
  const odd = readScore({ seconds: 60, title: 7, lanes: [null], notes: [{ start: -5, end: 900, midi: 999, lane: 40, velocity: 'loud' }], hits: [{ time: 2, row: '<b>' }, { time: 3, row: 'kick' }], sections: [{ start: 40, name: 'B' }, { start: 9, name: 'A', color: 'url(x)' }], beats: [5, NaN, 'x', 2] })!;
  assert.deepEqual(odd.notes.map(({ start, end, midi, lane, velocity }) => [start, end, midi, lane, velocity]), [[0, 90, 127, 0, 0.7]]);
  assert.deepEqual(odd.hits.map(hit => hit.row), ['kick']); assert.deepEqual(odd.beats, [0, 2, 5, 60]);
  assert.deepEqual(odd.sections.map(({ name, start, end, color }) => [name, start, end, color]), [['A', 0, 40, undefined], ['B', 40, 60, undefined]]);
  assert.ok(LOOKS.length);
  assert.equal(mixId('#mix=0123456789abcdef'), '0123456789abcdef'); assert.equal(mixId('#mix=x'), null);
});
