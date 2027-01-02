// The panels and menus on the screen while playing, as files: src/game/screens/*.screen.json, made in the editor's Panels
// window (src/editor/engine/Panels.tsx), shown by a graph ("Show panel"), by a button of another panel, or by code
// (game.kit.show). Drawn by src/ui/screens.ts. Two have a name the engine knows: "pause" opens when Esc is pressed in
// play, "start" as the game starts; a game without them has neither.
//
// What a part shows can change as the game runs: a text has values in it ({cash}, {item.price | money}), and most of the rest takes a short
// formula (game.cash >= item.price): ./panel/formula.ts says how a value is named. A slider, switch or choice sets a player's setting
// ("set:volume.effects", ./settings.ts), one of the game's values ("value:wind.speed", ../params.ts) or one of the panel's own ("panel.amount").
// A panel can have values of its own, rows from a list, and rules (When, Only if, Do); parts used in many panels are kept as pieces
// (*.piece.json beside them); looks used by many parts are named styles in theme.json. What is wrong with one: ./panel/check.ts.
import { setFormats, type Format, type Row, type Val } from './panel/formula';
export type PartKind = 'box' | 'text' | 'button' | 'bar' | 'slider' | 'switch' | 'choice' | 'image' | 'line' | 'space' | 'saves' | 'page' | 'keys' | 'list' | 'scroll' | 'tabs' | 'input' | 'ring' | 'piece';
/** px; 'fit' as big as what is in it; 'fill' a share of the room left ('fill 2': twice another's) */
export type Size = number | 'fit' | 'fill' | `fill ${number}`;
export const PLACES = ['top left', 'top', 'top right', 'left', 'middle', 'right', 'bottom left', 'bottom', 'bottom right'] as const;
export type PlaceOn = (typeof PLACES)[number];
/** pinned to one place, or stretched: over the width at the top, the middle or the bottom, over the height at a side, over all of it */
export const STRETCHES = ['whole', 'across top', 'across middle', 'across bottom', 'down left', 'down middle', 'down right'] as const;
export interface Pin { at: PlaceOn | (typeof STRETCHES)[number]; /** from the edge (px); none: the panel's own on the screen, 0 in a box */ away?: number; /** moved from there (px) */ x?: number; y?: number }

/** how a part looks; what is left out is the theme's. A colour: #rrggbb(aa), a name of the theme's (ink, panel, soft, accent, onAccent, outline, or one of its `colours`), or that and how much of it ("accent 40%") */
export interface Look {
  bg?: string; ink?: string; edge?: string; /** px */ edgeW?: number; round?: number; /** px down, how soft, its colour; blur 0: none */ shadow?: { y?: number; blur: number; colour?: string };
  /** px: all round, or [up and down, sides] */
  pad?: number | [number, number];
  /** px; 400 .. 800; */
  font?: number; weight?: number; align?: 'left' | 'middle' | 'right';
  /** 0 gone .. 1 solid */
  solid?: number;
  /** a picture behind, under public/ */
  pic?: string; picFit?: 'cover' | 'contain' | 'stretch';
}
export const STATES = { hover: 'Pointed at', press: 'Pressed', focus: 'Focused', chosen: 'Chosen', off: 'Greyed out' } as const;
export type State = keyof typeof STATES;
/** a look, and only what is different in each state, or while something is so */
export interface Style extends Look { hover?: Look; press?: Look; focus?: Look; chosen?: Look; off?: Look; if?: { when: string; look: Look }[] }

export const WHENS = { press: 'Pressed', hover: 'Pointed at', leave: 'Left', change: 'Changed', open: 'The panel opens', close: 'The panel closes', every: 'Every few seconds', true: 'Something becomes so' } as const;
export type When = keyof typeof WHENS;
export const STEPS = {
  set: 'Set a value', open: 'Open a panel', close: 'Close a panel', show: 'Show a part', hide: 'Hide a part', sound: 'Play a menu sound', wait: 'Wait', tell: 'Tell the game', ask: 'Ask the game', if: 'If', focus: 'Move to a part', move: 'Move a part', act: 'Do as a button does',
} as const;
export type StepKind = keyof typeof STEPS;
/** one thing done. set: `name` (panel., setting. or a value of the game's) to the formula `to`. open, close ('' this one), show, hide, focus: `name`. sound: `name` (src/sound/menu.ts). wait: `secs`.
 *  tell, ask: the message `name` with the formula `to`; the answer (yes or no) goes into the panel's value `into`, its words into `say`, then `then` or `else`. if: `is`, `then`, `else`. move: `name`, `how`. act: `name` of ACTIONS */
export interface Step { do: StepKind; name?: string; to?: string; /** tell, ask: the row that goes with it: the one chosen into this value (panel.good); none: the row it stands in */ row?: string; secs?: number; into?: string; say?: string; is?: string; how?: Move; then?: Step[]; else?: Step[] }
export interface Rule { when: When; /** every: how often (s) */ secs?: number; /** true: what; change: of what (none: the part's own) */ is?: string; /** only if */ if?: string; do: Step[] }

/** a way of moving, by name in the theme (`moves`): where it comes from and how it gets there. Going, it goes back there; changed, it goes there and comes back */
export interface MoveMade { /** px */ x?: number; y?: number; /** 1: its size */ scale?: number; /** degrees */ turn?: number; /** 0 gone .. 1 */ solid?: number; /** s */ secs?: number; /** how far it goes past where it stops, of the way (0 .. 1) */ past?: number }
/** one of them as a part uses it */
export interface Move { how: string; /** s; none: its own */ secs?: number; after?: number }
export interface Moves { in?: Move; out?: Move; change?: Move }

export interface Part {
  kind: PartKind;
  /** a button's or a part's name, for the graphs, scripts and the panel's own rules */
  name?: string;
  text?: string;
  /** what a button does besides telling the graphs (ACTIONS) */
  action?: string;
  /** what it shows or sets */
  bind?: string;
  /** shown only while this is so (a name alone: while it is not 0, no or empty); greyed out while; chosen while */
  when?: string; off?: string; on?: string;
  /** not there until a rule shows it */
  hidden?: boolean;
  /** a box: which way its parts run; `sit` how they lie over its width, `level` over its height; the room between them and round them (px) */
  way?: 'down' | 'across' | 'wrap' | 'grid' | 'stack'; sit?: 'start' | 'middle' | 'end' | 'spread'; level?: 'top' | 'middle' | 'bottom' | 'spread' | 'fill'; gap?: number; pad?: number; fill?: 'none' | 'panel' | 'soft';
  /** a grid's columns: how many, or as many as are at least this wide (px) */
  cols?: number; colMin?: number;
  /** none: as big as what is in it */
  w?: Size; h?: Size; wMin?: number; wMax?: number; hMin?: number; hMax?: number;
  pin?: Pin;
  /** a text's size, in steps of the theme's; its weight; quieter */
  size?: 'small' | 'text' | 'big' | 'title'; bold?: boolean; quiet?: boolean; /** on one line: what does not fit is cut short */ one?: boolean;
  /** how it looks: a named style of theme.json, and what is this part's alone */
  style?: string; look?: Style;
  /** the same for each row of a list, each button of tabs */
  each?: string; eachLook?: Style;
  /** an image's file under public/ (values in it are filled in); a page's (HTML: what is in its <main> is shown, and scrolls) */
  src?: string;
  /** an icon drawn here: the lines of a 24 x 24 picture (an SVG path; values in it are filled in), in the ink's colour */
  path?: string;
  fit?: 'contain' | 'cover' | 'stretch'; /** the picture as one colour, by its shape */ tint?: string;
  /** bar, ring, slider: the least and the most (0 and 1); a slider's step; a bar in so many pieces; how long it takes to get there (s) */
  min?: number; max?: number; step?: number; segs?: number; ease?: number;
  /** ring: what points, from and to which angle (0 up, by the clock), how thick (px), marks round it */
  hand?: 'arc' | 'needle'; from?: number; to?: number; thick?: number; ticks?: number;
  /** choice over one of the panel's own values: what there is to choose */
  values?: string[];
  /** input: what stands in it while empty, the longest it can be, numbers alone */
  hint?: string; most?: number; number?: boolean;
  /** text: numbers in it count up to what they are (s) */
  count?: number;
  /** list: whose rows ("game.goods", "table.prices"), which of them, in what order, at most how many (`most`), and the panel's value that holds the chosen one's id. `parts` is one row, `empty` what stands there with none */
  rows?: string; only?: string; sort?: string; down?: boolean; pick?: string; /** the first is chosen while none is; chosen by going to it, not by pressing */ first?: boolean; follow?: boolean; empty?: Part[];
  /** piece: which, what it is given, and what is different in this copy, by where in the piece ("0.1") */
  piece?: string; set?: Record<string, Val>; but?: Record<string, Partial<Part>>;
  logic?: Rule[]; move?: Moves;
  /** what is different in a narrow view (a phone held upright: under NARROW px wide) */
  narrow?: Partial<Part>;
  /** the keys and the gamepad begin here */
  start?: boolean;
  parts?: Part[];
}
/** values by name, lists by name, and for what the panel tells or asks, by message: when the answer is yes, the words for yes and for no, and what is different after a yes
 *  (values by name, as formulas: what came with the message is `game.value`, the row `item.`) */
export interface Sample { values?: Record<string, Val>; lists?: Record<string, Row[]>; answers?: Record<string, { yes?: string; words?: string; no?: string; set?: Record<string, string> }> }
export interface OwnValue { name: string; kind: 'number' | 'text' | 'yesno'; value: number | string | boolean }
export interface ScreenFile {
  screen: string;
  title?: string;
  doc?: string;
  at: PlaceOn;
  /** from the edge of the screen (px) */
  away?: number;
  /** a menu: the game stands still, the mouse is free, the keys and the gamepad go through its buttons. Each of the three alone: still, keys, mouse */
  hold?: boolean; still?: boolean; keys?: boolean; mouse?: boolean;
  /** Esc closes it (a menu's) */
  esc?: boolean;
  /** how dark the game is behind it (0 .. 1) */
  dim?: number;
  /** its text (px); none: the theme's */
  text?: number;
  /** its own values, from their start each time it opens */
  values?: OwnValue[];
  logic?: Rule[]; move?: Moves;
  /** what the editor shows and tries it with, where no game gives it anything */
  sample?: Sample;
  parts: Part[];
}
/** parts kept once and placed in many panels: <id>.piece.json. Its settings are `in.<name>` inside it */
export interface PieceFile { piece: string; title?: string; doc?: string; settings?: OwnValue[]; parts: Part[] }
/** how every panel of the game looks: src/game/screens/theme.json */
export interface Theme { font: string; ink: string; panel: string; soft: string; accent: string; onAccent: string; round: number; text: number; outline: string; /** more colours by name */ colours?: Record<string, string>; styles?: Record<string, Style>; /** ways of moving, and of writing a number (money with its sign), by name: the game's own */ moves?: Record<string, MoveMade>; formats?: Record<string, Format> }

export const NARROW = 640;
export const stillOf = (s: ScreenFile): boolean => s.still ?? !!s.hold, keysOf = (s: ScreenFile): boolean => s.keys ?? !!s.hold, mouseOf = (s: ScreenFile): boolean => s.mouse ?? !!s.hold;
/** it takes something of the player's: one of the menus open, the last on top */
export const isMenu = (s: ScreenFile): boolean => stillOf(s) || keysOf(s) || mouseOf(s);

export const THEME0: Theme = { font: 'Inter, system-ui, sans-serif', ink: '#ffffff', panel: '#101317e0', soft: '#ffffff14', accent: '#ffc83d', onAccent: '#17130a', round: 10, text: 16, outline: '#ffffff1f' };
/** what the moves of a new game are: changed, copied and deleted like any other */
export const MOVES0: Record<string, MoveMade> = {
  fade: { solid: 0 }, grow: { scale: 0.92, solid: 0 }, pop: { scale: 0.7, solid: 0, past: 0.2, secs: 0.28 }, 'slide up': { y: 22, solid: 0 }, 'slide down': { y: -22, solid: 0 }, 'slide left': { x: 26, solid: 0 }, 'slide right': { x: -26, solid: 0 }, blink: { solid: 0.25, secs: 0.3 }, swell: { scale: 1.12, secs: 0.3 },
};
export const movesOf = (t: Theme): Record<string, MoveMade> => t.moves ?? MOVES0;
/** (a game says what it has: src/game/screens/index.ts, and src/player/menu.ts for an exported one) */
let now: ScreenFile[] = [], theme: Theme = THEME0, kept: PieceFile[] = [];
const subs = new Set<() => void>();
export const screens = (): readonly ScreenFile[] => now;
export const screenOf = (id: string): ScreenFile | undefined => now.find((s) => s.screen === id);
export const pieces = (): readonly PieceFile[] => kept;
export const pieceOf = (id: string | undefined): PieceFile | undefined => kept.find((p) => p.piece === id);
export const themeNow = (): Theme => theme;
/** all of them anew (one saved in the editor while the game runs) */
export function setScreens(s: ScreenFile[], t?: Theme, p?: PieceFile[]): void { now = s; if (t) { theme = { ...THEME0, ...t }; setFormats(t.formats); } if (p) kept = p; for (const f of subs) f(); }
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
  list: { name: 'List', icon: 'sc.list', made: { kind: 'list', rows: 'game.list', gap: 4, h: 240, parts: [{ kind: 'text', text: '{item.name}' }], empty: [{ kind: 'text', text: 'Nothing here yet', quiet: true }] } },
  scroll: { name: 'Scroll', icon: 'sc.scroll', made: { kind: 'scroll', gap: 8, h: 240, parts: [] } },
  tabs: { name: 'Tabs', icon: 'sc.tabs', made: { kind: 'tabs', bind: 'panel.tab', gap: 10, parts: [{ kind: 'box', name: 'one', text: 'One', gap: 8, parts: [] }, { kind: 'box', name: 'two', text: 'Two', gap: 8, parts: [] }] } },
  input: { name: 'Text box', icon: 'sc.input', made: { kind: 'input', bind: 'panel.words', hint: 'Type here', w: 220 } },
  ring: { name: 'Ring or dial', icon: 'sc.ring', made: { kind: 'ring', bind: 'energy', w: 96, h: 96, thick: 8, from: -135, to: 135 } },
  piece: { name: 'Piece', icon: 'sc.piece', made: { kind: 'piece' } },
  page: { name: 'Page of text', icon: 'text', made: { kind: 'page', src: '', text: 'Text', w: 560, h: 360 } },
};
