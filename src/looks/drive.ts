import type { Look } from './look';
import { SHAPE } from '../draw/painter';
import { chance, clamp, strengthOf } from '../draw/frame';
import { mix, scale } from '../draw/color';

// A road at night left on a long exposure. Distance is time: what is far away has not been played yet.
const PACE = 2.6, FAR = 15, NEAR = 0.32, NOW = 1.25;

export const drive: Look = {
  id: 'drive', name: 'Night drive', palette: 'harbour', glow: 1, shade: 0.4,
  about: 'A road at night on a long exposure. Each synth drives in its own lane, higher notes higher up, and you can see what is coming before it is played.',
  ground: `vec3 ground(vec2 p) {
    float horizon = uView.y * 0.08, up = (p.y - horizon) / uView.y;
    vec3 sky = mix(mix(uDeep, uLane[1], 0.22) * 1.1, uBack * 0.7, smoothstep(0.0, 0.6, up)); sky += uLane[4] * 0.10 * exp(-up * 9.0);
    vec2 cell = floor(p * 90.0); float star = step(0.9965, hash(cell)) * smoothstep(0.15, 0.6, up); sky += uInk * star * (0.35 + 0.35 * sin(uTime * 2.0 + hash(cell + 3.0) * 40.0));
    float d = max(horizon - p.y, 0.0005); vec3 road = mix(uDeep * 0.42, uBack * 0.30, smoothstep(0.0, 0.4, d)); road *= 0.8 + 0.4 * noise(vec2(p.x / d * 3.0, 1.0 / d * 0.6 + uTime * 6.0));
    for (int i = 0; i < 5; i++) road += uLane[i] * uLevel[i] * 0.012 / (0.12 + d);
    return p.y > horizon ? sky : road;
  }`,
  paint(p, f) {
    const { view, time, score } = f, horizon = view.h * 0.08, eye = 0.52, lens = 0.95 * Math.min(1.15, 0.8 + view.w * 0.25);
    const bend = Math.sin(f.bar * 0.39) * 0.018 + Math.sin(f.bar * 0.17 + 1) * 0.02, rise = Math.sin(f.bar * 0.23) * 0.004;
    const put = (x: number, y: number, z: number) => { const k = lens / z; return { x: (x + bend * z * z * 0.35) * k, y: horizon + (y - eye) * k + rise * z * z * k, k }; };
    // The town ahead: one tower for each half tone the song uses, lit while it sounds.
    const span = score.high - score.low + 1, levels = new Float32Array(span), whose = new Int8Array(span);
    for (const note of f.sounding(1.5)) { const at = note.midi - score.low, lit = strengthOf(note, time, 2); if (lit > levels[at]) { levels[at] = lit; whose[at] = note.lane; } }
    const towers = Math.max(24, span), drift = put(0, eye, FAR).x * 0.6;
    for (let tower = 0; tower < towers; tower++) {
      const x = (tower / (towers - 1) - 0.5) * 2.3 * view.w + drift, tall = (0.07 + 0.22 * chance(tower, 11) * chance(tower, 12)) * view.h, wide = 1.15 * view.w / towers * (0.75 + 0.5 * chance(tower, 13)), pitch = Math.floor(tower / towers * span), lit = levels[pitch];
      p.box(x, horizon + tall / 2, wide, tall / 2, 0, mix(scale(f.colors.back, 0.35), f.lane(whose[pitch]), 0.35 * lit));
      const floors = Math.floor(tall / 0.022), doors = Math.max(2, Math.floor(wide * 2 / 0.02));
      for (let floor = 0; floor < floors; floor++) for (let door = 0; door < doors; door++) {
        const on = chance(tower * 97 + floor, door + 31);
        if (on > 0.3 + 0.6 * lit) continue;
        p.box(x - wide + (door + 0.5) * wide * 2 / doors, horizon + 0.014 + floor * 0.022, wide / doors * 0.5, 0.005, 0, lit > 0.1 ? mix(f.lane(1), f.lane(whose[pitch]), lit) : f.lane(1), 0.25 + 0.75 * lit, 0, 0.7);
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
