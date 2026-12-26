import type { Score } from './song/score';
import type { Palette } from './draw/color';
import { clamp, ease } from './draw/frame';

// The lettering laid over a picture: the song's title as it opens, and the scenes as they change.
export interface Words { title: string; by: string; showTitle: boolean; showScenes: boolean }
const TITLE_FOR = 5.2, SCENE_FOR = 2.6;

export class Lettering {
  readonly canvas = document.createElement('canvas');
  private key = '';
  // Draws the words for a moment, only when they are not what is drawn already. Null when there are none.
  at(score: Score, time: number, words: Words, palette: Palette, width: number, height: number): { canvas: HTMLCanvasElement; key: string } | null {
    const step = (value: number) => Math.round(clamp(value) * 24) / 24;
    const title = words.showTitle && (words.title || words.by) ? step(Math.min(ease((time - 0.35) / 0.7), ease((TITLE_FOR - time) / 0.8))) : 0;
    const section = words.showScenes ? score.sections.find(item => time >= item.start && time < item.end) : undefined;
    const scene = section && !(title > 0) ? step(Math.min(ease((time - section.start) / 0.3), ease((section.start + SCENE_FOR - time) / 0.6))) : 0;
    if (title <= 0 && scene <= 0) return null;
    const key = [title, scene, section?.index, words.title, words.by, palette.id, width, height].join('|');
    if (key !== this.key) {
      this.key = key;
      if (this.canvas.width !== width || this.canvas.height !== height) { this.canvas.width = width; this.canvas.height = height; }
      const c = this.canvas.getContext('2d')!, short = Math.min(width, height), edge = short * 0.075;
      c.clearRect(0, 0, width, height);
      c.fillStyle = palette.ink; c.textBaseline = 'alphabetic';
      c.shadowColor = palette.back; c.shadowBlur = short * 0.03;
      if (title > 0) {
        c.globalAlpha = title;
        let size = short * 0.13;
        const lines = (at: number) => {
          c.font = `400 ${at}px Shrikhand, serif`;
          const made: string[] = [];
          for (const word of words.title.split(/\s+/).filter(Boolean)) { const last = made[made.length - 1]; if (last && c.measureText(`${last} ${word}`).width < width - edge * 2) made[made.length - 1] = `${last} ${word}`; else made.push(word); }
          return made;
        };
        let made = lines(size);
        while (size > short * 0.05 && (made.length > 3 || made.some(line => c.measureText(line).width > width - edge * 2))) { size *= 0.9; made = lines(size); }
        let y = height - edge - (words.by ? short * 0.06 : 0) - (made.length - 1) * size * 1.02;
        for (const line of made) { c.fillText(line, edge, y); y += size * 1.02; }
        if (words.by) { c.font = `600 ${short * 0.036}px "Hanken Grotesk Variable", sans-serif`; c.fillText(words.by, edge * 1.05, height - edge); }
      } else {
        c.globalAlpha = scene;
        c.font = `400 ${short * 0.062}px Shrikhand, serif`;
        c.fillText(section!.name, edge, height - edge, width - edge * 2);
      }
      c.globalAlpha = 1; c.shadowBlur = 0;
    }
    return { canvas: this.canvas, key };
  }
}
