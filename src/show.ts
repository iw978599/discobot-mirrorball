import type { Score } from './song/score';
import type { Look } from './looks/look';
import type { Palette } from './draw/color';
import { Stage } from './draw/stage';
import { Lettering, type Words } from './words';
import { clamp } from './draw/frame';

export interface Show { score: Score; look: Look; palette: Palette; words: Words; calm?: boolean }
// How long the picture goes on after the last bar, while the sound dies away.
export const TAIL = 3.5;
export const showLength = (score: Score) => score.seconds + TAIL;

// A stage with its lettering: the page's own, a thumbnail's, a poster's and a video's are all one of these,
// so they cannot differ.
export class Projector {
  readonly stage: Stage;
  private readonly lettering = new Lettering();
  constructor(readonly canvas: HTMLCanvasElement | OffscreenCanvas) { this.stage = new Stage(canvas); }
  draw(show: Show, time: number, { words = true, from = 0, to = showLength(show.score), fades = true } = {}) {
    const written = words ? this.lettering.at(show.score, time, show.words, show.palette, this.canvas.width, this.canvas.height) : null;
    const fade = fades ? clamp(Math.min((time - from) / 0.5 + 0.02, (to - time) / 1.2)) : 1;
    this.stage.draw(show.score, time, show.look, show.palette, written?.canvas ?? null, written?.key ?? null, fade, show.calm);
  }
}
