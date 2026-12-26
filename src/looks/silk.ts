import type { Look } from './look';
import { chance, clamp, onceFor, type Frame } from '../draw/frame';
import { mix, turned } from '../draw/color';
import { knocks, moves } from '../draw/lens';
import { SHAPE } from '../draw/painter';

// Each lane is a band of silk drawn through its melody. Where it goes is worked out once for a song: at
// every moment, the middle of the notes nearest it and how much is being played.
const RATE = 16, REACH = 0.55;
interface Path { height: Float32Array; full: Float32Array }
function paths(f: Frame): Path[] {
  return onceFor(f.score, 'silk', () => {
    const steps = Math.ceil((f.score.seconds + 12) * RATE) + 1;
    return f.score.lanes.map((_, lane) => {
      const height = new Float32Array(steps), full = new Float32Array(steps), weight = new Float32Array(steps);
      for (const note of f.score.notes) {
        if (note.lane !== lane) continue;
        const first = Math.max(0, Math.ceil((note.start - REACH) * RATE)), last = Math.min(steps - 1, Math.floor((Math.min(note.end, note.start + 30) + REACH) * RATE));
        for (let step = first; step <= last; step++) {
          const time = step / RATE, away = time < note.start ? note.start - time : time > note.end ? time - note.end : 0, near = (1 - away / REACH) ** 2 * (0.3 + note.velocity);
          weight[step] += near; height[step] += near * f.height(note.midi); full[step] += near;
        }
      }
      // Between phrases the band drifts back to the middle of what the lane plays.
      let rest = 0, seen = 0;
      for (let step = 0; step < steps; step++) if (weight[step] > 0) { height[step] /= weight[step]; rest += height[step]; seen++; }
      rest = seen ? rest / seen : 0.5;
      let now = rest;
      for (let step = 0; step < steps; step++) { now += ((weight[step] > 0 ? height[step] : rest) - now) * 0.32; height[step] = now; full[step] = Math.min(1, full[step] * 0.8); }
      now = 0;
      for (let step = steps - 1; step >= 0; step--) { now += (height[step] - now) * (step === steps - 1 ? 1 : 0.5); height[step] = now; }
      return { height, full };
    });
  });
}

// What the silk is doing: flying past, wound into a spinning wheel, folded in a kaleidoscope, drawn down a tunnel, or
// plaited round itself.
const RIVER = 0, WHEEL = 1, KALEIDOSCOPE = 2, TUNNEL = 3, PLAIT = 4;

export const silk: Look = {
  id: 'silk', name: 'Silk', palette: 'velvet', glow: 0.7, shade: 0.35, grain: 0.02, modes: 5,
  about: 'A band of silk for each synth, tearing along its tune through liquid colour. With every chapter of the song it is wound into a wheel, folded in a kaleidoscope, pulled down a tunnel or plaited.',
  ground: `vec3 ground(vec2 p) {
    float t = uTime * 0.22, wound = is(1.0) + is(3.0), r = length(p); vec2 q = mix(p, vec2(atan(p.y, p.x) * 0.9, 0.7 / (r + 0.25) + t * 2.0), 0.55 * is(3.0));
    q = vec2(noise(q * 1.6 + vec2(t, -t)), noise(q * 1.6 + vec2(5.2 - t, 1.3 + t))) * 2.4 + q * 0.8; float run = fbm(q * 1.1 + vec2(t * 1.3, -t * 0.6));
    float band = run * 15.0 - uBeat * 1.2 + r * 2.5 * wound; vec3 c = mix(uBack, uDeep, smoothstep(0.2, 0.8, run)) * (0.75 + 0.3 * sin(band));
    float loud = 0.06 + 0.16 * uEnergy; c += uLane[0] * loud * pow(0.5 + 0.5 * sin(band), 3.0) + uLane[2] * loud * pow(0.5 + 0.5 * sin(band * 0.7 + 2.1), 3.0) + uLane[3] * loud * pow(0.5 + 0.5 * sin(band * 1.3 + 4.2), 3.0);
    for (int i = 0; i < 5; i++) c += uLane[i] * uLevel[i] * 0.05 * exp(-1.4 * abs(r - 0.25 - 0.3 * float(i)));
    return c + uHit * uKick * 0.02;
  }`,
  camera: f => { const move = moves(f, { far: 0.22, lean: 0.3, punch: 0.035 }), { is } = f.kinds(5); return { ...move, zoom: move.zoom + 0.12 * is(WHEEL), turn: move.turn + (f.calm ? 0.03 : 0.09) * Math.sin(f.bar * 0.7) * (1 - is(WHEEL)) }; },
  lens: f => {
    const { is, since } = f.kinds(5), calm = f.calm ? 0.4 : 1, wild = 0.45 + 0.55 * f.energy;
    return {
      ...knocks(f, { split: 0.012, shock: 0.13 }), folds: 6 + 2 * Math.floor(chance(since(KALEIDOSCOPE), 5) * 3), fold: is(KALEIDOSCOPE), foldTurn: f.beat * 0.045 * calm,
      swirl: calm * (0.9 * is(TUNNEL) * Math.sin(f.bar * 0.4) + 0.35 * is(PLAIT) * Math.sin(f.bar * 0.6) + 0.8 * f.build), melt: calm * wild * (0.035 + 0.03 * is(RIVER) + 0.03 * is(PLAIT)),
      echo: calm * (0.5 * is(TUNNEL) + 0.35 * is(WHEEL) + 0.22 * wild), echoTurn: 0.12 * Math.sin(f.bar * 0.3) + 0.1 * is(TUNNEL), hue: 0.7 * Math.sin(f.bar * 0.19) + f.turning * 0.5,
    };
  },
  paint(p, f) {
    const { view, time, score } = f, all = paths(f), strands = 13, { is } = f.kinds(5), calm = f.calm ? 0.45 : 1, wound = clamp(is(WHEEL) + is(TUNNEL)), plait = is(PLAIT), wild = 0.4 + 0.6 * f.energy;
    const now = view.w * 0.3, speed = (0.75 + 0.55 * f.energy) * (f.calm ? 0.55 : 1), pieces = Math.round(58 * view.w), kick = f.pulse('kick', 4), snare = f.pulse('snare', 5), add = f.colors.light ? 0 : 0.85, spin = f.beat * 0.16 * calm;
    // From a place along a band and across it to a place in the picture: laid out flat, or wound round the middle.
    const put = (x: number, y: number, out: Float64Array, at: number) => {
      const a = x / view.w * Math.PI * (1 + 0.6 * is(TUNNEL)) + spin, r = Math.max(0.03, 0.62 + y * 0.5 + 0.1 * kick * wound), rx = Math.cos(a) * r, ry = Math.sin(a) * r;
      out[at] = x + (rx - x) * wound; out[at + 1] = y + (ry - y) * wound;
    };
    let last = new Float64Array(strands * 2), next = new Float64Array(strands * 2); const lights = new Float32Array(strands);
    all.forEach((path, lane) => {
      const base = f.lane(lane), shift = lane * 1.7, read = (list: Float32Array, at: number) => { const place = clamp(at * RATE, 0, list.length - 1), low = Math.floor(place), high = Math.min(list.length - 1, low + 1); return list[low] + (list[high] - list[low]) * (place - low); };
      const middleAt = (x: number, height: number) => (height - 0.5) * view.h * (1.3 - 0.5 * plait) + Math.sin(x * 2.1 + time * 1.4 * calm + shift) * (0.06 + 0.1 * wild) + Math.sin(x * 3.4 - f.beat * 0.8 * calm + lane * 6.2832 / all.length) * 0.5 * plait * view.h + (lane - (all.length - 1) / 2) * 0.05;
      for (let piece = 0; piece <= pieces; piece++) {
        const x = -view.w - 0.05 + piece / pieces * (view.w * 2 + 0.1), at = time + (x - now) / speed;
        const height = read(path.height, Math.max(0, at)), full = at < 0 ? 0 : read(path.full, at), ahead = x <= now ? 1 : Math.exp(-(x - now) * 1.6), ends = 1 - wound * (1 - clamp((view.w - Math.abs(x)) * 3)), close = Math.exp(-(((x - now) / 0.35) ** 2));
        const middle = middleAt(x, height), wide = 0.014 + (0.06 + 0.12 * full) * (1 + close * (0.6 * kick + 0.35 * snare));
        // The dye runs along the cloth and round the wheel of colours as it goes.
        const color = turned(base, calm * wild * 1.1 * Math.sin(x * 2.2 - f.beat * 0.9 + shift));
        for (let strand = 0; strand < strands; strand++) {
          const across = strand / (strands - 1) * 2 - 1, wave = across * 2.6 + x * 3.1 - time * 2.1 * calm + shift;
          put(x, middle + (Math.sin(wave) * 0.75 + across * 0.35) * wide + Math.sin(x * 9 + across * 3 + time * 3 * calm) * 0.008, next, strand * 2); lights[strand] = 1 - Math.abs(Math.cos(wave));
        }
        const heard = ahead * ends;
        if (piece > 0 && heard > 0.01) for (let strand = 0; strand < strands - 1; strand++) {
          const s = strand * 2, ux = (next[s] + next[s + 2] - last[s] - last[s + 2]) / 4, uy = (next[s + 1] + next[s + 3] - last[s + 1] - last[s + 3]) / 4; let vx = (last[s + 2] + next[s + 2] - last[s] - next[s]) / 4, vy = (last[s + 3] + next[s + 3] - last[s + 1] - next[s + 1]) / 4;
          const tall = Math.hypot(vx, vy), sheen = (lights[strand] + lights[strand + 1]) / 2; if (tall < 0.0013) { const long = Math.hypot(ux, uy) || 1; vx = -uy / long * 0.0013; vy = ux / long * 0.0013; }
          p.quad((last[s] + last[s + 2] + next[s] + next[s + 2]) / 4, (last[s + 1] + last[s + 3] + next[s + 1] + next[s + 3]) / 4, ux, uy, vx, vy, SHAPE.box, 0, 0, mix(color, f.colors.ink, 0.45 * sheen ** 3 + 0.25 * close * full), (0.14 + 0.66 * sheen ** 2) * (0.35 + 0.65 * full + 0.35 * close * full) * heard * (f.colors.light ? 0.85 : 0.66 - 0.3 * is(TUNNEL) - 0.12 * is(WHEEL)), add);
        }
        [last, next] = [next, last];
      }
      const full = read(path.full, time), spot = new Float64Array(2); put(now, middleAt(now, read(path.height, time)), spot, 0);
      if (full > 0.03) p.glow(spot[0], spot[1], 0.26 * full + 0.06, base, full * (0.7 - 0.4 * wound));
    });
    // Drums throw sparks off the cloth, and the kick a ring of them.
    for (const hit of f.hits(time - 2.2, time + 1e-6)) {
      const age = time - hit.time, alive = Math.exp(-age * 1.9) * hit.strength, many = hit.family === 'kick' ? 14 : hit.family === 'hat' ? 2 : 7, color = turned(f.colors.lanes[hit.seed % 5], chance(hit.seed, 3) * 2);
      if (alive < 0.03) continue;
      for (let one = 0; one < many; one++) {
        const a = hit.family === 'kick' ? one / many * 6.2832 + chance(hit.seed, 4) * 6 : chance(hit.seed, one + 10) * 6.2832, out = (hit.family === 'kick' ? 0.15 : 0.1 + 0.6 * chance(hit.seed, one + 30)) + (1 - Math.exp(-age * 1.8)) * (0.7 + 0.4 * chance(hit.seed, one + 50)) * (f.calm ? 0.6 : 1), x = now * (1 - wound) * 0.5 + Math.cos(a) * out, y = Math.sin(a) * out;
        p.line(x, y, x - Math.cos(a) * 0.09 * alive, y - Math.sin(a) * 0.05 * alive, 0.009, mix(color, f.colors.hit, 0.4), alive * 0.9, 0.002, add);
      }
    }
    if (!score.lanes.length) p.line(-view.w, 0, view.w, 0, 0.003, f.colors.ink, 0.3);
  },
};
