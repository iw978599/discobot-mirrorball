// Colours are kept as light (linear), so glows add up the way light does.
export type Rgb = readonly [number, number, number];
const toLight = (value: number) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
export const rgb = (hex: string): Rgb => [1, 3, 5].map(at => toLight(parseInt(hex.slice(at, at + 2), 16) / 255)) as unknown as Rgb;
export const mix = (a: Rgb, b: Rgb, amount: number): Rgb => [a[0] + (b[0] - a[0]) * amount, a[1] + (b[1] - a[1]) * amount, a[2] + (b[2] - a[2]) * amount];
export const scale = (a: Rgb, by: number): Rgb => [a[0] * by, a[1] * by, a[2] * by];

// A colour turned round the wheel, by an angle, keeping about as much light as it had.
export function turned(c: Rgb, angle: number): Rgb {
  const cos = Math.cos(angle), sin = Math.sin(angle) * 0.57735, grey = (c[0] + c[1] + c[2]) / 3 * (1 - cos);
  return [Math.max(0, c[0] * cos + (c[2] - c[1]) * sin + grey), Math.max(0, c[1] * cos + (c[0] - c[2]) * sin + grey), Math.max(0, c[2] * cos + (c[1] - c[0]) * sin + grey)];
}

export interface Palette { id: string; name: string; back: string; deep: string; ink: string; lanes: [string, string, string, string, string]; hit: string }
export interface Colors { back: Rgb; deep: Rgb; ink: Rgb; lanes: Rgb[]; hit: Rgb; light: boolean }

// `back` is what is behind everything, `deep` a second ground, `ink` whatever must stand out from both,
// `lanes` one colour for each synth lane and `hit` the drums.
export const PALETTES: Palette[] = [
  { id: 'velvet', name: 'Velvet room', back: '#1a0b2e', deep: '#3d1152', ink: '#ffeedd', lanes: ['#ff4f8b', '#ffb52e', '#38d6d0', '#9b7bff', '#ff7a45'], hit: '#fff3cf' },
  { id: 'harbour', name: 'Harbour lights', back: '#061a2b', deep: '#0d3a55', ink: '#e4f4ff', lanes: ['#ffcf5a', '#4fc3ff', '#ff6b6b', '#7ff0c3', '#c79bff'], hit: '#ffffff' },
  { id: 'ember', name: 'Embers', back: '#210a0c', deep: '#551a14', ink: '#ffe9d2', lanes: ['#ff5a2a', '#ffa62b', '#ffd97a', '#e0457b', '#ff8f6b'], hit: '#fff1d6' },
  { id: 'fern', name: 'Fern house', back: '#0b2219', deep: '#1c4b34', ink: '#f2ffe6', lanes: ['#b8e986', '#ffd166', '#5fd3a6', '#ff8fa3', '#8ecbff'], hit: '#fffbe0' },
  { id: 'riviera', name: 'Riviera poster', back: '#f7dcc0', deep: '#f2b38c', ink: '#23314f', lanes: ['#d9382e', '#1f6f8b', '#f09a1a', '#2e8b6f', '#8a3f78'], hit: '#23314f' },
  { id: 'morning', name: 'Morning', back: '#dce9f2', deep: '#b4cfe3', ink: '#1c2b4a', lanes: ['#e4572e', '#2e6fd8', '#e9a400', '#3a9d6e', '#a04ec4'], hit: '#1c2b4a' },
  { id: 'sherbet', name: 'Sherbet', back: '#ffd9e6', deep: '#ffb7a8', ink: '#4a1942', lanes: ['#e6296e', '#ff8a00', '#00a6a6', '#6a4cff', '#c2185b'], hit: '#4a1942' },
  { id: 'sherbet-night', name: 'Fairground', back: '#2b0f24', deep: '#5a1a3a', ink: '#fff0dc', lanes: ['#ff5c8a', '#ffc247', '#4fe0c4', '#8fa2ff', '#ff8552'], hit: '#fff4d6' },
  { id: 'moonlit-lake', name: 'Lake at dusk', back: '#0e1230', deep: '#3b2f63', ink: '#f6ecff', lanes: ['#ff9b4a', '#ffcf66', '#ff6f61', '#f78fb3', '#ffb37a'], hit: '#fff2c9' },
  { id: 'moonlit', name: 'Moonlight', back: '#10131f', deep: '#2a3050', ink: '#f4f4fb', lanes: ['#f4f4fb', '#b9c4ee', '#8fa0dc', '#d9d2c0', '#a8b8c8'], hit: '#ffffff' },
];
export function colorsOf(palette: Palette): Colors {
  const back = rgb(palette.back);
  return { back, deep: rgb(palette.deep), ink: rgb(palette.ink), lanes: palette.lanes.map(rgb), hit: rgb(palette.hit), light: back[0] * 0.21 + back[1] * 0.72 + back[2] * 0.07 > 0.3 };
}
