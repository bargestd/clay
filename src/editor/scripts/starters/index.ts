// What a new script can start from. Each is a file beside this, run as it is by tools/editor/scriptcheck.mjs; its class takes the new one's name.
// Turning, Door, Flickering and the block's are the guide's own examples (public/clay/scripts.md).
const TEXTS = import.meta.glob<string>('./*.js', { query: '?raw', import: 'default', eager: true });
export interface Starter { id: string; /** the name it gets if none is typed */ file: string; name: string; about: string }
export const STARTERS: Starter[] = [
  { id: 'turn', file: 'spin', name: 'Turning', about: 'It turns, as fast as you set' },
  { id: 'door', file: 'door', name: 'Door', about: 'Opens when you come near, and shuts after you' },
  { id: 'path', file: 'path', name: 'Along a path', about: 'From point to point, and round again' },
  { id: 'flicker', file: 'flicker', name: 'Flickering light', about: 'A lamp that is about to go' },
  { id: 'night', file: 'night', name: 'Night light', about: 'On in the evening, off in the morning' },
  { id: 'score', file: 'score', name: 'Collect and count', about: 'Goes when you come near, and adds to the score' },
  { id: 'spawn', file: 'spawn', name: 'One after another', about: 'Things that appear round it, every few seconds' },
  { id: 'block', file: 'market', name: 'A whole block', about: 'Stalls that open at night, looked after by their block' },
  { id: 'empty', file: 'mine', name: 'Empty', about: 'start and update, and nothing in them' },
];
export const starterText = (id: string, name: string): string => TEXTS[`./${id}.js`].replace(/(export default class )\w+/, (_, a: string) => a + name);
