import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEMO_SONGS, demoSong } from '../src/song/open.ts';
import { heardBars, scoreOf } from '../src/song/score.ts';
import { SynthCore } from '@discobot/engine';
import { renderSynthBars } from '@app/services/wavExport';
import { barTicks, barTimes } from '@app/services/patternLength';
import { barTickScales } from '@app/services/tempoRamp';
import { noteNameToMidi } from '@app/utils/midiExport';
import { songSeconds } from '@app/services/songPlayback';
import { sceneBars } from '@app/services/patternLength';

// Discobot's own export, asked to play each lane, with the synth listening instead of sounding. If its
// timing rules change and this repository's do not follow, this is what says so.
function heard(id: string) {
  const project = demoSong(id), bars = heardBars(project), whole = 240 / project.tempo;
  const times = barTimes(bars.map(bar => bar.signature), whole, bars.map(bar => (bar.tempo ? project.tempo / bar.tempo : 1)),
    bars.map(bar => (bar.rampBar ? barTickScales(bar, project.tempo, bar.rampBar[0], bar.rampBar[1], barTicks(bar.signature)) : undefined)));
  const notes: Array<[number, number, number]> = [], real = SynthCore.prototype.noteOn;
  SynthCore.prototype.noteOn = function (note: any) { notes.push([note.time, noteNameToMidi(note.note)!, note.duration]); };
  try {
    for (const synth of project.synths) {
      const params = (synth as any).shared?.synthParams ?? synth.synthParams;
      renderSynthBars(bars.map(bar => bar.lanes[synth.synthId] ?? []), params, project.tempo, 1, 44100, whole, null, times, [], synth.swing ? project.drumSwing : 0, project.drumSwingGrid,
        bars.some(bar => bar.sounds?.[synth.synthId]) ? bars.map(bar => ({ params: bar.sounds?.[synth.synthId]?.synthParams ?? params, sample: null })) : []);
    }
  } finally { SynthCore.prototype.noteOn = real; }
  return { project, notes: notes.sort((a, b) => a[0] - b[0] || a[1] - b[1]) };
}

for (const { id, name } of DEMO_SONGS) {
  test(`${name}: every note is where the synth plays it`, () => {
    const { project, notes } = heard(id), score = scoreOf(project);
    const drawn = score.notes.map(note => [note.start, note.midi, note.end - note.start]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    assert.ok(notes.length > 20);
    assert.equal(drawn.length, notes.length);
    const random = project.synths.some(synth => synth.synthParams.arpeggiator?.mode === 'random');
    notes.forEach((note, index) => {
      assert.ok(Math.abs(note[0] - drawn[index][0]) < 1e-6, `note ${index} at ${note[0]}, drawn at ${drawn[index][0]}`);
      if (!random) assert.equal(drawn[index][1], note[1]);
    });
    const sceneOf = (sceneId: string) => project.scenes.find(scene => scene.id === sceneId)!;
    const length = songSeconds(project.song, sceneId => sceneBars(sceneOf(sceneId)), project.tempo, sceneId => sceneOf(sceneId).signature, sceneOf);
    assert.ok(Math.abs(score.seconds - length) < 1e-6);
    assert.ok(Math.abs(score.sections.at(-1)!.end - score.seconds) < 1e-6);
    assert.deepEqual(score.bars, [...score.bars].sort((a, b) => a - b));
  });
}
