import type { Frame } from '../draw/frame';
import type { Painter } from '../draw/painter';

export interface Look {
  id: string;
  name: string;
  // What is drawn from what, for the person choosing.
  about: string;
  palette: string;
  // GLSL: `vec3 ground(vec2 p)`, what is behind the shapes (the uniforms are in stage.ts).
  ground?: string;
  glow?: number;
  film?: number;
  grain?: number;
  shade?: number;
  // Draws one moment. It must depend on nothing but the frame: no clock, no memory, no Math.random.
  paint(painter: Painter, frame: Frame): void;
}
