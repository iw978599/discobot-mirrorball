import type { Look } from './look';
import { SHAPE } from '../draw/painter';
import { chance, clamp, ease, onceFor, ownOf, placeIn, spring, type Frame } from '../draw/frame';
import { mix } from '../draw/color';
import { knocks, moves } from '../draw/lens';
import type { Painter } from '../draw/painter';

const PAGE = 2;
// How a sheet is laid out: along it, round a clock, or along it and folded so that its other half says the same.
const ALONG = 0, CLOCK = 1, FOLDED = 2;
const layoutOf = (number: number, own: number) => { const pick = chance(number, 41 + own); return number === 0 || pick < 0.36 ? ALONG : pick < 0.7 ? CLOCK : FOLDED; };

// A page of two bars: time runs along the picture's longer side, pitch across it, and every note is a
// piece of paper put down where it falls.
function page(p: Painter, f: Frame, number: number, slideX: number, slideY: number) {
  const { score, view, time } = f, wide = view.w >= view.h, long = wide ? view.w : view.h, short = wide ? view.h : view.w;
  const rows = 9, cell = short * 2 / (rows + 1), columns = Math.max(rows, Math.round(long * 2 / cell) - 1), dx = slideX, dy = slideY, layout = layoutOf(number, ownOf(score));
  const start = score.bars[Math.min(score.bars.length - 1, number * PAGE)], end = score.bars[Math.min(score.bars.length - 1, (number + 1) * PAGE)];
  if (!(end > start)) return;
  const section = score.sections.find(item => start < item.end - 1e-6) ?? score.sections[0];
  const tint = f.lane([4, 3, 2, 0, 1][((section?.index ?? 0) + number) % 5]), dyed = number > 0 && chance(number, 42) < 0.45, sheet = dyed ? mix(f.colors.back, f.lane(Math.floor(chance(number, 43) * 5)), 0.34 + 0.3 * chance(number, 44)) : number % 2 ? mix(f.colors.back, f.colors.deep, 0.55) : f.colors.back;
  // Paper filmed a picture at a time, eight a second: nothing in it is ever quite still.
  const shot = Math.floor(time * 8), shake = (seed: number, by: number) => (f.calm ? 0.2 : 0.35 + 0.65 * f.energy) * by * (chance(seed, shot + 3000) - 0.5), beat = f.pulse('kick', 8) * (f.calm ? 0.3 : 0.4 + 0.6 * f.energy);
  if (slideX || slideY) p.box(dx + 0.03, dy - 0.02, view.w, view.h, 0, [0, 0, 0], 0.25, 0.06);
  p.box(dx, dy, view.w, view.h, 0, sheet);
  const at = (along: number, across: number) => layout === CLOCK ? round(along, across) : line(along, across), round = (along: number, across: number) => { const a = Math.PI / 2 - along * Math.PI * 2 - (f.calm ? 0 : 0.03 * (time - start)), r = short * (0.3 + 0.62 * across); return { x: Math.cos(a) * r * (wide ? 1.25 : 1) + dx, y: Math.sin(a) * r * (wide ? 1 : 1.25) + dy }; }, line = (along: number, across: number) => (wide ? { x: (along - 0.5) * columns * cell + dx, y: (across - 0.5) * (rows - 1) * cell + dy } : { x: (across - 0.5) * (rows - 1) * cell + dx, y: -(along - 0.5) * columns * cell + dy });

  // One big shape for the scene, which the kick pushes.
  const kick = f.pulse('kick', 7), big = line(0.2 + 0.6 * chance(number, 1), 0.3 + 0.4 * chance(number, 2)), size = short * (0.62 + 0.25 * chance(number, 3)) * (1 + 0.09 * kick), kind = Math.floor(chance(number, 4) * 5), roll = Math.floor(f.beat) * (number % 2 ? 1 : -1) * Math.PI / 4 * ease((f.beat % 1) * 3), turn0 = Math.floor(chance(number, 5) * 4) * Math.PI / 2 + (chance(number, 6) > 0.5 ? (Math.floor(f.beat) - 1 + ease((f.beat % 1) * 4)) * Math.PI / 8 : 0);
  // Rays from it, or stripes across the sheet, on some.
  if (chance(number, 45) < 0.35) for (let ray = 0; ray < 16; ray += 2) { const a = ray / 16 * Math.PI * 2 + roll * 0.25, long = 2.6 * short + 1; p.turned(big.x + Math.cos(a) * long / 2, big.y + Math.sin(a) * long / 2, long / 2, long * 0.13, a + Math.PI, SHAPE.polygon, 3, 0, mix(sheet, tint, 0.16), 1); }
  else if (chance(number, 45) < 0.6) for (let stripe = -7; stripe <= 7; stripe++) p.turned(dx + (stripe * 0.46 + (f.beat * 0.06) % 0.46) * 1.1, dy, 0.1, 3, chance(number, 46) > 0.5 ? 0.5 : -0.5, SHAPE.box, 0, 0, mix(sheet, tint, 0.15), 1);
  if (kind === 0) p.disc(big.x, big.y, size, mix(sheet, tint, 0.42)); else if (kind === 3) for (let ring = 4; ring > 0; ring--) p.disc(big.x + shake(ring, 0.02), big.y, size * ring / 4 * (1 + 0.1 * kick * ring / 4), mix(sheet, tint, ring % 2 ? 0.12 : 0.45)); else if (kind === 4) p.turned(big.x, big.y, size * 1.1, size * 1.1, turn0, SHAPE.star, 0.5, 0, mix(sheet, tint, 0.42), 1); else p.turned(big.x, big.y, size, kind === 1 ? size / 2 : size, turn0, kind === 1 ? SHAPE.half : SHAPE.quarter, 0, 0, mix(sheet, tint, 0.42), 1);

  const hits = f.hits(start, Math.min(end, time + 1e-6)).filter(hit => hit.time < end - 1e-6);
  for (const hit of hits) {
    const along = (hit.time - start) / (end - start), grown = spring(time - hit.time, 14);
    if (hit.family === 'snare') { const middle = at(along, 0.5), w = cell * 0.045 * grown; if (layout === CLOCK) { const inner = at(along, 0), outer = at(along, 1.15); p.line(inner.x, inner.y, outer.x, outer.y, w * 1.6, f.colors.ink, 0.9); } else if (wide) p.box(middle.x, middle.y, w, short * 1.1, 0, f.colors.ink, 0.9); else p.box(middle.x, middle.y, short * 1.1, w, 0, f.colors.ink, 0.9); }
    else if (hit.family === 'hat') { const spot = at(along, 1.03); p.disc(spot.x, spot.y, cell * 0.075 * grown * (0.5 + 0.5 * hit.strength), f.colors.ink); }
    else if (hit.family === 'kick') { const spot = at(along, -0.03); p.turned(spot.x, spot.y, cell * 0.2 * grown, cell * 0.2 * grown, 0, SHAPE.half, 0, 0, f.colors.ink, 1); }
    else { const spot = at(along, 0.02 + 0.96 * chance(hit.seed, 2)); p.turned(spot.x, spot.y, cell * 0.22 * grown, cell * 0.22 * grown, chance(hit.seed, 3) * 3, SHAPE.star, 0.55, 0, f.colors.ink, 1); }
  }
  // Pencil marks where paper is still to come, so a sheet is laid out from its first beat.
  for (const note of f.notes(Math.max(start, time), end)) {
    if (note.start >= end - 1e-6) continue;
    const spot = at(Math.round((note.start - start) / (end - start) * columns * 2) / (columns * 2), Math.round(f.height(note.midi) * (rows - 1)) / (rows - 1));
    p.ring(spot.x, spot.y, cell * 0.2, 0.0035, f.colors.ink, 0.22);
  }
  for (const note of f.notes(start, Math.min(end, time + 1e-6))) {
    if (note.start >= end - 1e-6) continue;
    const along = Math.round((note.start - start) / (end - start) * columns * 2) / (columns * 2), across = Math.round(f.height(note.midi) * (rows - 1)) / (rows - 1), spot = at(along, across), age = time - note.start, grown = spring(age, 12);
    const color = f.lane(note.lane), held = time < note.end ? 1 : 0, s = cell * (0.36 + 0.2 * note.velocity) * grown * (1 + 0.14 * beat + 0.12 * held * Math.abs(Math.sin(age * 9))), turn = Math.floor(chance(note.seed, 1) * 4) * Math.PI / 2, settle = (1 - ease(age * 5)) * 0.5 + shake(note.seed, 0.14 + 0.3 * held), cells = (note.end - note.start) / (end - start) * columns;
    const shape = note.lane % 5, shade = 0.02 * grown;
    const cut = (x: number, y: number, tone: typeof color, alpha: number, soft: number) => {
      if (shape === 0) p.turned(x, y, s, s, turn + settle, SHAPE.quarter, 0, soft, tone, alpha);
      else if (shape === 1) p.disc(x, y, s * 0.92, tone, alpha, soft);
      else if (shape === 2) { const reach = Math.max(s, Math.min(cells, 8) * cell / 2 * ease(age / Math.max(0.12, note.end - note.start))); if (layout === CLOCK) { const a = -along * Math.PI * 2 + shake(note.seed, 0.1); p.turned(x, y, Math.min(reach, cell * 1.3), s * 0.42, a, SHAPE.box, s * 0.42, soft, tone, alpha); } else if (wide) p.box(x + reach - s, y, reach, s * 0.42, s * 0.42, tone, alpha, soft); else p.box(x, y - reach + s, s * 0.42, reach, s * 0.42, tone, alpha, soft); }
      else if (shape === 3) p.turned(x, y, s * 1.1, s * 1.1, turn + settle, SHAPE.polygon, 3, soft, tone, alpha);
      else p.ring(x, y, s * 0.75, s * 0.42, tone, alpha, soft);
    };
    const jx = spot.x + shake(note.seed + 7, 0.012), jy = spot.y + shake(note.seed + 9, 0.012), done = time < note.end ? color : mix(color, sheet, 0.12 * clamp((time - note.end) * 2));
    cut(jx + shade, jy - shade, [0, 0, 0], 0.16, 0.012); cut(jx, jy, done, 1, 0);
    // The fold: the same piece the other side of the middle.
    if (layout === FOLDED) { const ox = 2 * dx - jx, oy = 2 * dy - jy; cut(ox + shade, oy - shade, [0, 0, 0], 0.16, 0.012); cut(ox, oy, mix(done, tint, 0.35), 1, 0); }
  }
  // Scraps thrown up by the snare and the cymbals.
  for (const hit of f.hits(Math.max(start, time - 1.6), Math.min(end, time + 1e-6))) {
    if (hit.family !== 'snare' && hit.family !== 'cymbal') continue;
    const age = time - hit.time, many = Math.round((hit.family === 'cymbal' ? 26 : 9) * (0.4 + 0.6 * f.energy) * (f.calm ? 0.4 : 1)), ox = (chance(hit.seed, 51) - 0.5) * view.w * 1.4 + dx;
    for (let one = 0; one < many; one++) { const x = ox + (chance(hit.seed, one + 60) - 0.5) * 1.5 * age, y = -view.h * 0.5 + (1.5 + 1.3 * chance(hit.seed, one + 90)) * age - 1.7 * age * age + dy, s = (0.014 + 0.02 * chance(hit.seed, one + 120)) * clamp((1.6 - age) * 4); if (s > 0.001) p.turned(x, y, s, s * 0.6, shot * 0.6 + one, one % 3 ? SHAPE.box : SHAPE.polygon, one % 3 ? 0 : 3, 0, f.lane(one), 1); }
  }
}

export const cutouts: Look = {
  id: 'cutouts', name: 'Cut paper', palette: 'riviera', glow: 0, film: 0, grain: 0.03, shade: 0.08,
  about: 'Scissors and coloured paper. Every two bars are a new sheet, each synth has a shape of its own, and notes are put down where they fall: in lines, round a clock, or folded in half. It is filmed a picture at a time, so nothing keeps still.',
  camera: f => { const shot = Math.floor(f.time * 8) / 8, move = moves(f, { far: 0.24, lean: 0.28, punch: 0.02 }); return f.calm ? move : { ...move, turn: move.turn + 0.008 * Math.sin(shot * 37), x: move.x + 0.004 * Math.sin(shot * 53), y: move.y + 0.004 * Math.sin(shot * 71) }; },
  // Colours printed a little out of line on the snare, and a new set of inks each chapter.
  lens: f => ({ ...knocks(f, { split: 0.009, shock: 0.05 }), hue: (f.calm ? 0.5 : 1) * 0.9 * Math.sin(f.turning * 1.3) }),
  paint(p, f) {
    const pages = Math.max(1, Math.ceil(onceFor(f.score, 'bars', () => f.score.bars.length - 1) / PAGE)), number = Math.min(pages - 1, Math.floor(placeIn(f.score.bars, f.time) / PAGE));
    const start = f.score.bars[number * PAGE], turn = ease((f.time - start) / 0.28), way = Math.floor(chance(number, 47) * 4), sx = [1, -1, 0, 0][way] * f.view.w * 2.5, sy = [0, 0, 1, -1][way] * f.view.h * 2.5;
    if (number > 0 && turn < 1) page(p, f, number - 1, -sx * 0.18 * turn, -sy * 0.18 * turn);
    if (number > 0) page(p, f, number, sx * (1 - turn), sy * (1 - turn)); else page(p, f, number, 0, 0);
  },
};
