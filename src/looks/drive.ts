import type { Look } from './look';
import { SHAPE } from '../draw/painter';
import { chance, clamp, ease, onceFor, strengthOf } from '../draw/frame';
import type { Score } from '../song/score';
import { mix, scale } from '../draw/color';

// A road at night left on a long exposure. Distance is time: what is far away has not been played yet.
const PACE = 2.6, FAR = 15, NEAR = 0.32, NOW = 1.25;

// How the road turns, ten times a second: each new scene bends it the other way, and so does every eighth bar of a
// long one, hard at first and then easing. `way` is which way the car has come to face.
const STEP = 0.1, STARS = 120;
export interface Road { turn: Float32Array; way: Float32Array }
export function roadOf(score: Score): Road {
  // While a song is being played nobody knows its next scene, so there a turn comes from as far off as can be seen.
  const later = score.live ? (FAR - NOW) / PACE : 0, starts: number[] = [];
  for (const section of score.sections) { const inside = score.bars.filter(bar => bar >= section.start - 1e-6 && bar < section.end - 1e-6); starts.push(section.start + later); for (let bar = 8; bar < inside.length - 3; bar += 8) starts.push(inside[bar] + later); }
  const count = Math.ceil((score.seconds + later + 12) / STEP) + 1, turn = new Float32Array(count), way = new Float32Array(count);
  const bend = (index: number, time: number) => (index < 0 ? 0 : (index % 2 ? 1 : -1) * (0.026 + 0.018 * chance(index, 77)) * (0.35 + 0.65 * Math.exp(-(time - starts[index]) / 5)));
  for (let at = 0, index = -1; at < count; at++) {
    const time = at * STEP; while (index + 1 < starts.length && starts[index + 1] <= time) index++;
    const into = index < 0 ? 1 : ease((time - starts[index]) / 1.6);
    turn[at] = bend(index, time) * into + bend(index - 1, time) * (1 - into); way[at] = at ? way[at - 1] + turn[at] * PACE * STEP : 0;
  }
  return { turn, way };
}
const read = (list: Float32Array, time: number) => { const at = clamp(time / STEP, 0, list.length - 1.001), whole = Math.floor(at); return list[whole] + (list[whole + 1] - list[whole]) * (at - whole); };

export const drive: Look = {
  id: 'drive', name: 'Night drive', palette: 'harbour', glow: 1, shade: 0.4,
  about: 'A road at night on a long exposure. Each synth drives in its own lane, higher notes higher up, and you can see what is coming before it is played. Every new scene turns the road, and the drums light the stars.',
  ground: `vec3 ground(vec2 p) {
    float horizon = uView.y * 0.08, up = (p.y - horizon) / uView.y;
    vec3 sky = mix(mix(uDeep, uLane[1], 0.22) * 1.1, uBack * 0.7, smoothstep(0.0, 0.6, up)); sky += uLane[4] * 0.10 * exp(-up * 9.0);
    float d = max(horizon - p.y, 0.0005); vec3 road = mix(uDeep * 0.42, uBack * 0.30, smoothstep(0.0, 0.4, d)); road *= 0.8 + 0.4 * noise(vec2(p.x / d * 3.0, 1.0 / d * 0.6 + uTime * 6.0));
    for (int i = 0; i < 5; i++) road += uLane[i] * uLevel[i] * 0.012 / (0.12 + d);
    return p.y > horizon ? sky : road;
  }`,
  paint(p, f) {
    const { view, time, score } = f, horizon = view.h * 0.08, eye = 0.52, lens = 0.95 * Math.min(1.15, 0.8 + view.w * 0.25);
    const road = onceFor(score, 'drive-road', () => roadOf(score)), rise = Math.sin(f.bar * 0.23) * 0.004;
    // Where the middle of the road is at each distance: it turns now as it will turn when the car gets there.
    const middle = new Float32Array(62); for (let at = 1, slope = 0; at < 62; at++) { const z = at * 0.25; if (z > NOW) slope += read(road.turn, time + (z - NOW) / PACE) * 0.25; middle[at] = middle[at - 1] + slope * 0.25; }
    const aside = (z: number) => { const at = clamp(z * 4, 0, 60.999), whole = Math.floor(at); return middle[whole] + (middle[whole + 1] - middle[whole]) * (at - whole); };
    const put = (x: number, y: number, z: number) => { const k = lens / z; return { x: (x + aside(z)) * k, y: horizon + (y - eye) * k + rise * z * z * k, k }; };
    // What is far away slides aside as the car turns, and comes round again from the other side.
    const wide = 2.36 * view.w, facing = -read(road.way, time) * lens, round = (x: number) => ((x + facing) % wide + wide * 1.5) % wide - wide / 2;
    const shine = new Float32Array(STARS), tint = new Int16Array(STARS), sharp = new Uint8Array(STARS);
    // A drum lights a handful of stars, never the same ones twice running, each in a colour of its own.
    for (const hit of f.hits(time - 1.4, time + 1e-6)) {
      const age = time - hit.time, lit = hit.strength * (f.calm ? 0.35 * ease(age / 0.3) * Math.exp(-age * 2) : Math.exp(-age * (hit.family === 'hat' ? 9 : 4))), many = { kick: 9, snare: 11, hat: 3, tom: 7, cymbal: 20, perc: 5 }[hit.family];
      for (let one = 0; one < many; one++) { const star = Math.floor(chance(hit.seed, one + 500) * STARS); if (lit > shine[star]) { shine[star] = lit; tint[star] = Math.floor(chance(hit.seed, one + 900) * f.colors.lanes.length); sharp[star] = hit.family === 'hat' ? 0 : 1; } }
    }
    for (let star = 0; star < STARS; star++) {
      const x = round(chance(star, 301) * wide), y = horizon + view.h * (0.2 + 0.74 * chance(star, 302)), big = 0.0022 + 0.0026 * chance(star, 303) ** 3, lit = shine[star], color = lit > 0.02 ? mix(f.colors.ink, f.lane(tint[star]), Math.min(1, lit * 3)) : f.colors.ink;
      p.disc(x, y, big * (1 + 1.6 * lit), color, clamp(0.28 + 0.2 * Math.sin(time * 1.3 + star * 2.1) + lit), 0.0015, 0.9 * lit);
      if (lit < 0.05) continue;
      p.glow(x, y, 0.03 + 0.06 * lit, color, 0.75 * lit);
      if (sharp[star]) { const arm = 0.012 + 0.045 * lit; p.line(x - arm, y, x + arm, y, 0.0022, color, lit, 0.002, 0.6); p.line(x, y - arm, x, y + arm, 0.0022, color, lit, 0.002, 0.6); }
    }
    // The town ahead: one tower for each half tone the song uses, lit while it sounds.
    const span = score.high - score.low + 1, levels = new Float32Array(span), whose = new Int8Array(span);
    for (const note of f.sounding(1.5)) { const at = note.midi - score.low, lit = strengthOf(note, time, 2); if (lit > levels[at]) { levels[at] = lit; whose[at] = note.lane; } }
    const towers = Math.max(24, span);
    for (let tower = 0; tower < towers; tower++) {
      const x = round(tower / towers * wide), tall = (0.07 + 0.22 * chance(tower, 11) * chance(tower, 12)) * view.h, half = 1.15 * view.w / towers * (0.75 + 0.5 * chance(tower, 13)), pitch = Math.floor(tower / towers * span), lit = levels[pitch];
      p.box(x, horizon + tall / 2, half, tall / 2, 0, mix(scale(f.colors.back, 0.35), f.lane(whose[pitch]), 0.35 * lit));
      const floors = Math.floor(tall / 0.022), doors = Math.max(2, Math.floor(half * 2 / 0.02));
      for (let floor = 0; floor < floors; floor++) for (let door = 0; door < doors; door++) {
        const on = chance(tower * 97 + floor, door + 31);
        if (on > 0.3 + 0.6 * lit) continue;
        p.box(x - half + (door + 0.5) * half * 2 / doors, horizon + 0.014 + floor * 0.022, half / doors * 0.5, 0.005, 0, lit > 0.1 ? mix(f.lane(1), f.lane(whose[pitch]), lit) : f.lane(1), 0.25 + 0.75 * lit, 0, 0.7);
      }
    }
    const roadHalf = 0.95, lanes = Math.max(1, score.lanes.length);
    // Paint on the road, passing a dash to each beat.
    const beats = score.beats, first = Math.floor(f.beat);
    for (let at = Math.min(beats.length - 1, first + 40); at >= Math.max(0, first - 3); at--) {
      const z1 = NOW + (beats[at] - time) * PACE, z2 = z1 + 0.45;
      if (z2 < NEAR || z1 > FAR) continue;
      for (let line = 0; line <= lanes; line++) {
        const x = (line / lanes - 0.5) * 2 * roadHalf, edge = line === 0 || line === lanes, a = put(x, 0, Math.max(NEAR, z1)), b = put(x, 0, edge ? Math.max(NEAR, z1) + PACE * 60 / score.tempo : z2);
        p.line(a.x, a.y, b.x, b.y, 0.012 * (a.k + b.k) / 2, f.colors.ink, (edge ? 0.3 : 0.22) * clamp(1.2 - z1 / FAR), 0.002);
      }
    }
    // Street lamps: the kick on both sides, the snare overhead.
    for (const hit of f.hits(time - NOW / PACE, time + (FAR - NOW) / PACE).reverse()) {
      const z = NOW + (hit.time - time) * PACE, near = clamp(1.15 - z / FAR), age = time - hit.time, flash = age >= 0 ? Math.exp(-age * 5) : 0;
      if (z < NEAR) continue;
      if (hit.family === 'kick') for (const side of [-1, 1]) {
        const foot = put(side * 1.35, 0, z), top = put(side * 1.35, 1.25, z), head = put(side * 1.05, 1.3, z);
        p.line(foot.x, foot.y, top.x, top.y, 0.022 * foot.k, scale(f.colors.deep, 0.6), near); p.line(top.x, top.y, head.x, head.y, 0.018 * foot.k, scale(f.colors.deep, 0.6), near);
        p.glow(head.x, head.y, (0.13 + 0.5 * flash) * foot.k, f.lane(0), near * (0.55 + flash)); p.box(head.x, head.y, 0.055 * foot.k, 0.013 * foot.k, 0.004, scale(f.colors.hit, 1.6), near);
        const pool = put(side * 0.95, 0, z); p.quad(pool.x, pool.y, 0.45 * pool.k, 0, 0, 0.05 * pool.k, SHAPE.glow, 0, 0, f.lane(0), near * (0.18 + 0.5 * flash), 1);
      } else if (hit.family === 'snare') {
        const l = put(-1.45, 1.62, z), r = put(1.45, 1.62, z);
        p.line(l.x, l.y, r.x, r.y, 0.02 * l.k, f.colors.hit, near * (0.05 + 0.95 * flash), 0.004, 0.6);
      } else if (hit.family === 'hat') for (const side of [-1, 1]) { const at = put(side * 1.02, 0.05, z); p.disc(at.x, at.y, 0.012 * at.k, f.lane(4), near * (0.35 + 0.65 * flash), 0.002, 0.8); }
      else { const at = put((chance(hit.seed, 1) - 0.5) * 3, 1.9, z); p.glow(at.x, at.y, 0.25 * at.k * (0.4 + flash), f.colors.hit, near * (0.2 + 0.8 * flash)); }
    }
    // The traffic: one streak a note, as long as it lasts.
    const coming = f.notes(time - 12, time + (FAR - NOW) / PACE);
    for (let index = coming.length - 1; index >= 0; index--) {
      const note = coming[index], z1 = Math.max(NEAR, NOW + (note.start - time) * PACE), z2 = Math.min(FAR, NOW + (note.end - time) * PACE);
      if (z2 <= NEAR + 0.02) continue;
      const x = ((note.lane + 0.5) / lanes - 0.5) * 2 * roadHalf, y = 0.07 + f.height(note.midi) * 1.05, lit = strengthOf(note, time, 5), color = f.lane(note.lane), pieces = Math.min(14, Math.max(1, Math.ceil((z2 - z1) / (0.12 + z1 * 0.16))));
      let from = put(x, y, z1);
      for (let piece = 1; piece <= pieces; piece++) {
        const z = z1 + (z2 - z1) * (piece / pieces) ** 1.5, to = put(x, y, z), k = (from.k + to.k) / 2, alpha = clamp(1.1 - z / FAR) * (0.34 + 0.5 * note.velocity) + lit;
        p.line(from.x, from.y, to.x, to.y, Math.min(0.03, 0.017 * k * (1 + 0.6 * lit)), mix(color, f.colors.ink, 0.45 * lit), clamp(alpha), 0.003 * k, 0.55);
        from = to;
      }
      const head = put(x, y, z1), floor = put(x, 0, z1);
      p.disc(head.x, head.y, Math.min(0.03, 0.02 * head.k), mix(color, f.colors.ink, 0.5), clamp(1.1 - z1 / FAR), 0.002, 0.4);
      p.quad(floor.x, floor.y, 0.13 * floor.k, 0, 0, 0.022 * floor.k, SHAPE.glow, 0, 0, color, clamp(0.3 + lit) * clamp(1 - z1 / FAR), 1);
      if (lit > 0.03) p.glow(head.x, head.y, 0.17 * lit * Math.min(1.3, head.k), color, lit * 0.7);
    }
  },
};
