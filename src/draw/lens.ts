import type { Rgb } from './color';
import { chance, clamp, ease, ownOf, type Frame, type View } from './frame';

// Where a look is seen from: how close, how far it is tipped (an angle), and what is in the middle.
export interface Camera { zoom: number; turn: number; x: number; y: number }
export const STRAIGHT: Camera = { zoom: 1, turn: 0, x: 0, y: 0 };
// What is done to the finished picture. `folds` is how many times a kaleidoscope folds it and `fold` how much, `swirl`
// winds the middle up, `melt` lets it run, `echo` lays larger copies of it over itself, `split` parts its colours,
// `hue` turns them all round the wheel, `shock` is a ring going out from the middle and `grade` a coloured glass.
export interface Lens { folds: number; fold: number; foldTurn: number; swirl: number; melt: number; echo: number; echoTurn: number; split: number; hue: number; shock: number; shockAt: number; grade: Rgb }
export const CLEAR: Lens = { folds: 6, fold: 0, foldTurn: 0, swirl: 0, melt: 0, echo: 0, echoTurn: 0, split: 0, hue: 0, shock: 0, shockAt: 0, grade: [1, 1, 1] };
export const isClear = (lens: Lens) => (['fold', 'swirl', 'melt', 'echo', 'split', 'hue', 'shock'] as const).every(key => Math.abs(lens[key]) < 0.0004) && lens.grade.every(part => Math.abs(part - 1) < 0.002);

// A look only draws what is in the picture, so a camera may never see past its edge: it goes closer until it does not.
export function within(camera: Camera, view: View): Camera {
  const c = Math.abs(Math.cos(camera.turn)), s = Math.abs(Math.sin(camera.turn)), x = clamp(camera.x, -view.w * 0.8, view.w * 0.8), y = clamp(camera.y, -view.h * 0.8, view.h * 0.8);
  return { turn: camera.turn, x, y, zoom: Math.max(camera.zoom, (view.w * c + view.h * s) / (view.w - Math.abs(x)), (view.h * c + view.w * s) / (view.h - Math.abs(y))) };
}

// The moves a camera makes by itself: a different one each chapter, each running into the next.
const SHOTS: Array<(at: number, side: number) => Camera> = [
  (at) => ({ zoom: 1 + at, turn: 0, x: 0, y: 0 }),
  (at) => ({ zoom: 2 - at, turn: 0, x: 0, y: 0 }),
  (at, side) => ({ zoom: 1.7, turn: 0, x: (at - 0.5) * 1.5 * side, y: 0 }),
  (at, side) => ({ zoom: 1.35, turn: (at - 0.5) * 1.6 * side, x: 0, y: 0 }),
  (at, side) => ({ zoom: 1.6, turn: (0.5 - at) * 0.8 * side, x: (at - 0.5) * 0.7 * side, y: (at - 0.5) * 0.8 }),
  (at, side) => ({ zoom: 1.5 + 0.3 * Math.sin(at * 3.14), turn: Math.sin(at * 6.28) * 0.5 * side, x: Math.sin(at * 6.28) * 0.5, y: Math.cos(at * 6.28) * 0.3 }),
];
// `far` is how much of all that a look can bear, `lean` how much of the tipping, and `punch` how hard the kick pushes.
export function moves(f: Frame, { far = 0.2, lean = 0.12, punch = 0.02 } = {}): Camera {
  const calm = f.calm ? 0.45 : 1, own = ownOf(f.score), shot = (number: number, at: number) => SHOTS[number === 0 ? 0 : Math.floor(chance(number, 71 + own) * SHOTS.length)](at, chance(number, 72 + own) > 0.5 ? 1 : -1);
  const now = shot(f.chapter, f.through), was = f.chapter ? shot(f.chapter - 1, 1) : now, into = f.chapter ? ease((f.time - f.began) / 2.2) : 1, between = (key: keyof Camera) => was[key] + (now[key] - was[key]) * into;
  const sway = f.time * 0.21;
  return { zoom: 1 + (between('zoom') - 1) * far * calm + (f.calm ? 0 : punch * f.pulse('kick', 7) * (0.3 + 0.7 * f.energy)) + 0.05 * f.build * calm, turn: (between('turn') * lean + Math.sin(sway) * 0.012) * calm, x: (between('x') * far + Math.sin(sway * 1.3) * 0.012) * calm, y: (between('y') * far + Math.sin(sway * 1.7 + 1) * 0.01) * calm };
}

// What the drums do to the glass: a snare parts the colours, a cymbal or a new chapter sends a ring out.
export function knocks(f: Frame, { split = 0.006, shock = 0.09 } = {}): Pick<Lens, 'split' | 'shock' | 'shockAt'> {
  if (f.calm) return { split: 0, shock: 0, shockAt: 0 };
  let since = f.chapter ? f.time - f.began : 99, hard = 1;
  for (const hit of f.hits(f.time - 1.2, f.time + 1e-6)) if (hit.family === 'cymbal' && f.time - hit.time < since) { since = f.time - hit.time; hard = 0.7 * hit.strength; }
  return { split: split * (f.pulse('snare', 8) * (0.25 + 0.75 * f.energy) + 1.2 * f.build), shock: since < 1.3 ? shock * hard * (1 - since / 1.3) ** 1.5 : 0, shockAt: since * 1.9 };
}
