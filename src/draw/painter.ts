import type { Rgb } from './color';

// What a look draws with: a list of simple shapes, in order. It is plain numbers, so a frame can be
// made and checked without a screen. The middle of the picture is 0,0, y goes up, and the shorter
// side is 2 long whatever the picture's shape.
export const SHAPE = { box: 0, disc: 1, ring: 2, petal: 3, polygon: 4, glow: 5, half: 6, beam: 7, quarter: 8, star: 9, arc: 10 } as const;
export type Shape = (typeof SHAPE)[keyof typeof SHAPE];
export const FLOATS = 14;
export const MAX_SHAPES = 60000;

export class Painter {
  data = new Float32Array(4096 * FLOATS);
  count = 0;
  begin() { this.count = 0; }

  // `ux,uy` and `vx,vy` are the shape's half width and half height as arrows, so it can be turned and
  // slanted. `param` depends on the shape. `soft` blurs the edge. With `add` 1 it is light, added to
  // what is under it; with 0 it is paint, covering it.
  quad(x: number, y: number, ux: number, uy: number, vx: number, vy: number, shape: Shape, param: number, soft: number, color: Rgb, alpha: number, add = 0) {
    if (!(alpha > 0.002) || this.count >= MAX_SHAPES) return;
    const at = this.count * FLOATS;
    if (at + FLOATS > this.data.length) { const grown = new Float32Array(this.data.length * 2); grown.set(this.data); this.data = grown; }
    const d = this.data;
    d[at] = x; d[at + 1] = y; d[at + 2] = ux; d[at + 3] = uy; d[at + 4] = vx; d[at + 5] = vy;
    d[at + 6] = shape; d[at + 7] = param; d[at + 8] = soft; d[at + 9] = add;
    d[at + 10] = color[0]; d[at + 11] = color[1]; d[at + 12] = color[2]; d[at + 13] = alpha;
    this.count++;
  }
  turned(x: number, y: number, w: number, h: number, angle: number, shape: Shape, param: number, soft: number, color: Rgb, alpha: number, add = 0) {
    const c = Math.cos(angle), s = Math.sin(angle);
    this.quad(x, y, c * w, s * w, -s * h, c * h, shape, param, soft, color, alpha, add);
  }
  disc(x: number, y: number, r: number, color: Rgb, alpha = 1, soft = 0, add = 0) { this.quad(x, y, r, 0, 0, r, SHAPE.disc, 0, soft, color, alpha, add); }
  ring(x: number, y: number, r: number, thick: number, color: Rgb, alpha = 1, soft = 0, add = 0) { this.quad(x, y, r, 0, 0, r, SHAPE.ring, thick / 2, soft, color, alpha, add); }
  glow(x: number, y: number, r: number, color: Rgb, alpha = 1) { this.quad(x, y, r, 0, 0, r, SHAPE.glow, 0, 0, color, alpha, 1); }
  box(x: number, y: number, w: number, h: number, round: number, color: Rgb, alpha = 1, soft = 0, add = 0) { this.quad(x, y, w, 0, 0, h, SHAPE.box, round, soft, color, alpha, add); }
  // Part of a circle round `cx,cy`, from the middle of it at angle `a`, `half` radians each way. Its ends are cut square.
  arc(cx: number, cy: number, r: number, a: number, half: number, thick: number, color: Rgb, alpha = 1, add = 0) {
    const across = Math.sin(Math.min(1.5, half)) * r, deep = r * (1 - Math.cos(Math.min(1.5, half))) + thick / 2, c = Math.cos(a), s = Math.sin(a);
    this.quad(cx + c * r, cy + s * r, -s * across, c * across, c * deep, s * deep, SHAPE.arc, r, thick / 2, color, alpha, add);
  }
  line(x1: number, y1: number, x2: number, y2: number, thick: number, color: Rgb, alpha = 1, soft = 0, add = 0) {
    const dx = (x2 - x1) / 2, dy = (y2 - y1) / 2, length = Math.hypot(dx, dy);
    if (length < 1e-6) return;
    const nx = -dy / length * thick / 2, ny = dx / length * thick / 2, over = (length + thick / 2) / length;
    this.quad((x1 + x2) / 2, (y1 + y2) / 2, dx * over, dy * over, nx, ny, SHAPE.box, thick / 2, soft, color, alpha, add);
  }
}
