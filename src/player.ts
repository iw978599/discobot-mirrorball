// The clock a show runs by. With sound it is the sound's own clock, so the picture cannot drift from it;
// without (nothing has been played yet) it is the page's.
export class Player {
  private context: AudioContext | null = null;
  private source: AudioBufferSourceNode | null = null;
  private level: GainNode | null = null;
  private began = 0;
  private held = 0;
  private silentSince = 0;
  sound: AudioBuffer | null = null;
  // How much later than the song's first beat a recording of the person's own starts.
  offset = 0;
  playing = false;
  volume = 0.9;
  constructor(readonly onStop: () => void, private readonly length: () => number) {}

  get time(): number {
    if (!this.playing) return this.held;
    const now = this.source && this.context ? this.context.currentTime - this.began - (this.context.outputLatency || this.context.baseLatency || 0) : (performance.now() - this.silentSince) / 1000;
    return Math.max(0, now);
  }
  // Called as the person presses: some browsers let a sound begin only then, and the song may take a while to make.
  wake() { this.context ??= new AudioContext(); if (this.context.state !== 'running') void this.context.resume().catch(() => undefined); }
  async play(from = this.held) {
    this.halt();
    if (from >= this.length() - 0.05) from = 0;
    if (this.sound) {
      this.context ??= new AudioContext();
      if (this.context.state !== 'running') await this.context.resume();
      this.level ??= new GainNode(this.context);
      this.level.gain.value = this.volume; this.level.connect(this.context.destination);
      this.source = new AudioBufferSourceNode(this.context, { buffer: this.sound });
      this.source.connect(this.level);
      const start = this.context.currentTime + 0.04, into = from + this.offset;
      if (into >= 0) { if (into < this.sound.duration) this.source.start(start, into); } else this.source.start(start - into, 0);
      this.began = start - from;
    } else this.silentSince = performance.now() - from * 1000;
    this.held = from;
    this.playing = true;
  }
  private halt() { try { this.source?.stop(); } catch { /* it had not started */ } this.source?.disconnect(); this.source = null; }
  pause() { if (!this.playing) return; this.held = Math.min(this.length(), this.time); this.halt(); this.playing = false; this.onStop(); }
  seek(time: number) { const to = Math.max(0, Math.min(this.length(), time)); if (this.playing) void this.play(to); else this.held = to; }
  setVolume(volume: number) { this.volume = volume; if (this.level) this.level.gain.value = volume; }
}
