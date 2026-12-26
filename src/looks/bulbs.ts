import type { Look } from './look';
import { clamp, placeIn, strengthOf } from '../draw/frame';
import { mix, scale, type Rgb } from '../draw/color';

export const bulbs: Look = {
  id: 'bulbs', name: 'Bulb sign', palette: 'sherbet-night', glow: 1.05, shade: 0.35,
  about: 'A fairground sign of coloured bulbs with the tune running across it. Filaments warm quickly and cool slowly, and the border chases the beat.',
  ground: `vec3 ground(vec2 p) {
    float board = floor(p.y * 7.0); vec3 c = mix(uDeep, uBack, 0.35 + 0.5 * noise(vec2(p.x * 2.0 + board * 7.0, p.y * 60.0))) * (0.42 + 0.08 * hash(vec2(board, 3.0)));
    c *= 0.6 + 0.4 * smoothstep(0.0, 0.06, abs(fract(p.y * 7.0) - 0.0)); return c;
  }`,
  paint(p, f) {
    const { view, time, score } = f, rows = view.h > 1.2 ? 40 : 26, gap = (view.h - 0.13) * 2 / rows, columns = Math.floor((view.w - 0.13) * 2 / gap), left = -(columns - 1) / 2 * gap, foot = -(rows - 1) / 2 * gap;
    const perBeat = 4, head = Math.floor(columns * 0.72), clock = Math.floor(f.beat * perBeat), low = 4, tall = rows - low - 1;
    const heat = new Float32Array(columns * rows), tint: Rgb[] = [];
    // What each bulb is showing: the column at `head` is now, the ones to its left are what has been.
    for (const note of f.notes(time - columns / perBeat * 60 / score.tempo * 2, time + 1e-6)) {
      const start = Math.floor(placeIn(score.beats, note.start) * perBeat + 0.02), end = Math.max(start, Math.ceil(placeIn(score.beats, Math.min(time, note.end)) * perBeat - 0.05) - 1), row = low + Math.round(f.height(note.midi) * tall);
      for (let step = start; step <= end; step++) {
        const column = head - (clock - step);
        if (column < 0 || column >= columns) continue;
        const at = row * columns + column, warm = clamp(0.3 + 0.35 * note.velocity + (step === start ? 0.1 : 0) + 1.1 * strengthOf(note, time, 2.5)) * (0.35 + 0.65 * column / head);
        if (warm > heat[at]) { heat[at] = warm; tint[at] = f.lane(note.lane); }
      }
    }
    // The bottom rows are the drums, one kind to a row.
    for (const hit of f.hits(time - columns / perBeat * 60 / score.tempo * 2, time + 1e-6)) {
      const column = head - (clock - Math.floor(placeIn(score.beats, hit.time) * perBeat + 0.02)), row = hit.family === 'kick' ? 0 : hit.family === 'snare' ? 1 : 2;
      if (column < 0 || column >= columns) continue;
      const at = row * columns + column, warm = clamp((0.3 + 0.7 * Math.exp(-(time - hit.time) * 4)) * (0.5 + 0.5 * hit.strength)) * (0.35 + 0.65 * column / head);
      if (warm > heat[at]) { heat[at] = warm; tint[at] = f.colors.hit; }
    }
    const glass = scale(mix(f.colors.deep, f.colors.ink, 0.2), 0.32), size = gap * 0.31;
    for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) {
      if (row === 3) continue;
      const x = left + column * gap, y = foot + row * gap, at = row * columns + column, warm = heat[at];
      p.disc(x, y, size, warm > 0.01 ? mix(glass, scale(tint[at], 1.5), warm) : glass);
      if (warm > 0.01) { p.disc(x, y, size * 0.5, mix(tint[at], f.colors.ink, 0.6), warm * 0.9, size * 0.35); p.glow(x, y, gap * (0.9 + 1.5 * warm), tint[at], warm * warm * 0.55); }
      else p.disc(x - size * 0.3, y + size * 0.3, size * 0.2, f.colors.ink, 0.12, size * 0.1);
    }
    // The border: every third bulb, moving on with each half beat.
    const kick = f.pulse('kick', 4), step = Math.floor(f.beat * 2), across = Math.round(view.w * 2 / 0.085), down = Math.round(view.h * 2 / 0.085);
    for (let at = 0; at < (across + down) * 2; at++) {
      const side = at < across ? 0 : at < across + down ? 1 : at < across * 2 + down ? 2 : 3, along = side === 0 ? at / across : side === 1 ? (at - across) / down : side === 2 ? (at - across - down) / across : (at - across * 2 - down) / down;
      const w = view.w - 0.045, h = view.h - 0.045, x = side === 0 ? -w + along * 2 * w : side === 1 ? w : side === 2 ? w - along * 2 * w : -w, y = side === 0 ? h : side === 1 ? h - along * 2 * h : side === 2 ? -h : -h + along * 2 * h, lit = (at - step) % 3 === 0 ? 1 : 0.12 + 0.35 * kick;
      p.disc(x, y, 0.02, mix(glass, scale(f.lane(1), 1.5), lit)); p.glow(x, y, 0.075, f.lane(1), lit * 0.4);
    }
  },
};
