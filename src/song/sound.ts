import type { ProjectState } from '@app/services/localService';
import type { DrumRow, DrumSample, SynthParameters, SynthSample } from '@discobot/engine';
import { renderArrangement, EXPORT_RATE, type ExportArrangement } from '@app/services/wavExport';
import { loadBuiltInWave, loadCymbals, parseWaveBundle } from '@app/services/builtInWaves';
import { heardDrums } from '@app/services/kitMix';
import { drumRowsOf } from '@app/services/drumKits';
import { sampleKey, soundIn } from '@app/services/sceneSounds';
import { toDrumSample } from '@app/services/drumSamples';
import { renderTrackTakes } from '@app/services/trackRender';
import { songSecondsAt } from '@app/services/clipTiming';
import { sceneBars } from '@app/services/patternLength';
import { INSTRUMENT_TYPE, getSample, type SampleRecord } from '@app/services/sampleStore';
import type { Recording } from '@app/services/clipRecordings';
import { heardBars } from './score';

// The song's sound, made by Discobot's own export. A song's imported samples come from the file that was
// opened, or from Discobot's store when it is on this device; nothing is ever written to that store.
// Discobot's renderer pauses the browser's offline render to say how far it is, and not every browser can
// (Firefox cannot). There a pause that never comes is asked for instead: no progress, and the same sound.
if (typeof OfflineAudioContext !== 'undefined' && !OfflineAudioContext.prototype.suspend) OfflineAudioContext.prototype.suspend = () => new Promise<void>(() => undefined);

export interface Missing { samples: number; guests: string[] }

const decode = async (data: ArrayBuffer): Promise<Recording> => {
  const buffer = await new OfflineAudioContext(1, 1, EXPORT_RATE).decodeAudioData(data.slice(0));
  return { rate: buffer.sampleRate, channels: Array.from({ length: Math.min(2, buffer.numberOfChannels) }, (_, channel) => buffer.getChannelData(channel)) };
};

export async function renderSound(project: ProjectState, carried: SampleRecord[], onProgress: (fraction: number) => void): Promise<{ sound: AudioBuffer; missing: Missing }> {
  let samples = 0;
  const found = new Map<string, Promise<SampleRecord | undefined>>(), read = new Map<string, Promise<Recording | null>>();
  const stored = (id: string) => {
    if (!found.has(id)) found.set(id, Promise.resolve(carried.find(sample => sample.id === id) ?? getSample(id).catch(() => undefined)).then(sample => { if (!sample) samples++; return sample; }));
    return found.get(id)!;
  };
  const recording = (id: string) => {
    if (!read.has(id)) read.set(id, stored(id).then(sample => (sample ? decode(sample.data) : null)).catch(() => null));
    return read.get(id)!;
  };
  const single = async (id: string): Promise<DrumSample | null> => { const taken = await recording(id); return taken && toDrumSample(taken.channels, taken.rate); };
  const instrument = async (params: SynthParameters): Promise<SynthSample | null> => {
    if (params.engine !== 'sample' || !params.sample) return null;
    if (params.sample.wave) return loadBuiltInWave(params.sample.wave);
    if (!params.sample.id) return null;
    const sample = await stored(params.sample.id);
    if (sample?.type === INSTRUMENT_TYPE) return [...parseWaveBundle(sample.data).values()][0] ?? null;
    return single(params.sample.id);
  };

  const drumSamples: Partial<Record<DrumRow, DrumSample>> = {}, synthSamples: Record<number, SynthSample> = {}, soundSamples: Record<string, SynthSample> = {};
  for (const row of drumRowsOf(project.drumState)) {
    const id = project.drumState[row]?.sampleId, sample = id && await single(id);
    if (sample) drumSamples[row] = sample;
  }
  for (const synth of project.synths) {
    const sample = await instrument(soundIn(null, synth.synthId, synth));
    if (sample) synthSamples[synth.synthId] = sample;
    for (const scene of project.scenes) {
      const params = scene.sounds?.[synth.synthId]?.synthParams, key = params && sampleKey(params);
      if (!params || !key || key in soundSamples) continue;
      const own = await instrument(params);
      if (own) soundSamples[key] = own;
    }
  }
  const bars = heardBars(project);
  let arrangement: ExportArrangement = {
    tempo: project.tempo, drumState: heardDrums(project.drumState, project.drumKitMix), drumKitId: project.selectedDrumKitId, drumMasterVolume: project.drumMasterVolume,
    drumSwing: project.drumSwing, drumSwingGrid: project.drumSwingGrid, drumFx: project.drumFx, effectsLoop: project.effectsLoop,
    synths: project.synths.map(synth => ({ id: synth.synthId, pattern: synth.pattern, synthParams: soundIn(null, synth.synthId, synth), muted: false, solo: false, swing: synth.swing })),
    bars, ...(project.songAutomation ? { songAutomation: project.songAutomation } : {}),
    drumCymbals: await loadCymbals(project.selectedDrumKitId), drumSamples, synthSamples, soundSamples,
  };
  const tracks = project.audioTracks ?? [];
  if (tracks.some(track => track.clips.length)) {
    const recordings = new Map<string, Recording>();
    for (const id of new Set(tracks.flatMap(track => track.clips.map(clip => clip.sampleId)))) { const taken = await recording(id); if (taken) recordings.set(id, taken); }
    const sceneOf = (id: string) => project.scenes.find(scene => scene.id === id), lengthOf = (id: string) => { const scene = sceneOf(id); return scene ? sceneBars(scene) : 1; };
    const secondsOf = (tick: number) => songSecondsAt(project.song, tick, lengthOf, id => sceneOf(id)?.signature, project.tempo, sceneOf);
    const end = Math.max(0, ...tracks.flatMap(track => track.clips.map(clip => secondsOf(clip.at) + clip.length)));
    const trackTakes = renderTrackTakes(tracks, recordings, secondsOf, Math.ceil(end * EXPORT_RATE), EXPORT_RATE, bars.map(bar => bar.mutes?.kit?.solo === true));
    if (trackTakes.length) arrangement = { ...arrangement, trackTakes };
  }
  const { channels, sampleRate } = await renderArrangement(arrangement, { onProgress });
  const sound = new AudioBuffer({ numberOfChannels: 2, length: channels[0].length, sampleRate });
  channels.forEach((channel, index) => sound.copyToChannel(channel as Float32Array<ArrayBuffer>, index));
  return { sound, missing: { samples, guests: (project.guests ?? []).map(guest => guest.name) } };
}
