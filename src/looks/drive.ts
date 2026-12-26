import type { Look } from './look';
import { SHAPE } from '../draw/painter';
import { chance, chaptersOf, clamp, ease, energyAt, from as first, kindOf, onceFor, ownOf, strengthOf } from '../draw/frame';
import { knocks, moves } from '../draw/lens';
import type { Score } from '../song/score';
import { mix, scale, turned } from '../draw/color';

// A road at night left on a long exposure. Distance is time: what is far away has not been played yet.
// `PACE` is how fast it goes when nobody knows what is coming; a finished song is driven slower and faster as it is quieter and busier.
const PACE = 2.6, SLOWEST = 2.1, FAR = 15, NEAR = 0.32, NOW = 1.25;

// How the road turns, ten times a second: each new scene bends it the other way, and so does every eighth bar of a
// long one, hard at first and then easing. `way` is which way the car has come to face.
const STEP = 0.1, STARS = 120;
export interface Road { turn: Float32Array; way: Float32Array; pace: Float32Array; gone: Float32Array }
export function roadOf(score: Score, lively = false): Road {
  // While a song is being played nobody knows its next scene, so there a turn comes from as far off as can be seen.
  const later = score.live ? (FAR - NOW) / PACE : 0, starts: number[] = [];
  for (const section of score.sections) { const inside = score.bars.filter(bar => bar >= section.start - 1e-6 && bar < section.end - 1e-6); starts.push(section.start + later); for (let bar = 8; bar < inside.length - 3; bar += 8) starts.push(inside[bar] + later); }
  const count = Math.ceil((score.seconds + later + 12) / STEP) + 1, turn = new Float32Array(count), way = new Float32Array(count), pace = new Float32Array(count).fill(PACE), gone = new Float32Array(count);
  if (lively && !score.live) { let now = energyAt(score, 0); for (let at = 0; at < count; at++) { if (at % 5 === 0 || at < 2) now = energyAt(score, Math.min(score.seconds, at * STEP + 0.5)); pace[at] = SLOWEST + 2.6 * now; } for (const back of [false, true]) { let held = pace[back ? count - 1 : 0]; for (let one = 0; one < count; one++) { const at = back ? count - 1 - one : one; held += (pace[at] - held) * 0.06; pace[at] = held; } } }
  const bend = (index: number, time: number) => (index < 0 ? 0 : (index % 2 ? 1 : -1) * (0.075 + 0.04 * chance(index, 77)) * (0.42 + 0.58 * Math.exp(-(time - starts[index]) / 6)));
  for (let at = 0, index = -1; at < count; at++) {
    const time = at * STEP; while (index + 1 < starts.length && starts[index + 1] <= time) index++;
    const into = index < 0 ? 1 : ease((time - starts[index]) / 2.4);
    turn[at] = bend(index, time) * into + bend(index - 1, time) * (1 - into); way[at] = at ? way[at - 1] + turn[at] * pace[at] * STEP : 0; gone[at] = at ? gone[at - 1] + pace[at - 1] * STEP : 0;
  }
  return { turn, way, pace, gone };
}
const read = (list: Float32Array, time: number) => { const at = clamp(time / STEP, 0, list.length - 1.001), whole = Math.floor(at); return list[whole] + (list[whole + 1] - list[whole]) * (at - whole); };

const roads = (score: Score) => onceFor(score, 'drive-road', () => roadOf(score, true));

// The places the road goes through, one a chapter. Each is built along the road, so the next can be seen coming.
const CITY = 0, TUNNEL = 1, COAST = 2, FOREST = 3, PASS = 4, NEON = 5, PLACES = 6;

export const drive: Look = {
  id: 'drive', name: 'Night drive', palette: 'harbour', glow: 1, shade: 0.4, modes: PLACES,
  about: 'A road at night on a long exposure. Each synth drives in its own lane, higher notes higher up, and you can see what is coming before it is played. Every new scene turns the road and leads somewhere else: city, tunnel, coast, forest, mountain pass and neon mile. It goes faster when the music is busier, and the drums light the stars.',
  ground: `vec3 ground(vec2 p) {
    float horizon = uView.y * 0.08, up = (p.y - horizon) / uView.y;
    vec3 sky = mix(mix(uDeep, uLane[1], 0.22) * 1.1, uBack * 0.7, smoothstep(0.0, 0.6, up)); sky += uLane[4] * 0.10 * exp(-up * 9.0);
    float air = uTime * 0.12, sway = p.x * 1.1 + 0.5 * sin(p.x * 1.7 + air * 2.0) + noise(vec2(p.x * 2.0, air * 3.0)) * 0.9, curtain = pow(0.5 + 0.5 * sin(sway * 5.0 + air * 3.0), 3.0);
    sky += mix(vec3(0.05, 0.75, 0.42), mix(uLane[1], uLane[4], 0.5), clamp(up * 1.5 - 0.1, 0.0, 1.0)) * curtain * smoothstep(0.05, 0.3, up) * smoothstep(1.0, 0.35, up) * (0.05 + 0.55 * is(4.0) * (0.5 + 0.8 * uEnergy));
    float peak = 0.10 + 0.34 * is(4.0) * fbm(vec2(p.x * 1.6 + uChapter * 7.0, 2.0)); if (up < peak * step(0.01, is(4.0))) sky = mix(uDeep, uBack, 0.7) * (0.32 + 0.5 * smoothstep(peak - 0.05, peak, up) * uEnergy);
    sky = mix(sky, uBack * 0.05, is(1.0) * 0.94); sky += (uLane[4] * 0.30 * exp(-up * 4.0) + uLane[1] * 0.05) * is(5.0);
    float d = max(horizon - p.y, 0.0005); vec3 road = mix(uDeep * 0.42, uBack * 0.30, smoothstep(0.0, 0.4, d)); road *= 0.8 + 0.4 * noise(vec2(p.x / d * 3.0, 1.0 / d * 0.6 + uTime * 6.0));
    float wet = is(2.0) * smoothstep(0.35, 1.1, -p.x * 0.9 / (d + 0.12)); road = mix(road, uDeep * 0.5 + uInk * 0.2 * pow(noise(vec2(p.x * 9.0, p.y * 90.0 + uTime * 2.0)), 4.0), wet);
    road = mix(road, (uLane[4] * 0.045 + uLane[1] * 0.025) * (0.6 + 0.4 * noise(vec2(p.x * 8.0, p.y * 30.0))), is(5.0) * 0.8);
    for (int i = 0; i < 5; i++) road += uLane[i] * uLevel[i] * 0.012 / (0.12 + d);
    return p.y > horizon ? sky : road;
  }`,
  camera: f => {
    const road = roads(f.score), bank = read(road.turn, f.time + 0.5) * -0.9, move = moves(f, { far: 0.1, lean: 0.03, punch: 0.012 });
    return { ...move, turn: move.turn * 0.5 + bank * (f.calm ? 0.35 : 1) + (f.calm ? 0 : 0.004 * Math.sin(f.time * 9) * f.energy), y: move.y - 0.05 };
  },
  lens: f => { const { is } = f.kinds(PLACES), calm = f.calm ? 0.4 : 1; return { ...knocks(f, { split: 0.007, shock: 0.06 }), echo: calm * (0.5 * is(TUNNEL) + 0.25 * is(NEON) + 0.2 * f.energy ** 2 * (is(CITY) + is(FOREST))), hue: calm * (0.35 * Math.sin(f.turning * 2.1) + 0.5 * is(NEON) * Math.sin(f.bar * 0.8)) }; },
  paint(p, f) {
    const { view, time, score } = f, horizon = view.h * 0.08, eye = 0.52, lens = 0.95 * Math.min(1.15, 0.8 + view.w * 0.25);
    const road = roads(score), { is } = f.kinds(PLACES), calm = f.calm ? 0.45 : 1, rise = Math.sin(f.bar * 0.23) * 0.004 + Math.sin(f.bar * 0.61) * 0.0075 * calm * (0.35 + 0.65 * (is(PASS) + is(COAST) + is(FOREST)));
    // How far along the road a time is, from where the car is now, and how long until the furthest that can be seen.
    const been = read(road.gone, time), far = (at: number) => NOW + read(road.gone, at) - been, sight = (FAR - NOW) / (score.live ? PACE : SLOWEST);
    const starts = chaptersOf(score), placeAt = (at: number) => kindOf(Math.max(0, first(starts, at + 1e-6, item => item) - 1), PLACES, ownOf(score)), indoors = is(TUNNEL);
    // Where the middle of the road is at each distance: it turns now as it will turn when the car gets there.
    const middle = new Float32Array(62); for (let at = 1, slope = 0, when = time; at < 62; at++) { const z = at * 0.25; if (z > NOW) { slope += read(road.turn, when) * 0.25; when += 0.25 / read(road.pace, when); } middle[at] = middle[at - 1] + slope * 0.25; }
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
    for (let star = 0; star < STARS && indoors < 0.97; star++) {
      const x = round(chance(star, 301) * wide), y = horizon + view.h * (0.2 + 0.74 * chance(star, 302)), big = 0.0022 + 0.0026 * chance(star, 303) ** 3, lit = shine[star], color = lit > 0.02 ? mix(f.colors.ink, f.lane(tint[star]), Math.min(1, lit * 3)) : f.colors.ink;
      p.disc(x, y, big * (1 + 2.6 * lit), color, clamp(0.28 + 0.2 * Math.sin(time * 1.3 + star * 2.1) + lit) * (1 - indoors), 0.0015, 0.9 * lit);
      if (lit * (1 - indoors) < 0.05) continue;
      p.glow(x, y, 0.05 + 0.12 * lit, color, 0.9 * lit);
      if (sharp[star]) { const arm = 0.016 + 0.075 * lit; p.line(x - arm, y, x + arm, y, 0.0032, color, lit, 0.002, 0.8); p.line(x, y - arm, x, y + arm, 0.0032, color, lit, 0.002, 0.8); }
    }
    // A moon over the water, with its road of light; and what falls out of the sky on a cymbal.
    const coast = is(COAST); if (coast > 0.01) { const mx = -0.42 * view.w, my = horizon + view.h * (0.1 + 0.36 * coast), pale = mix(f.lane(0), f.colors.ink, 0.6); p.glow(mx, my, 0.75, pale, 0.4 * coast); p.disc(mx, my, 0.17, scale(pale, 1.3), coast); for (let line = 0; line < 16; line++) { const down = 0.012 + line * line * 0.0036, wide = 0.05 + down * 0.35 * (0.6 + 0.4 * Math.sin(time * 2.2 + line * 2.4)); p.quad(mx + Math.sin(time * 1.6 + line) * 0.015, horizon - down, wide, 0, 0, 0.004 + down * 0.012, SHAPE.glow, 0, 0, pale, coast * 0.8, 1); } }
    for (const hit of f.hits(time - 1.1, time + 1e-6)) if ((hit.family === 'cymbal' || (hit.family === 'snare' && chance(hit.seed, 61) < 0.25 * f.energy)) && indoors < 0.9) { const age = time - hit.time, side = chance(hit.seed, 62) > 0.5 ? 1 : -1, x = (chance(hit.seed, 63) - 0.5) * 2 * view.w + side * age * 1.5, y = view.h * (0.95 - 0.25 * chance(hit.seed, 64)) - age * 0.5, alive = Math.exp(-age * 3) * (1 - indoors); for (let part = 0; part < 7; part++) p.line(x - side * part * 0.055, y + part * 0.018, x - side * (part + 1) * 0.055, y + (part + 1) * 0.018, 0.008 - part * 0.001, mix(f.colors.hit, f.lane(hit.seed), part / 7), alive * (1 - part / 7), 0.002, 1); p.glow(x, y, 0.12, f.colors.hit, alive); }
    // The town ahead: one tower for each half tone the song uses, lit while it sounds.
    const span = score.high - score.low + 1, levels = new Float32Array(span), whose = new Int8Array(span);
    for (const note of f.sounding(1.5)) { const at = note.midi - score.low, lit = strengthOf(note, time, 2); if (lit > levels[at]) { levels[at] = lit; whose[at] = note.lane; } }
    const towers = Math.max(24, span);
    const town = is(CITY) + is(NEON) + 0.35 * coast; for (let tower = 0; tower < towers && town > 0.02; tower++) {
      const x = round(tower / towers * wide), tall = (0.07 + 0.22 * chance(tower, 11) * chance(tower, 12)) * view.h * town * (1 + 0.5 * levels[Math.floor(tower / towers * span)]), half = 1.15 * view.w / towers * (0.75 + 0.5 * chance(tower, 13)), pitch = Math.floor(tower / towers * span), lit = levels[pitch];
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
    const beats = score.beats, now = Math.floor(f.beat);
    for (let at = Math.min(beats.length - 1, now + 40); at >= Math.max(0, now - 3); at--) {
      const z1 = far(beats[at]), z2 = z1 + 0.45;
      if (z2 < NEAR || z1 > FAR) continue;
      for (let line = 0; line <= lanes; line++) {
        const x = (line / lanes - 0.5) * 2 * roadHalf, edge = line === 0 || line === lanes, a = put(x, 0, Math.max(NEAR, z1)), b = put(x, 0, edge ? Math.max(NEAR, z1) + read(road.pace, beats[at]) * 60 / score.tempo : z2);
        p.line(a.x, a.y, b.x, b.y, 0.012 * (a.k + b.k) / 2, f.colors.ink, (edge ? 0.3 : 0.22) * clamp(1.2 - z1 / FAR), 0.002);
      }
    }
    scenery();
    // Street lamps: the kick on both sides, the snare overhead.
    for (const hit of f.hits(time - NOW / SLOWEST, time + sight).reverse()) {
      const z = far(hit.time), near = clamp(1.15 - z / FAR), age = time - hit.time, flash = age >= 0 ? Math.exp(-age * 5) : 0;
      if (z < NEAR || z > FAR) continue;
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
    const coming = f.notes(time - 12, time + sight);
    for (let index = coming.length - 1; index >= 0; index--) {
      const note = coming[index], z1 = Math.max(NEAR, far(note.start)), z2 = Math.min(FAR, far(note.end));
      if (z2 <= NEAR + 0.02 || z1 >= FAR) continue;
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
    // Rain, in some places, streaming away from where the car is going.
    const wetness = (number: number) => (number > 0 && kindOf(number, PLACES, ownOf(score)) !== TUNNEL && chance(number, 88 + ownOf(score)) < 0.35 ? 1 : 0), rain = (wetness(f.chapter) * ease((time - f.began) / 3) + (f.chapter ? wetness(f.chapter - 1) * (1 - ease((time - f.began) / 3)) : 0)) * (1 - indoors);
    if (rain > 0.01) for (let drop = 0; drop < 170; drop++) { const turns = time * (0.9 + 0.7 * chance(drop, 91)) * (0.7 + f.energy) + chance(drop, 92), life = turns - Math.floor(turns), a = chance(drop, 93 + Math.floor(turns)) * 6.2832, r = 0.12 + life * life * 2.1, long = 0.02 + 0.13 * life * life, x = Math.cos(a) * r, y = horizon + Math.sin(a) * r * 0.9; p.line(x, y, x + Math.cos(a) * long, y + Math.sin(a) * long, 0.0026 + 0.002 * life, mix(f.colors.ink, f.lane(drop), 0.4), rain * 0.42 * life, 0.001, 0.8); }

    // What stands beside the road at each beat, furthest first: whatever belongs to the chapter that beat is in.
    function scenery() {
      for (let at = Math.min(beats.length - 1, now + 34); at >= Math.max(0, now - 4); at--) for (const part of [1, 0]) {
        const next = beats[Math.min(beats.length - 1, at + 1)], when = beats[at] + (next - beats[at]) * part / 2, z = far(when), place = placeAt(when);
        if (z < NEAR + 0.05 || z > FAR) continue;
        const near = clamp(1.2 - z / FAR), id = at * 2 + part, age = time - when, passing = age > -0.2 && age < 0.5 ? Math.exp(-Math.abs(age) * 6) : 0, tone = f.lane(id % 5);
        if (place === TUNNEL) {
          // Ribs of light, the wall dark between them.
          const lit = 0.35 + 0.65 * f.pulse('kick', 6) * (id % 2) + passing, color = mix(turned(tone, f.bar * 0.3), f.colors.ink, 0.25 * lit); let last = put(-1.5, 0, z);
          for (let side = 1; side <= 10; side++) { const a = Math.PI * (1 - side / 10), to = put(Math.cos(a) * 1.5, Math.sin(a) ** 0.7 * 1.75, z); p.line(last.x, last.y, to.x, to.y, 0.2 * to.k, scale(f.colors.back, 0.3), near * 0.35, 0.05 * to.k); p.line(last.x, last.y, to.x, to.y, (part ? 0.018 : 0.034) * to.k, color, near * clamp(lit), 0.003, 0.6); last = to; }
          if (part === 0) { const top = put(0, 1.7, z); p.glow(top.x, top.y, 0.6 * top.k, color, near * 0.3 * lit); }
        } else if (place === FOREST) for (const side of [-1, 1]) {
          const out = side * (1.45 + 1.6 * chance(id, side + 41)), tall = 1.1 + 1.3 * chance(id, side + 43), foot = put(out, 0, z), sway = Math.sin(time * 1.4 + id) * 0.03, dark = mix(scale(f.colors.deep, 0.35), tone, 0.05 + 0.2 * passing + 0.12 * f.pulse('kick', 5));
          p.line(foot.x, foot.y, foot.x, foot.y + 0.4 * tall * foot.k, 0.07 * foot.k, scale(dark, 0.6), near);
          for (let tier = 0; tier < 4; tier++) { const w = (0.52 - tier * 0.105) * foot.k * tall * 0.6; p.turned(foot.x + sway * tier * foot.k, foot.y + (0.42 + tier * 0.2) * tall * foot.k, w, w * 1.05, Math.PI + sway * tier, SHAPE.polygon, 3, 0.002, scale(dark, 0.75 + 0.16 * tier), near); }
          if (chance(id, side + 45) > 0.55) { const fly = put(out - side * 0.5, 0.35 + 0.5 * chance(id, 47) + 0.12 * Math.sin(time * 2 + id), z); p.glow(fly.x, fly.y, 0.1 * fly.k, f.lane(2), near * (0.35 + 0.5 * Math.sin(time * 3 + id * 1.7) ** 2)); p.disc(fly.x, fly.y, 0.012 * fly.k, f.colors.hit, near, 0.002, 1); }
        } else if (place === COAST && part === 0) {
          // Palms on the land side, a rail and its lamps on the other.
          const foot = put(1.5 + 0.7 * chance(id, 49), 0, z), top = { x: foot.x + (0.16 + Math.sin(time + id) * 0.03) * foot.k, y: foot.y + (1.35 + 0.5 * chance(id, 50)) * foot.k }, dark = mix(scale(f.colors.deep, 0.3), tone, 0.08 + 0.4 * passing);
          p.line(foot.x, foot.y, (foot.x + top.x) / 2 - 0.05 * foot.k, (foot.y + top.y) / 2, 0.055 * foot.k, dark, near); p.line((foot.x + top.x) / 2 - 0.05 * foot.k, (foot.y + top.y) / 2, top.x, top.y, 0.04 * foot.k, dark, near);
          for (let leaf = 0; leaf < 7; leaf++) { const a = leaf / 7 * 6.2832 + 0.3 + Math.sin(time * 1.6 + leaf + id) * 0.07; p.turned(top.x + Math.cos(a) * 0.27 * foot.k, top.y + (Math.sin(a) * 0.2 - 0.04) * foot.k, 0.32 * foot.k, 0.05 * foot.k, Math.atan2(Math.sin(a) * 0.7 - 0.25, Math.cos(a)), SHAPE.petal, 0, 0.002, dark, near); }
          const rail = put(-1.2, 0.3, z), post = put(-1.2, 0, z); p.line(post.x, post.y, rail.x, rail.y, 0.02 * rail.k, scale(f.colors.ink, 0.3), near); p.glow(rail.x, rail.y, 0.12 * rail.k, tone, near * (0.35 + passing)); p.disc(rail.x, rail.y, 0.018 * rail.k, f.colors.hit, near, 0.002, 0.8);
        } else if (place === PASS) for (const side of [-1, 1]) {
          const foot = put(side * (1.6 + 1.3 * chance(id, side + 51)), 0, z), big = (0.35 + 0.75 * chance(id, side + 53)) * foot.k; p.quad(foot.x, foot.y + big * 0.45, big * 0.8, 0, side * big * 0.25, -big * 0.55, SHAPE.polygon, 3, 0.002, mix(scale(f.colors.deep, 0.3), tone, 0.05 + 0.2 * passing), near); p.line(foot.x, foot.y + big * 0.95, foot.x - side * big * 0.35, foot.y + big * 0.15, 0.012 * foot.k, tone, near * (0.22 + 0.6 * passing), 0.003, 0.8);
        } else if (place === NEON && part === 0) {
          // Signs over the road and down both sides of it, a different shape each beat.
          const shape = at % 4, gate = put(0, 1.05, z), lit = 0.5 + 0.5 * f.pulse(at % 2 ? 'snare' : 'kick', 5) + passing, color = turned(tone, f.bar * 0.2), r = 1.55 * gate.k, thick = 0.035 * gate.k;
          if (shape === 0) p.ring(gate.x, gate.y, r, thick, color, near * lit, 0.003, 0.7);
          else { const corners = shape === 1 ? 3 : shape === 2 ? 4 : 6, spin = shape === 1 ? 1.5708 : shape === 2 ? 0.7854 : 0; for (let corner = 0; corner < corners; corner++) { const a = spin + corner / corners * 6.2832, b = spin + (corner + 1) / corners * 6.2832; p.line(gate.x + Math.cos(a) * r * 1.15, gate.y + Math.sin(a) * r * 1.15, gate.x + Math.cos(b) * r * 1.15, gate.y + Math.sin(b) * r * 1.15, thick, color, near * lit, 0.003, 0.7); } }
          p.glow(gate.x, gate.y + r, r * 0.6, color, near * 0.3 * lit);
          for (const side of [-1, 1]) { const sign = put(side * (1.75 + 0.5 * chance(id, side + 55)), 0.7 + 0.6 * chance(id, side + 57), z), mine = f.lane(id + side + 1); p.box(sign.x, sign.y, 0.13 * sign.k, 0.36 * sign.k, 0.03 * sign.k, scale(mine, 0.16), near); for (let bar = -2; bar <= 2; bar++) if (chance(id * 7 + bar, side + 59) > 0.3) p.box(sign.x, sign.y + bar * 0.125 * sign.k, 0.085 * sign.k, 0.028 * sign.k, 0.01 * sign.k, scale(mine, 1.3), near * (0.45 + 0.55 * lit), 0.003, 0.5); }
        }
      }
    }
  },
};
