import type { ProjectState } from '@app/services/localService';
import type { DrumRow } from '@discobot/engine';
import { familyOf, type Hit, type Lane, type Note, type Score, type Section } from './score';
import type { Opened } from './sources';

// A finished mix, handed over by Segue in another tab of this site: what is played and when, and its sound.
// Nothing is uploaded and nothing is kept; closing either tab before it has arrived ends it.
export const channelOf = (id: string) => `mirrorball-mix-${id}`;
export const mixId = (hash: string) => /^#mix=([0-9a-f]{16})$/.exec(hash)?.[1] ?? null;
// An MP3 made by LAME begins with this much silence of its own.
const LEAD = 1105 / 44100;

const LONGEST = 4 * 3600, num = (value: unknown, low: number, high: number) => (typeof value === 'number' && Number.isFinite(value) ? Math.max(low, Math.min(high, value)) : null);
const text = (value: unknown, otherwise: string) => (typeof value === 'string' && value.trim() ? value.trim().slice(0, 80) : otherwise);
const list = (value: unknown, most: number): any[] => (Array.isArray(value) ? value.slice(0, most) : []);
const times = (value: unknown, end: number) => [...new Set([0, ...list(value, 60000).map(time => num(time, 0, end)).filter(time => time !== null), end])].sort((a, b) => a - b);
// The page is this site's own, but what it sends is still checked: a picture is drawn from every number of it.
export function readScore(value: unknown): Score | null {
  const input = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>, seconds = num(input.seconds, 1, LONGEST);
  if (seconds === null) return null;
  const lanes = list(input.lanes, 8).map((lane, index): Lane => ({ id: index + 1, name: text(lane?.name, `Synth ${index + 1}`), low: num(lane?.low, 0, 127) ?? 36, high: num(lane?.high, 0, 127) ?? 84, count: num(lane?.count, 0, 1e6) ?? 0 }));
  const notes = list(input.notes, 200000).flatMap((note): Note[] => {
    const start = num(note?.start, 0, seconds), end = num(note?.end, 0, seconds + 30), midi = num(note?.midi, 0, 127), lane = num(note?.lane, 0, lanes.length - 1);
    return start === null || end === null || end <= start || midi === null || lane === null || !lanes.length ? [] : [{ start, end, midi, velocity: num(note.velocity, 0, 1) ?? 0.7, lane: Math.round(lane), index: 0, seed: 0 }];
  }).sort((a, b) => a.start - b.start || a.lane - b.lane || a.midi - b.midi);
  const hits = list(input.hits, 200000).flatMap((hit): Hit[] => { const time = num(hit?.time, 0, seconds); return time === null || !/^\w{1,12}$/.test(String(hit.row)) ? [] : [{ time, row: hit.row as DrumRow, family: familyOf(hit.row), strength: num(hit.strength, 0, 1) ?? 0.7, index: 0, seed: 0 }]; }).sort((a, b) => a.time - b.time);
  notes.forEach((note, index) => { note.index = note.seed = index; }); hits.forEach((hit, index) => { hit.index = hit.seed = index; });
  if (!notes.length && !hits.length) return null;
  // One section to a song, end to end from first to last whatever was sent.
  const starts = list(input.sections, 60).flatMap(section => { const start = num(section?.start, 0, seconds); return start === null ? [] : [{ start, name: text(section.name, 'Song'), color: typeof section.color === 'string' && /^[a-z]{1,10}$/.test(section.color) ? section.color : undefined, bars: num(section.bars, 1, 10000) ?? 1 }]; }).sort((a, b) => a.start - b.start);
  if (!starts.length) starts.push({ start: 0, name: 'Song', color: undefined, bars: 1 });
  const sections = starts.map((section, index): Section => ({ ...section, start: index ? section.start : 0, end: starts[index + 1]?.start ?? seconds, sceneId: `song-${index}`, index })).filter(section => section.end > section.start).map((section, index) => ({ ...section, index }));
  const pitches = notes.map(note => note.midi);
  return { title: text(input.title, 'Mix'), tempo: num(input.tempo, 20, 400) ?? 120, seconds, lanes, notes, hits, sections, bars: times(input.bars, seconds), beats: times(input.beats, seconds), low: pitches.reduce((a, b) => Math.min(a, b), 127), high: pitches.reduce((a, b) => Math.max(a, b), 0) };
}

export function openMix(id: string): Promise<Opened> {
  return new Promise((resolve, reject) => {
    const channel = new BroadcastChannel(channelOf(id)), ask = () => channel.postMessage({ type: 'ready' });
    const over = setTimeout(() => { channel.close(); reject(new Error('The mix did not arrive. Go back to Segue, keep its tab open, and press Watch in Mirrorball again.')); }, 20000);
    channel.onmessage = async ({ data }) => {
      if (data?.type !== 'mix') return;
      clearTimeout(over); channel.postMessage({ type: 'taken' }); channel.close();
      try {
        const score = readScore(data.score);
        if (!score || !(data.sound instanceof Blob)) throw new Error('That mix could not be read.');
        const sound = await new OfflineAudioContext(2, 1, 44100).decodeAudioData(await data.sound.arrayBuffer());
        resolve({ project: { name: score.title } as ProjectState, samples: [], made: { score, sound, lead: LEAD } });
      } catch (cause) { reject(cause); }
    };
    ask();
  });
}
