import type { Look } from './look';
import { SHAPE } from '../draw/painter';
import { chance, clamp, onceFor, placeIn, strengthOf } from '../draw/frame';
import { mix, scale, turned } from '../draw/color';
import { knocks, moves } from '../draw/lens';

// A real mirror ball, as far as light goes: each lane is a lamp, each tile sends its light where a
// mirror at that angle would, and the spots on the wall are where it lands.
const ROWS = 22, TILE = Math.PI / ROWS, TURN = 0.11, WALL = 1.5;
// The ball does not turn steadily: it slows almost to a stop, and runs.
const turnAt = (beat: number) => beat * TURN + 2.1 * Math.sin(beat * 0.045);
// The night's chapters: the room, lasers, close to the glass, a sky of small balls, and the dance floor.
const LASERS = 1, CLOSE = 2, SKY = 3, FLOOR = 4;
interface Tile { lat: number; lon: number; row: number; wobble: number }
const TILES: Tile[] = [], COLUMNS: number[] = [];
for (let row = 0; row < ROWS; row++) {
  const lat = -Math.PI / 2 + (row + 0.5) * TILE, columns = Math.max(4, Math.round(2 * Math.PI * Math.cos(lat) / TILE));
  COLUMNS.push(columns);
  for (let at = 0; at < columns; at++) TILES.push({ lat, lon: at / columns * Math.PI * 2, row, wobble: chance(row, at) - 0.5 });
}

// Smaller balls have fewer tiles.
const SMALL: Tile[] = [], SMALL_ROWS = 9;
for (let row = 0; row < SMALL_ROWS; row++) { const lat = -Math.PI / 2 + (row + 0.5) * Math.PI / SMALL_ROWS, columns = Math.max(4, Math.round(2 * SMALL_ROWS * Math.cos(lat))); for (let at = 0; at < columns; at++) SMALL.push({ lat, lon: at / columns * Math.PI * 2, row, wobble: chance(row, at + 400) - 0.5 }); }

export const mirrorball: Look = {
  id: 'mirrorball', name: 'Mirror ball', palette: 'velvet', glow: 0.9, shade: 0.45, modes: 5,
  about: 'Each synth is a coloured lamp. Notes light the tiles, high notes near the top, and the ball throws them round the room. The night goes on: lasers, a close look at the glass, a sky of small balls, and a dance floor that lights to the drums.',
  ground: `vec3 ground(vec2 p) {
    float fold = sin(p.x * 13.0 + sin(p.y * 0.7) * 0.8 + noise(vec2(p.x * 3.0, 1.0)) * 3.0);
    float cloth = 0.55 + 0.45 * fold; cloth *= 0.8 + 0.2 * noise(vec2(p.x * 40.0, p.y * 2.0));
    float hang = smoothstep(-uView.y, uView.y * 0.9, p.y);
    vec3 c = mix(uBack * 0.25, uDeep * 0.55, cloth * (0.35 + 0.65 * hang));
    for (int i = 0; i < 5; i++) { float x = (float(i) - 2.0) * uView.x * 0.42; c += uLane[i] * uLevel[i] * 0.10 * (0.4 + 0.6 * cloth) * exp(-pow((p.x - x) * 1.5, 2.0)) * smoothstep(uView.y * 1.3, -uView.y, p.y); }
    c *= 1.0 - 0.75 * is(3.0); c += uLane[2] * 0.05 * is(1.0) * fbm(p * 2.0 + vec2(uTime * 0.25, -uTime * 0.1));
    float floorAt = -uView.y * (0.8 - 0.55 * is(4.0)); if (p.y < floorAt) { c = mix(uBack * 0.12, uDeep * 0.5, 0.25 + 0.4 * noise(vec2(p.x * 5.0 / (0.3 + floorAt - p.y), (p.y - floorAt) * 40.0))) + uHit * uKick * 0.05; }
    return c;
  }`,
  camera: f => {
    const { is } = f.kinds(5), move = moves(f, { far: 0.16, lean: 0.12, punch: 0.02 }), calm = f.calm ? 0.5 : 1, close = is(CLOSE), low = is(FLOOR);
    return { zoom: move.zoom + close * (0.75 + 0.35 * f.through) * calm + 0.2 * low, turn: move.turn + close * 0.16 * Math.sin(f.bar * 0.35) * calm, x: move.x + close * 0.18 * Math.sin(f.bar * 0.5), y: move.y + f.view.h * (0.16 * close + 0.1 * close * Math.cos(f.bar * 0.4) - 0.2 * low) };
  },
  lens: f => { const { is, since } = f.kinds(5), calm = f.calm ? 0.4 : 1; return { ...knocks(f, { split: 0.008, shock: 0.11 }), folds: chance(since(SKY), 9) > 0.5 ? 6 : 8, fold: 0.85 * is(SKY), foldTurn: f.beat * 0.03 * calm, echo: calm * (0.22 * is(LASERS) + 0.2 * is(SKY) + 0.08 * f.energy ** 2), echoTurn: 0.08 * Math.sin(f.bar * 0.5), swirl: 0.5 * f.build * calm, hue: calm * 0.5 * Math.sin(f.turning * 1.9) }; },
  paint(p, f) {
    const { view, time, score } = f, cx = 0, { is } = f.kinds(5), lasers = is(LASERS), sky = is(SKY), low = is(FLOOR), cy = view.h * (0.16 + 0.24 * low - 0.16 * sky) + 0.02 * Math.sin(f.beat * 0.4), size = Math.min(0.54, view.w * 0.54) * (1 - 0.3 * low - 0.35 * sky - 0.15 * lasers) * (1 + 0.012 * f.pulse('kick'));
    const angle = turnAt(f.beat), levels = f.levels(2.5), lamps = Math.max(1, score.lanes.length);
    const lights = score.lanes.map((_, lane) => {
      const turn = lane / lamps * Math.PI * 2 + 0.5 + Math.sin(f.beat * 0.05 + lane) * 0.3 + f.beat * 0.05 * (lane % 2 ? 1 : -1), x = Math.cos(turn) * 0.8, y = 0.25 + Math.sin(turn) * 0.55, z = 0.7, long = Math.hypot(x, y, z);
      return { x: x / long, y: y / long, z: z / long, level: 0.12 + 1.3 * levels[lane], color: turned(f.lane(lane), (f.calm ? 0.2 : 0.6) * Math.sin(f.bar * 0.5 + lane * 2) * f.energy) };
    });
    p.line(cx, cy + size, cx, view.h + 0.1, 0.012, scale(f.colors.ink, 0.12));

    if (low > 0.01) floor(low);
    // Where every lamp's light lands on the wall behind, tile by tile.
    for (const tile of TILES) {
      const lon = tile.lon + angle, c = Math.cos(tile.lat), nx = c * Math.sin(lon) + tile.wobble * 0.05, ny = Math.sin(tile.lat), nz = c * Math.cos(lon);
      for (const light of lights) {
        const facing = nx * light.x + ny * light.y + nz * light.z;
        if (facing < 0.05) continue;
        const dz = 2 * facing * nz - light.z;
        if (dz > -0.16) continue;
        const reach = WALL / -dz, x = cx + (2 * facing * nx - light.x) * reach, y = cy + (2 * facing * ny - light.y) * reach;
        if (Math.abs(x) > view.w + 0.1 || Math.abs(y) > view.h + 0.1) continue;
        const spot = 0.024 + 0.011 * reach;
        p.turned(x, y, spot, spot * 0.72, Math.atan2(y - cy, x - cx) + 1.57, SHAPE.box, 0.008, 0.012, light.color, clamp(light.level * facing * 0.85 / (0.6 + reach * 0.35)), 1);
      }
    }
    // The kick is a pair of lamps on the floor.
    const kick = f.pulse('kick', 5), snare = f.pulse('snare', 7);
    for (const side of [-1, 1]) {
      const x = side * view.w * 0.86, y = -view.h * 0.98, tx = cx + side * size * 0.3 - x, ty = cy + size * 0.2 - y, long = Math.hypot(tx, ty) * 0.62;
      if (kick > 0.02) p.turned(x + tx * 0.62, y + ty * 0.62, long, 0.34, Math.atan2(ty, tx), SHAPE.beam, 0.08, 0, f.colors.hit, kick * 0.22, 1);
      if (snare > 0.02) p.turned(x + tx * 0.3 * side, view.h * 0.5, view.h * 0.7, 0.3, side > 0 ? 2.4 : 0.74, SHAPE.beam, 0.05, 0, f.lane(1), snare * 0.1, 1);
    }

    // A beam from the ball for every note, sweeping as it turns: a few at any time, a fan of them when the lasers are on.
    for (const note of f.sounding(0.9)) {
      const lit = strengthOf(note, time, 4) * (0.4 + 0.6 * note.velocity) * (0.16 + 0.84 * lasers) * (1 - 0.6 * low); if (lit < 0.03) continue;
      const color = lights[note.lane]?.color ?? f.colors.hit, swing = f.height(note.midi) * Math.PI * 1.7 + (f.beat * 0.12 + note.lane * 1.3) * (note.lane % 2 ? -1 : 1);
      for (let copy = 0; copy < (lasers > 0.5 ? 4 : 2); copy++) { const a = swing + copy * Math.PI / (lasers > 0.5 ? 2 : 1), long = view.w + view.h; p.turned(cx + Math.cos(a) * long / 2, cy + Math.sin(a) * long / 2, long / 2, 0.035 + 0.05 * lit, a, SHAPE.beam, 0.12, 0, color, lit * 0.5, 1); p.line(cx, cy, cx + Math.cos(a) * long, cy + Math.sin(a) * long, 0.0045, mix(color, f.colors.hit, 0.4), lit * 0.75, 0.002, 1); }
    }
    // The small balls go round the big one, each in a lane's light.
    if (sky > 0.01) for (let one = 0; one < 9; one++) {
      const ring = one < 4 ? 0 : 1, a = one * (ring ? 1.2566 : 1.5708) + f.beat * (ring ? -0.05 : 0.08), out = (ring ? 0.92 : 0.6) * (0.4 + 0.6 * sky), lane = one % lamps, lift = levels[lane] ?? 0;
      small(cx + Math.cos(a) * out * Math.min(1.5, view.w), cy + Math.sin(a) * out * Math.min(1.5, view.h), (0.1 + 0.05 * (one % 3) / 2 + 0.05 * lift) * sky, angle * (one % 2 ? 2.4 : -1.8) + one, f.lane(lane), lift);
    }
    // The ball: glass between the tiles, then the tiles, each showing what a mirror there would.
    p.disc(cx, cy, size * 1.004, scale(f.colors.back, 0.12));
    const half = TILE * 0.5 * 0.9 * size;
    for (const tile of TILES) {
      const lon = tile.lon + angle, c = Math.cos(tile.lat), s = Math.sin(tile.lat), sl = Math.sin(lon), cl = Math.cos(lon), nz = c * cl;
      if (nz < 0.02) continue;
      const nx = c * sl, tx = nx + tile.wobble * 0.13, ty = s + tile.wobble * 0.09, rx = 2 * nz * tx, ry = 2 * nz * ty, rz = 2 * nz * nz - 1;
      const room = 0.5 + 0.5 * Math.sin(rx * 8 + Math.sin(ry * 5) * 1.5 + tile.wobble * 2);
      let color = mix(scale(f.colors.back, 0.6), mix(f.colors.deep, f.colors.ink, 0.35), room * (0.35 + 0.4 * clamp(ry + 0.4)));
      for (const light of lights) {
        const shine = rx * light.x + ry * light.y + rz * light.z;
        if (shine > 0.55) color = mix(color, scale(light.color, 1 + 1.5 * light.level), clamp(((shine - 0.55) / 0.45) ** 3 * (0.35 + light.level)));
      }
      const wide = half * (Math.PI * 2 * c / COLUMNS[tile.row]) / TILE;
      p.quad(cx + nx * size, cy + s * size, cl * wide, 0, -s * sl * half, c * half, SHAPE.box, half * 0.08, 0, scale(color, 0.35 + 0.65 * nz), 1);
    }
    // The tiles the notes are on. A tile is chosen facing us when its note starts, and turns away with the ball.
    const starts = onceFor(score, 'ball-turn', () => score.notes.map(note => turnAt(placeIn(score.beats, note.start))));
    for (const note of f.sounding(1.6)) {
      const lit = strengthOf(note, time, 2.2) * (0.4 + 0.6 * note.velocity);
      if (lit < 0.02) continue;
      const row = Math.round(3 + f.height(note.midi) * (ROWS - 7)), step = Math.PI * 2 / COLUMNS[row], lat = -Math.PI / 2 + (row + 0.5) * TILE;
      const aimed = (chance(note.seed, 3) - 0.5) * 1.9 - starts[note.index], lon = Math.round(aimed / step) * step + angle, nz = Math.cos(lat) * Math.cos(lon);
      if (nz < 0.03) continue;
      const x = cx + Math.cos(lat) * Math.sin(lon) * size, y = cy + Math.sin(lat) * size, color = f.lane(note.lane);
      p.quad(x, y, Math.cos(lon) * half, 0, -Math.sin(lat) * Math.sin(lon) * half, Math.cos(lat) * half, SHAPE.box, half * 0.08, 0, mix(scale(color, 2.6), f.colors.ink, 0.25 * lit), clamp(lit * 1.3));
      p.glow(x, y, 0.1 + 0.16 * lit, color, lit * 0.55 * (0.3 + 0.7 * nz));
    }
    // A glint for every hat.
    for (const hit of f.hits(time - 0.4, time + 1e-6)) {
      if (hit.family !== 'hat' && hit.family !== 'cymbal') continue;
      const age = time - hit.time, big = hit.family === 'cymbal' ? 2.2 : 1, turn = chance(hit.seed, 7) * 6.28, out = Math.sqrt(chance(hit.seed, 8)) * size * 0.85, alive = Math.exp(-age * 11 / big) * hit.strength;
      p.turned(cx + Math.cos(turn) * out, cy + Math.sin(turn) * out, 0.11 * big * alive + 0.02, 0.11 * big * alive + 0.02, 0.2, SHAPE.star, 0.42, 0.002, scale(f.colors.hit, 1.6), alive, 1);
    }

    function small(x: number, y: number, r: number, spin: number, color: typeof f.colors.hit, lift: number) {
      p.line(x, y + r, x, y + 3, 0.003, scale(f.colors.ink, 0.1)); p.glow(x, y, r * 2.6, color, 0.2 + 0.6 * lift); p.disc(x, y, r, scale(f.colors.back, 0.15)); const half = r * 1.5708 / SMALL_ROWS * 0.88;
      for (const tile of SMALL) { const lon = tile.lon + spin, c = Math.cos(tile.lat), nz = c * Math.cos(lon); if (nz < 0.04) continue; const nx = c * Math.sin(lon), s = Math.sin(tile.lat), shine = clamp(nx * 0.4 + s * 0.55 + nz * 0.5 + tile.wobble * 0.5) ** 4; p.quad(x + nx * r, y + s * r, Math.cos(lon) * half, 0, -s * Math.sin(lon) * half, c * half, SHAPE.box, half * 0.1, 0, mix(scale(color, 0.12 + 0.2 * nz), scale(mix(color, f.colors.ink, 0.35), 1 + 1.6 * lift), shine), 1); }
    }
    // A floor of lit squares going away from us. Each beat has a pattern of its own, and each lane a colour in it.
    function floor(on: number) {
      const horizon = -view.h * 0.25, beat = Math.floor(f.beat), fresh = Math.exp(-(f.beat - beat) * 2.2), kick = f.pulse('kick', 5), snare = f.pulse('snare', 5), pattern = Math.floor(beat / 8) % 4;
      const put = (x: number, z: number) => ({ x: x / z, y: horizon - 0.62 / z });
      for (let row = 9; row >= 0; row--) for (let column = -9; column < 9; column++) {
        const z1 = 0.62 + row * 0.3, z2 = z1 + 0.27, z = (z1 + z2) / 2, x = (column + 0.5) * 0.3, middle = put(x, z), half = 0.135 / z; if (Math.abs(middle.x) - half > view.w + 0.1 || middle.y < -view.h - 0.2) continue;
        const ring = Math.max(Math.abs(column + 0.5), Math.abs(row - 4) + 0.5), lane = pattern === 0 ? (column + row + beat + 90) % 5 : pattern === 1 ? (Math.floor(ring) + 5 - beat % 5) % 5 : pattern === 2 ? (column + 9 + beat) % 5 : Math.floor(chance(column * 31 + row, beat + 7) * 5), picked = pattern === 1 ? (Math.floor(ring) + 3 - beat % 3) % 3 === 0 : chance(column * 17 + row, beat) < 0.3 + 0.3 * f.energy;
        const lit = (0.1 + 0.55 * (levels[lane % lamps] ?? 0) + (picked ? (f.calm ? 0.25 : 0.55) * fresh * (0.4 + 0.6 * f.energy) : 0) + 0.2 * (row % 2 ? kick : snare)) * on, top = put(x, z2), foot = put(x, z1), slant = (put(x, z2).x - put(x, z1).x) / 2;
        p.quad(middle.x, (top.y + foot.y) / 2, half, 0, slant, (top.y - foot.y) / 2, SHAPE.box, 0.004, 0.002, scale(turned(f.lane(lane), row * 0.08), 0.12 + 1.1 * lit), on * clamp(1.25 - row * 0.09));
        if (lit > 0.5) p.glow(middle.x, middle.y, half * 1.6, f.lane(lane), (lit - 0.4) * 0.5);
      }
    }
  },
};
