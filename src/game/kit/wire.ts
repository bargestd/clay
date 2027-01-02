// The kit joined to the page it runs on (src/main.ts, and a playground page): Esc and the pause menu, the command line, the
// world's own part of a saved game, the names the panels can show, where an error report says it happened. A new game on
// the engine calls this once, with what it has.
import type { PerspectiveCamera } from 'three';
import { did, faultPlace } from '../../core/faults';
import { clock, dayTime, setDayTime } from '../../render/dayTime';
import type { Console } from '../../ui/console';
import type { GameMode } from '../game';
import { getParam, setParam } from '../params';
import type { TriggerRec } from './areas';
import { waiting } from './keys';
import { savesToo } from './saves';
import { screenOf } from './screens';

export interface Around {
  game: GameMode;
  camera: PerspectiveCamera;
  /** rays a tick for the hearing (Quality.hearing), and the page's own sounds */
  hearing: number;
  ambience: { setShut(k: number): void } | null;
  /** the editor is open over the game: Esc and ` are its own */
  editing(): boolean;
  places: readonly { name: string; x: number; y: number }[];
  /** what the map calls a place (local metres) */
  nameAt(x: number, y: number): string;
  areas: readonly TriggerRec[];
  ground(x: number, y: number): number;
  quality: string;
  stats(): string;
  /** the vehicles' names, asked for with the command line */
  vehicles: string;
}
export interface Wired { console(): Promise<Console | null> }

export function wireKit(o: Around): Wired {
  const { game, camera } = o, { kit } = game;
  const at = { x: 0, y: 0, turn: 0 }, w = new Float32Array(3);
  /** the player, or the view with nobody in the game */
  const here = () => { const k = game.where(w); at.x = k ? w[0] : camera.position.x; at.y = k ? -w[1] : -camera.position.z; at.turn = k ? Math.PI - w[2] : -camera.rotation.y; return at; };
  const place = (): string => { const h = here(); return o.nameAt(h.x, h.y) || `${h.x.toFixed(0)}, ${h.y.toFixed(0)}`; };

  game.live = { ...game.live, hour: () => clock(), place };
  kit.placeName = place;
  faultPlace(() => { const h = here(); return `${o.nameAt(h.x, h.y)} (${h.x.toFixed(1)}, ${h.y.toFixed(1)}), ${game.running ? 'playing' : 'not playing'}, quality ${o.quality}, ${navigator.userAgent.replace(/^.*?\) /, '')}`; });
  savesToo('world', () => ({ time: dayTime(), rain: getParam('world.rain') }), (v: { time?: number; rain?: number }) => { if (v.time !== undefined) setDayTime(v.time); if (v.rain !== undefined) setParam('world.rain', v.rain, 'game'); });
  kit.setAreas(o.areas, o.ground);

  let ran = false;
  game.onView(() => {
    if (game.running === ran) return;
    ran = game.running;
    did(ran ? 'the game started' : 'the game stopped');
    if (ran) { if (o.hearing) kit.setHearing(o.hearing, (k) => o.ambience?.setShut(k)); if (screenOf('start')) kit.show('start'); } else o.ambience?.setShut(0);
  });

  // ---- the command line, fetched the first time it is asked for: not in a game that ships
  let line: Promise<Console | null> | null = null;
  const console_ = (): Promise<Console | null> => {
    if (!__EDITOR__) return Promise.resolve(null);
    return line ??= Promise.all([import('../../ui/console'), import('./builtin'), fetch(o.vehicles).then((r) => r.json() as Promise<{ models: { name: string }[] }>).catch(() => ({ models: [] }))]).then(([m, b, v]) => {
      const names = o.places.map((p) => p.name).sort((a, c) => a.localeCompare(c)), models = v.models.map((x) => x.name);
      b.builtIn({ kit, pg: game.pg, models: () => models, clock: () => clock(), stats: o.stats,
        names: (s) => { const q = s.toLowerCase(); const hit = names.filter((n) => !q || n.toLowerCase().includes(q)); return [...hit.filter((n) => n.toLowerCase().startsWith(q)), ...hit.filter((n) => !n.toLowerCase().startsWith(q))].slice(0, 40); },
        find: (s) => { const q = s.toLowerCase().replaceAll('"', '').trim(); return !q ? null : o.places.find((p) => p.name.toLowerCase() === q) ?? o.places.find((p) => p.name.toLowerCase().startsWith(q)) ?? o.places.find((p) => p.name.toLowerCase().includes(q)) ?? null; },
        here: () => { const h = here(); return { x: h.x, y: null, z: -h.y, heading: h.turn }; } });
      const c = new m.Console(game.over, (open) => {
        // (what is typed is not driven with)
        game.input.enabled = !open && game.running && game.view === 'game' && !kit.holding && !kit.keyed;
        if (open) { if (document.pointerLockElement) document.exitPointerLock(); } else if (game.input.enabled) game.input.lock();
      });
      up = c;
      return c;
    });
  };
  let up: Console | null = null;

  // ---- Esc and `. The browser keeps the Esc that frees the mouse to itself: the mouse let go is that press
  let freed = 0;
  const playing = (): boolean => game.running && game.view === 'game' && !game.lent && !game.pilot?.() && !o.editing();
  document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement) return;
    freed = performance.now();
    if (playing() && !kit.loose && !kit.under && !up?.open) kit.escape();
  });
  addEventListener('keydown', (e) => {
    if (up?.open || o.editing() || waiting()) return;
    if (kit.holding || kit.keyed) { if (e.code !== 'Escape' || performance.now() - freed > 250) kit.key(e); e.stopPropagation(); return; }
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    if (e.code === 'Backquote' && __EDITOR__ && !e.metaKey && !e.ctrlKey) { e.preventDefault(); e.stopPropagation(); void console_().then((c) => c?.toggle()); return; }
    if (e.code === 'Escape' && playing() && performance.now() - freed > 250 && kit.escape()) { e.preventDefault(); e.stopPropagation(); }
  }, true);
  return { console: console_ };
}
