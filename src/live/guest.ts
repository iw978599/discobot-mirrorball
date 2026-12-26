import { LiveSong } from './liveSong';

// Mirrorball as a guest in Discobot's rack: it listens to every lane and drum and makes no sound.
export interface GuestLink { song: LiveSong; changed(): void }
// What a live picture is made from: the messages that change it, whoever they come from.
export function hear(song: LiveSong, data: Record<string, unknown>) {
  if (data.type === 'sources') song.sources(data.sources);
  else if (data.type === 'transport') song.transport(data);
  else if (data.type === 'notes') song.events(data.source, data.events);
  else if (data.type === 'notesStop') song.stop(data.source, data.wall);
}
export function joinDiscobot(settings: { get(): unknown; set(state: unknown): void }, onHello: () => void, onHeard: (data: Record<string, unknown>) => void): GuestLink {
  const song = new LiveSong();
  let host: Window | null = null, origin = '';
  const send = (message: Record<string, unknown>) => { if (host) host.postMessage({ discobotGuest: 1, ...message }, origin); };
  addEventListener('message', event => {
    const data = event.data as Record<string, unknown> | null;
    if (event.source !== parent || !data || typeof data !== 'object' || data.discobotGuest !== 1) return;
    if (host && event.origin !== origin) return;
    if (data.type === 'hello') { const first = !host; host = parent; origin = event.origin; if (first) onHello(); }
    if (!host || data.type === 'hello') return;
    hear(song, data); onHeard(data);
    if (data.type === 'sources') {
      const wanted = (Array.isArray(data.sources) ? data.sources : []).filter((item: any) => /^(synth:\d|drum:\w+)$/.test(String(item?.id))).map((item: any) => ({ id: item.id, mode: 'listen' }));
      send({ type: 'selectNotes', sources: wanted });
    } else if (data.type === 'getState') send({ type: 'state', id: data.id, state: settings.get() });
    else if (data.type === 'setState') settings.set(data.state);
  });
  // The first word goes to whoever framed this page; nothing private is in it.
  parent.postMessage({ discobotGuest: 1, type: 'ready', name: 'Mirrorball', features: ['transport', 'state', 'notes'] }, '*');
  return { song, changed: () => send({ type: 'stateChanged' }) };
}
export const wallNow = () => performance.timeOrigin + performance.now();
