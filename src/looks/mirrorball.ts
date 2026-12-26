import type { Look } from './look';
import { SHAPE } from '../draw/painter';
import { chance, clamp, onceFor, placeIn, strengthOf } from '../draw/frame';
import { mix, scale } from '../draw/color';

// A real mirror ball, as far as light goes: each lane is a lamp, each tile sends its light where a
// mirror at that angle would, and the spots on the wall are where it lands.
const ROWS = 22, TILE = Math.PI / ROWS, TURN = 0.11, WALL = 1.5;
interface Tile { lat: number; lon: number; row: number; wobble: number }
const TILES: Tile[] = [], COLUMNS: number[] = [];
for (let row = 0; row < ROWS; row++) {
  const lat = -Math.PI / 2 + (row + 0.5) * TILE, columns = Math.max(4, Math.round(2 * Math.PI * Math.cos(lat) / TILE));
  COLUMNS.push(columns);
  for (let at = 0; at < columns; at++) TILES.push({ lat, lon: at / columns * Math.PI * 2, row, wobble: chance(row, at) - 0.5 });
}

export const mirrorball: Look = {
  id: 'mirrorball', name: 'Mirror ball', palette: 'velvet', glow: 0.9, shade: 0.45,
  about: 'Each synth is a coloured lamp. Notes light the tiles, high notes near the top, and the ball throws them round the room.',
  ground: `vec3 ground(vec2 p) {
    float fold = sin(p.x * 13.0 + sin(p.y * 0.7) * 0.8 + noise(vec2(p.x * 3.0, 1.0)) * 3.0);
    float cloth = 0.55 + 0.45 * fold; cloth *= 0.8 + 0.2 * noise(vec2(p.x * 40.0, p.y * 2.0));
    float hang = smoothstep(-uView.y, uView.y * 0.9, p.y);
    vec3 c = mix(uBack * 0.25, uDeep * 0.55, cloth * (0.35 + 0.65 * hang));
    for (int i = 0; i < 5; i++) { float x = (float(i) - 2.0) * uView.x * 0.42; c += uLane[i] * uLevel[i] * 0.10 * (0.4 + 0.6 * cloth) * exp(-pow((p.x - x) * 1.5, 2.0)) * smoothstep(uView.y * 1.3, -uView.y, p.y); }
    float floorAt = -uView.y * 0.8; if (p.y < floorAt) { c = mix(uBack * 0.12, uDeep * 0.5, 0.25 + 0.4 * noise(vec2(p.x * 5.0 / (0.3 + floorAt - p.y), (p.y - floorAt) * 40.0))) + uHit * uKick * 0.05; }
    return c;
  }`,
  paint(p, f) {
    const { view, time, score } = f, cx = 0, cy = view.h * 0.16, size = Math.min(0.54, view.w * 0.54) * (1 + 0.012 * f.pulse('kick'));
    const angle = f.beat * TURN, levels = f.levels(2.5), lamps = Math.max(1, score.lanes.length);
    const lights = score.lanes.map((_, lane) => {
      const turn = lane / lamps * Math.PI * 2 + 0.5 + Math.sin(f.beat * 0.05 + lane) * 0.3, x = Math.cos(turn) * 0.8, y = 0.25 + Math.sin(turn) * 0.55, z = 0.7, long = Math.hypot(x, y, z);
      return { x: x / long, y: y / long, z: z / long, level: 0.12 + 1.1 * levels[lane], color: f.lane(lane) };
    });
    p.line(cx, cy + size, cx, view.h + 0.1, 0.012, scale(f.colors.ink, 0.12));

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
        if (shine > 0.55) color = mix(color, scale(light.color, 1 + 3 * light.level), clamp(((shine - 0.55) / 0.45) ** 3 * (0.35 + light.level)));
      }
      const wide = half * (Math.PI * 2 * c / COLUMNS[tile.row]) / TILE;
      p.quad(cx + nx * size, cy + s * size, cl * wide, 0, -s * sl * half, c * half, SHAPE.box, half * 0.08, 0, scale(color, 0.35 + 0.65 * nz), 1);
    }
    // The tiles the notes are on. A tile is chosen facing us when its note starts, and turns away with the ball.
    const starts = onceFor(score, 'ball-turn', () => score.notes.map(note => placeIn(score.beats, note.start) * TURN));
    for (const note of f.sounding(1.6)) {
      const lit = strengthOf(note, time, 2.2) * (0.4 + 0.6 * note.velocity);
      if (lit < 0.02) continue;
      const row = Math.round(3 + f.height(note.midi) * (ROWS - 7)), step = Math.PI * 2 / COLUMNS[row], lat = -Math.PI / 2 + (row + 0.5) * TILE;
      const aimed = (chance(note.index, 3) - 0.5) * 1.9 - starts[note.index], lon = Math.round(aimed / step) * step + angle, nz = Math.cos(lat) * Math.cos(lon);
      if (nz < 0.03) continue;
      const x = cx + Math.cos(lat) * Math.sin(lon) * size, y = cy + Math.sin(lat) * size, color = f.lane(note.lane);
      p.quad(x, y, Math.cos(lon) * half, 0, -Math.sin(lat) * Math.sin(lon) * half, Math.cos(lat) * half, SHAPE.box, half * 0.08, 0, mix(scale(color, 2.6), f.colors.ink, 0.25 * lit), clamp(lit * 1.3));
      p.glow(x, y, 0.1 + 0.16 * lit, color, lit * 0.55 * (0.3 + 0.7 * nz));
    }
    // A glint for every hat.
    for (const hit of f.hits(time - 0.4, time + 1e-6)) {
      if (hit.family !== 'hat' && hit.family !== 'cymbal') continue;
      const age = time - hit.time, big = hit.family === 'cymbal' ? 2.2 : 1, turn = chance(hit.index, 7) * 6.28, out = Math.sqrt(chance(hit.index, 8)) * size * 0.85, alive = Math.exp(-age * 11 / big) * hit.strength;
      p.turned(cx + Math.cos(turn) * out, cy + Math.sin(turn) * out, 0.11 * big * alive + 0.02, 0.11 * big * alive + 0.02, 0.2, SHAPE.star, 0.42, 0.002, scale(f.colors.hit, 1.6), alive, 1);
    }
  },
};
