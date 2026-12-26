import type { DrumRow } from '@discobot/engine';
import { familyOf, type Hit, type Note, type Score } from '../song/score';
import { from } from '../draw/frame';

// A song that is still being played: the same Score a finished one has, made from Discobot's messages to
// a guest (its docs/GUEST_PROTOCOL.md). Times are seconds from the first beat, by the clock both pages share.
export type NoteEvent =
  | { kind: 'note'; id: number; note: number; velocity: number; wall: number; durationMs: number }
  | { kind: 'on'; id: number; note: number; velocity: number; wall: number }
  | { kind: 'off'; id: number; wall: number }
  | { kind: 'drum'; id: number; drum: string; velocity: number; wall: number };
export interface Source { id: string; name: string; kind: string }

// How much of what has been played is kept: more than any look shows at once but the record, which has sides.
const KEEP = 200, HELD = 60;
const number = (value: unknown, low: number, high: number) => (typeof value === 'number' && Number.isFinite(value) ? Math.max(low, Math.min(high, value)) : null);

export class LiveSong {
  playing = false;
  private origin = 0;
  private stopped = Infinity;
  private pace: Array<{ time: number; beat: number; bpm: number }> = [];
  private notes: Note[] = [];
  private hits: Hit[] = [];
  private held = new Map<string, Note>();
  private lanes: Array<{ id: number; source: string; name: string }> = [];
  private low = 48; private high = 72; private seeds = 0;
  private made: Score | null = null; private madeAt = -Infinity;
  title = 'Live';

  sources(list: unknown) {
    const lanes = (Array.isArray(list) ? list : []).filter((item): item is Source => typeof item?.id === 'string' && /^synth:\d$/.test(item.id));
    // A lane keeps its place, and so its colour, for as long as it is there.
    this.lanes = lanes.map(item => ({ id: Number(item.id.slice(6)), source: item.id, name: String(item.name).slice(0, 40) })).sort((a, b) => a.id - b.id);
    this.made = null;
  }
  // The time in the song at a moment of the shared clock.
  // When the music stops the picture settles for a moment and then rests as it is.
  at(wall: number) { return this.origin ? Math.max(0, (Math.min(wall, this.stopped + 2500) - this.origin) / 1000) : 0; }

  transport(message: { playing?: unknown; bpm?: unknown; anchorWall?: unknown; anchorBeat?: unknown }, now = performance.timeOrigin + performance.now()) {
    if (message.playing !== true) { if (this.playing) this.stopped = now; this.playing = false; return; }
    const bpm = number(message.bpm, 20, 400), wall = number(message.anchorWall, 0, 1e15), beat = number(message.anchorBeat, 0, 1e9);
    if (bpm === null || wall === null || beat === null) return;
    if (!this.playing || beat === 0) {
      this.playing = true; this.stopped = Infinity; this.origin = wall - beat * 60000 / bpm;
      this.pace = [{ time: 0, beat: 0, bpm }]; this.notes = []; this.hits = []; this.held.clear();
    } else this.pace.push({ time: (wall - this.origin) / 1000, beat, bpm });
    this.made = null;
  }
  events(source: unknown, list: unknown) {
    if (!Array.isArray(list)) return;
    const lane = this.lanes.findIndex(item => item.source === source);
    for (const event of list.slice(0, 500) as Array<Record<string, unknown>>) {
      const wall = number(event?.wall, 0, 1e15), id = `${source}:${event?.id}`;
      if (wall === null) continue;
      const time = (wall - this.origin) / 1000;
      if (event.kind === 'off') { const note = this.held.get(id); if (note) { note.end = Math.max(note.start + 0.03, time); this.held.delete(id); } continue; }
      const velocity = number(event.velocity, 0, 1) ?? 0.7;
      if (event.kind === 'drum') {
        const row = String(event.drum) as DrumRow, hit: Hit = { time, row, family: familyOf(row), strength: velocity, index: 0, seed: this.seeds++ };
        this.hits.splice(from(this.hits, time, item => item.time), 0, hit);
      } else if (lane >= 0 && (event.kind === 'note' || event.kind === 'on')) {
        const midi = number(event.note, 0, 127);
        if (midi === null) continue;
        const note: Note = { start: time, end: event.kind === 'on' ? time + HELD : time + (number(event.durationMs, 10, HELD * 1000) ?? 200) / 1000, midi, velocity, lane, index: 0, seed: this.seeds++ };
        if (event.kind === 'on') this.held.set(id, note);
        this.low = Math.min(this.low, midi); this.high = Math.max(this.high, midi);
        this.notes.splice(from(this.notes, time, item => item.start), 0, note);
      }
    }
    this.made = null;
  }
  // Notes that were sent ahead and will not be played after all, because the music stopped or a lane was muted.
  stop(source: unknown, wall: unknown) {
    const at = number(wall, 0, 1e15), lane = this.lanes.findIndex(item => item.source === source);
    if (at === null) return;
    const time = (at - this.origin) / 1000, ours = (note: Note) => source === null || note.lane === lane;
    this.notes = this.notes.filter(note => !ours(note) || note.start < time);
    for (const note of this.notes) if (ours(note)) note.end = Math.min(note.end, Math.max(note.start + 0.03, time));
    if (source === null) { this.hits = this.hits.filter(hit => hit.time < time); this.held.clear(); }
    this.made = null;
  }

  score(time: number): Score {
    if (this.made && time - this.madeAt < 4 && time >= this.madeAt) return this.made;
    const since = time - KEEP, until = time + 30;
    this.notes = this.notes.filter(note => note.end > since); this.hits = this.hits.filter(hit => hit.time > since);
    this.notes.forEach((note, index) => { note.index = index; }); this.hits.forEach((hit, index) => { hit.index = index; });
    const beats: number[] = [], pace = this.pace.length ? this.pace : [{ time: 0, beat: 0, bpm: 120 }];
    pace.forEach((part, index) => { const next = pace[index + 1]?.beat ?? part.beat + (until - part.time) * part.bpm / 60; for (let beat = Math.ceil(part.beat - 1e-6); beat < next - 1e-6; beat++) beats.push(part.time + (beat - part.beat) * 60 / part.bpm); });
    if (beats.length < 2) beats.push((beats[0] ?? 0) + 0.5, (beats[0] ?? 0) + 1);
    this.madeAt = time;
    // Discobot tells a guest its beats and not its bars, so four beats are called a bar here.
    return this.made = {
      title: this.title, tempo: pace[pace.length - 1].bpm, seconds: until, live: true,
      lanes: this.lanes.map(({ id, name }) => ({ id, name, low: this.low, high: this.high, count: 0 })),
      notes: this.notes, hits: this.hits, sections: [], bars: beats.filter((_, index) => index % 4 === 0), beats, low: this.low, high: this.high,
    };
  }
}
