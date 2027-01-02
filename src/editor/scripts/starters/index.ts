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
  { id: 'rules', file: 'rules', name: 'The whole game', about: 'Rules and a score, on no one thing' },
  { id: 'area', file: 'welcome', name: 'An area', about: 'Someone came in, someone went out' },
  { id: 'block', file: 'market', name: 'A whole block', about: 'Stalls that open at night, looked after by their block' },
  { id: 'clouds', file: 'clouds', name: 'Clouds of your own', about: 'A sky you make yourself, picked under Clouds in the list' },
  { id: 'sky', file: 'sky', name: 'A sky of your own', about: 'Every colour of it yours, by day and by night, picked under Sky in the list' },
  { id: 'weather', file: 'snow', name: 'A weather of your own', about: 'Snow that comes, lies and goes again, picked under Weather in the list' },
  { id: 'empty', file: 'mine', name: 'Empty', about: 'start and update, and nothing in them' },
];
export const starterText = (id: string, name: string): string => TEXTS[`./${id}.js`].replace(/(export default class )\w+/, (_, a: string) => a + name);
/** what a script made for one thing, an area or the game starts from, and which of its own is put there */
export function starterFor(where: 'thing' | 'area' | 'game' | 'block', file: string): { text: string; name?: string } {
  const id = { thing: 'empty', area: 'area', game: 'rules', block: 'block' }[where], cls = file.replace(/(^|-)([a-z0-9])/g, (_, _d, c: string) => c.toUpperCase()).replace(/^(?=\d)/, 'Script');
  return { text: starterText(id, cls in globalThis || cls === 'Script' ? `My${cls}` : cls), ...(where !== 'thing' && { name: /export const (\w+)/.exec(TEXTS[`./${id}.js`])![1] }) };
}
