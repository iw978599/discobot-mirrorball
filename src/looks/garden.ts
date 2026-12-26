import type { Look } from './look';
import { SHAPE, type Painter } from '../draw/painter';
import { chance, clamp, ease, spring } from '../draw/frame';
import { mix, rgb, scale, type Rgb } from '../draw/color';
import { knocks, moves } from '../draw/lens';
import { SCENE_HEX } from './scenes';

const SPEED = 0.3;
// The garden's weather, one a chapter.
const DAY = 0, DUSK = 1, NIGHT = 2, STORM = 3, BLOSSOM = 4;

// One flower, `grown` from 0 to a little past 1, looking its lane's own way.
function flower(p: Painter, kind: number, x: number, y: number, size: number, tilt: number, color: Rgb, heart: Rgb, grown: number, open: number) {
  const s = size * grown;
  if (s < 0.002) return;
  if (kind === 0) {
    for (let petal = 0; petal < 9; petal++) { const a = petal / 9 * 6.2832 + tilt; p.turned(x + Math.cos(a) * s * 0.62, y + Math.sin(a) * s * 0.62, s * 0.5, s * 0.21, a, SHAPE.petal, 0, 0, petal % 2 ? color : mix(color, heart, 0.12), 1); }
    p.disc(x, y, s * 0.27, heart);
  } else if (kind === 1) {
    for (const lean of [-0.5, 0.5, 0]) p.turned(x + Math.sin(-lean) * s * 0.35, y + s * 0.5, s * 0.72, s * 0.34, 1.57 + lean * (0.5 + open * 0.6) + tilt * 0.3, SHAPE.petal, 0, 0, lean === 0 ? mix(color, heart, 0.22) : color, 1);
  } else if (kind === 2) {
    p.disc(x, y, s * 0.85, color); p.disc(x, y, s * 0.55, mix(color, heart, 0.35)); p.disc(x, y, s * 0.2, heart);
    for (let dot = 0; dot < 7; dot++) { const a = dot / 7 * 6.2832 + tilt; p.disc(x + Math.cos(a) * s * 0.38, y + Math.sin(a) * s * 0.38, s * 0.055, heart); }
  } else if (kind === 3) {
    for (let bell = 0; bell < 5; bell++) { const side = bell % 2 ? 1 : -1, up = bell * s * 0.42; p.turned(x + side * s * 0.3, y - up + s * 0.4, s * 0.3, s * 0.3, 3.1416 + side * 0.35, SHAPE.half, 0, 0, bell % 2 ? color : mix(color, heart, 0.25), 1); }
  } else {
    for (let head = 0; head < 11; head++) { const a = (head / 10 - 0.5) * 2.5 + 1.57 + tilt * 0.4, r = s * (head % 2 ? 0.95 : 0.7), hx = x + Math.cos(a) * r, hy = y + Math.sin(a) * r; p.line(x, y - s * 0.2, hx, hy, 0.003, scale(color, 0.6)); p.disc(hx, hy, s * 0.15, head % 3 ? color : heart); }
  }
}

export const garden: Look = {
  id: 'garden', name: 'Garden', palette: 'morning', glow: 0.35, film: 0.4, grain: 0.018, shade: 0.2, modes: 5,
  about: 'A flower for every note, as tall as the note is high. Each synth grows its own kind, the drums are the bushes and the grass, and the song leaves a garden behind it. The light changes as it goes: day, dusk, a night of fireflies, a storm, a drift of blossom.',
  ground: `vec3 ground(vec2 p) {
    float up = clamp((p.y / uView.y + 0.55) / 1.5, 0.0, 1.0);
    vec3 c = mix(mix(uDeep, uLane[2], 0.10), uBack, smoothstep(0.0, 0.75, up));
    vec2 sun = vec2(mix(-0.75, 0.75, uProgress) * uView.x, uView.y * (0.12 + 0.55 * sin(uProgress * 3.1416)));
    float d = length(p - sun); vec3 glow = mix(uLane[2], vec3(1.0), 0.35);
    float out_ = 1.0 - is(2.0) - 0.85 * is(3.0); c = mix(c, glow, 0.30 * out_ * exp(-d * 2.2)); c = mix(c, mix(glow, vec3(1.0), 0.4), out_ * smoothstep(0.155, 0.150, d - 0.012 * uKick));
    float cloud = smoothstep(0.52, 0.78, fbm(vec2(p.x * 1.1 + uTime * 0.02, p.y * 3.2 + 4.0))) * smoothstep(0.2, 0.7, up);
    c = mix(c, mix(uBack, vec3(1.0), 0.55), cloud * 0.5);
    c = mix(c, mix(mix(uLane[0], uLane[2], 0.4), uLane[3], smoothstep(0.1, 0.95, up)), 0.62 * is(1.0));
    c = mix(c, uInk * 0.35 + uDeep * 0.12, is(3.0) * (0.45 + 0.35 * fbm(vec2(p.x * 1.4 - uTime * 0.25, p.y * 2.4))));
    vec2 cell = floor(p * 70.0); c += is(2.0) * 6.0 * step(0.994, hash(cell)) * smoothstep(0.25, 0.6, up) * (0.6 + 0.4 * sin(uTime * 3.0 + hash(cell + 3.0) * 6.28));
    return c;
  }`,
  camera: f => { const move = moves(f, { far: 0.6, lean: 0.12, punch: 0.018 }); return { ...move, y: move.y - f.view.h * 0.12 * Math.min(1, (move.zoom - 1) * 2) }; },
  lens: f => {
    const { is } = f.kinds(5), calm = f.calm ? 0.4 : 1, blend = (at: number) => 1 + is(NIGHT) * ([0.13, 0.17, 0.4][at] - 1) + is(DUSK) * ([1, 0.8, 0.82][at] - 1) + is(STORM) * ([0.4, 0.46, 0.58][at] - 1);
    return { ...knocks(f, { split: 0.004, shock: 0.05 }), melt: calm * (0.012 * is(STORM) + 0.02 * is(BLOSSOM) * f.energy), hue: calm * (0.3 * Math.sin(f.turning * 1.7) + 0.35 * is(BLOSSOM)), grade: [blend(0), blend(1), blend(2)] };
  },
  paint(p, f) {
    const { view, time, score } = f, now = view.w * 0.42, base = -view.h * 0.62, back = (now + view.w + 0.6) / SPEED;
    const leaf = mix(rgb('#3f9a4c'), f.colors.light ? f.colors.ink : f.colors.back, 0.4), { is } = f.kinds(5), storm = is(STORM), gust = 1 + 2.2 * storm * (f.calm ? 0.4 : 1) + 0.9 * f.energy, wind = (x: number) => (Math.sin(time * 1.3 + x * 2.2) * 0.5 + Math.sin(time * 0.7 + x * 0.9) * 0.5) * gust - 1.3 * storm, bob = f.pulse('kick', 6) * (0.4 + 0.6 * f.energy);
    const place = (at: number) => now + (at - time) * SPEED;
    // Far hills, slower than the garden.
    for (let hill = 0; hill < 9; hill++) {
      const wide = 0.9 + chance(hill, 2) * 0.7, across = view.w * 2 + 3, x = ((hill * 0.83 - time * SPEED * 0.25) % across + across) % across - view.w - 1.5;
      p.quad(x, base + 0.05, wide, 0, 0, 0.2 + 0.24 * chance(hill, 3), SHAPE.half, 0, 0, mix(f.colors.deep, leaf, 0.22 + 0.2 * chance(hill, 4)), 1);
    }
    // The ground takes its scene's colour, bed by bed.
    const depth = view.h - Math.abs(base) + 0.1, soil = mix(mix(rgb('#5fa34f'), f.colors.lanes[4], 0.08), f.colors.light ? f.colors.ink : f.colors.back, f.colors.light ? 0.18 : 0.5);
    p.box(0, base - depth / 2, view.w + 0.1, depth / 2 + 0.004, 0, soil);
    for (const section of score.sections) {
      const left = Math.max(-view.w - 0.1, place(section.start)), right = Math.min(view.w + 0.1, place(section.end));
      if (right <= left) continue;
      const color = section.color && SCENE_HEX[section.color] ? rgb(SCENE_HEX[section.color]) : f.lane(section.index);
      p.box((left + right) / 2, base - depth / 2, (right - left) / 2 - 0.006, depth / 2 + 0.004, 0, mix(soil, color, 0.08));
    }
    const hits = f.hits(time - back, time + 1e-6), notes = f.notes(time - back, time + 1e-6);
    for (const hit of hits) {
      const x = place(hit.time), age = time - hit.time, grown = spring(age, 11);
      if (hit.family === 'kick') p.quad(x, base + 0.055 * grown, 0.09, 0, 0, 0.06 * grown * (0.6 + 0.4 * hit.strength), SHAPE.half, 0, 0, mix(leaf, f.colors.deep, 0.15 + 0.2 * chance(hit.seed, 5)), 1);
      else if (hit.family === 'snare' || hit.family === 'tom' || hit.family === 'perc') for (let blade = -3; blade <= 3; blade++) p.turned(x + blade * 0.012, base + 0.06 * grown, 0.075 * grown, 0.007, 1.57 - blade * 0.13 + wind(x) * 0.08, SHAPE.petal, 0, 0, mix(leaf, f.colors.lanes[1], 0.25), 1);
    }
    // Grass along the edge, going by with the ground, and in rows down to the front.
    const blades = (row: number, y: number, tall: number, tone: Rgb) => {
      const gap = 0.034 + row * 0.012, first = Math.floor((time * SPEED - view.w - now) / gap) - 1, count = Math.ceil(view.w * 2 / gap) + 3;
      for (let at = first; at < first + count; at++) { const x = now + at * gap - time * SPEED + (chance(at, row + 50) - 0.5) * gap, long = tall * (0.5 + 0.8 * chance(at, row + 60)); p.turned(x, y + long * 0.6, long, 0.0045 + row * 0.0016, 1.57 + (chance(at, row + 70) - 0.5) * 0.7 + wind(x) * 0.1, SHAPE.petal, 0, 0, mix(tone, f.colors.light ? f.colors.back : f.colors.ink, 0.1 * chance(at, row + 80)), 1); }
    };
    blades(0, base - 0.01, 0.035, mix(soil, leaf, 0.6));
    // Back rows first, so a lane's flowers stand behind the next lane's.
    const rows = Math.max(1, score.lanes.length);
    for (let lane = rows - 1; lane >= 0; lane--) {
      const near = 1 - lane / rows * 0.42, color = f.lane(lane), foot = base + 0.015 - depth * 0.42 * (1 - lane / rows) ** 1.4;
      for (const note of notes) {
        if (note.lane !== lane) continue;
        const age = time - note.start, x = place(note.start) + (chance(note.seed, 1) - 0.5) * 0.09;
        const tall = (0.2 + f.height(note.midi) * Math.min(1.12, view.h * 1.02) + chance(note.seed, 2) * 0.17) * near, grown = spring(age, 6), sway = wind(x + lane) * 0.035 * tall + (chance(note.seed, 6) - 0.5) * 0.09;
        const topX = x + sway * grown, topY = foot + tall * grown * (1 - 0.035 * bob * (0.5 + chance(note.seed, 11))), stem = mix(leaf, color, 0.12), midX = x + sway * 0.3 * grown, midY = foot + tall * 0.55 * grown;
        p.line(x, foot, midX, midY, 0.0075 * near, stem); p.line(midX, midY, topX, topY, 0.0065 * near, stem);
        if (tall > 0.3) { const side = chance(note.seed, 9) > 0.5 ? 1 : -1, l = 0.055 * near * ease(age * 3 - 0.3); if (l > 0.004) p.turned(midX + side * l * 0.8, midY - 0.02 + l * 0.4, l, l * 0.34, side > 0 ? 0.5 : 2.64, SHAPE.petal, 0, 0, stem, 1); }
        const size = (0.034 + 0.034 * note.velocity + 0.02 * clamp((note.end - note.start) / 2)) * near * 1.35, ring = time < note.end ? 1 + 0.12 * Math.sin(age * 22) * Math.exp(-age * 3) : 1;
        flower(p, lane % 5, topX, topY, size * ring * (1 + 0.16 * bob), chance(note.seed, 4) * 6.28 + sway, color, f.colors.light ? mix(f.colors.back, [1, 1, 1], 0.6) : f.colors.ink, spring(age - 0.07, 9), ease(age));
      }
    }
    blades(1, base - depth * 0.62, 0.06, mix(soil, f.colors.light ? f.colors.ink : f.colors.back, 0.12)); blades(2, base - depth * 0.95, 0.1, mix(soil, f.colors.light ? f.colors.ink : f.colors.back, 0.28));
    air();
    // The hats are seeds let go into the air.
    for (const hit of f.hits(time - 5, time + 1e-6)) {
      if (hit.family !== 'hat' && hit.family !== 'cymbal') continue;
      const age = time - hit.time, x = place(hit.time) + age * (0.1 + 0.1 * chance(hit.seed, 1)), y = base + 0.1 + Math.sqrt(age) * (0.3 + 0.45 * chance(hit.seed, 2)) + Math.sin(age * 2 + hit.seed) * 0.03;
      p.disc(x, y, (hit.family === 'cymbal' ? 0.012 : 0.0055) * (0.6 + 0.4 * hit.strength), f.colors.light ? mix(f.colors.back, [1, 1, 1], 0.7) : f.colors.hit, clamp((5 - age) / 2) * 0.85);
    }

    // What is in the air: butterflies by day, fireflies at night, rain, and petals on the wind.
    function air() {
      const span = view.w * 2 + 0.6, across = (seed: number, by: number) => (((chance(seed, 201) * span - time * by) % span) + span) % span - view.w - 0.3;
      const day = is(DAY) + is(DUSK) + is(BLOSSOM); if (day > 0.02) for (let one = 0; one < 7; one++) {
        const x = across(one + 20, SPEED * 0.6 + 0.12 * chance(one, 203)), y = base + view.h * (0.35 + 0.75 * chance(one, 204)) + Math.sin(time * 1.9 + one * 2) * 0.09, flap = 0.25 + 0.75 * Math.abs(Math.sin(time * (7 + 3 * f.energy) + one)), s = 0.042 * day * (1 + 0.4 * bob), color = f.lane(one);
        for (const side of [-1, 1]) { p.turned(x + side * s * 0.55 * flap, y + s * 0.35, s * 0.75, s * 0.42 * flap, side > 0 ? 0.8 : 2.34, SHAPE.petal, 0, 0, color, 1); p.turned(x + side * s * 0.4 * flap, y - s * 0.25, s * 0.5, s * 0.34 * flap, side > 0 ? -0.7 : -2.44, SHAPE.petal, 0, 0, mix(color, f.colors.ink, 0.25), 1); } p.line(x, y - s * 0.4, x, y + s * 0.5, 0.005, f.colors.ink);
      }
      const night = is(NIGHT); if (night > 0.02) {
        const mx = view.w * 0.5, my = view.h * 0.55, moon: Rgb = [7.5, 5.6, 2.3]; p.glow(mx, my, 0.75, moon, 0.1 * night); p.disc(mx, my, 0.13, moon, night); p.disc(mx - 0.04, my + 0.03, 0.028, scale(moon, 0.8), night, 0.004); p.disc(mx + 0.045, my - 0.035, 0.036, scale(moon, 0.83), night, 0.004);
        for (let one = 0; one < 60; one++) { const x = across(one + 60, SPEED * (0.6 + 0.5 * chance(one, 205))) + Math.sin(time * 0.9 + one) * 0.08, y = base + view.h * 1.15 * chance(one, 206) ** 1.4 + Math.sin(time * 1.3 + one * 1.7) * 0.05, lit = night * (0.25 + 0.75 * Math.sin(time * 1.7 + one * 2.4) ** 4 + 0.5 * bob), color = scale(mix(f.lane(2), [1, 0.9, 0.25], 0.6), 8); p.glow(x, y, 0.09, color, 0.35 * lit); p.disc(x, y, 0.007, color, clamp(lit), 0.002); }
      }
      if (storm > 0.02) {
        for (let drop = 0; drop < 190; drop++) { const x = across(drop + 300, 1.1 + chance(drop, 207)), fall = (chance(drop, 208) + time * (1.1 + 0.5 * chance(drop, 209))) % 1, y = view.h * (1.1 - 2.2 * fall); p.line(x, y, x + 0.035, y + 0.11, 0.0028, f.colors.light ? mix(f.colors.back, [1, 1, 1], 0.6) : f.colors.ink, storm * 0.5, 0.001); }
        for (const hit of f.hits(time - 0.7, time + 1e-6)) if (hit.family === 'cymbal' || (hit.family === 'snare' && chance(hit.seed, 211) < 0.3)) { const age = time - hit.time, lit = storm * (f.calm ? 0.25 : 0.9) * Math.exp(-age * 6); let x = (chance(hit.seed, 212) - 0.5) * view.w * 1.6, y = view.h; for (let part = 0; part < 9; part++) { const nx = x + (chance(hit.seed, 213 + part) - 0.5) * 0.24, ny = y - (view.h - base) / 9; p.line(x, y, nx, ny, 0.012 - part * 0.001, [6, 6, 7], lit, 0.002); x = nx; y = ny; } p.glow(x, y, 0.5, [1.5, 1.5, 2], lit * 0.6); }
      }
      const blossom = clamp(is(BLOSSOM) + 0.18 * is(DUSK) + 0.35 * storm); if (blossom > 0.02) for (let one = 0; one < 130; one++) {
        if (one / 130 > blossom) break; const x = across(one + 500, SPEED + 0.25 + 0.4 * chance(one, 215) * (1 + storm)), fall = (chance(one, 216) + time * (0.05 + 0.07 * chance(one, 217))) % 1, y = view.h * (1.08 - 2 * fall) + Math.sin(time * 1.4 + one) * 0.07, s = 0.013 + 0.017 * chance(one, 218); p.turned(x, y, s, s * (0.25 + 0.4 * Math.abs(Math.sin(time * 2.4 + one))), time * (one % 2 ? 1.5 : -1.2) + one, SHAPE.petal, 0, 0, mix(f.lane(one % 2 ? 0 : 3), f.colors.light ? [1, 1, 1] : f.colors.ink, 0.45), 0.92);
      }
    }
  },
};
