import type { Frame } from '../draw/frame';
import type { Painter } from '../draw/painter';
import type { Camera, Lens } from '../draw/lens';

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
  // How many settings it moves between, a new one each chapter: `f.kinds(modes)`, and `is(kind)` in the ground.
  modes?: number;
  // Where it is seen from, and what is done to the finished picture. Without them it is seen straight and left alone.
  camera?(frame: Frame): Partial<Camera>;
  lens?(frame: Frame): Partial<Lens>;
  // Draws one moment. It must depend on nothing but the frame: no clock, no memory, no Math.random.
  paint(painter: Painter, frame: Frame): void;
}
