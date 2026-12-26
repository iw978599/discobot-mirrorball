import '@fontsource/shrikhand/latin-400.css';
import '@fontsource-variable/hanken-grotesk';
import '../style.css';
import { LOOKS, lookOf } from '../looks';
import { PALETTES } from '../draw/color';
import { Projector, type Show } from '../show';
import { h } from '../dom';
import { LiveSong } from './liveSong';
import { hear, joinDiscobot, wallNow } from './guest';

// Mirrorball live, in one of two places: a frame in Discobot's rack, where it hears the notes and is
// set, and a window of its own (a projector, a second screen), which is told everything by the frame.
interface Settings { look: string; colours: string | null }
const START: Settings = { look: 'mirrorball', colours: null };
function read(value: unknown): Settings {
  const input = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  return { look: lookOf(typeof input.look === 'string' ? input.look : null).id, colours: PALETTES.some(palette => palette.id === input.colours) ? input.colours as string : null };
}

const still = matchMedia('(prefers-reduced-motion: reduce)');
function picture(song: () => LiveSong, settings: () => Settings, box: HTMLElement) {
  const canvas = h('canvas', { class: 'picture', role: 'img', 'aria-label': 'The music, drawn as it is played' });
  box.append(canvas);
  let projector: Projector;
  try { projector = new Projector(canvas); } catch (cause) { box.replaceChildren(h('p', {}, cause instanceof Error ? cause.message : 'The picture could not be drawn.')); return; }
  const fit = () => { const dense = Math.min(2, devicePixelRatio || 1); canvas.width = Math.max(2, Math.round(box.clientWidth * dense)); canvas.height = Math.max(2, Math.round(box.clientHeight * dense)); canvas.style.width = '100%'; canvas.style.height = '100%'; };
  new ResizeObserver(fit).observe(box); fit();
  const frame = () => {
    requestAnimationFrame(frame);
    const time = song().at(wallNow()), now = settings(), look = lookOf(now.look), palette = PALETTES.find(item => item.id === (now.colours ?? look.palette))!;
    const show: Show = { score: song().score(time), look, palette, words: { title: '', by: '', showTitle: false, showScenes: false }, calm: still.matches };
    projector.draw(show, time, { words: false, fades: false });
  };
  frame();
}

export function runGuest(app: HTMLElement) {
  let settings = START;
  const name = Array.from(crypto.getRandomValues(new Uint8Array(8)), byte => byte.toString(16).padStart(2, '0')).join(''), channel = new BroadcastChannel(`mirrorball-${name}`);
  // What a window that opens late has to be told: the lanes there are, and where the music is.
  const last = new Map<string, Record<string, unknown>>();
  const tell = () => channel.postMessage({ settings });
  channel.onmessage = event => { if (event.data === 'here') { for (const data of last.values()) channel.postMessage({ data }); tell(); } };
  const buttons = LOOKS.map(look => h('button', { 'aria-pressed': 'false', onClick: () => change({ ...settings, look: look.id }) }, look.name));
  const colours = h('select', { 'aria-label': 'Colours', onChange: () => change({ ...settings, colours: colours.value || null }) }, h('option', { value: '' }, "The look's own colours"), ...PALETTES.map(palette => h('option', { value: palette.id }, palette.name)));
  const paint = () => { LOOKS.forEach((look, index) => buttons[index].setAttribute('aria-pressed', String(look.id === settings.look))); colours.value = settings.colours ?? ''; };
  const take = (next: Settings) => { settings = next; paint(); tell(); };
  const change = (next: Settings) => { take(next); link.changed(); };
  const box = h('div', { class: 'live-picture' }), waiting = h('p', { class: 'live-word', role: 'status' }, 'Waiting for Discobot…');
  app.className = 'live';
  app.append(box, h('div', { class: 'live-bar' }, ...buttons, colours, h('button', { class: 'main', onClick: () => { open(`${location.pathname}#screen=${name}`, `mirrorball-${name}`, 'popup,width=1280,height=720'); } }, 'Open in a Window'), waiting));
  const link = joinDiscobot({ get: () => settings, set: state => take(read(state)) }, () => { waiting.remove(); }, data => {
    if (data.type === 'sources' || data.type === 'transport') last.set(String(data.type), data);
    if (['sources', 'transport', 'notes', 'notesStop'].includes(String(data.type))) channel.postMessage({ data });
  });
  picture(() => link.song, () => settings, box);
  paint();
  document.documentElement.dataset.ready = 'true';
}

export function runScreen(app: HTMLElement, name: string) {
  const song = new LiveSong(), channel = new BroadcastChannel(`mirrorball-${name}`);
  let settings = START;
  channel.onmessage = event => { if (event.data?.data) hear(song, event.data.data); if (event.data?.settings) settings = read(event.data.settings); };
  channel.postMessage('here');
  const box = h('div', { class: 'live-picture' }), full = h('button', { class: 'live-full', onClick: () => { void document.documentElement.requestFullscreen(); } }, 'Fill the Screen');
  document.addEventListener('fullscreenchange', () => { full.hidden = Boolean(document.fullscreenElement); });
  app.className = 'live screen';
  app.append(box, full);
  picture(() => song, () => settings, box);
  document.documentElement.dataset.ready = 'true';
}
