import type { Look } from './look';
import { clamp, placeIn, strengthOf } from '../draw/frame';
import { mix, scale, turned, type Rgb } from '../draw/color';
import { chance } from '../draw/frame';
import { knocks, moves } from '../draw/lens';

// What the sign shows: the tune running past, a tower for each pitch, rings from the drums, a spiral, or the tune opening from the middle.
const RUNNING = 0, TOWERS = 1, RINGS = 2, SPIRAL = 3, OPENING = 4;

export const bulbs: Look = {
  id: 'bulbs', name: 'Bulb sign', palette: 'sherbet-night', glow: 1.05, shade: 0.35, modes: 5,
  about: 'A fairground sign of coloured bulbs with the tune running across it. Filaments warm quickly and cool slowly, and the border chases the beat. The sign has other tricks: towers, rings, a spiral, and the tune opening out from the middle.',
  camera: f => moves(f, { far: 0.3, lean: 0.22, punch: 0.025 }),
  lens: f => { const { is } = f.kinds(5), calm = f.calm ? 0.4 : 1; return { ...knocks(f, { split: 0.008, shock: 0.12 }), echo: calm * (0.12 * is(RINGS) + 0.3 * is(SPIRAL)), echoTurn: 0.1 * is(SPIRAL), melt: calm * 0.02 * is(SPIRAL), swirl: calm * 0.5 * f.build, hue: calm * 0.6 * Math.sin(f.turning * 1.7) }; },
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
    const { is } = f.kinds(5), running = is(RUNNING), calm = f.calm ? 0.45 : 1, lanes = Math.max(1, score.lanes.length), levels = f.levels(3), sounding = f.sounding(0.9).map(note => ({ lane: note.lane, high: f.height(note.midi), lit: strengthOf(note, time, 4) })), rings = f.hits(time - 1.6, time + 1e-6).filter(hit => hit.family !== 'hat').map(hit => ({ age: time - hit.time, big: hit.strength * Math.exp(-(time - hit.time) * 1.5), color: turned(f.lane(hit.seed), 0.4), x: hit.family === 'kick' ? 0 : (chance(hit.seed, 1) - 0.5) * view.w * 1.3, y: hit.family === 'kick' ? 0 : (chance(hit.seed, 2) - 0.5) * view.h * 1.3 }));
    const shown = [is(TOWERS), is(RINGS), is(SPIRAL), is(OPENING)], columnHeat = new Float32Array(columns), columnTint: Rgb[] = [];
    if (shown[0] > 0.01) for (const one of sounding) { const middle = Math.round((0.08 + 0.84 * one.high) * (columns - 1)); for (let away = -2; away <= 2; away++) { const at = middle + away, lit = one.lit * (1 - Math.abs(away) * 0.22); if (at >= 0 && at < columns && lit > columnHeat[at]) { columnHeat[at] = lit; columnTint[at] = f.lane(one.lane); } } }
    let trickColor: Rgb = f.colors.hit;
    // How warm a bulb is in whichever tricks are on, leaving its colour in `trickColor`.
    function trick(x: number, y: number, column: number, row: number): number {
      let most = 0; const take = (warm: number, color: Rgb) => { if (warm > most) { most = warm; trickColor = color; } }, r = Math.hypot(x, y), spread = 0.09 + 0.22 * f.energy;
      if (running > 0.01) take(running * (spread + 0.12) * (0.5 + 0.5 * Math.sin(x * 3.2 + Math.sin(y * 4 + f.beat * 0.8) * 1.4 - f.beat * 1.57)) ** 5, f.lane(((Math.floor(y * 2.5 + 40) % lanes) + lanes) % lanes));
      if (shown[0] > 0.01) { const up = columnHeat[column] * (rows - 4) * 0.95, over = up - Math.abs(row - (rows + 4) / 2) * 2; if (over > 0) take(shown[0] * clamp(0.35 + over * 0.12), columnTint[column]); else take(shown[0] * spread * (0.5 + 0.5 * Math.sin(column * 0.6 - f.beat * 1.57 + row * 0.3)) ** 3, f.lane(Math.floor(column / 7) % lanes)); }
      if (shown[1] > 0.01) { for (const ring of rings) { const away = Math.hypot(x - ring.x, y - ring.y) - ring.age * 1.5 * calm - 0.04; take(shown[1] * ring.big * Math.exp(-((away / 0.075) ** 2)) * 1.1, ring.color); } take(shown[1] * (levels[Math.floor(r * 4) % lanes] ?? 0) * 0.5 * (0.5 + 0.5 * Math.cos(r * 16 - f.beat * 3.14)) ** 2, f.lane(Math.floor(r * 4) % lanes)); }
      if (shown[2] > 0.01) { const a = Math.atan2(y, x), arm = a * 3 + r * 7 - f.beat * 1.57 * calm, lane = ((Math.floor((a + Math.PI) / 6.2832 * lanes + f.beat * 0.25) % lanes) + lanes) % lanes; take(shown[2] * (0.5 + 0.5 * Math.sin(arm)) ** 4 * (0.18 + 0.4 * f.energy + 0.6 * (levels[lane] ?? 0)), turned(f.lane(lane), r * 1.2)); }
      if (shown[3] > 0.01) { const out = Math.floor(Math.abs(x) / gap), from = clock - out; const found = opening.get(from * 64 + row); if (found) take(shown[3] * found.warm * (1 - 0.55 * out / columns * 2), found.color); take(shown[3] * spread * 0.7 * (0.5 + 0.5 * Math.cos((Math.abs(x) + Math.abs(y)) * 9 - f.beat * 3.14)) ** 4, f.lane(1)); }
      return clamp(most);
    }
    const opening = new Map<number, { warm: number; color: Rgb }>();
    if (shown[3] > 0.01) for (const note of f.notes(time - columns / perBeat * 60 / score.tempo, time + 1e-6)) { const start = Math.floor(placeIn(score.beats, note.start) * perBeat + 0.02), end = Math.max(start, Math.ceil(placeIn(score.beats, Math.min(time, note.end)) * perBeat - 0.05) - 1), up = Math.round(f.height(note.midi) * tall); for (const row of [low + up]) for (let step = Math.max(start, clock - columns); step <= end; step++) { const warm = clamp(0.4 + 0.4 * note.velocity + strengthOf(note, time, 2.5)), was = opening.get(step * 64 + row); if (!was || was.warm < warm) opening.set(step * 64 + row, { warm, color: f.lane(note.lane) }); } }
    const glass = scale(mix(f.colors.deep, f.colors.ink, 0.2), 0.32), size = gap * 0.31;
    for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) {
      if (row === 3) continue;
      const x = left + column * gap, y = foot + row * gap, at = row * columns + column; let warm = row > 3 ? heat[at] * (is(RUNNING) + 0.25 * (1 - is(RUNNING))) : heat[at];
      if (row > 3) { const other = trick(x, y, column, row); if (other > warm) { warm = other; tint[at] = trickColor; } }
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
