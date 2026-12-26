import type { Score } from './song/score';
import type { Palette } from './draw/color';
import { SCENE_HEX } from './looks/scenes';
import { clock, h } from './dom';

// The song as a strip: a block for each scene and its notes in it. Pressed or dragged, it moves the song.
export class Strip {
  readonly element: HTMLDivElement;
  private readonly canvas = h('canvas', { 'aria-hidden': 'true' });
  private readonly mark = h('div', { class: 'strip-mark' });
  private score: Score | null = null; private palette: Palette | null = null; private length = 1;
  constructor(private readonly seek: (time: number) => void) {
    this.element = h('div', { class: 'strip', role: 'slider', tabindex: '0', 'aria-label': 'Place in the song', 'aria-valuemin': '0' }, this.canvas, this.mark);
    const to = (event: PointerEvent) => { const box = this.element.getBoundingClientRect(); this.seek(Math.max(0, Math.min(1, (event.clientX - box.left) / box.width)) * this.length); };
    this.element.addEventListener('pointerdown', event => { this.element.setPointerCapture(event.pointerId); to(event); });
    this.element.addEventListener('pointermove', event => { if (this.element.hasPointerCapture(event.pointerId)) to(event); });
    this.element.addEventListener('keydown', event => {
      const now = Number(this.element.getAttribute('aria-valuenow')), go = ({ ArrowLeft: now - 5, ArrowRight: now + 5, Home: 0, End: this.score?.seconds ?? 0 } as Record<string, number>)[event.key];
      if (go !== undefined) { event.preventDefault(); event.stopPropagation(); this.seek(go); }
    });
    new ResizeObserver(() => this.draw()).observe(this.element);
  }
  show(score: Score, palette: Palette, length: number) { this.score = score; this.palette = palette; this.length = length; this.element.setAttribute('aria-valuemax', String(Math.round(length))); this.draw(); }
  at(time: number) {
    this.mark.style.transform = `translateX(${time / this.length * this.element.clientWidth}px)`;
    const whole = String(Math.round(time));
    if (this.element.getAttribute('aria-valuenow') === whole) return;
    const section = this.score?.sections.find(item => time < item.end);
    this.element.setAttribute('aria-valuenow', whole);
    this.element.setAttribute('aria-valuetext', `${clock(time)}${section ? `, ${section.name}` : ''}`);
  }
  private draw() {
    const { score, palette, canvas } = this, wide = this.element.clientWidth, high = this.element.clientHeight, dense = Math.min(2, devicePixelRatio || 1);
    if (!score || !palette || !wide || !high) return;
    canvas.width = wide * dense; canvas.height = high * dense;
    const c = canvas.getContext('2d')!, x = (time: number) => time / this.length * wide;
    c.scale(dense, dense); c.fillStyle = palette.back; c.fillRect(0, 0, wide, high);
    for (const section of score.sections) {
      c.globalAlpha = 0.42; c.fillStyle = (section.color && SCENE_HEX[section.color]) || palette.lanes[section.index % 5];
      c.fillRect(x(section.start), 0, Math.max(1, x(section.end) - x(section.start) - 1), high);
    }
    c.globalAlpha = 0.95;
    for (const note of score.notes) { c.fillStyle = palette.lanes[note.lane % 5]; c.fillRect(x(note.start), high - 7 - (note.midi - score.low) / Math.max(1, score.high - score.low) * (high - 26), Math.max(1.2, x(note.end) - x(note.start)), 2); }
    c.fillStyle = palette.ink; c.font = '600 11px "Hanken Grotesk Variable", sans-serif'; c.textBaseline = 'top';
    for (const section of score.sections) { const room = x(section.end) - x(section.start) - 10; if (c.measureText(section.name).width <= room) c.fillText(section.name, x(section.start) + 5, 5); }
  }
}
