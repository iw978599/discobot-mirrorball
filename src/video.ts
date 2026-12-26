import { AudioBufferSource, BufferTarget, CanvasSource, Mp4OutputFormat, Output, QUALITY_HIGH, QUALITY_VERY_HIGH, WebMOutputFormat, getFirstEncodableAudioCodec, getFirstEncodableVideoCodec, type AudioCodec, type VideoCodec } from 'mediabunny';
import { Projector, type Show } from './show';

export const canMakeVideo = () => typeof VideoEncoder !== 'undefined' && typeof AudioEncoder !== 'undefined';
export interface VideoWish { width: number; height: number; rate: number; from: number; to: number; signal: AbortSignal; onProgress: (fraction: number) => void }
export interface Video { blob: Blob; extension: string }

// The part of the sound a video needs, at the rate every audio encoder takes, with its ends softened.
export async function soundFor(sound: AudioBuffer, from: number, to: number): Promise<AudioBuffer> {
  const rate = 48000, context = new OfflineAudioContext(2, Math.max(1, Math.round((to - from) * rate)), rate), source = context.createBufferSource(), level = context.createGain();
  source.buffer = sound; source.connect(level).connect(context.destination);
  if (from > 0.01) { level.gain.setValueAtTime(0, 0); level.gain.linearRampToValueAtTime(1, 0.02); }
  level.gain.setValueAtTime(1, Math.max(0.02, to - from - 1.2)); level.gain.linearRampToValueAtTime(0, to - from);
  if (from < sound.duration) source.start(0, from);
  return context.startRendering();
}
async function formatFor(width: number, height: number) {
  const mp4 = { format: () => new Mp4OutputFormat({ fastStart: 'in-memory' }), extension: 'mp4', video: ['avc', 'hevc'] as VideoCodec[], audio: ['aac', 'opus'] as AudioCodec[] };
  const webm = { format: () => new WebMOutputFormat(), extension: 'webm', video: ['vp9', 'av1', 'vp8'] as VideoCodec[], audio: ['opus'] as AudioCodec[] };
  for (const kind of [mp4, webm]) {
    const video = await getFirstEncodableVideoCodec(kind.video, { width, height }), audio = await getFirstEncodableAudioCodec(kind.audio, { numberOfChannels: 2, sampleRate: 48000 });
    if (video && audio) return { ...kind, video, audio };
  }
  return null;
}

// Makes the video a frame at a time, as fast as this computer can: it is not a recording of the screen,
// so a slow machine takes longer and drops nothing.
export async function makeVideo(show: Show, sound: AudioBuffer, wish: VideoWish): Promise<Video> {
  const kind = canMakeVideo() ? await formatFor(wish.width, wish.height) : null;
  if (!kind) throw new Error('This browser cannot make videos of this size. Try a smaller size, or a current version of Chrome, Edge or Safari.');
  const canvas = document.createElement('canvas');
  canvas.width = wish.width; canvas.height = wish.height;
  const projector = new Projector(canvas), output = new Output({ format: kind.format(), target: new BufferTarget() });
  const pictures = new CanvasSource(canvas, { codec: kind.video, quality: QUALITY_VERY_HIGH, keyFrameInterval: 2 }), audio = new AudioBufferSource({ codec: kind.audio, quality: QUALITY_HIGH });
  output.addVideoTrack(pictures, { frameRate: wish.rate });
  output.addAudioTrack(audio);
  output.setMetadataTags({ title: show.words.title || show.score.title, ...(show.words.by ? { artist: show.words.by } : {}) });
  try {
    const heard = await soundFor(sound, wish.from, wish.to), frames = Math.max(1, Math.round((wish.to - wish.from) * wish.rate));
    await output.start();
    let laid = 0, paused = performance.now();
    for (let frame = 0; frame < frames; frame++) {
      if (wish.signal.aborted) throw new DOMException('Stopped', 'AbortError');
      // The sound goes in a second ahead of the picture, so the file is laced together evenly.
      while (laid < heard.length && laid / heard.sampleRate <= frame / wish.rate + 1) {
        const length = Math.min(heard.sampleRate, heard.length - laid), piece = new AudioBuffer({ numberOfChannels: 2, length, sampleRate: heard.sampleRate });
        for (const channel of [0, 1]) piece.copyToChannel(heard.getChannelData(channel).subarray(laid, laid + length), channel);
        await audio.add(piece);
        laid += length;
      }
      projector.draw(show, wish.from + frame / wish.rate, { from: wish.from, to: wish.to });
      await pictures.add(frame / wish.rate, 1 / wish.rate);
      if (performance.now() - paused > 60) { wish.onProgress(frame / frames); await new Promise(resolve => setTimeout(resolve, 0)); paused = performance.now(); }
    }
    await output.finalize();
    wish.onProgress(1);
    return { blob: new Blob([(output.target as BufferTarget).buffer!], { type: output.format.mimeType }), extension: kind.extension };
  } catch (cause) {
    if (output.state === 'started' || output.state === 'pending') await output.cancel().catch(() => {});
    throw cause;
  } finally { canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext(); }
}
