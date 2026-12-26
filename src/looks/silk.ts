import type { Look } from './look';
import { chance, clamp, onceFor, type Frame } from '../draw/frame';
import { mix } from '../draw/color';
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

export const silk: Look = {
  id: 'silk', name: 'Silk', palette: 'velvet', glow: 0.55, shade: 0.4, grain: 0.022,
  about: 'A band of silk for each synth, following its tune up and down and gathering when it rests. The calmest of the looks, for slow songs.',
  ground: `vec3 ground(vec2 p) {
    float drift = fbm(vec2(p.x * 0.6 - uTime * 0.03, p.y * 0.9 + uTime * 0.015)); vec3 c = mix(uBack, uDeep, smoothstep(0.2, 0.85, drift) * (0.55 + 0.45 * p.y / uView.y));
    for (int i = 0; i < 5; i++) c += uLane[i] * uLevel[i] * 0.035 * exp(-1.6 * length(p - vec2((float(i) - 2.0) * 0.42 * uView.x, -0.2)));
    return c + uHit * uKick * 0.012;
  }`,
  paint(p, f) {
    const { view, time, score } = f, all = paths(f), strands = 14, now = view.w * 0.3, speed = 0.36, pieces = Math.round(46 * view.w), kick = f.pulse('kick', 4), snare = f.pulse('snare', 5);
    const add = f.colors.light ? 0 : 0.85;
    all.forEach((path, lane) => {
      const color = f.lane(lane), shift = lane * 1.7, read = (list: Float32Array, at: number) => { const place = clamp(at * RATE, 0, list.length - 1), low = Math.floor(place), high = Math.min(list.length - 1, low + 1); return list[low] + (list[high] - list[low]) * (place - low); };
      let lastX = 0, last: number[] = [];
      for (let piece = 0; piece <= pieces; piece++) {
        const x = -view.w - 0.05 + piece / pieces * (view.w * 2 + 0.1), at = time + (x - now) / speed;
        const height = read(path.height, Math.max(0, at)), full = at < 0 ? 0 : read(path.full, at), heard = x <= now ? 1 : Math.exp(-(x - now) * 2.4), close = Math.exp(-(((x - now) / 0.3) ** 2));
        const middle = (height - 0.5) * view.h * 1.25 + Math.sin(x * 1.3 + time * 0.35 + shift) * 0.06 + (lane - (all.length - 1) / 2) * 0.05, wide = 0.012 + (0.05 + 0.075 * full) * (1 + close * (0.35 * kick + 0.2 * snare));
        const points: number[] = [], lights: number[] = [];
        for (let strand = 0; strand < strands; strand++) {
          const across = strand / (strands - 1) * 2 - 1, fold = Math.sin(across * 2.2 + x * 1.9 - time * 0.5 + shift) * 0.75 + across * 0.35, y = middle + fold * wide + Math.sin(x * 5 + across * 3 + time) * 0.006;
          const thin = Math.abs(Math.cos(across * 2.2 + x * 1.9 - time * 0.5 + shift));
          points.push(y); lights.push(1 - thin);
        }
        // The cloth between two threads, a slip at a time: brightest where it folds towards the light.
        if (piece > 0) for (let strand = 0; strand < strands - 1; strand++) {
          const left = (last[strand] + last[strand + 1]) / 2, right = (points[strand] + points[strand + 1]) / 2, tall = Math.abs(last[strand + 1] - last[strand] + points[strand + 1] - points[strand]) / 4, sheen = (lights[strand] + lights[strand + 1]) / 2;
          p.quad((lastX + x) / 2, (left + right) / 2, (x - lastX) / 2, (right - left) / 2, 0, Math.max(0.0012, tall), SHAPE.box, 0, 0, mix(color, f.colors.ink, 0.35 * sheen ** 3 + 0.2 * close * full), (0.13 + 0.6 * sheen ** 2) * (0.35 + 0.65 * full + 0.3 * close * full) * heard * (f.colors.light ? 0.85 : 0.62), add);
        }
        lastX = x; last = points;
      }
      // A bead of light where the tune is.
      const full = read(path.full, time), y = (read(path.height, time) - 0.5) * view.h * 1.25 + Math.sin(now * 1.3 + time * 0.35 + shift) * 0.06 + (lane - (all.length - 1) / 2) * 0.05;
      if (full > 0.03) { p.glow(now, y, 0.2 * full + 0.05, color, full * 0.6); }
    });
    // Drums are dust in the light.
    for (const hit of f.hits(time - 4, time + 1e-6)) {
      const age = time - hit.time, x = now - age * speed + (chance(hit.seed, 1) - 0.5) * 0.12, y = (chance(hit.seed, 2) - 0.5) * view.h * 1.7 + age * 0.02;
      p.disc(x, y, (hit.family === 'kick' ? 0.009 : 0.0045) * (0.5 + 0.5 * hit.strength), f.colors.hit, Math.exp(-age * 1.1) * 0.8 * hit.strength, 0.003, add);
    }
    if (!score.lanes.length) p.line(-view.w, 0, view.w, 0, 0.003, f.colors.ink, 0.3);
  },
};
