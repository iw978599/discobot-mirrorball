import type { Look } from './look';
import { SHAPE } from '../draw/painter';
import { clamp, onceFor, placeIn, strengthOf } from '../draw/frame';
import { mix, rgb, scale } from '../draw/color';
import { SCENE_HEX } from './scenes';

const RIM = 0.9, LABEL = 0.33, INNER = 0.38, NEEDLE = 0.62;
// Live, nobody knows how long the song will be: the record is turned over every so many bars.
const SIDE = 48;

export const record: Look = {
  id: 'record', name: 'Pressed', palette: 'ember', glow: 0.42, shade: 0.3,
  about: 'The whole song pressed into a record, one turn to a bar. Every note is a mark in its groove, and the needle finds each one as it sounds.',
  ground: `vec3 ground(vec2 p) {
    float grain = fbm(vec2(p.x * 1.4, p.y * 22.0)) * 0.6 + noise(vec2(p.x * 6.0, p.y * 160.0)) * 0.25;
    vec3 c = mix(uDeep, uBack, 0.25 + 0.6 * grain);
    float d = length(p - vec2(0.03, -0.05)); c *= mix(0.35, 1.0, smoothstep(0.86, 1.12, d));
    return c + uHit * uKick * 0.03 * smoothstep(1.6, 0.8, d);
  }`,
  paint(p, f) {
    const { score, time, view } = f, places = onceFor(score, 'bar-places', () => ({ notes: score.notes.map(note => placeIn(score.bars, note.start)), ends: score.notes.map(note => placeIn(score.bars, note.end)), hits: score.hits.map(hit => placeIn(score.bars, hit.time)) }));
    const bars = score.live ? SIDE : Math.max(1, score.bars.length - 1), side = score.live ? Math.floor(f.bar / SIDE) * SIDE : 0, lean = view.w > 1.3 ? -0.22 : 0, cx = lean, cy = view.h > 1.3 ? 0.12 : 0, size = 1 + 0.008 * f.pulse('kick');
    const groove = (RIM - 0.03 - INNER) / bars, radius = (bar: number) => (RIM - 0.02 - groove * (bar - side + 0.5)) * size;
    const turn = (bar: number) => NEEDLE + (bar - f.bar) * Math.PI * 2;
    const vinyl = f.colors.light ? mix(f.colors.ink, [0, 0, 0], 0.4) : scale(f.colors.back, 0.22);
    p.disc(cx, cy, RIM * size, vinyl);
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
