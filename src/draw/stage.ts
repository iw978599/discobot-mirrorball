import { FLOATS, Painter } from './painter';
import { Frame, longestOf, type View } from './frame';
import { colorsOf, type Palette } from './color';
import type { Score } from '../song/score';
import type { Look } from '../looks/look';
import { STRAIGHT, CLEAR, isClear, within, type Camera, type Lens } from './lens';

// The one thing that touches WebGL. It draws a look's ground, then its shapes, into light, spreads
// the brightest of it (bloom) and develops the result like film.

const SHAPES_VERTEX = `#version 300 es
layout(location=0) in vec2 corner;
layout(location=1) in vec2 at; layout(location=2) in vec4 axes; layout(location=3) in vec4 kind; layout(location=4) in vec4 tint;
uniform vec2 uView; uniform float uPixel; uniform vec4 uCamera;
out vec2 vAt; flat out vec2 vHalf; flat out vec4 vKind; flat out vec4 vTint;
void main() {
  float lu = max(length(axes.xy), 1e-5), lv = max(length(axes.zw), 1e-5);
  float pad = kind.z + uPixel * 1.5 + (kind.x == 2.0 ? kind.y : 0.0);
  vec2 grown = vec2(1.0 + pad / lu, 1.0 + pad / lv);
  vec2 c = corner * grown;
  vAt = c * vec2(lu, lv); vHalf = vec2(lu, lv); vKind = kind; vTint = tint;
  vec2 q = at + axes.xy * c.x + axes.zw * c.y - uCamera.zw;
  gl_Position = vec4(vec2(uCamera.x * q.x - uCamera.y * q.y, uCamera.y * q.x + uCamera.x * q.y) / uView, 0.0, 1.0);
}`;
const SHAPES_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vAt; flat in vec2 vHalf; flat in vec4 vKind; flat in vec4 vTint;
uniform float uPixel;
out vec4 color;
float ellipse(vec2 p, vec2 h) { float k = length(p / h); return k < 1e-4 ? -min(h.x, h.y) : k * (k - 1.0) / length(p / (h * h)); }
void main() {
  int shape = int(vKind.x + 0.5); vec2 p = vAt, h = vHalf; float param = vKind.y, d = 0.0, light = 1.0;
  if (shape == 5) {
    float k = length(p / h); light = max(0.0, 1.0 - k); light = light * light * (0.35 + 0.65 * light); d = -1.0;
  } else if (shape == 7) {
    float along = clamp(p.x / h.x * 0.5 + 0.5, 0.0, 1.0), wide = h.y * mix(param, 1.0, along);
    float across = abs(p.y) / max(wide, 1e-4);
    light = pow(1.0 - along, 1.4) * smoothstep(1.0, 0.0, across) * smoothstep(0.0, 0.03, along); d = -1.0;
  } else if (shape == 1) d = ellipse(p, h);
  else if (shape == 2) d = abs(ellipse(p, h)) - param;
  else if (shape == 3) { float u = p.x / h.x, edge = h.y * (1.0 - u * u), slope = 2.0 * h.y * u / h.x; d = (abs(p.y) - edge) / sqrt(1.0 + slope * slope); }
  else if (shape == 4) { float turn = 6.2831853 / param, a = atan(p.x / h.x, p.y / h.y); a = mod(a + turn * 0.5, turn) - turn * 0.5; d = (length(p / h) * cos(a) - cos(turn * 0.5)) * min(h.x, h.y); }
  else if (shape == 6) d = max(ellipse(vec2(p.x, p.y + h.y), vec2(h.x, h.y * 2.0)), -p.y - h.y);
  else if (shape == 8) d = max(ellipse(p + h, h * 2.0), max(-p.x - h.x, -p.y - h.y));
  else if (shape == 9) { vec2 q = abs(p) / h; d = (pow(pow(q.x, param) + pow(q.y, param), 1.0 / param) - 1.0) * min(h.x, h.y) * 0.5; }
  else if (shape == 10) d = max(abs(length(vec2(p.x, p.y + param)) - param) - vKind.z, abs(p.x) - h.x);
  else { float r = min(param, min(h.x, h.y)); vec2 q = abs(p) - h + r; d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
  float edge = max(uPixel * 0.75, shape == 10 ? 0.0 : vKind.z);
  float cover = (shape == 5 || shape == 7) ? light : 1.0 - smoothstep(-edge, edge, d);
  float a = cover * vTint.a;
  if (a < 0.0005) discard;
  color = vec4(vTint.rgb * a, a * (1.0 - vKind.w));
}`;
const FULL_VERTEX = `#version 300 es
layout(location=0) in vec2 corner; out vec2 vUv; void main() { vUv = corner * 0.5 + 0.5; gl_Position = vec4(corner, 0.0, 1.0); }`;
const GROUND_HEAD = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 color;
uniform vec2 uView; uniform float uTime, uBeat, uBar, uKick, uSnare, uHat, uProgress, uEnergy, uBuild, uMode, uWas, uInto, uChapter; uniform vec4 uCamera; uniform vec3 uBack, uDeep, uInk, uHit; uniform vec3 uLane[5]; uniform float uLevel[5];
// How much of one of the look's settings there is now.
float is(float kind) { return (abs(uMode - kind) < 0.5 ? uInto : 0.0) + (abs(uWas - kind) < 0.5 ? 1.0 - uInto : 0.0); }
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
`;
const PLAIN_GROUND = 'vec3 ground(vec2 p) { return uBack; }';
// What is done to the finished picture, before its light spreads. It knows nothing of the frame before, so a moment
// always looks the same: an echo is the same picture, larger, and not an older one.
const LENS = `#version 300 es
precision highp float; in vec2 vUv; out vec4 color; uniform sampler2D uFrom; uniform vec2 uView;
uniform float uTime, uFolds, uFold, uFoldTurn, uSwirl, uMelt, uEcho, uEchoTurn, uSplit, uHue, uShock, uShockAt, uLight; uniform vec3 uGrade;
vec2 inside(vec2 p) { vec2 uv = p / uView * 0.5 + 0.5; return 1.0 - abs(mod(uv, 2.0) - 1.0); }
vec2 turn(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
vec3 hued(vec3 c, float a) { float k = cos(a), s = sin(a) * 0.57735; return max(c * k + (c.brg - c.gbr) * s + (c.r + c.g + c.b) / 3.0 * (1.0 - k), 0.0); }
void main() {
  vec2 p = (vUv * 2.0 - 1.0) * uView; float r = length(p);
  if (uShock > 0.001) { float d = r - uShockAt; p -= p / max(r, 0.05) * uShock * exp(-d * d * 28.0); }
  if (uFold > 0.001) {
    float part = 6.2831853 / uFolds, a = atan(p.y, p.x) + uFoldTurn; a = abs(mod(a, part) - part * 0.5) + uFoldTurn * 0.35;
    p = mix(p, vec2(cos(a), sin(a)) * length(p), uFold);
  }
  p = turn(p, uSwirl * exp(-r * 1.3));
  p += uMelt * vec2(sin(p.y * 3.1 + uTime * 1.3 + sin(p.x * 2.3 - uTime * 0.7)), sin(p.x * 2.7 - uTime * 1.1 + sin(p.y * 2.1 + uTime * 0.9)));
  vec3 c = uSplit > 0.0003 ? vec3(texture(uFrom, inside(p * (1.0 + uSplit))).r, texture(uFrom, inside(p)).g, texture(uFrom, inside(p * (1.0 - uSplit))).b) : texture(uFrom, inside(p)).rgb;
  if (uEcho > 0.001) {
    float left = uEcho;
    for (int i = 1; i <= 5; i++) {
      p = turn(p, uEchoTurn) * 0.84; vec3 e = hued(texture(uFrom, inside(p)).rgb, float(i) * 0.45);
      c = uLight > 0.5 ? min(c, mix(vec3(1.0), e, left)) : max(c, e * left); left *= 0.72;
    }
  }
  if (abs(uHue) > 0.001) c = hued(c, uHue);
  color = vec4(c * uGrade, 1.0);
}`;
const DOWN = `#version 300 es
precision highp float; in vec2 vUv; out vec4 color; uniform sampler2D uFrom; uniform vec2 uStep; uniform float uKnee;
void main() {
  vec3 c = vec3(0.0);
  for (int y = -1; y <= 1; y += 2) for (int x = -1; x <= 1; x += 2) c += texture(uFrom, vUv + vec2(x, y) * uStep).rgb * 0.25;
  if (uKnee > 0.0) { float most = max(c.r, max(c.g, c.b)); c *= smoothstep(uKnee * 0.4, uKnee * 1.6, most); c = min(c, vec3(8.0)); }
  color = vec4(c, 1.0);
}`;
const UP = `#version 300 es
precision highp float; in vec2 vUv; out vec4 color; uniform sampler2D uFrom; uniform vec2 uStep; uniform float uKnee;
void main() {
  vec3 c = texture(uFrom, vUv).rgb * 4.0;
  for (int i = -1; i <= 1; i += 2) { c += texture(uFrom, vUv + vec2(i, 0) * uStep).rgb * 2.0; c += texture(uFrom, vUv + vec2(0, i) * uStep).rgb * 2.0; }
  for (int y = -1; y <= 1; y += 2) for (int x = -1; x <= 1; x += 2) c += texture(uFrom, vUv + vec2(x, y) * uStep).rgb;
  color = vec4(c / 16.0, 1.0);
}`;
const DEVELOP = `#version 300 es
precision highp float; in vec2 vUv; out vec4 color;
uniform sampler2D uPicture, uBloom, uWords; uniform float uGlow, uFilm, uGrain, uShade, uSeed, uFade; uniform vec2 uSize;
float hash(vec2 p) { p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
void main() {
  vec3 c = texture(uPicture, vUv).rgb + texture(uBloom, vUv).rgb * uGlow;
  // Film: bright light rolls off to white instead of clipping. Paper looks are left as they were painted.
  vec3 rolled = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);
  c = mix(clamp(c, 0.0, 1.0), clamp(rolled, 0.0, 1.0), uFilm);
  vec2 q = vUv - 0.5; c *= 1.0 - uShade * smoothstep(0.25, 0.95, length(q) * 1.25);
  c = mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  c += (hash(floor(vUv * uSize) + uSeed) - 0.5) * uGrain;
  c *= uFade;
  vec4 words = texture(uWords, vec2(vUv.x, 1.0 - vUv.y));
  color = vec4(c * (1.0 - words.a) + words.rgb, 1.0);
}`;

const LEVELS = 6;
interface Target { texture: WebGLTexture; buffer: WebGLFramebuffer; w: number; h: number }

export class Stage {
  private gl: WebGL2RenderingContext;
  private shapes!: WebGLProgram; private down!: WebGLProgram; private up!: WebGLProgram; private bend!: WebGLProgram; private develop!: WebGLProgram;
  private grounds = new Map<string, WebGLProgram>();
  private places = new Map<WebGLProgram, Map<string, WebGLUniformLocation | null>>();
  private corners!: WebGLBuffer; private instances!: WebGLBuffer; private fullArray!: WebGLVertexArrayObject; private shapeArray!: WebGLVertexArrayObject;
  private picture: Target | null = null; private bent: Target | null = null; private chain: Target[] = [];
  private words!: WebGLTexture; private wordsAre: unknown = null;
  private room = 0; private half = false;
  private measured: { score: Score; longest: number } | null = null;
  readonly painter = new Painter();

  constructor(readonly canvas: HTMLCanvasElement | OffscreenCanvas) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' }) as WebGL2RenderingContext | null;
    if (!gl) throw new Error('This browser cannot draw the pictures: it has no WebGL 2, or it is turned off.');
    this.gl = gl;
    this.make();
    // A browser may take the graphics away (a sleeping laptop, a driver starting over) and give them back.
    canvas.addEventListener('webglcontextlost', event => event.preventDefault());
    canvas.addEventListener('webglcontextrestored', () => { this.grounds.clear(); this.places.clear(); this.picture = this.bent = null; this.chain = []; this.wordsAre = null; this.room = 0; this.make(); });
  }

  private make() {
    const { gl } = this;
    this.half = Boolean(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    gl.getExtension('OES_texture_float_linear');
    this.shapes = this.program(SHAPES_VERTEX, SHAPES_FRAGMENT);
    this.down = this.program(FULL_VERTEX, DOWN); this.up = this.program(FULL_VERTEX, UP); this.bend = this.program(FULL_VERTEX, LENS); this.develop = this.program(FULL_VERTEX, DEVELOP);
    this.corners = gl.createBuffer()!; this.instances = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.corners);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    this.fullArray = gl.createVertexArray()!; gl.bindVertexArray(this.fullArray);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.shapeArray = gl.createVertexArray()!; gl.bindVertexArray(this.shapeArray);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instances);
    for (const [place, size, offset] of [[1, 2, 0], [2, 4, 2], [3, 4, 6], [4, 4, 10]]) {
      gl.enableVertexAttribArray(place); gl.vertexAttribPointer(place, size, gl.FLOAT, false, FLOATS * 4, offset * 4); gl.vertexAttribDivisor(place, 1);
    }
    this.words = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.words);
    this.smooth();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  }
  private smooth() {
    const { gl } = this;
    for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, key, value);
  }
  private program(vertex: string, fragment: string): WebGLProgram {
    const { gl } = this, program = gl.createProgram()!;
    for (const [kind, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(kind)!;
      gl.shaderSource(shader, source); gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(`A picture's shader did not compile: ${gl.getShaderInfoLog(shader)}`);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`A picture's shader did not link: ${gl.getProgramInfoLog(program)}`);
    this.places.set(program, new Map());
    return program;
  }
  private at(program: WebGLProgram, name: string) {
    const known = this.places.get(program)!;
    if (!known.has(name)) known.set(name, this.gl.getUniformLocation(program, name));
    return known.get(name)!;
  }
  private target(w: number, h: number): Target {
    const { gl } = this, texture = gl.createTexture()!, buffer = gl.createFramebuffer()!;
    gl.bindTexture(gl.TEXTURE_2D, texture); this.smooth();
    if (this.half) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    return { texture, buffer, w, h };
  }
  private fit(w: number, h: number) {
    if (this.picture?.w === w && this.picture.h === h) return;
    const { gl } = this;
    for (const old of [this.picture, this.bent, ...this.chain]) if (old) { gl.deleteTexture(old.texture); gl.deleteFramebuffer(old.buffer); }
    this.picture = this.target(w, h); this.bent = null;
    this.chain = [];
    for (let level = 1; level <= LEVELS; level++) this.chain.push(this.target(Math.max(1, w >> level), Math.max(1, h >> level)));
  }
  private full(program: WebGLProgram, to: Target | null, source?: WebGLTexture) {
    const { gl } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, to?.buffer ?? null);
    gl.viewport(0, 0, to?.w ?? this.canvas.width, to?.h ?? this.canvas.height);
    gl.useProgram(program); gl.bindVertexArray(this.fullArray);
    if (source) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, source); }
    return () => gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  // Draws one moment. `words`, when given, is a canvas of lettering laid over the picture.
  draw(score: Score, time: number, look: Look, palette: Palette, words: HTMLCanvasElement | OffscreenCanvas | null = null, wordsChanged: unknown = words, fade = 1, calm = false) {
    const { gl, painter } = this, { width, height } = this.canvas;
    if (gl.isContextLost()) return;
    this.fit(width, height);
    if (this.measured?.score !== score) this.measured = { score, longest: longestOf(score) };
    const short = Math.min(width, height), view: View = { w: width / short, h: height / short };
    const frame = new Frame(score, time, view, colorsOf(palette), this.measured.longest, calm);
    const camera: Camera = within({ ...STRAIGHT, ...look.camera?.(frame) }, view), lens: Lens = { ...CLEAR, ...look.lens?.(frame) }, eye = [Math.cos(camera.turn) * camera.zoom, Math.sin(camera.turn) * camera.zoom, camera.x, camera.y] as const;
    painter.begin();
    look.paint(painter, frame);

    let ground = this.grounds.get(look.id);
    if (!ground) { ground = this.program(FULL_VERTEX, `${GROUND_HEAD}${look.ground ?? PLAIN_GROUND}\nvoid main() { vec2 p = (vUv * 2.0 - 1.0) * uView, e = uCamera.xy / dot(uCamera.xy, uCamera.xy); color = vec4(max(ground(vec2(e.x * p.x + e.y * p.y, e.x * p.y - e.y * p.x) + uCamera.zw), 0.0), 1.0); }`); this.grounds.set(look.id, ground); }
    gl.disable(gl.BLEND);
    const lay = this.full(ground, this.picture), set = (name: string, value: number) => gl.uniform1f(this.at(ground!, name), value);
    gl.uniform2f(this.at(ground, 'uView'), view.w, view.h);
    const kinds = frame.kinds(look.modes ?? 1);
    gl.uniform4f(this.at(ground, 'uCamera'), ...eye); set('uEnergy', frame.energy); set('uBuild', frame.build); set('uMode', kinds.now); set('uWas', kinds.was); set('uInto', kinds.into); set('uChapter', frame.chapter);
    set('uTime', time); set('uBeat', frame.beat); set('uBar', frame.bar); set('uProgress', score.live ? 0.5 - 0.5 * Math.cos(time / 90) : time / Math.max(1, score.seconds));
    set('uKick', frame.pulse('kick')); set('uSnare', frame.pulse('snare')); set('uHat', frame.pulse('hat', 14));
    for (const [name, color] of [['uBack', frame.colors.back], ['uDeep', frame.colors.deep], ['uInk', frame.colors.ink], ['uHit', frame.colors.hit]] as const) gl.uniform3f(this.at(ground, name), ...(color as [number, number, number]));
    gl.uniform3fv(this.at(ground, 'uLane'), frame.colors.lanes.flatMap(color => [...color]));
    const levels = frame.levels();
    gl.uniform1fv(this.at(ground, 'uLevel'), Array.from({ length: 5 }, (_, lane) => levels[lane] ?? 0));
    lay();

    if (painter.count) {
      gl.useProgram(this.shapes); gl.bindVertexArray(this.shapeArray); gl.bindBuffer(gl.ARRAY_BUFFER, this.instances);
      if (this.room < painter.data.byteLength) { this.room = painter.data.byteLength; gl.bufferData(gl.ARRAY_BUFFER, this.room, gl.DYNAMIC_DRAW); }
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, painter.data, 0, painter.count * FLOATS);
      gl.uniform2f(this.at(this.shapes, 'uView'), view.w, view.h); gl.uniform1f(this.at(this.shapes, 'uPixel'), 2 / short / camera.zoom); gl.uniform4f(this.at(this.shapes, 'uCamera'), ...eye);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, painter.count);
      gl.disable(gl.BLEND);
    }

    const film = frame.colors.light ? 0 : look.film ?? 1, glow = (look.glow ?? 0.6) * (frame.colors.light ? 0.15 : 1) * (calm ? 0.6 : 1);
    let source = this.picture!;
    if (!isClear(lens)) {
      this.bent ??= this.target(width, height);
      const run = this.full(this.bend, this.bent, source.texture), give = (name: string, value: number) => gl.uniform1f(this.at(this.bend, name), value);
      gl.uniform2f(this.at(this.bend, 'uView'), view.w, view.h); gl.uniform3f(this.at(this.bend, 'uGrade'), ...(lens.grade as [number, number, number]));
      give('uTime', time); give('uFolds', lens.folds); give('uFold', lens.fold); give('uFoldTurn', lens.foldTurn); give('uSwirl', lens.swirl); give('uMelt', lens.melt); give('uEcho', lens.echo); give('uEchoTurn', lens.echoTurn);
      give('uSplit', lens.split); give('uHue', lens.hue); give('uShock', lens.shock); give('uShockAt', lens.shockAt); give('uLight', frame.colors.light ? 1 : 0);
      run(); source = this.bent;
    }
    const shown = source;
    this.chain.forEach((level, index) => {
      const run = this.full(this.down, level, source.texture);
      gl.uniform2f(this.at(this.down, 'uStep'), 0.5 / source.w, 0.5 / source.h); gl.uniform1f(this.at(this.down, 'uKnee'), index === 0 ? 0.55 : 0);
      run(); source = level;
    });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (let index = this.chain.length - 1; index > 0; index--) {
      const run = this.full(this.up, this.chain[index - 1], this.chain[index].texture);
      gl.uniform2f(this.at(this.up, 'uStep'), 1 / this.chain[index].w, 1 / this.chain[index].h);
      run();
    }
    gl.disable(gl.BLEND);

    if (words && this.wordsAre !== wordsChanged) {
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.words);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, words);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      this.wordsAre = wordsChanged;
    } else if (!words && this.wordsAre) {
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.words);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      this.wordsAre = null;
    }
    const show = this.full(this.develop, null, shown.texture), put = (name: string, value: number) => gl.uniform1f(this.at(this.develop, name), value);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.chain[0].texture);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.words);
    gl.uniform1i(this.at(this.develop, 'uPicture'), 0); gl.uniform1i(this.at(this.develop, 'uBloom'), 1); gl.uniform1i(this.at(this.develop, 'uWords'), 2);
    gl.uniform2f(this.at(this.develop, 'uSize'), width, height);
    put('uGlow', glow / LEVELS * 2); put('uFilm', film); put('uGrain', look.grain ?? 0.02); put('uShade', frame.colors.light ? 0.06 : look.shade ?? 0.35);
    // The grain moves at 24 a second whatever the picture's rate, so a video has the grain that was watched.
    put('uSeed', (Math.floor(time * 24) % 997) * 0.37); put('uFade', fade);
    show();
  }
}
