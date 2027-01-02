// What the radio, the tank, the engine's heat and the warning lamps are on each made dashboard (wasm/accra-cabin's designs, src/npc/cabins/<id>.json): over the pictures of
// them that are painted there, which never changed ("Highlife 90.5 FM", a fuel bar, 31 degrees outside), in the same place and the same colours. In px of the design's own
// screens, as its other live parts are; given to the worker with them (src/ui/instruments.ts). A design whose own file comes to have one of these keeps its own.
import type { Glass, Widget } from '../../ui/minimapWire';

const radio = (x: number, y: number, w: number, h: number, r: number, bg: string, size?: number): Widget => ({ k: 'radio', at: [x, y, w, h, r], bg, size });
/** a dashboard with no radio painted on it: a card on its map's foot for the moment after a change */
const flash = (x: number, y: number, bg = '#0b1218'): Widget => ({ k: 'radio', form: 'flash', at: [x, y, 158, 40, 5], bg });
const fuel = (form: Widget['form'], at: number[], o: Partial<Widget> = {}): Widget => ({ k: 'fuel', form, at, ...o });
const temp = (form: Widget['form'], at: number[], o: Partial<Widget> = {}): Widget => ({ k: 'temp', form, at, ...o });
const warn = (x: number, y: number, size = 14, al: Widget['al'] = 'center'): Widget => ({ k: 'warn', at: [x, y, size], al });
const GREEN = '#7fd6a0', BLUE = '#8fb8dc', BARE = { bg: 'none' };

const arcs = { from: 130, to: 410, hot: GREEN };
export const CARDS: Record<string, Widget[]> = {
  B1: [fuel('bar', [194, 134.5, 45, 4.5], { size: 0, bg: '#0f3538' }), temp('bar', [194, 150, 45, 4.5], { size: 11, ...BARE }), warn(318, 138, 13), flash(420, 114)],
  B2: [fuel('bar', [166, 117.5, 37, 4.5], { size: 0, bg: '#123545' }), temp('bar', [166, 133, 37, 4.5], { size: 11, ...BARE }), warn(270, 130, 12), flash(360, 118)],
  C1: [fuel('steps', [50, 105, 34, 43], { size: 13, bg: '#0a141a' }), temp('steps', [300, 105, 34, 43], { size: 13, bg: '#0a141a' }), warn(192, 152, 13), flash(413, 146)],
  C2: [fuel('bar', [171, 171.8, 110, 4.5], { size: 0, bg: '#174257' }), temp('bar', [334, 153, 48, 4], { size: 12, ...BARE }), warn(97, 158, 13), flash(503, 136)],
  H1: [radio(824, 70, 168, 101, 8, '#1d252c', 43), fuel('arc', [361, 100, 48, 8], arcs), temp('bar', [348, 161, 40, 4], { size: 15, hot: BLUE }), warn(229, 38, 15)],
  H2: [radio(880, 82, 132, 140, 9, '#12161a', 38), fuel('box', [366, 62, 110, 52, 9], { bg: '#12161a', hot: '#dfe3e6' }), temp('box', [366, 122, 110, 52, 9], { bg: '#12161a', hot: '#dfe3e6' }), warn(245, 74, 14)],
  H3: [radio(756, 66, 160, 108, 14, '#1b1d1f', 40), fuel('arc', [369.5, 92, 37.7, 6], { from: 130, to: 410, hot: '#efe7d8' }), temp('arc', [62, 92, 37.7, 6], { from: 130, to: 410 }), warn(216, 167, 14)],
  H4: [radio(708, 59, 145, 88, 8, '#1d252c', 37), fuel('arc', [310, 86, 41.2, 6.9], arcs), temp('bar', [299, 139, 36, 3.6], { size: 13, hot: BLUE }), warn(197, 33, 13)],
  H5: [radio(232, 42, 120, 66, 10, '#1a2127', 36), fuel('box', [232, 116, 120, 60, 10], { bg: '#1a2127', hot: '#4fc3a1' }), fuel('text', [400, 57, 16, 48], { bg: '#13181d', soft: 3 }), fuel('text', [620, 57, 16, 34], { top: 400, al: 'right', bg: '#1a3235', soft: 4 }), warn(620, 88, 12, 'right')],
  M1: [radio(850, 70, 128, 122, 8, '#131b21', 36), fuel('bar', [230, 171, 68, 4.5], { size: 13, hot: '#4fc3a1' }), temp('bar', [230, 185.5, 68, 4.5], { size: 13 }), warn(116, 160, 14)],
  M2: [fuel('bar', [406, 96, 62, 4.5], { size: 14, ...BARE }), temp('bar', [406, 115, 62, 4.5], { size: 14, ...BARE }), warn(430, 72, 14), flash(567, 104)],
  M3: [fuel('bar', [298, 133, 46, 4], { size: 12, ...BARE, rim: 'rgba(0,0,0,.16)' }), temp('bar', [74, 133, 46, 4], { size: 12, ...BARE, rim: 'rgba(0,0,0,.16)' }), warn(92, 149, 10), flash(429, 110, '#e6ebe8')],
  P1: [{ k: 'wipe', at: [229, 142, 8, 12, 1], bg: '#10181d' }, { k: 'wipe', at: [279, 142, 9, 12, 1], bg: '#10181d' }, fuel('bar', [240, 158, 48, 4.5], { size: 10.5, bg: '#10181d' }), temp('bar', [240, 168, 48, 4.5], { size: 10.5, bg: '#10181d' }), warn(112, 168, 14), flash(604, 148)],
  P2: [radio(1054, 154, 172, 46, 6, '#0b141b'), fuel('bar', [262, 77, 56, 5], { size: 17, bg: '#0a1218', hot: '#7fb6d6' }), warn(132, 172, 13)],
  S2: [radio(830, 10, 184, 96, 9, '#14181b', 40), fuel('bar', [46, 164, 72, 4.5], { size: 13 }), temp('bar', [46, 181, 72, 4.5], { size: 13 }), warn(220, 184, 13)],
  S3: [radio(248, 44, 154, 62, 9, '#16252f', 37), fuel('box', [248, 116, 154, 60, 9], { bg: '#16252f' }), temp('text', [824, 154, 13, 76], { al: 'right', bg: '#0a1524', soft: 4 }), warn(515, 120, 13)],
  U1: [{ k: 'radio', form: 'open', at: [920, 18, 334, 104, 2], bg: '#0a1116' }, fuel('bar', [300, 115, 52, 4], { size: 12 }), temp('bar', [76, 115, 46, 4], { size: 12 }), warn(320, 26, 12)],
  U2: [radio(776, 48, 96, 82, 4, '#1b2328', 28), fuel('bar', [240, 196.5, 46, 4.5], { size: 12 }), temp('bar', [240, 210, 46, 4.5], { size: 12 }), warn(258, 157, 13)],
  U3: [radio(834, 22, 164, 102, 6, '#18242a', 46), fuel('bar', [318, 122.5, 58, 5], { size: 14 }), temp('bar', [318, 162, 58, 4.5], { size: 14 }), warn(343, 184, 13)],
};
CARDS.S1 = CARDS.H4;

const both = new Map<Glass, Glass>();
/** a design's screens with these on them (made once a design: the same object for as long as it is the same design) */
export function withCards(design: string, g: Glass): Glass {
  let out = both.get(g);
  if (!out) { const own = new Set<Widget['k']>(g.parts.map((p) => p.k)), more = (CARDS[design] ?? []).filter((w) => w.k === 'wipe' || !own.has(w.k)); both.set(g, out = { ...g, parts: [...g.parts, ...more] }); }
  return out;
}

/** models that run on a battery: the game's record of a vehicle has no word for it (src/game/shared.ts HL), so it is said here, by the model's name or its dashboard's design */
const ELECTRIC_MODELS = new Set(['tesla-cybertruck']), ELECTRIC_DESIGNS = new Set(['H5', 'M3', 'P2']);
export const isElectric = (model: string | null, design: string | null): boolean => (model !== null && ELECTRIC_MODELS.has(model)) || (design !== null && ELECTRIC_DESIGNS.has(design));
