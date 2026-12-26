import '@fontsource/shrikhand/latin-400.css';
import '@fontsource/shrikhand/latin-ext-400.css';
import '@fontsource-variable/hanken-grotesk';
import './style.css';
import { LOOKS, lookOf } from './looks';
import { chaptersOf, kindOf, ownOf } from './draw/frame';
import { PALETTES } from './draw/color';
import { scoreOf } from './song/score';
import { DEMO_SONGS } from './song/open';
import { keptProjects, openDemo, openFile, openKept, openLink, wanted, type Opened } from './song/sources';
import { renderSound } from './song/sound';
import { mixId, openMix } from './song/mix';
import { Projector, TAIL, showLength, type Show } from './show';
import { Player } from './player';
import { Strip } from './strip';
import { canMakeVideo, makeVideo } from './video';
import { clock, download, fileName, h } from './dom';

const app = document.getElementById('app')!;
const SHAPES = [
  { id: 'wide', name: 'Wide', about: '16:9, for a screen', w: 16, h: 9 },
  { id: 'tall', name: 'Tall', about: '9:16, for a phone', w: 9, h: 16 },
  { id: 'square', name: 'Square', about: '1:1', w: 1, h: 1 },
];

let opened: Opened, show: Show, shape = SHAPES[0], ownColours = true, preparing: Promise<void> | null = null, ownSound = false, turn = 0;
const canvas = h('canvas', { class: 'picture', role: 'img', 'aria-label': 'The song, drawn' });
let projector: Projector | null = null, thumbs: Projector | null = null;
const player = new Player(() => paintPlay(), () => showLength(show.score));

// ---- the stage and what is under it
const strip = new Strip(time => { player.seek(time); });
const playButton = h('button', { class: 'play', onClick: () => { void toggle(); } }, 'Play');
const timeWords = h('span', { class: 'time' });
const status = h('p', { class: 'status', role: 'status' });
const stageBox = h('div', { class: 'stage' }, canvas);
const say = (text: string, bad = false) => { status.textContent = text; status.classList.toggle('bad', bad); };
const paintPlay = () => { playButton.textContent = player.playing && player.sound ? 'Pause' : 'Play'; };
const problem = (cause: unknown) => { say(cause instanceof Error && cause.message ? cause.message : 'Something went wrong.', true); };

function prepare(): Promise<void> {
  if (player.sound) return Promise.resolve();
  const mine = turn;
  preparing ??= (async () => {
    say('Making the sound…');
    playButton.setAttribute('aria-busy', 'true');
    await new Promise(resolve => setTimeout(resolve, 30));
    const { sound, missing } = await renderSound(opened.project, opened.samples, fraction => { if (mine === turn) say(`Making the sound… ${Math.round(fraction * 100)}%`); });
    if (mine !== turn) return;
    player.sound = sound;
    const gone = [missing.guests.length ? `${missing.guests.join(' and ')} ${missing.guests.length > 1 ? 'are guest instruments and are' : 'is a guest instrument and is'} not heard here` : '', missing.samples ? `${missing.samples === 1 ? 'a recording it uses is' : `${missing.samples} recordings it uses are`} not on this device` : ''].filter(Boolean).join(', and ');
    say(gone ? `${gone[0].toUpperCase()}${gone.slice(1)}. To have everything, export a Song WAV from Discobot and choose it under Song, Use My Own Recording.` : '');
  })().finally(() => { if (mine === turn) { preparing = null; playButton.removeAttribute('aria-busy'); } });
  return preparing;
}
async function toggle() {
  if (player.playing && player.sound) { player.pause(); return; }
  const from = player.sound ? player.time : 0;
  player.wake();
  try { await prepare(); if (player.sound) { await player.play(from); paintPlay(); } } catch (cause) { problem(cause); }
}

// ---- opening a song
async function open(getting: Promise<Opened>) {
  const mine = ++turn;
  say('Opening…');
  try {
    const next = await getting;
    if (mine !== turn) return;
    const score = next.made?.score ?? scoreOf(next.project);
    if (!score.notes.length && !score.hits.length) throw new Error('This song has no notes in it yet.');
    player.pause(); player.sound = next.made?.sound ?? null; player.offset = next.made?.lead ?? 0; preparing = null; ownSound = false;
    opened = next;
    show = { ...show, score, words: { ...show.words, title: next.project.name, by: next.by ?? '' } };
    titleField.value = show.words.title; byField.value = show.words.by;
    player.seek(0); say(''); refresh();
    // A mix has its sound already, and a tab that has just opened may not start any by itself.
    if (next.made) paintPlay(); else void player.play(0).then(paintPlay);
  } catch (cause) { if (mine === turn) problem(cause); }
}

// ---- the panel
const linkField = h('input', { type: 'text', id: 'link', placeholder: 'https://iw978599.github.io/discobot/#s=…', autocomplete: 'off', spellcheck: 'false' });
const fileField = h('input', { type: 'file', id: 'file', accept: '.json,application/json', onChange: () => { const file = fileField.files?.[0]; fileField.value = ''; if (file) void open(openFile(file)); } });
const soundField = h('input', { type: 'file', id: 'recording', accept: 'audio/*', onChange: () => { const file = soundField.files?.[0]; soundField.value = ''; if (file) void useRecording(file); } });
const offsetField = h('input', { type: 'number', id: 'offset', step: '0.01', min: '-30', max: '30', value: '0', onInput: () => { player.offset = Number(offsetField.value) || 0; if (player.playing) player.seek(player.time); } });
const recordingRow = h('div', { class: 'field', hidden: true }, h('label', { for: 'offset' }, 'Skip this many seconds of the recording'), offsetField);
async function useRecording(file: File) {
  const mine = turn;
  try {
    say('Reading the recording…');
    const sound = await new OfflineAudioContext(2, 1, 44100).decodeAudioData(await file.arrayBuffer());
    if (mine !== turn) return;
    player.pause(); player.sound = sound; player.offset = 0; offsetField.value = '0'; ownSound = true; recordingRow.hidden = false;
    say(`Using ${file.name}. If the picture is early or late, change the seconds under Song.`);
  } catch { say('That recording could not be read. A WAV or MP3 exported from Discobot works.', true); }
}
const songName = h('h2', { class: 'song-name' }), songFacts = h('p', { class: 'hint' }), keptBox = h('div', {});
async function listKept() {
  const kept = await keptProjects();
  keptBox.replaceChildren(...(kept.length ? [h('h3', {}, 'Your projects in this browser'), h('ul', { class: 'songs' }, ...kept.slice(0, 40).map(item => h('li', {}, h('button', { onClick: () => { void open(openKept(item.id)); } }, h('span', {}, item.name)))))] : []));
}
const songPanel = () => h('div', {},
  songName, songFacts,
  h('form', { class: 'field', onSubmit: (event: Event) => { event.preventDefault(); void open(openLink(linkField.value)); } }, h('label', { for: 'link' }, 'Link to a Discobot song'), h('div', { class: 'joined' }, linkField, h('button', { type: 'submit' }, 'Open'))),
  h('div', { class: 'field' }, h('label', { for: 'file' }, 'Project file saved from Discobot'), fileField),
  keptBox,
  h('h3', {}, 'Songs to try'),
  h('ul', { class: 'songs' }, ...DEMO_SONGS.map(song => h('li', {}, h('button', { onClick: () => { void open(openDemo(song.id)); } }, h('span', {}, song.name), h('small', {}, song.genre))))),
  h('div', { class: 'field' }, h('label', { for: 'recording' }, 'Use My Own Recording'), soundField, h('p', { class: 'hint' }, 'A WAV or MP3 of this song, with its guest instruments or a singer. The picture still comes from the notes.')),
  recordingRow,
);

const lookButtons = LOOKS.map(look => {
  const picture = h('canvas', { width: 256, height: 144, 'aria-hidden': 'true' });
  const button = h('button', { class: 'look', 'aria-pressed': 'false', onClick: () => { show = { ...show, look, ...(ownColours ? { palette: PALETTES.find(item => item.id === look.palette)! } : {}) }; refresh(); } }, picture, h('span', {}, look.name));
  return { look, picture, button };
});
const lookAbout = h('p', { class: 'hint about' });
const colourButtons = PALETTES.map(palette => {
  const button = h('button', { class: 'colours', title: palette.name, 'aria-label': palette.name, 'aria-pressed': 'false', onClick: () => { ownColours = false; show = { ...show, palette }; refresh(); } }, ...[palette.back, ...palette.lanes].map(color => h('i', { style: `background:${color}` })));
  return { palette, button };
});
const ownButton = h('button', { 'aria-pressed': 'true', onClick: () => { ownColours = true; show = { ...show, palette: PALETTES.find(item => item.id === show.look.palette)! }; refresh(); } }, "The look's own colours");
const calmBox: HTMLInputElement = h('input', { type: 'checkbox', id: 'calm', checked: matchMedia('(prefers-reduced-motion: reduce)').matches, onChange: () => { show = { ...show, calm: calmBox.checked }; refresh(); } });
const lookPanel = () => h('div', {}, h('div', { class: 'looks' }, ...lookButtons.map(item => item.button)), lookAbout, h('h3', {}, 'Colours'), ownButton, h('div', { class: 'swatches' }, ...colourButtons.map(item => item.button)),
  h('div', { class: 'tick' }, calmBox, h('label', { for: 'calm' }, 'Softer flashes')), h('p', { class: 'hint' }, 'Drums swell instead of flashing, and lights glow less. It is kept in the video too.'));

const titleField = h('input', { type: 'text', id: 'title', maxlength: 80, onInput: () => { show = { ...show, words: { ...show.words, title: titleField.value } }; } });
const byField = h('input', { type: 'text', id: 'by', maxlength: 80, onInput: () => { show = { ...show, words: { ...show.words, by: byField.value } }; } });
const tick = (id: string, label: string, key: 'showTitle' | 'showScenes', on: boolean) => {
  const box: HTMLInputElement = h('input', { type: 'checkbox', id, checked: on, onChange: () => { show = { ...show, words: { ...show.words, [key]: box.checked } }; } });
  return h('div', { class: 'tick' }, box, h('label', { for: id }, label));
};
const wordsPanel = () => h('div', {},
  tick('show-title', 'Show the title as the song opens', 'showTitle', true),
  h('div', { class: 'field' }, h('label', { for: 'title' }, 'Title'), titleField),
  h('div', { class: 'field' }, h('label', { for: 'by' }, 'Line under the title'), byField),
  tick('show-scenes', 'Name each scene as it starts', 'showScenes', false),
);

const partField = h('select', { id: 'part' }), sizeField = h('select', { id: 'size' }, h('option', { value: '720' }, '720, small file'), h('option', { value: '1080', selected: true }, '1080, full HD'), h('option', { value: '2160' }, '2160, 4K'));
const rateField = h('select', { id: 'rate' }, h('option', { value: '30' }, '30 frames a second'), h('option', { value: '60', selected: true }, '60 frames a second'));
const makeButton = h('button', { class: 'main', onClick: () => { void make(); } }, 'Make Video');
const progress = h('progress', { max: 1, value: 0, 'aria-label': 'Video progress' }), stopButton = h('button', { onClick: () => making?.abort() }, 'Stop'), workBox = h('div', { class: 'work', hidden: true }, progress, stopButton), done = h('div', { class: 'done' });
let making: AbortController | null = null;
const shapeButtons = SHAPES.map(item => ({ item, button: h('button', { 'aria-pressed': 'false', title: item.about, onClick: () => { shape = item; refresh(); } }, item.name) }));
const videoPanel = () => h('div', {},
  h('h3', {}, 'Shape'), h('div', { class: 'row' }, ...shapeButtons.map(entry => entry.button)),
  h('div', { class: 'field' }, h('label', { for: 'part' }, 'How much of the song'), partField),
  h('div', { class: 'field' }, h('label', { for: 'size' }, 'Size'), sizeField),
  h('div', { class: 'field' }, h('label', { for: 'rate' }, 'Smoothness'), rateField),
  makeButton, workBox, done,
  h('p', { class: 'hint' }, canMakeVideo() ? 'The video is made on this device and is not uploaded. It is drawn frame by frame, so a slower computer takes longer but skips nothing. Keep this tab in front while it works.' : 'This browser cannot make videos. A current version of Chrome, Edge or Safari can. Pictures and playing work here as they are.'),
  h('h3', {}, 'Still picture'), h('button', { onClick: () => { void poster(); } }, 'Save This Moment as a Picture'),
);
const pixels = (short: number) => { const least = Math.min(shape.w, shape.h), even = (value: number) => Math.round(value / 2) * 2; return { width: even(short * shape.w / least), height: even(short * shape.h / least) }; };
async function make() {
  if (making) return;
  const held = show, mine = turn, section = partField.value === 'all' ? null : held.score.sections[Number(partField.value)];
  const from = section?.start ?? 0, to = section?.end ?? showLength(held.score);
  making = new AbortController(); makeButton.disabled = true; workBox.hidden = false; progress.value = 0; done.replaceChildren();
  try {
    await prepare();
    if (mine !== turn || !player.sound) return;
    player.pause();
    const began = performance.now();
    // A recording that starts late or early is lined up as it is when it plays.
    const sound = player.offset ? shifted(player.sound, player.offset) : player.sound;
    say('Making the video…');
    const video = await makeVideo(held, sound, { ...pixels(Number(sizeField.value)), rate: Number(rateField.value), from, to, signal: making.signal, onProgress: fraction => {
      progress.value = fraction;
      const left = fraction > 0.03 ? (performance.now() - began) / 1000 / fraction * (1 - fraction) : 0;
      say(left ? `Making the video… about ${clock(left)} to go` : 'Making the video…');
    } });
    const name = `${fileName(held.words.title || held.score.title)}${section ? ` - ${fileName(section.name)}` : ''}.${video.extension}`, save = () => download(video.blob, name);
    done.replaceChildren(h('p', {}, `${name}, ${(video.blob.size / 1e6).toFixed(1)} MB`), h('button', { class: 'main', onClick: save }, 'Save Video'));
    say('The video is ready.'); save();
  } catch (cause) { if (cause instanceof DOMException && cause.name === 'AbortError') say('Stopped. No video was made.'); else problem(cause); }
  finally { making = null; makeButton.disabled = false; workBox.hidden = true; }
}
function shifted(sound: AudioBuffer, by: number): AudioBuffer {
  const rate = sound.sampleRate, skip = Math.round(by * rate), length = Math.max(1, sound.length - skip), moved = new AudioBuffer({ numberOfChannels: 2, length, sampleRate: rate });
  for (const channel of [0, 1]) { const from = sound.getChannelData(Math.min(channel, sound.numberOfChannels - 1)); moved.copyToChannel(skip >= 0 ? from.slice(skip) : from.slice(), channel, skip >= 0 ? 0 : -skip); }
  return moved;
}
async function poster() {
  const size = pixels(2160), paper = h('canvas', { width: size.width, height: size.height });
  try {
    new Projector(paper).draw(show, player.time, { fades: false });
    const blob = await new Promise<Blob | null>(resolve => paper.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('The picture could not be made at this size.');
    download(blob, `${fileName(show.words.title || show.score.title)} ${clock(player.time).replace(':', '-')}.png`);
  } catch (cause) { problem(cause); }
  finally { paper.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext(); }
}

const TABS = [{ id: 'song', name: 'Song', make: songPanel }, { id: 'look', name: 'Look', make: lookPanel }, { id: 'words', name: 'Words', make: wordsPanel }, { id: 'video', name: 'Video', make: videoPanel }];
const pages = TABS.map(tab => {
  const page = h('div', { role: 'tabpanel', id: `page-${tab.id}`, 'aria-labelledby': `tab-${tab.id}`, hidden: true }, tab.make());
  const button = h('button', { role: 'tab', id: `tab-${tab.id}`, 'aria-controls': `page-${tab.id}`, 'aria-selected': 'false', tabindex: '-1', onClick: () => choose(tab.id) }, tab.name);
  button.addEventListener('keydown', event => {
    const move = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!move) return;
    event.preventDefault(); event.stopPropagation();
    const next = pages[(TABS.indexOf(tab) + move + TABS.length) % TABS.length];
    choose(next.id); next.button.focus();
  });
  return { id: tab.id, page, button };
});
let page = 'look';
function choose(id: string) { page = id; for (const item of pages) { const on = item.id === id; item.page.hidden = !on; item.button.setAttribute('aria-selected', String(on)); item.button.tabIndex = on ? 0 : -1; } if (id === 'song') void listKept(); }

// ---- keeping what is shown right
function refresh() {
  const { score, look, palette } = show;
  strip.show(score, palette, showLength(score));
  for (const item of lookButtons) item.button.setAttribute('aria-pressed', String(item.look === look));
  for (const item of colourButtons) item.button.setAttribute('aria-pressed', String(!ownColours && item.palette === palette));
  ownButton.setAttribute('aria-pressed', String(ownColours));
  for (const entry of shapeButtons) entry.button.setAttribute('aria-pressed', String(entry.item === shape));
  lookAbout.textContent = look.about;
  songName.textContent = opened.project.name;
  songFacts.textContent = `${opened.by ? `By ${opened.by}. ` : ''}${clock(score.seconds)} long at ${Math.round(score.tempo)} BPM, with ${score.notes.length} notes and ${score.hits.length} drum hits.`;
  recordingRow.hidden = !ownSound;
  const part = partField.value;
  partField.replaceChildren(h('option', { value: 'all' }, `The whole song, ${clock(score.seconds + TAIL)}`), ...score.sections.map(section => h('option', { value: String(section.index) }, `${section.name}, ${clock(section.start)} to ${clock(section.end)}`)));
  if ([...partField.options].some(option => option.value === part)) partField.value = part;
  stageBox.style.setProperty('--shape', String(shape.w / shape.h));
  const address = [opened.link, `look=${look.id}`, ownColours ? '' : `colours=${palette.id}`, shape.id === 'wide' ? '' : `shape=${shape.id}`, show.calm ? 'soft=1' : ''].filter(Boolean).join('&');
  history.replaceState(null, '', `#${address}`);
  fit(); thumbnail = 0;
}
function fit() {
  const box = stageBox.getBoundingClientRect(), dense = Math.min(2, devicePixelRatio || 1), ratio = shape.w / shape.h, wide = Math.min(box.width, box.height * ratio), width = Math.max(2, Math.round(wide * dense / 2) * 2), height = Math.max(2, Math.round(wide / ratio * dense / 2) * 2);
  if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
  canvas.style.width = `${wide}px`; canvas.style.height = `${wide / ratio}px`;
}
let thumbnail = 0, drawn = 0;
function frame() {
  requestAnimationFrame(frame);
  if (making) return;
  const time = player.time;
  if (player.playing && time >= showLength(show.score)) { if (player.sound) player.pause(); else void player.play(0); }
  try { projector!.draw(show, time, { fades: player.playing }); } catch (cause) { problem(cause); }
  strip.at(time);
  const text = `${clock(time)} of ${clock(show.score.seconds)}`;
  if (timeWords.textContent !== text) timeWords.textContent = text;
  // One small picture at a time, a few a second: enough to see each look moving with the song.
  if (page === 'look' && performance.now() - drawn > (thumbnail < LOOKS.length ? 30 : 400)) {
    drawn = performance.now();
    const item = lookButtons[thumbnail++ % LOOKS.length];
    thumbs ??= new Projector(h('canvas', { width: 256, height: 144 }));
    const moment = player.playing || time > 1 ? time : Math.min(show.score.seconds * 0.3, 20);
    thumbs.draw({ ...show, look: item.look, palette: ownColours ? PALETTES.find(palette => palette.id === item.look.palette)! : show.palette }, moment, { words: false, fades: false });
    item.picture.getContext('2d')!.drawImage(thumbs.canvas, 0, 0);
  }
}

const volume = h('input', { type: 'range', min: '0', max: '1', step: '0.01', value: '0.9', 'aria-label': 'Volume', onInput: () => player.setVolume(Number(volume.value)) });
app.append(
  h('main', {}, stageBox, strip.element, h('div', { class: 'under' }, playButton, timeWords, status, volume, h('button', { onClick: () => { void (document.fullscreenElement ? document.exitFullscreen() : canvas.requestFullscreen?.()); } }, 'Full Screen'))),
  h('aside', { 'aria-label': 'Settings' }, h('header', {}, h('h1', {}, 'Mirrorball'), h('p', {}, 'Videos drawn from the notes of ', h('a', { href: 'https://iw978599.github.io/discobot/' }, 'Discobot'), ' songs')), h('div', { role: 'tablist', 'aria-label': 'Settings' }, ...pages.map(item => item.button)), ...pages.map(item => item.page)),
);
addEventListener('keydown', event => {
  if (event.target instanceof HTMLElement && event.target.closest('input, select, button, a')) return;
  if (event.key === ' ') { event.preventDefault(); void toggle(); }
});
addEventListener('dragover', event => event.preventDefault());
addEventListener('drop', event => { event.preventDefault(); const file = event.dataTransfer?.files[0]; if (file) { if (file.type.startsWith('audio/')) void useRecording(file); else void open(openFile(file)); } });
new ResizeObserver(fit).observe(stageBox);

// For the picture tests: one moment, drawn at a size, as a PNG.
(window as any).mirrorball = {
  // The middle of each chapter, by which of `count` settings a look is in there: the first of each.
  settings(count: number) { const starts = chaptersOf(show.score), found: number[] = []; starts.forEach((start, at) => { const kind = kindOf(at, count, ownOf(show.score)); found[kind] ??= start + 0.55 * ((starts[at + 1] ?? show.score.seconds) - start); }); return found; },
  still(time: number, width: number, height: number) {
    const paper = h('canvas', { width, height });
    new Projector(paper).draw(show, time, { fades: false });
    const url = paper.toDataURL('image/png');
    paper.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();
    return url;
  },
};

const mix = mixId(location.hash), start = new URLSearchParams(location.hash.slice(1)), palette = PALETTES.find(item => item.id === start.get('colours'));
const look = lookOf(start.get('look'));
shape = SHAPES.find(item => item.id === start.get('shape')) ?? SHAPES[0];
ownColours = !palette;
if (start.get('soft') === '1') calmBox.checked = true;
opened = await openDemo('silver-satellite');
show = { score: scoreOf(opened.project), look, palette: palette ?? PALETTES.find(item => item.id === look.palette)!, words: { title: opened.project.name, by: '', showTitle: true, showScenes: false }, calm: calmBox.checked };
titleField.value = show.words.title;
choose('look');
try { projector = new Projector(canvas); } catch (cause) { problem(cause); }
if (projector) {
  const first = wanted(location.hash);
  // The words are drawn on a canvas, which does not wait for a typeface.
  await Promise.all([document.fonts.load('400 40px Shrikhand'), document.fonts.load('600 20px "Hanken Grotesk Variable"')]).catch(() => {});
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  refresh();
  if (mix) await open(openMix(mix));
  else if (first && !(first.kind === 'demo' && first.value === 'silver-satellite')) await open(openLink(`#${first.kind}=${first.value}`));
  else if (still) player.seek(Math.min(20, show.score.seconds * 0.3)); else void player.play(0);
  frame();
  document.documentElement.dataset.ready = 'true';
}
// A link to another song, opened in the tab this one is in.
addEventListener('hashchange', () => { const from = mixId(location.hash); if (from) { void open(openMix(from)); return; } const next = wanted(location.hash); if (next && `${next.kind}=${next.value}` !== opened.link) void open(openLink(location.hash)); });
export {};
