import type { Look } from './look';
import { SHAPE } from '../draw/painter';
import { chance, clamp, ease, onceFor, placeIn, spring, type Frame } from '../draw/frame';
import { mix } from '../draw/color';
import type { Painter } from '../draw/painter';

const PAGE = 2;

// A page of two bars: time runs along the picture's longer side, pitch across it, and every note is a
// piece of paper put down where it falls.
function page(p: Painter, f: Frame, number: number, slide: number) {
  const { score, view, time } = f, wide = view.w >= view.h, long = wide ? view.w : view.h, short = wide ? view.h : view.w;
  const rows = 9, cell = short * 2 / (rows + 1), columns = Math.max(rows, Math.round(long * 2 / cell) - 1), dx = wide ? slide : 0, dy = wide ? 0 : -slide;
  const start = score.bars[Math.min(score.bars.length - 1, number * PAGE)], end = score.bars[Math.min(score.bars.length - 1, (number + 1) * PAGE)];
  if (!(end > start)) return;
  const section = score.sections.find(item => start < item.end - 1e-6) ?? score.sections[0];
  const tint = f.lane([4, 3, 2][((section?.index ?? 0) + number) % 3]), sheet = number % 2 ? mix(f.colors.back, f.colors.deep, 0.55) : f.colors.back;
  if (slide !== 0) p.box(dx + 0.03, dy - 0.02, view.w, view.h, 0, [0, 0, 0], 0.25, 0.06);
  p.box(dx, dy, view.w, view.h, 0, sheet);
  const at = (along: number, across: number) => (wide ? { x: (along - 0.5) * columns * cell + dx, y: (across - 0.5) * (rows - 1) * cell + dy } : { x: (across - 0.5) * (rows - 1) * cell + dx, y: -(along - 0.5) * columns * cell + dy });

  // One big shape for the scene, which the kick pushes.
  const kick = f.pulse('kick', 7), big = at(0.2 + 0.6 * chance(number, 1), 0.3 + 0.4 * chance(number, 2)), size = short * (0.62 + 0.25 * chance(number, 3)) * (1 + 0.035 * kick), kind = Math.floor(chance(number, 4) * 3);
  if (kind === 0) p.disc(big.x, big.y, size, mix(sheet, tint, 0.42)); else p.turned(big.x, big.y, size, kind === 1 ? size / 2 : size, Math.floor(chance(number, 5) * 4) * Math.PI / 2, kind === 1 ? SHAPE.half : SHAPE.quarter, 0, 0, mix(sheet, tint, 0.42), 1);

  const hits = f.hits(start, Math.min(end, time + 1e-6)).filter(hit => hit.time < end - 1e-6);
  for (const hit of hits) {
    const along = (hit.time - start) / (end - start), grown = spring(time - hit.time, 14);
    if (hit.family === 'snare') { const middle = at(along, 0.5), w = cell * 0.045 * grown; if (wide) p.box(middle.x, middle.y, w, short * 1.1, 0, f.colors.ink, 0.9); else p.box(middle.x, middle.y, short * 1.1, w, 0, f.colors.ink, 0.9); }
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
    const color = f.lane(note.lane), s = cell * (0.36 + 0.2 * note.velocity) * grown, turn = Math.floor(chance(note.seed, 1) * 4) * Math.PI / 2, settle = (1 - ease(age * 5)) * 0.5, cells = (note.end - note.start) / (end - start) * columns;
    const shape = note.lane % 5, shade = 0.02 * grown;
    const cut = (x: number, y: number, tone: typeof color, alpha: number, soft: number) => {
      if (shape === 0) p.turned(x, y, s, s, turn + settle, SHAPE.quarter, 0, soft, tone, alpha);
      else if (shape === 1) p.disc(x, y, s * 0.92, tone, alpha, soft);
      else if (shape === 2) { const reach = Math.max(s, Math.min(cells, 8) * cell / 2 * ease(age / Math.max(0.12, note.end - note.start))); if (wide) p.box(x + reach - s, y, reach, s * 0.42, s * 0.42, tone, alpha, soft); else p.box(x, y - reach + s, s * 0.42, reach, s * 0.42, tone, alpha, soft); }
      else if (shape === 3) p.turned(x, y, s * 1.1, s * 1.1, turn + settle, SHAPE.polygon, 3, soft, tone, alpha);
      else p.ring(x, y, s * 0.75, s * 0.42, tone, alpha, soft);
    };
    cut(spot.x + shade, spot.y - shade, [0, 0, 0], 0.16, 0.012);
    cut(spot.x, spot.y, time < note.end ? color : mix(color, sheet, 0.12 * clamp((time - note.end) * 2)), 1, 0);
  }
}

export const cutouts: Look = {
  id: 'cutouts', name: 'Cut paper', palette: 'riviera', glow: 0, film: 0, grain: 0.03, shade: 0.08,
  about: 'Scissors and coloured paper. Every two bars are a new sheet, each synth has a shape of its own, and notes are put down where they fall.',
  paint(p, f) {
    const pages = Math.max(1, Math.ceil(onceFor(f.score, 'bars', () => f.score.bars.length - 1) / PAGE)), number = Math.min(pages - 1, Math.floor(placeIn(f.score.bars, f.time) / PAGE));
    const start = f.score.bars[number * PAGE], turn = ease((f.time - start) / 0.28), long = Math.max(f.view.w, f.view.h) * 2;
    if (number > 0 && turn < 1) page(p, f, number - 1, -long * 0.18 * turn);
    page(p, f, number, number > 0 ? long * (1 - turn) : 0);
  },
};
