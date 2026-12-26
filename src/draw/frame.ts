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

// How busy the music is at a moment, from 0 to 1: every note and hit near it counts, the nearest most. A finished song
// is measured against itself, so its quietest part is quiet and its fullest is full; a live one only knows the past.
function busy(score: Score, time: number): number {
  const ahead = score.live ? 0.001 : 1.5, behind = 3; let sum = 0;
  const add = (at: number, weight: number) => { const away = at - time; sum += weight * (away < 0 ? 1 + away / behind : 1 - away / ahead); };
  for (let at = from(score.notes, time - behind, startOf); at < score.notes.length && score.notes[at].start < time + ahead; at++) add(score.notes[at].start, 0.3 + 0.7 * score.notes[at].velocity);
  for (let at = from(score.hits, time - behind, timeOf); at < score.hits.length && score.hits[at].time < time + ahead; at++) add(score.hits[at].time, score.hits[at].strength * (score.hits[at].family === 'hat' ? 0.5 : 1.2));
  return 1 - Math.exp(-sum / (score.live ? 14 : 20));
}
export function energyAt(score: Score, time: number): number {
  if (score.live) return busy(score, time);
  const { low, high } = onceFor(score, 'busy', () => {
    const all: number[] = []; for (let at = 0; at < score.seconds; at += 1) all.push(busy(score, at)); all.sort((a, b) => a - b);
    return { low: all[Math.floor(all.length * 0.05)] ?? 0, high: all[Math.floor(all.length * 0.95)] ?? 1 };
  });
  const now = busy(score, time); return clamp(0.35 * now + 0.65 * (high - low < 0.05 ? now : clamp((now - low) / (high - low))));
}

// A song in chapters: each scene is one, and a long scene has a new one every eight bars. Whatever a look can be, it is
// something else in the next chapter. Live, where nobody knows the scenes, a chapter is eight bars.
const CHAPTER = 8;
export function chaptersOf(score: Score): number[] {
  return onceFor(score, 'chapters', () => {
    const starts = [0], add = (time: number) => { if (time - starts[starts.length - 1] > 3.5 && time < score.seconds - 2) starts.push(time); };
    if (!score.sections.length) { for (let bar = CHAPTER; bar < score.bars.length; bar += CHAPTER) add(score.bars[bar]); return starts; }
    for (const section of score.sections) {
      add(section.start); const first = from(score.bars, section.start - 1e-6, item => item), last = from(score.bars, section.end - 1e-6, item => item);
      for (let bar = first + CHAPTER; bar <= last - 4; bar += CHAPTER) add(score.bars[bar]);
    }
    return starts;
  });
}
// A number of a song's own, so that two songs do not go through things in the same order.
export const ownOf = (score: Score) => (score.live ? 0 : onceFor(score, 'own', () => Math.floor(chance(Math.round(score.seconds * 100) + score.notes.length, score.hits.length) * 1e6)));
// Which of `count` kinds a chapter is. Every kind comes round once before any comes again, never the same twice running,
// and a song always opens with the first.
export function kindOf(number: number, count: number, own = 0): number {
  const order = (block: number) => {
    const list = Array.from({ length: count }, (_, at) => at);
    for (let at = count - 1; at > 0; at--) { const other = Math.floor(chance(block * 37 + at, 900 + count + own) * (at + 1)); [list[at], list[other]] = [list[other], list[at]]; }
    if (block === 0) { list.splice(list.indexOf(0), 1); list.unshift(0); }
    return list;
  };
  if (count < 2) return 0;
  const block = Math.floor(number / count), list = order(block);
  if (block > 0 && count > 2 && list[0] === order(block - 1)[count - 1]) [list[0], list[1]] = [list[1], list[0]];
  return list[number % count];
}
export interface Kinds { now: number; was: number; into: number; is(kind: number): number; since(kind: number): number }

export interface View { w: number; h: number }
// One moment of a song. Everything a look may ask is here, and depends only on the song and the time.
export class Frame {
  readonly beat: number;
  readonly bar: number;
  readonly section: Section | undefined;
  // The chapter this is (see chaptersOf), when it began and ends, and how far through it is, from 0 to 1.
  readonly chapter: number;
  readonly began: number;
  readonly until: number;
  readonly through: number;
  // How busy the music is.
  readonly energy: number;
  // How long the longest note is, so a search for what is sounding knows how far back to look.
  constructor(readonly score: Score, readonly time: number, readonly view: View, readonly colors: Colors, private readonly longest: number, readonly calm = false) {
    this.beat = placeIn(score.beats, time);
    this.bar = placeIn(score.bars, time);
    this.section = score.sections.find(section => time < section.end) ?? score.sections[score.sections.length - 1];
    const starts = chaptersOf(score); this.chapter = Math.max(0, from(starts, time + 1e-9, item => item) - 1);
    this.began = starts[this.chapter]; this.until = starts[this.chapter + 1] ?? Math.max(score.seconds, this.began + 1);
    this.through = clamp((time - this.began) / (this.until - this.began)); this.energy = energyAt(score, time);
  }
  // What this chapter is of a look's `count` kinds, and what the one before it was while the two change over.
  // `is(kind)` is how much of a kind there is now: they always add up to 1.
  // `since(kind)` is the chapter that kind belongs to, for whatever is picked by chapter and must hold until it has gone.
  kinds(count: number, over = 1.6): Kinds {
    const now = kindOf(this.chapter, count, ownOf(this.score)), was = this.chapter ? kindOf(this.chapter - 1, count, ownOf(this.score)) : now, into = this.chapter ? ease((this.time - this.began) / (this.calm ? over * 1.8 : over)) : 1;
    return { now, was, into, is: kind => (kind === now ? into : 0) + (kind === was ? 1 - into : 0), since: kind => (kind !== now && kind === was ? this.chapter - 1 : this.chapter) };
  }
  // The chapter as a number that slides to the next instead of jumping.
  get turning() { return this.chapter ? this.chapter - 1 + ease((this.time - this.began) / 3) : 0; }
  // Counts up through the last bar or so before a new chapter: something is about to happen.
  get build() { return this.until >= this.score.seconds ? 0 : clamp(1 - (this.until - this.time) / 2) ** 2; }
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
