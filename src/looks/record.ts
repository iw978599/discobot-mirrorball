import type { Look } from './look';
import { SHAPE } from '../draw/painter';
import { chance, clamp, onceFor, placeIn, strengthOf } from '../draw/frame';
import { mix, rgb, scale, turned } from '../draw/color';
import { knocks, moves } from '../draw/lens';
import { SCENE_HEX } from './scenes';

const RIM = 0.9, LABEL = 0.33, INNER = 0.38, NEEDLE = 0.62;
// Live, nobody knows how long the song will be: the record is turned over every so many bars.
const SIDE = 48;

// How it is watched: the whole record, down at the needle, coloured vinyl, folded, and at a slant.
const NEEDLES = 1, COLOUR = 2, FOLDED = 3, SLANT = 4;

export const record: Look = {
  id: 'record', name: 'Pressed', palette: 'ember', glow: 0.5, shade: 0.3, modes: 5,
  about: 'The whole song pressed into a record, one turn to a bar. Every note is a mark in its groove, and the needle finds each one as it sounds. It is watched from above, down at the needle, on coloured vinyl, folded up and at a slant.',
  ground: `vec3 ground(vec2 p) {
    float grain = fbm(vec2(p.x * 1.4, p.y * 22.0)) * 0.6 + noise(vec2(p.x * 6.0, p.y * 160.0)) * 0.25;
    vec3 c = mix(uDeep, uBack, 0.25 + 0.6 * grain);
    float d = length(p - vec2(0.03, -0.05)); c *= mix(0.35, 1.0, smoothstep(0.86, 1.12, d));
    return c + uHit * uKick * 0.03 * smoothstep(1.6, 0.8, d);
  }`,
  camera: f => {
    const { is } = f.kinds(5), move = moves(f, { far: 0.2, lean: 0.25, punch: 0.02 }), calm = f.calm ? 0.5 : 1, close = is(NEEDLES), slant = is(SLANT), lean = f.view.w > 1.3 ? -0.22 : 0, cy = f.view.h > 1.3 ? 0.12 : 0, r = RIM - 0.12 - 0.4 * (f.score.live ? (f.bar / SIDE) % 1 : clamp(f.time / Math.max(1, f.score.seconds)));
    return { zoom: move.zoom + close * (1.1 + 0.5 * f.through) * calm + 0.35 * slant, turn: move.turn * (1 - close) + slant * 0.5 * Math.sin(f.bar * 0.3) * calm - 0.1 * close * Math.sin(f.bar * 0.5), x: move.x * (1 - close) + close * (lean + Math.cos(NEEDLE) * r) + slant * (lean + 0.25 * Math.sin(f.bar * 0.4)), y: move.y * (1 - close) + close * (cy + Math.sin(NEEDLE) * r) + slant * 0.25 * Math.cos(f.bar * 0.4) };
  },
  lens: f => { const { is, since } = f.kinds(5), calm = f.calm ? 0.4 : 1; return { ...knocks(f, { split: 0.007, shock: 0.08 }), folds: [4, 6, 10][Math.floor(chance(since(FOLDED), 15) * 3)], fold: is(FOLDED), foldTurn: f.beat * 0.05 * calm, echo: calm * (0.45 * is(COLOUR) + 0.35 * is(FOLDED)), echoTurn: 0.14, swirl: calm * (0.35 * is(COLOUR) * Math.sin(f.bar * 0.7) + 0.6 * f.build), hue: calm * (0.45 * Math.sin(f.turning * 2.3) + 0.6 * is(FOLDED) * Math.sin(f.bar * 0.5)) }; },
  paint(p, f) {
    const { score, time, view } = f, places = onceFor(score, 'bar-places', () => ({ notes: score.notes.map(note => placeIn(score.bars, note.start)), ends: score.notes.map(note => placeIn(score.bars, note.end)), hits: score.hits.map(hit => placeIn(score.bars, hit.time)) }));
    const bars = score.live ? SIDE : Math.max(1, score.bars.length - 1), side = score.live ? Math.floor(f.bar / SIDE) * SIDE : 0, lean = view.w > 1.3 ? -0.22 : 0, cx = lean, cy = view.h > 1.3 ? 0.12 : 0, size = 1 + 0.008 * f.pulse('kick');
    const groove = (RIM - 0.03 - INNER) / bars, radius = (bar: number) => (RIM - 0.02 - groove * (bar - side + 0.5)) * size;
    const turn = (bar: number) => NEEDLE + (bar - f.bar) * Math.PI * 2;
    const vinyl = f.colors.light ? mix(f.colors.ink, [0, 0, 0], 0.4) : scale(f.colors.back, 0.22);
    p.disc(cx, cy, RIM * size, vinyl);
    // Coloured vinyl: petals, spokes or rings of it, turning with the record and swelling with what each synth plays.
    const { is, since } = f.kinds(5), colour = clamp(is(COLOUR) + 0.6 * is(FOLDED) + 0.12), pressing = Math.floor(chance(since(COLOUR), 16) * 3), loud = f.levels(3);
    for (let piece = 0; piece < 30; piece++) {
      const lane = piece % 5, up = loud[lane] ?? 0.15, a = piece / 30 * Math.PI * 2 + turn(0) * (pressing === 2 ? 0.25 : 1), tone = turned(f.lane(lane), 0.5 * Math.sin(f.bar * 0.7 + piece)), strong = colour * (0.16 + 0.42 * up), long = (RIM - LABEL) / 2, middle = (RIM + LABEL) / 2;
      if (pressing === 0) p.turned(cx + Math.cos(a) * middle, cy + Math.sin(a) * middle, long * 0.98, 0.05 + 0.05 * up, a, SHAPE.petal, 0, 0.006, tone, strong, 0.6);
      else if (pressing === 1) for (let part = 0; part < 6; part++) { const r = LABEL + 0.05 + part / 6 * (RIM - LABEL - 0.08), b = a + part * 0.16; p.disc(cx + Math.cos(b) * r, cy + Math.sin(b) * r, 0.022 + 0.028 * up + part * 0.004, tone, strong * 1.2, 0.006, 0.6); }
      else if (piece < 10) p.ring(cx, cy, LABEL + 0.04 + (piece + ((f.beat * 0.25) % 1)) / 10 * (RIM - LABEL - 0.06), 0.028 + 0.03 * up, tone, strong, 0.008, 0.6);
    }
    // The sheen of the grooves: light held still while the record turns.
    for (const at of [0.9, 0.9 + Math.PI]) for (let spread = -4; spread <= 4; spread++) {
      const a = at + spread * 0.055, middle = (RIM + LABEL) / 2;
      p.turned(cx + Math.cos(a) * middle, cy + Math.sin(a) * middle, (RIM - LABEL) / 2, 0.05, a, SHAPE.beam, 0.5, 0, f.colors.ink, 0.035, 1);
    }
    for (let ring = 0; ring < 26; ring++) p.ring(cx, cy, (LABEL + 0.03 + ring / 26 * (RIM - LABEL - 0.04)) * size, 0.0016, f.colors.ink, 0.05);

    const thick = clamp(groove * 0.62, 0.0032, 0.02);
    // Drums are ticks in the groove, notes are strokes as long as they last.
    score.hits.forEach((hit, index) => {
      if (places.hits[index] < side || places.hits[index] >= side + bars) return;
      const at = places.hits[index], a = turn(at), r = radius(at), played = hit.time <= time, fresh = played ? Math.exp(-(time - hit.time) * 4) : 0;
      if (hit.family === 'hat' && bars > 40 && fresh < 0.02) return;
      p.turned(cx + Math.cos(a) * r, cy + Math.sin(a) * r, thick * (hit.family === 'kick' ? 0.75 : 0.4), thick * 0.42, a, SHAPE.box, 0, 0, f.colors.hit, (played ? 0.24 : 0.1) * hit.strength + fresh * 0.5);
    });
    score.notes.forEach((note, index) => {
      if (places.notes[index] < side || places.notes[index] >= side + bars) return;
      const at = places.notes[index], lasts = Math.min(0.6, places.ends[index] - at), played = note.start <= time, color = f.lane(note.lane);
      const pieces = Math.max(1, Math.ceil(lasts / 0.12)), alpha = played ? 0.5 : 0.17, tone = played ? scale(color, 0.62) : scale(color, 0.5);
      for (let piece = 0; piece < pieces; piece++) {
        const middle = at + lasts * (piece + 0.5) / pieces, r = radius(middle) + (f.height(note.midi) - 0.5) * groove * 0.55;
        p.arc(cx, cy, r, turn(middle), lasts / pieces * Math.PI, thick * 0.6, tone, alpha * (0.45 + 0.55 * note.velocity));
      }
    });
    // What is sounding now lifts off the groove, further out the higher it is.
    for (const note of f.sounding(1.4)) {
      const lit = strengthOf(note, time, 2.6), at = places.notes[note.index], a = turn(at), r = radius(at), color = f.lane(note.lane), out = RIM * size + 0.05 + f.height(note.midi) * 0.3;
      p.glow(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 0.16 * lit + 0.03, color, lit * 0.8);
      p.line(cx + Math.cos(a) * r, cy + Math.sin(a) * r, cx + Math.cos(a) * out, cy + Math.sin(a) * out, 0.003 + 0.004 * lit, color, lit * 0.5);
      p.disc(cx + Math.cos(a) * out, cy + Math.sin(a) * out, 0.014 + 0.03 * lit * (0.4 + 0.6 * note.velocity), mix(color, f.colors.ink, 0.2 * lit), clamp(lit * 1.4));
    }
    // The drums strike sparks from the needle, and the kick sends a ring off the rim.
    for (const hit of f.hits(time - 1.1, time + 1e-6)) {
      const age = time - hit.time, alive = Math.exp(-age * 3.5) * hit.strength, r = radius(Math.min(side + bars, f.bar)), nx = cx + Math.cos(NEEDLE) * r, ny = cy + Math.sin(NEEDLE) * r;
      if (hit.family === 'kick') { p.ring(cx, cy, (RIM + 0.02 + age * 0.75) * size, 0.012 * alive + 0.002, f.lane(hit.seed), alive * 0.7, 0.004, 0.8); continue; }
      const many = hit.family === 'hat' ? 3 : 10; for (let one = 0; one < many; one++) { const a = NEEDLE + 1.2 + (chance(hit.seed, one) - 0.5) * 2.2, out = (0.1 + 0.55 * chance(hit.seed, one + 20)) * (1 - Math.exp(-age * 4)), x = nx + Math.cos(a) * out, y = ny + Math.sin(a) * out - age * age * 0.35; p.line(x, y, x - Math.cos(a) * 0.035 * alive, y - Math.sin(a) * 0.035 * alive, 0.005, mix(f.lane(one), f.colors.hit, 0.6), alive, 0.001, 1); }
    }
    // The label: the song's scenes as slices, turning with it.
    const label = LABEL * size, spin = turn(0);
    p.disc(cx, cy, label, f.colors.light ? f.colors.back : mix(f.colors.deep, f.colors.ink, 0.28)); p.ring(cx, cy, label * 0.62, 0.003, f.colors.ink, 0.35);
    score.sections.forEach(section => {
      const color = section.color && SCENE_HEX[section.color] ? rgb(SCENE_HEX[section.color]) : f.lane(section.index), open = section === f.section;
      const start = section.start / score.seconds, end = section.end / score.seconds, slices = Math.max(1, Math.ceil((end - start) * 90));
      for (let slice = 0; slice < slices; slice++) {
        const a = -(start + (end - start) * (slice + 0.5) / slices) * Math.PI * 2 + 1.57, wide = Math.PI * (end - start) / slices, ring = label * (open ? 0.83 : 0.86);
        p.turned(cx + Math.cos(a) * ring, cy + Math.sin(a) * ring, label * (open ? 0.12 : 0.07), ring * wide * 1.05, a, SHAPE.box, 0, 0, color, time >= section.start + (section.end - section.start) * slice / slices ? 1 : 0.35);
      }
    });
    p.turned(cx + Math.cos(spin) * label * 0.4, cy + Math.sin(spin) * label * 0.4, label * 0.16, label * 0.16, spin, SHAPE.half, 0, 0, f.lane(0), 1);
    p.disc(cx, cy, 0.022, vinyl);
    // The arm, creeping in as the song goes by.
    const r = radius(Math.min(side + bars, f.bar)), nx = cx + Math.cos(NEEDLE) * r, ny = cy + Math.sin(NEEDLE) * r, px = cx + 1.16, py = cy + 0.92, metal = mix(f.colors.ink, f.colors.deep, 0.2);
    p.line(px + 0.02, py - 0.03, nx + 0.02, ny - 0.03, 0.024, [0, 0, 0], 0.35, 0.015);
    p.line(px, py, nx, ny, 0.02, metal);
    p.turned(nx + (px - nx) * 0.05, ny + (py - ny) * 0.05, 0.05, 0.022, Math.atan2(py - ny, px - nx), SHAPE.box, 0.008, 0, f.lane(1), 1);
    p.disc(px, py, 0.075, metal); p.disc(px, py, 0.045, f.colors.deep);
  },
};
