// On-screen panels tried on a page of their own (playground/panels.html, dev only): the engine's own menus (src/game/kit/menus.ts) over a made-up view, with the
// panels, pieces and look in ./panels/*.json and nothing of a game behind them but the `sample` each file carries. The same files open in the editor's Panels
// window from here (playground/editor.html?panels=samples), and are saved back to that folder.
//   ?p=<panel>   &bare=1 the panels alone   &phone=1   &old=1 the game's own panels in place of these
// window.__panels: { kit, tried, open(id), feed(n) a list of n rows, drive(on) }
import { useSyncExternalStore, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import '@sculptor/styles.css';
import '../editor/editor.css';
import './playground.css';
import './panels.css';
import { menuPad } from '../core/pad';
import { frames, unframed } from '../ui/panel/beat';
import { Tried } from '../ui/panel/sample';
import { Menus } from '../game/kit/menus';
import { screenOf, screens, setScreens, type PieceFile, type ScreenFile, type Theme } from '../game/kit/screens';
import { num, type Row } from '../game/kit/panel/formula';
import { button, buttons, custom, section, select, slider, text, toggle, type Items } from '../editor/ui/panel/items';
import { SidePane } from './SidePane';

const params = new URLSearchParams(location.search), stage = document.getElementById('pg-stage')!;
setScreens(Object.values(import.meta.glob<ScreenFile>('./panels/*.screen.json', { eager: true, import: 'default' })), Object.values(import.meta.glob<Theme>('./panels/theme.json', { eager: true, import: 'default' }))[0],
  Object.values(import.meta.glob<PieceFile>('./panels/*.piece.json', { eager: true, import: 'default' })));
if (params.has('old')) await import('../game/screens');
if (params.has('bare')) document.body.classList.add('bare');
if (params.has('phone')) stage.classList.add('phone');

const subs = new Set<() => void>(); let turn = 0;
const tell = (): void => { turn++; for (const f of subs) f(); };
let tried: Tried, now = '', held = false;
const kit = new Menus({
  running: () => true, hold: (on) => { held = on; }, grab: () => { /* (no mouse to take) */ }, letGo: () => { /* nor to let go */ }, over: stage, pad: menuPad,
  live: () => undefined,
});
/** one shown anew, with its own sample data */
function open(id: string): void {
  kit.clear(); now = id; const s = screenOf(id); if (!s) return;
  tried = new Tried(s.sample, (n) => { const k = n.slice(5); if (tried.lists.has(k)) kit.list(id, k, tried.lists.get(k)!); else kit.set(id, k, tried.values.get(k) as string | number | boolean); tell(); });
  for (const [k, v] of tried.values) kit.set(id, k, v as string | number | boolean); for (const [k, v] of tried.lists) kit.list(id, k, v);
  for (const f of offs.splice(0)) f();
  const e = tried.env();
  // (every message a file speaks of is answered out of its sample)
  for (const m of new Set([...JSON.stringify(s).matchAll(/"do":"(?:tell|ask)","name":"([^"]+)"/g), ...JSON.stringify(s).matchAll(/"piece":"([^"]+)"/g)].flatMap((x) => (x[0].startsWith('"piece"') ? [...JSON.stringify(pieceParts(x[1])).matchAll(/"do":"(?:tell|ask)","name":"([^"]+)"/g)].map((y) => y[1]) : [x[1]])))) offs.push(kit.on(id, m, (v, row) => e.ask!(m, v, row)));
  kit.show(id); tell();
}
const offs: (() => void)[] = [];
const pieceParts = (id: string): unknown => pieceFiles.find((p) => p.piece === id)?.parts ?? [];
const pieceFiles = Object.values(import.meta.glob<PieceFile>('./panels/*.piece.json', { eager: true, import: 'default' }));
kit.onShown(tell); kit.onPress((_s, b, row) => { tried.log.push(row ? `${b} (${row})` : b); tell(); });
addEventListener('keydown', (e) => { if (kit.keyed) kit.key(e); });

/** the race driven: a speed that comes and goes, and the clock */
let t = 0; const step = (dt: number): boolean => { t += dt; tried.set('speed', 128 + 110 * Math.sin(t * 0.7)); tried.set('time', num(tried.values.get('time')) + dt); tried.set('fuel', Math.max(0, num(tried.values.get('fuel')) - dt * 0.01)); return true; };
let driving = false; const drive = (on: boolean): void => { if (on === driving) return; driving = on; if (on) frames(step); else unframed(step); tell(); };
/** a list of n rows in place of the first one a panel has */
function feed(n: number): void { const [k, rows] = [...tried.lists][0] ?? []; if (!k || !rows?.length) return; const out: Row[] = []; for (let i = 0; i < n; i++) { const r = rows[i % rows.length]; out.push({ ...r, id: `${r.id}-${i}`, name: `${String(r.name)} ${i + 1}` }); } tried.list(k, out); }

function Pane(): ReactNode {
  useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => turn);
  const items: Items = [
    section('Panel', [
      select('Which', now, screens().map((s) => ({ value: s.screen, label: s.title ?? s.screen })), open),
      toggle('As narrow as a phone', stage.classList.contains('phone'), (v) => { stage.classList.toggle('phone', v); tell(); }),
      button('Edit it in the Panels window', () => window.open('editor.html?panels=samples', 'clay-panels')), buttons(button('Open it again', () => open(now)), button('Close it', () => kit.clear())),
      now === 'race' && toggle('Driving', driving, drive),
    ]),
    tried.values.size > 0 && section('What the game would give it', [...tried.values].map(([k, v]) => (typeof v === 'boolean' ? toggle(k, v, (x) => tried.set(k, x)) : typeof v === 'number' ? slider(k, v, k === 'fuel' ? [0, 1, 0.01] : [0, Math.max(500, v * 2), v % 1 ? 0.001 : 1], (x) => tried.set(k, x), { history: false }) : text(k, String(v), (x) => tried.set(k, x), { history: false })))),
    tried.lists.size > 0 && section('Rows', [buttons(...[20, 200, 2000].map((n) => button(String(n), () => feed(n)))), button('As they were', () => open(now))]),
    section('What it said', [custom('log', () => <ul className="pg-log">{tried.log.length ? [...tried.log].reverse().map((l, i) => <li key={i}>{l}</li>) : <li>Nothing yet</li>}</ul>)]),
  ];
  return <SidePane title="Panels" icon="sc.box" items={items} />;
}
open(params.get('p') ?? screens()[0].screen);
createRoot(document.getElementById('pg-panel')!).render(<Pane />);
(window as unknown as { __panels: unknown }).__panels = { kit, get tried() { return tried; }, get held() { return held; }, open, feed, drive, setScreens, screens };
