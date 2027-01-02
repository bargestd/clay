// The panels and menus on the screen while playing, as files: src/game/screens/*.screen.json, made in the editor's Panels
// window (src/editor/ui/Panels.tsx), shown by a graph ("Show panel"), by a button of another panel, or by code
// (game.kit.show). Drawn by src/ui/screens.ts. Two have a name the engine knows: "pause" opens when Esc is pressed in
// play, "start" as the game starts; a game without them has neither.
//
// What a part shows can change as the game runs: {name} in a text, and a bar's `bind`, take the value a graph gave that
// name ("Set panel text", "Set panel number"), or one the engine gives (LIVE). A slider, switch or choice sets a player's
// setting ("set:volume.effects", ./settings.ts) or one of the game's values ("value:wind.speed", ../params.ts).
export type PartKind = 'box' | 'text' | 'button' | 'bar' | 'slider' | 'switch' | 'choice' | 'image' | 'line' | 'space' | 'saves' | 'page' | 'keys';
export interface Part {
  kind: PartKind;
  /** a button's or a part's name, for the graphs */
  name?: string;
  text?: string;
  /** what a button does besides telling the graphs (ACTIONS) */
  action?: string;
  /** what it shows or sets */
  bind?: string;
  /** shown only while this name has a value that is not 0, no or empty */
  when?: string;
  /** a box: which way its parts run, how they sit across it, the room between them and round them (px) */
  way?: 'down' | 'across'; sit?: 'start' | 'middle' | 'end' | 'spread'; gap?: number; pad?: number; fill?: 'none' | 'panel' | 'soft';
  /** its width and height (px); none: as big as what is in it */
  w?: number; h?: number;
  /** a text's size, in steps of the theme's; its weight; quieter */
  size?: 'small' | 'text' | 'big' | 'title'; bold?: boolean; quiet?: boolean;
  /** an image's file under public/; a page's (HTML: what is in its <main> is shown, and scrolls) */
  src?: string;
  parts?: Part[];
}
export const PLACES = ['top left', 'top', 'top right', 'left', 'middle', 'right', 'bottom left', 'bottom', 'bottom right'] as const;
export interface ScreenFile {
  screen: string;
  title?: string;
  doc?: string;
  at: (typeof PLACES)[number];
  /** from the edge of the screen (px) */
  away?: number;
  /** a menu: the game stands still, the mouse is free, the keys and the gamepad go through its buttons */
  hold?: boolean;
  /** Esc closes it (a menu's) */
  esc?: boolean;
  /** how dark the game is behind it (0 .. 1) */
  dim?: number;
  parts: Part[];
}
/** how every panel of the game looks: src/game/screens/theme.json */
export interface Theme { font: string; ink: string; panel: string; soft: string; accent: string; onAccent: string; round: number; text: number; outline: string }

export const THEME0: Theme = { font: 'Inter, system-ui, sans-serif', ink: '#ffffff', panel: '#101317e0', soft: '#ffffff14', accent: '#ffc83d', onAccent: '#17130a', round: 10, text: 16, outline: '#ffffff1f' };
/** (a game says what it has: src/game/screens/index.ts, and src/player/menu.ts for an exported one) */
let now: ScreenFile[] = [], theme: Theme = THEME0;
const subs = new Set<() => void>();
export const screens = (): readonly ScreenFile[] => now;
export const screenOf = (id: string): ScreenFile | undefined => now.find((s) => s.screen === id);
export const themeNow = (): Theme => theme;
/** all of them anew (one saved in the editor while the game runs) */
export function setScreens(s: ScreenFile[], t?: Theme): void { now = s; if (t) theme = { ...THEME0, ...t }; for (const f of subs) f(); }
export function onScreens(f: () => void): () => void { subs.add(f); return () => { subs.delete(f); }; }

/** the names the engine gives a value itself */
export const LIVE: Record<string, string> = {
  speed: 'the speed of the vehicle driven, or the walk (km/h)', hour: 'the time of day, as a clock has it', place: 'where the player is, by its name',
  'quality.by': 'how the quality was come by: your own choice, or a test', photo: '1 while photo mode can be opened',
  energy: 'how rested the player is (0 .. 1)', driving: '1 while driving',
};
export const ACTIONS: Record<string, string> = {
  '': 'Only tells the graphs', close: 'Closes this panel', resume: 'Closes every menu and plays on', 'open:': 'Opens another panel', 'save:': 'Saves the game in a slot', 'load:': 'Loads a slot', photo: 'Opens photo mode', quality: 'Tests this device and picks the quality (loads the game again)', quit: 'Leaves the game',
};
export const SCREEN_ID = /^[a-z][a-z0-9-]*(\.[a-z0-9-]+)*$/;
export const KINDS: Record<PartKind, { name: string; icon: string; made: Part }> = {
  box: { name: 'Box', icon: 'sc.box', made: { kind: 'box', way: 'down', gap: 8, parts: [] } },
  text: { name: 'Text', icon: 'text', made: { kind: 'text', text: 'Text' } },
  button: { name: 'Button', icon: 'sc.button', made: { kind: 'button', name: 'button', text: 'Button', action: 'close' } },
  bar: { name: 'Bar', icon: 'sc.bar', made: { kind: 'bar', bind: 'energy', w: 160, h: 8 } },
  slider: { name: 'Slider', icon: 'sc.slider', made: { kind: 'slider', bind: 'set:volume.all' } },
  switch: { name: 'Switch', icon: 'sc.switch', made: { kind: 'switch', bind: 'set:look.flip' } },
  choice: { name: 'Choice', icon: 'sc.choice', made: { kind: 'choice', bind: 'set:save.every' } },
  image: { name: 'Picture', icon: 'sc.image', made: { kind: 'image', src: 'icons/icon-192.png', w: 64, h: 64 } },
  line: { name: 'Line', icon: 'sc.line', made: { kind: 'line' } },
  space: { name: 'Space', icon: 'sc.space', made: { kind: 'space', h: 12 } },
  saves: { name: 'Saved games', icon: 'save', made: { kind: 'saves', action: 'load:', h: 260 } },
  keys: { name: 'Keys and buttons', icon: 'sc.switch', made: { kind: 'keys', w: 600, h: 420 } },
  page: { name: 'Page of text', icon: 'text', made: { kind: 'page', src: '', text: 'Text', w: 560, h: 360 } },
};

export interface ScreenIssue { at: string; message: string }
/** what is wrong with one, by where in it ("2.0.1": the parts' numbers down to it) */
export function checkScreen(s: ScreenFile): ScreenIssue[] {
  const out: ScreenIssue[] = [], names = new Set<string>();
  if (!SCREEN_ID.test(s.screen)) out.push({ at: '', message: `a panel's id is lower case, with dots and dashes, not "${s.screen}"` });
  const go = (ps: Part[], at: string): void => ps.forEach((p, i) => {
    const a = at ? `${at}.${i}` : String(i);
    if (!KINDS[p.kind]) out.push({ at: a, message: `there is no part called "${p.kind as string}"` });
    if (p.kind === 'button') {
      if (!p.name) out.push({ at: a, message: 'a button needs a name: a graph hears it by that' });
      else if (names.has(p.name)) out.push({ at: a, message: `two buttons are called "${p.name}": a graph cannot tell them apart` });
      if (p.name) names.add(p.name);
      if (p.action?.startsWith('open:') && !screenOf(p.action.slice(5)) && p.action.slice(5) !== s.screen) out.push({ at: a, message: `it opens "${p.action.slice(5)}", and there is no such panel` });
    }
    if (p.parts) go(p.parts, a);
  });
  go(s.parts, '');
  if (s.hold && !s.esc && !JSON.stringify(s.parts).match(/"action":"(close|resume|quit|photo|open:|load:)/)) out.push({ at: '', message: 'a menu with no way out: let Esc close it, or give it a button that does' });
  return out;
}
