// What a menu says to the ear: a soft tick from line to line, a small click for what is chosen, a card box for one opening and closing (Kobina, 1 Jan 2027: "add game menu
// sound effects ... they should be subtle"). Every panel of the game has them without asking: `dress` (src/ui/screens.ts) gives each its looks and, by `heard`, its sounds. The
// kit says when one opens and closes, and the full-screen map for itself.
//
// Recordings only, in one small file (public/data/v1/sound/menu.mp3 and .json: tools/sound/menu, cut from what the game already had). Without the file: silence. They play in the
// mixer's own audio context but past its level, which a menu turns down with the game behind it, and have a level of their own among the player's settings ("Menus").
//
// Cost: nothing a frame; a press makes one short voice and the browser does the rest. 35 KB fetched once sound runs, 0.4 MB decoded. Where the mixer does not run
// (Quality.engineVoices and sfxVoices 0) there is none of it.
import { levelOf, onLevels } from '../game/kit/settings';
import { soundOn } from './master';

/** the recordings each is played from, how loud, how high. Weak ones give way to any other, and to one another */
const SAYS = {
  move: ['move', 0.34, 1, true], slide: ['move', 0.24, 1.1, true],
  choose: ['choose', 0.62, 1, false], on: ['on', 0.5, 1, false], off: ['on', 0.44, 0.8, false],
  open: ['open', 0.7, 1, false], shut: ['open', 0.58, 0.84, false], done: ['done', 0.6, 1, false],
} as const satisfies Record<string, readonly [set: string, loud: number, pitch: number, weak: boolean]>;
export type MenuSaid = keyof typeof SAYS;
/** what there is for a panel's rules to play, and what each is for (the editor) */
export const MENU_SOUNDS = Object.keys(SAYS) as MenuSaid[];
interface Clip { set: string; at: number; long: number; gain: number }
const ROOT = `${import.meta.env.BASE_URL}data/v1/sound/menu`;
/** all of them, against the world that goes on behind a menu: under it, on any tenth of a second (tools/sound/menucheck.mjs) */
const LEVEL = 0.68;
/** what is over this is taken off all of them (Hz): a click with its edge rounded */
const SOFT = 2800;

let ctx: AudioContext | null = null, out: BiquadFilterNode | null = null, buffer: AudioBuffer | null = null, any = -1, strong = -1, take = 0;
const sets = new Map<string, Clip[]>();

async function load(): Promise<void> {
  const list = await fetch(`${ROOT}.json`).then((r) => (r.ok && r.headers.get('content-type')?.includes('json') ? r.json() as Promise<{ clips: Clip[] }> : null)).catch(() => null);
  const bytes = list && await fetch(`${ROOT}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null);
  if (!bytes) return;
  for (const c of list!.clips) { const s = sets.get(c.set); if (s) s.push(c); else sets.set(c.set, [c]); }
  buffer = await new OfflineAudioContext(1, 1, 32000).decodeAudioData(bytes);
}

/** the page's audio context, once sound runs (src/sound/mixer.ts) */
export function menusIn(c: AudioContext): void {
  if (ctx) return;
  ctx = c; out = c.createBiquadFilter(); out.type = 'lowpass'; out.frequency.value = SOFT; out.Q.value = 0.4;
  const level = c.createGain(); out.connect(level).connect(c.destination);
  onLevels(() => level.gain.setTargetAtTime(levelOf('menus'), c.currentTime, 0.02));
  void load().catch((e: unknown) => console.warn('sound: menus', e));
}

function voice(set: string, loud: number, pitch: number, after: number): void {
  const l = sets.get(set); if (!l || !ctx || !buffer) return;
  // (never the same take twice running, nor quite the same height)
  take = (take + 1 + Math.floor(Math.random() * Math.max(1, l.length - 1))) % l.length;
  const c = l[take], s = ctx.createBufferSource(), g = ctx.createGain();
  s.buffer = buffer; s.playbackRate.value = pitch * (0.98 + Math.random() * 0.04); g.gain.value = LEVEL * loud * c.gain;
  s.connect(g).connect(out!); s.onended = () => g.disconnect(); s.start(ctx.currentTime + after, c.at, c.long);
}

/** for the checks: what was said last, and how many in all */
export const menuSaid = { last: '' as MenuSaid | '', n: 0 };
export function menuSays(k: MenuSaid, pitch = 1): void {
  if (!ctx || ctx.state !== 'running' || !soundOn()) return;
  const t = ctx.currentTime, [set, loud, high, weak] = SAYS[k];
  // (one thing at a time: a button that opens a menu is heard as the menu opening, a list's first line not at all)
  // ('done' is the answer to a press, often there at once: it waits for the press to be heard)
  const after = k === 'done' ? Math.max(0, strong + 0.13 - t) : 0;
  if (k !== 'done' && (weak ? t - any < 0.09 : t - strong < 0.08)) return;
  any = t + after; if (!weak) strong = t + after;
  menuSaid.last = k; menuSaid.n++;
  voice(set, loud, high * pitch, after); if (k === 'done') voice(set, loud * 0.8, high * 1.14, after + 0.1);
}

let still = false, pressed = -1e9;
/** the focus put somewhere by the menu itself: not a step anybody took */
export function unheard(f: () => void): void { still = true; try { f(); } finally { still = false; } }

const has = new WeakSet<HTMLElement>();
/** a panel's parts are heard from now on, those put in it later too */
export function heard(el: HTMLElement): void {
  if (has.has(el)) return; has.add(el);
  let over: Element | null = null;
  const press = (): void => { pressed = performance.now(); };
  el.addEventListener('pointerdown', press, true); el.addEventListener('pointerup', press, true);
  el.addEventListener('pointermove', (e) => {
    // (a menu that opens under a mouse lying still says nothing of it)
    if (e.pointerType !== 'mouse' || e.buttons || (!e.movementX && !e.movementY)) return;
    const p = (e.target as Element).closest('button:not(:disabled), label, select'); if (p === over) return;
    over = p; if (p) menuSays('move');
  }, { passive: true });
  el.addEventListener('pointerleave', () => { over = null; });
  el.addEventListener('focusin', () => { if (!still && performance.now() - pressed > 300) menuSays('move'); });
  el.addEventListener('click', (e) => { if ((e.target as Element).closest('button')) menuSays('choose'); });
  el.addEventListener('change', (e) => { const i = e.target as HTMLInputElement; if (i.type === 'checkbox') menuSays(i.checked ? 'on' : 'off'); else if (i.tagName === 'SELECT') menuSays('choose'); });
  el.addEventListener('input', (e) => { const i = e.target as HTMLInputElement; if (i.type === 'range') menuSays('slide', 0.92 + 0.3 * ((+i.value - +i.min) / (+i.max - +i.min || 1))); });
}
