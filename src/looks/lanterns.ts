import type { Look } from './look';
import { SHAPE } from '../draw/painter';
import { chance, clamp, ease, strengthOf } from '../draw/frame';
import { mix, scale } from '../draw/color';
import { knocks, moves } from '../draw/lens';

const LIFE = 15;
// What the lanterns do: rise, whirl round, answer the fireworks, make a dragon, or climb under the northern lights.
const WHIRL = 1, SHOW = 2, DRAGON = 3, LIGHTS = 4;

export const lanterns: Look = {
  id: 'lanterns', name: 'Lanterns', palette: 'moonlit-lake', glow: 1, shade: 0.4, modes: 5,
  about: 'Paper lanterns let go over a lake, one for every note, low notes to the left and high to the right. The kick rings the water and the snare is far-off fireworks. Later they whirl, fly as a dragon, or climb under the northern lights while the sky fills with fireworks.',
  camera: f => { const { is } = f.kinds(5), move = moves(f, { far: 0.26, lean: 0.08, punch: 0.014 }); return { ...move, zoom: move.zoom + 0.22 * is(LIGHTS) + 0.1 * is(WHIRL), y: move.y + f.view.h * (0.13 * is(LIGHTS) + 0.06 * is(WHIRL)) }; },
  lens: f => { const { is } = f.kinds(5), calm = f.calm ? 0.4 : 1; return { ...knocks(f, { split: 0.006, shock: 0.07 }), echo: calm * (0.16 * is(WHIRL)), echoTurn: 0.1 * is(WHIRL), swirl: calm * (0.35 * is(WHIRL) * Math.sin(f.bar * 0.5) + 0.35 * f.build), melt: calm * 0.012 * is(LIGHTS), hue: calm * 0.5 * Math.sin(f.turning * 1.9) }; },
  ground: `vec3 ground(vec2 p) {
    float shore = -uView.y * 0.42, up = (p.y - shore) / (uView.y - shore);
    vec3 sky = mix(mix(uDeep, uLane[0], 0.10) * 1.1, uBack * 0.55, smoothstep(0.0, 0.8, up));
    vec2 cell = floor(p * 120.0); sky += uInk * step(0.9975, hash(cell)) * (0.3 + 0.5 * uHat * step(0.5, hash(cell + 9.0))) * smoothstep(0.1, 0.5, up);
    float air = uTime * 0.16, sway = p.x * 0.9 + 0.45 * sin(p.x * 1.9 + air * 1.7) + noise(vec2(p.x * 1.7, air * 2.0)); float curtain = pow(0.5 + 0.5 * sin(sway * 4.5 + air * 2.0), 2.0) * (0.65 + 0.35 * noise(vec2(p.x * 22.0, air * 5.0)));
    sky += mix(vec3(0.05, 0.75, 0.42), mix(uLane[3], uLane[2], 0.4), clamp(up * 1.5 - 0.2 + 0.3 * sin(sway), 0.0, 1.0)) * curtain * smoothstep(0.08, 0.35, up) * smoothstep(1.05, 0.4, up) * (0.04 + 0.6 * is(4.0) * (0.45 + 0.8 * uEnergy));
    float ridge = shore + (0.10 + 0.13 * fbm(vec2(p.x * 1.3 + 5.0, 1.0))) * uView.y, near = shore + (0.02 + 0.10 * fbm(vec2(p.x * 2.7 + 11.0, 7.0))) * uView.y;
    if (p.y < ridge) sky = mix(uDeep, uBack, 0.55) * 0.55; if (p.y < near) sky = uBack * 0.30;
    if (p.y > shore) return sky;
    float d = shore - p.y, ripple = sin(p.y * 60.0 / (0.25 + d) + uTime * 1.1 + noise(vec2(p.x * 3.0, uTime * 0.3)) * 5.0) * 0.5 + 0.5;
    vec3 water = mix(uDeep * 0.55, uBack * 0.35, smoothstep(0.0, 0.7, d)); water += vec3(0.05, 0.6, 0.38) * curtain * is(4.0) * 0.16 * (0.4 + 0.6 * ripple); return water * (0.75 + 0.35 * ripple * noise(vec2(p.x * 5.0, p.y * 40.0)));
  }`,
  paint(p, f) {
    const { view, time } = f, shore = -view.h * 0.42, wide = view.w * 0.86, { is } = f.kinds(5), show = is(SHOW), whirl = is(WHIRL), dragon = is(DRAGON), calm = f.calm ? 0.5 : 1;
    // Fireworks behind the hills for the snare.
    for (const hit of f.hits(time - 1.8, time + 1e-6)) {
      if (hit.family !== 'snare' && hit.family !== 'cymbal' && !(hit.family === 'kick' && chance(hit.seed, 9) < show)) continue;
      const age = time - hit.time, big = (hit.family === 'cymbal' ? 1.7 : 1) * (1 + 1.1 * show + 0.5 * f.energy) * (0.8 + 0.5 * chance(hit.seed, 8)), kind = chance(hit.seed, 10), x = (chance(hit.seed, 1) - 0.5) * 2 * view.w * 0.85, y = shore + view.h * (0.42 + 0.35 * chance(hit.seed, 2)), open = 1 - Math.exp(-age * 5), color = f.lane(Math.floor(chance(hit.seed, 3) * 5)), alive = Math.exp(-age * (2.6 - 0.8 * show)) * hit.strength;
      for (let spark = 0; spark < 22; spark++) { const a = spark / 22 * 6.2832 + chance(hit.seed, 4), r = open * 0.15 * big * (kind < 0.35 ? 1 : kind < 0.7 ? (spark % 2 ? 1 : 0.55) : 0.7 + 0.35 * Math.sin(a * 5)), sx = x + Math.cos(a) * r, sy = y + Math.sin(a) * r - age * age * 0.03; p.line(x + Math.cos(a) * r * 0.75, y + Math.sin(a) * r * 0.75 - age * age * 0.025, sx, sy, 0.0045 * big ** 0.5, color, alive, 0.001, 1); p.disc(sx, sy, 0.0055 * big ** 0.5, f.colors.hit, alive, 0.001, 1); }
      p.glow(x, y, 0.5 * big, color, alive * 0.3); const under = shore - (y - shore) * 0.42; if (under > -view.h) p.quad(x, under, 0.2 * big, 0, 0, 0.05 * big, SHAPE.glow, 0, 0, color, alive * 0.5, 1);
    }
    // The kick rings the water.
    for (const hit of f.hits(time - 2.4, time + 1e-6)) {
      if (hit.family !== 'kick' && hit.family !== 'tom') continue;
      const age = time - hit.time, x = (chance(Math.floor(hit.seed / 4), 5) - 0.5) * view.w * 1.2, y = shore - (view.h + shore) * (0.3 + 0.4 * chance(Math.floor(hit.seed / 4), 6));
      for (const ring of [0, 0.22]) { const r = (age - ring) * 0.42; if (r > 0.01) p.quad(x, y, r, 0, 0, r * 0.2, SHAPE.ring, 0.0022, 0.002, f.colors.ink, Math.exp(-age * 1.7) * 0.5 * hit.strength, 0.8); }
    }
    const flying = f.notes(time - LIFE, time + 1e-6);
    for (const note of flying) {
      const age = time - note.start, lift = age * 0.075 + 0.05 * (1 - Math.exp(-age * 2.2)) + 0.0042 * age * age, far = 0.55 + 0.45 * chance(note.seed, 7), size = (0.021 + 0.022 * note.velocity + 0.009 * clamp(note.end - note.start, 0, 2)) * far * ease(age * 6) * (view.h > 1.3 ? 1.15 : 1);
      let x = (f.height(note.midi) - 0.5) * 2 * wide * 0.86 + (chance(note.seed, 1) - 0.5) * 0.3 + Math.sin(age * 0.5 + note.seed) * 0.025 * age * 0.4 + age * 0.012, y = shore + 0.015 + lift * (0.75 + 0.5 * chance(note.seed, 2)) * view.h * (1 + 0.35 * is(LIGHTS)); const lit = strengthOf(note, time, 1.1), fade = clamp((LIFE - age) / 5), color = f.lane(note.lane), sway = Math.sin(age * 0.9 + note.seed * 1.7) * 0.09;
      // Round and round, further out the longer it has been up; or one behind the other along the back of a dragon.
      if (whirl > 0.001) { const a = note.seed * 0.61 + age * (0.95 - age * 0.02) * calm + f.bar * 0.2, r = 0.1 + age * 0.085; x += (Math.cos(a) * r * Math.min(1.5, view.w) - x) * whirl; y += (view.h * 0.22 + Math.sin(a) * r * 0.78 - y) * whirl; }
      if (dragon > 0.001) { const s = age * 0.34 * (0.7 + 0.3 * calm), way = Math.floor(f.chapter / 2) % 2 ? 1 : -1, dx = way * (view.w * 0.8 - s), dy = view.h * 0.22 + Math.sin(s * 3.1 - time * 1.1 * calm) * view.h * 0.3 + (f.height(note.midi) - 0.5) * 0.18 * Math.min(1, view.h); x += (dx - x) * dragon; y += (dy - y) * dragon; }
      y += 0.02 * f.pulse('kick', 6) * Math.sin(note.seed * 2.4);
      if (y > view.h + 0.1) continue;
      const warm = mix(color, f.colors.hit, 0.25 + 0.4 * lit), shine = (0.55 + 0.75 * lit) * fade, c = Math.cos(sway), s = Math.sin(sway);
      p.glow(x, y, size * (3.2 + 2.4 * lit), color, shine * 0.42);
      // The paper: wider at the top, brightest over its flame.
      p.turned(x, y, size * 0.78, size, sway, SHAPE.box, size * 0.42, 0, scale(color, 0.62 + 0.5 * lit), fade);
      p.turned(x + s * size * 0.45, y - c * size * 0.45, size * 0.52, size * 0.42, sway, SHAPE.disc, 0, size * 0.35, scale(warm, 1.5), shine);
      p.turned(x + s * size * 1.02, y - c * size * 1.02, size * 0.5, size * 0.07, sway, SHAPE.box, 0, 0, scale(f.colors.back, 0.6), fade);
      // And its light in the lake, broken by the ripples.
      const under = shore - (y - shore) * 0.42 - 0.012;
      if (under > -view.h) for (let piece = -1; piece <= 1; piece++) { const at = under + piece * size * 0.8; p.quad(x + Math.sin(time * 1.7 + at * 60 + note.seed) * 0.012, at, size * (1.05 - Math.abs(piece) * 0.3), 0, 0, size * 0.2, SHAPE.glow, 0, 0, color, shine * 0.6 * clamp(1.2 - (y - shore)), 1); }
    }
  },
};
