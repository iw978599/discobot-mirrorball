import type { DrumFamily, Hit, Note, Score, Section } from '../song/score';
import type { Colors } from './color';

// A number from 0 to 1 that is always the same for the same place: nothing in a picture may come from
// Math.random, or a video would not be what was watched.
export function chance(a: number, b = 0): number {
  let t = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + 0x5bd1e995) | 0;
  t = Math.imul(t ^ (t >>> 13), 1274126177);
  t ^= t >>> 16;
  t = Math.imul(t, 0x5bd1e995);
  return ((t ^ (t >>> 15)) >>> 0) / 4294967296;
}
export const clamp = (value: number, low = 0, high = 1) => Math.max(low, Math.min(high, value));
export const ease = (value: number) => { const x = clamp(value); return x * x * (3 - 2 * x); };
// A thing springing into place: past its size and back.
export const spring = (age: number, speed = 9) => (age <= 0 ? 0 : 1 - Math.exp(-age * speed) * Math.cos(age * speed * 1.6));

// The first item at or after a time, in a list sorted by it.
export function from<T>(list: T[], time: number, of: (item: T) => number): number {
  let low = 0, high = list.length;
  while (low < high) { const mid = (low + high) >> 1; if (of(list[mid]) < time) low = mid + 1; else high = mid; }
  return low;
}
// Where a time falls among starts, as a count with its fraction: 3.5 is half way through the fourth.
export function placeIn(starts: number[], time: number): number {
  if (starts.length < 2) return 0;
  const at = clamp(from(starts, time + 1e-9, item => item) - 1, 0, starts.length - 2);
  return at + clamp((time - starts[at]) / Math.max(1e-6, starts[at + 1] - starts[at]));
}

const startOf = (note: Note) => note.start, timeOf = (hit: Hit) => hit.time;

export interface View { w: number; h: number }
// One moment of a song. Everything a look may ask is here, and depends only on the song and the time.
export class Frame {
  readonly beat: number;
  readonly bar: number;
  readonly section: Section | undefined;
  // How long the longest note is, so a search for what is sounding knows how far back to look.
  constructor(readonly score: Score, readonly time: number, readonly view: View, readonly colors: Colors, private readonly longest: number, readonly calm = false) {
    this.beat = placeIn(score.beats, time);
    this.bar = placeIn(score.bars, time);
    this.section = score.sections.find(section => time < section.end) ?? score.sections[score.sections.length - 1];
  }
  // Notes that start in a stretch of time.
  notes(start: number, end: number): Note[] { return this.score.notes.slice(from(this.score.notes, start, startOf), from(this.score.notes, end, startOf)); }
  hits(start: number, end: number): Hit[] { return this.score.hits.slice(from(this.score.hits, start, timeOf), from(this.score.hits, end, timeOf)); }
  // Notes whose sound or its fading (`tail` seconds) reaches this moment.
  sounding(tail = 0): Note[] { return this.notes(this.time - this.longest - tail, this.time + 1e-6).filter(note => note.end + tail > this.time); }
  // How strongly a kind of drum is still felt, 1 just after a full hit.
  // With softer flashes it swells instead of jumping, and is never as strong.
  pulse(family: DrumFamily, fade = 6): number {
    let most = 0;
    if (this.calm) {
      for (const hit of this.hits(this.time - 2, this.time + 1e-6)) if (hit.family === family) { const age = this.time - hit.time; most = Math.max(most, 0.3 * hit.strength * ease(age / 0.25) * Math.exp(-age * 2)); }
      return most;
    }
    for (const hit of this.hits(this.time - 5 / fade, this.time + 1e-6)) if (hit.family === family) most = Math.max(most, hit.strength * Math.exp(-(this.time - hit.time) * fade));
    return most;
  }
  // How strongly each lane is sounding.
  levels(fade = 3): number[] {
    const levels = this.score.lanes.map(() => 0);
    for (const note of this.sounding(4 / fade)) levels[note.lane] = Math.max(levels[note.lane], (0.35 + 0.65 * note.velocity) * strengthOf(note, this.time, fade));
    return levels;
  }
  lane(index: number) { return this.colors.lanes[index % this.colors.lanes.length]; }
  // A pitch from 0, the song's lowest, to 1, its highest.
  height(midi: number) { return clamp((midi - this.score.low) / Math.max(1, this.score.high - this.score.low)); }
}
// A note's light: quick to come, settling while it is held, fading once let go.
export function strengthOf(note: Note, time: number, fade = 3): number {
  const age = time - note.start;
  if (age < 0) return 0;
  const held = 0.55 + 0.45 * Math.exp(-age * 5);
  return Math.min(1, age / 0.012 + 0.2) * (time <= note.end ? held : (0.55 + 0.45 * Math.exp(-(note.end - note.start) * 5)) * Math.exp(-(time - note.end) * fade));
}
export const longestOf = (score: Score) => score.notes.reduce((most, note) => Math.max(most, note.end - note.start), 0);
// Something worked out once for a song (where each note falls in its bar, say), kept while the song is.
const kept = new WeakMap<Score, Map<string, unknown>>();
export function onceFor<T>(score: Score, name: string, make: () => T): T {
  let all = kept.get(score);
  if (!all) { all = new Map(); kept.set(score, all); }
  if (!all.has(name)) all.set(name, make());
  return all.get(name) as T;
}
