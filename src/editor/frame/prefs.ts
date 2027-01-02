// How the editor is laid out and what is open in it (Kobina, 26 Dec 2026: the new frame, docs/research/surfaces-editor).
// `useFrame` keeps what a person sets once (Settings, the toolbox's place) in this browser; `useOpenNow` holds what is
// open now and is not kept. Read by the frame's own parts only: nothing here is looked at in a frame of the game.
import { create } from 'zustand';

export type Where = 'window' | 'bottom';
/** what opens as a window or along the bottom, by its choice in Settings */
export type Wide = 'assets' | 'sound';
/** where the game's graphs are looked at (./graphView.ts) */
export type GraphView = 'dock' | 'window' | 'bottom' | 'tab';

/** a grid of pictures or a list of rows; the preview at the side, or on top with the items running sideways under it; a
 *  cell's width, a row's height and the top preview's (px) */
export interface Arr { view: 'grid' | 'list'; split: 'side' | 'top'; cell: number; row: number; high: number }
export type ArrKey = Wide | 'lowassets' | 'lowsound';
export const arrOf = (k: ArrKey, s: FrameSet): Arr => ({ ...ARR[k], ...s.arr[k] });
export const ARR: Record<ArrKey, Arr> = {
  assets: { view: 'grid', split: 'side', cell: 140, row: 44, high: 420 }, sound: { view: 'list', split: 'side', cell: 170, row: 46, high: 250 },
  lowassets: { view: 'grid', split: 'side', cell: 104, row: 34, high: 110 }, lowsound: { view: 'list', split: 'side', cell: 140, row: 42, high: 96 },
};
export const setArr = (k: ArrKey, p: Partial<Arr>): void => { const a = useFrame.getState().arr; setFrame({ arr: { ...a, [k]: { ...a[k], ...p } } }); };

/** where a window over the page was put (px), and its size */
export interface ModalAt { size?: { w: number; h: number }; at?: { x: number; y: number } }

export interface FrameSet {
  /** the entities list: a pane of its own on the left, or a tab in the dock */
  list: 'left' | 'dock';
  /** the left pane is showing */
  listOpen: boolean;
  assets: Where;
  sound: Where;
  graphs: GraphView;
  /** the bottom pane's height (px) */
  lowH: number;
  /** the windows over the page, by name: the size each was given and how far it was carried from the middle (./Modal.tsx) */
  modals: Record<string, ModalAt>;
  /** its category list's and preview's widths, in the window and along the bottom (px) */
  cats: number; info: number; lowCats: number; lowInfo: number;
  /** how each lists what it has, in the window and along the bottom (`low…`) */
  arr: Partial<Record<ArrKey, Partial<Arr>>>;
  /** the assets starred, and those placed last (the newest first) */
  stars: string[]; recent: string[];
  /** the tool, camera and tab buttons' size (px) */
  size: 26 | 30 | 36;
  /** a button's name and key on hover: at once, after a moment, never */
  tips: 'on' | 'slow' | 'off';
  /** the grey line that says what to do next, at the end of the options bar */
  next: boolean;
  /** picking a thing opens its Properties */
  openOnPick: boolean;
  /** no fades and no sliding */
  calm: boolean;
  /** felt on the trackpad when something lines up or comes to an end (src/platform/haptics.ts) */
  feel: boolean;
  /** where the toolbox was dragged to in the view (px from its top left), or its own place */
  pal: { x: number; y: number } | null;
  /** what was taken from Find any tool, the last first */
  found: string[];
  /** the editor's one colour, '#rrggbb' (none: Clay's orange): ./accent.ts */
  accent: string;
  /** the options bar of a window turned on or off by hand, by the window's id (none: as the window has it) */
  bars: Record<string, boolean>;
  /** the tool used last of each of the toolbox's families, by the family's id */
  last: Record<string, string>;
}
export const FRAME_DEFAULTS: FrameSet = {
  list: 'left', listOpen: true, assets: 'window', sound: 'window', graphs: 'dock', lowH: 300, cats: 176, info: 268, lowCats: 168, lowInfo: 236, arr: {}, found: [], stars: [], recent: [], size: 30, tips: 'on', next: true, openOnPick: true, calm: false, feel: true, pal: null, last: {}, accent: '', bars: {}, modals: {},
};

const KEY = 'accra.frame.v1';
function load(): FrameSet {
  try { return { ...FRAME_DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<FrameSet>) }; } catch { return { ...FRAME_DEFAULTS }; }
}
export const useFrame = create<FrameSet>(() => load());
/** set and keep (only what differs from the defaults is written) */
export function setFrame(p: Partial<FrameSet>): void {
  useFrame.setState(p);
  const s = useFrame.getState(), out: Record<string, unknown> = {};
  for (const k of Object.keys(FRAME_DEFAULTS) as (keyof FrameSet)[]) if (s[k] !== FRAME_DEFAULTS[k]) out[k] = s[k];
  try { localStorage.setItem(KEY, JSON.stringify(out)); } catch { /* private mode */ }
}

export function setLastTool(family: string, id: string): void {
  const last = useFrame.getState().last;
  if (family && last[family] !== id) setFrame({ last: { ...last, [family]: id } });
}

export const star = (id: string): void => { const s = useFrame.getState().stars; setFrame({ stars: s.includes(id) ? s.filter((x) => x !== id) : [id, ...s] }); };
export const placedNow = (id: string): void => setFrame({ recent: [id, ...useFrame.getState().recent.filter((x) => x !== id)].slice(0, 24) });

export type Modal = Wide | 'settings' | 'find';
interface OpenNow {
  modal: Modal | null;
  /** the Settings page to open on */
  page: string;
  /** what is along the bottom */
  low: Wide | 'graphs' | null;
}
export const useOpenNow = create<OpenNow>(() => ({ modal: null, page: 'ui', low: null }));

/** Assets or Sounds, where Settings says they open */
export function openWide(w: Wide): void {
  if (useFrame.getState()[w] === 'bottom') useOpenNow.setState({ low: w, modal: null });
  else useOpenNow.setState({ modal: w });
}
export function openModal(modal: Modal, page?: string): void { useOpenNow.setState(page ? { modal, page } : { modal }); }
export function closeModal(): void { useOpenNow.setState({ modal: null }); }

/** move Assets or Sounds to where they are now said to open, if open */
export function setWhere(w: Wide, where: Where): void {
  const o = useOpenNow.getState();
  setFrame({ [w]: where });
  if (where === 'bottom' && o.modal === w) useOpenNow.setState({ modal: null, low: w });
  else if (where === 'window' && o.low === w) useOpenNow.setState({ low: null });
}
/** the list shown or hidden: its pane, or its tab in `dock` (the city's, or the document's in front); `home`: the tab that is that window's list */
export const toggleList = (dock?: { getState(): { toggle(tab: string): void } }, home?: string): void => {
  const f = useFrame.getState();
  if (dock && home) dock.getState().toggle(home);
  else if (f.list === 'left') setFrame({ listOpen: !f.listOpen });
  else if (dock) dock.getState().toggle('layers');
  else void import('./dock').then((m) => m.useDock.getState().toggle('layers'));
};
