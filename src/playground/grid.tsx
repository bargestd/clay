// The high-voltage grid on a page of its own (playground/grid.html, dev only; docs/research/power-grid): lattice towers in the
// shapes that stand in Accra, their strings and wires, drawn by the game's own renderer (src/render/grid, wasm/accra-grid) under
// the game's own sky and light, placed, picked, dragged and set here, by hand or by an agent, through one set of functions
// (src/render/grid/doc.ts GridBook). Nothing of the city. Kobina, 27 Dec 2026; wired into the game and the editor after he has seen it.
//   ?q=<preset>&qset=...  as in the game   &ui=0  the view alone   &view=<name>  one of VIEWS   &fresh=1  not what this browser kept
//   &hold=1  draws only when asked (__grid.draw(n))
// A click picks a tower, Ctrl or ⌘ adds or takes out, Ctrl or ⌘ and a drag boxes them in; Shift is a run in the list only.
// window.__grid: { ready, book, grid, draw(n), look(from, to, fov), view(name), pick(list), sun(az, el), night(on), shot(name), cost(o), info }
import { useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowLeft, UtilityPole } from 'lucide-react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import '../editor/ui/carsLibrary.css';
import './playground.css';
import '@sculptor/styles.css';
import '../editor/editor.css';
import './lights.css';
import { getQuality } from '../core/quality';
import { Panel } from '../editor/ui/panel/Panel';
import { button, buttons, custom, group, note, row, select, slider, tab, tabs, text, toggle, type Items } from '../editor/ui/panel/items';
import { setAntiTile } from '../render/antiTile';
import { setFade } from '../render/fade';
import { LocalLights } from '../render/lights';
import type { SharedUniforms } from '../render/materials';
import { Sky } from '../render/sky';
import { mainCull } from '../render/mainCull';
import { viewCull } from '../render/viewCull';
import { compileAheadFor } from '../render/warm';
import { PowerGrid } from '../render/grid';
import { GEAR, GridBook, TOWERS, partName, type GridLine, type PartOwn, type Transformer, type Yard, type NodeOwn, type Pt, type SavedGrid, type TowerKind, type Volts, type Wrote } from '../render/grid/doc';
import type { Lighting } from '../render/lighting';
import { onMap } from '../render/grid/tabora';
import { PLOTS, START, YARDS, fences, ground, height, yards as yardGround } from './gridSet';

const params = new URLSearchParams(location.search);
if (!params.has('q')) params.set('q', 'high');
const q = getQuality(params), ui = params.get('ui') !== '0', KEPT = 'grid-playground-3';
const canvas = document.getElementById('pg-view') as HTMLCanvasElement, svg = document.getElementById('li-lines') as unknown as SVGSVGElement, noteEl = document.getElementById('pg-note')!;
let sayUntil = 0;
const say = (t: string, s = 4): void => { noteEl.textContent = t; sayUntil = performance.now() + s * 1000; };

// ------------------------------------------------------------------ the view, as the game sets it up
type V3 = [number, number, number];
const renderer = new THREE.WebGLRenderer({ canvas, antialias: q.antialias && !q.light, preserveDrawingBuffer: true, powerPreference: 'high-performance', stencil: true });
renderer.capabilities.maxTextures = renderer.getContext().getParameter(renderer.getContext().MAX_COMBINED_TEXTURE_IMAGE_UNITS) as number;
renderer.setPixelRatio(Number(params.get('dpr')) || Math.min(devicePixelRatio, q.pixelRatioCap));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
setFade(q.fade, q.splatFar); setAntiTile(q.antiTile);
const lights = LocalLights.install(renderer, q, true);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.3, 90000), orbit = new OrbitControls(camera, canvas);
orbit.maxPolarAngle = Math.PI * 0.97; orbit.zoomToCursor = true;
const blank = new THREE.DataArrayTexture(new Uint8Array(8), 1, 1, 2);
blank.needsUpdate = true;
const shared: SharedUniforms = { uNight: { value: 0 }, uNightTex: { value: blank }, uGroundRect: { value: new THREE.Vector4(-4000, 4000, 1 / 8000, 1 / 8000) }, uNightWin: { value: new THREE.Vector4(1, 1, 0, 0) }, uNightSize: { value: 1 },
  uHaze: { value: 40000 }, uFadeR: { value: 6000 }, uWet: { value: 0 }, uGrass: { value: new THREE.Vector4(0, 0.4, 0, 1) } };
const sky = new Sky(renderer, scene, shared);
sky.fog.near = 9000; sky.fog.far = 40000;
lights?.attach(scene);
const grid = new PowerGrid(scene, shared, q);
let lighting: Lighting | null = null;
const state = { sunAz: 215, sunEl: 42, night: false, reach: [q.grid, q.gridMid, q.gridFar, q.gridWires] as [number, number, number, number], shown: true };
const T = (p: V3): THREE.Vector3 => new THREE.Vector3(p[0], p[2], -p[1]);
function sun(): void {
  if (lighting) lighting.setSunAngles(state.sunAz, state.sunEl);
  else { const a = THREE.MathUtils.degToRad(state.sunAz), e = THREE.MathUtils.degToRad(state.sunEl); sky.setSunDirection(new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e))); }
}
function night(on: boolean): void { state.night = on; shared.uNight.value = on ? 1 : 0; sky.set(on); lighting?.setNight(on); sun(); }

// ------------------------------------------------------------------ what is edited
interface Pick { id: string; n: number }
let picked: Pick[] = [], version = 0, lastEdit = '', lastAt = 0, drawing: { id: string | null; yard?: boolean } | null = null, newTower: TowerKind = 'three';
const hear = new Set<() => void>();
function told(): void { version++; for (const f of hear) f(); }
let laid: { id: string; n: number }[] = [], yardOf: string[] = [];
/** a pick in a yard: the yard itself (n -1), or a part by its number */
const isYard = (p: { id: string }): boolean => !!book.getYard(p.id);
function things(): { id: string; n: number; x: number; y: number; gear: number }[] { const t = grid.things(), o = []; for (let i = 0; i < t.length; i += 6) o.push({ id: yardOf[t[i + 5]], n: t[i + 4], x: t[i], y: t[i + 1], gear: t[i + 3] }); return o; }
function changed(): void {
  picked = picked.filter((p) => { if (book.getYard(p.id)) return true; const l = book.get(p.id); return l && p.n < l.pts.length; });
  const y = book.yardRecords(), wait = grid.setYards(y.recs, y.big), lines = (): void => { const r = book.records(grid.gates()); laid = r.of; grid.setLines(r.recs, r.ground); yardGround(book.yards.filter((v) => !v.hidden), grid.rects(), grid.floors()); lights?.set('grid', grid.lights()); };
  yardOf = y.of;
  lines();
  if (wait) void wait.then(() => { lines(); told(); }).catch((e: Error) => say(e.message, 20));
  if (!params.has('fresh')) try { localStorage.setItem(KEPT, JSON.stringify(book.save())); } catch { /* full: the page still works */ }
  told();
}
const book = new GridBook({ ground: height, changed: () => changed() });
const pick = (p: Pick[]): void => { picked = p; told(); };
const has = (p: Pick): boolean => picked.some((x) => x.id === p.id && x.n === p.n);
const lineIds = (): string[] => [...new Set(picked.filter((p) => !isYard(p)).map((p) => p.id))], yardIds = (): string[] => [...new Set(picked.filter(isYard).map((p) => p.id))];
const editYard = (patch: Partial<Yard>): void => step(`${yardIds()}|${Object.keys(patch)}`, () => answer(book.setYards(yardIds().map((id) => ({ id, ...patch })))));
const part = (o: { [K in keyof PartOwn]: PartOwn[K] | null }): void => step(`${JSON.stringify(picked)}|${Object.keys(o)}`, () => { for (const id of yardIds()) { answer(book.setParts(id, picked.filter((p) => p.id === id && p.n >= 0).map((p) => p.n), o)); book.held = true; } });
const answer = (w: Wrote): Wrote => { if (w.refused.length) say(w.refused.join('\n'), 8); else if (w.adjusted.length) say(w.adjusted.join('\n'), 5); return w; };
/** the same fields set again within a second: one undo step (a slider's drag, a handle's) */
function step(k: string, go: () => void): void { const t = performance.now(); book.held = k === lastEdit && t - lastAt < 1000; lastEdit = k; lastAt = t; go(); book.held = false; }
const edit = (patch: Partial<GridLine>): void => step(`${lineIds()}|${Object.keys(patch)}`, () => answer(book.set(lineIds().map((id) => ({ id, ...patch })))));
const own = (o: { [K in keyof NodeOwn]: NodeOwn[K] | null }): void => step(`${JSON.stringify(picked)}|${Object.keys(o)}`, () => {
  for (const id of lineIds()) { answer(book.setTowers(id, picked.filter((p) => p.id === id).map((p) => p.n), o)); book.held = true; } });
function takeOut(): void { const ids = lineIds(); lastEdit = '';
  for (const id of yardIds()) { const ps = picked.filter((p) => p.id === id && p.n >= 0).map((p) => p.n).sort((a, b) => b - a); answer(ps.length ? book.setParts(id, ps, { hidden: true }) : book.removeYards([id])); book.held = true; }
  for (const id of ids) { answer(book.removeTowers(id, picked.filter((p) => p.id === id).map((p) => p.n))); book.held = true; } book.held = false; pick([]); }

// ------------------------------------------------------------------ the overlay: a dot at each foot, the picked lines' course
const v = new THREE.Vector3();
const px = (p: THREE.Vector3): [number, number] | null => { v.copy(p).project(camera); return v.z > 1 || v.z < -1 ? null : [(v.x + 1) * 0.5 * canvas.clientWidth, (1 - v.y) * 0.5 * canvas.clientHeight]; };
let dots: { id: string; n: number; x: number; y: number }[] = [], drawnSvg = '', marquee: [number, number, number, number] | null = null;
function overlay(): void {
  let s = '';
  dots = [];
  for (const l of book.lines) {
    if (l.hidden) continue;
    const on = picked.some((p) => p.id === l.id) || drawing?.id === l.id, at = l.pts.map(([x, y]) => px(T([x, y, height(x, y) + 0.3])));
    if (on) for (let i = 0; i + 1 < at.length; i++) { const a = at[i], b = at[i + 1]; if (a && b && !l.gaps.includes(i)) s += `<path d="M${a[0]} ${a[1]}L${b[0]} ${b[1]}" stroke="#ff8a1f" stroke-width="1.6" stroke-dasharray="5 4" fill="none"/>`; }
    at.forEach((a, n) => { if (!a) return; dots.push({ id: l.id, n, x: a[0], y: a[1] }); const h = has({ id: l.id, n }); s += `<circle cx="${a[0]}" cy="${a[1]}" r="${h ? 7 : on ? 5 : 4}" fill="${h ? '#ff8a1f' : '#fff'}" fill-opacity="${on ? 1 : 0.65}" stroke="#1b1b1b" stroke-width="1.5"/>`; });
  }
  const sq = (id: string, n: number, a: [number, number] | null, r: number): void => { if (!a) return; dots.push({ id, n, x: a[0], y: a[1] }); const h = has({ id, n }); s += `<rect x="${a[0] - r}" y="${a[1] - r}" width="${r * 2}" height="${r * 2}" fill="${h ? '#ff8a1f' : '#fff'}" fill-opacity="0.85" stroke="#1b1b1b" stroke-width="1.5"/>`; };
  for (const y of book.yards) if (!y.hidden) sq(y.id, -1, px(T([...y.at, height(...y.at) + 0.3])), 6);
  if (yardIds().length) for (const t of things()) if (picked.some((p) => p.id === t.id)) sq(t.id, t.n, px(T([t.x, t.y, height(t.x, t.y) + 0.3])), 4);
  if (marquee) { const [a, b, c, d] = marquee; s += `<rect x="${Math.min(a, c)}" y="${Math.min(b, d)}" width="${Math.abs(c - a)}" height="${Math.abs(d - b)}" fill="#ff8a1f22" stroke="#ff8a1f"/>`; }
  if (s !== drawnSvg) svg.innerHTML = drawnSvg = s;
}

// ------------------------------------------------------------------ the mouse and the keys
const RAY = new THREE.Raycaster();
/** where the mouse meets the ground: the height function, walked along the ray */
function onGround(e: PointerEvent): Pt | null {
  RAY.setFromCamera(new THREE.Vector2((e.offsetX / canvas.clientWidth) * 2 - 1, 1 - (e.offsetY / canvas.clientHeight) * 2), camera);
  const { origin: o, direction: d } = RAY.ray, over = (t: number): number => o.y + d.y * t - height(o.x + d.x * t, -(o.z + d.z * t));
  for (let t = 0, dt = 2; t < 9000; t += dt, dt = Math.max(2, t * 0.02)) if (over(t + dt) < 0) { let a = t, b = t + dt; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (over(m) < 0) b = m; else a = m; } return [+(o.x + d.x * b).toFixed(2), +-(o.z + d.z * b).toFixed(2)]; }
  return null;
}
const near = (e: PointerEvent): Pick | null => { let best: Pick | null = null, r = 13; for (const d of dots) { const k = Math.hypot(d.x - e.offsetX, d.y - e.offsetY); if (k < r) { r = k; best = { id: d.id, n: d.n }; } } return best; };
let down: { x: number; y: number; dot: Pick | null; box: boolean; moved: boolean; from: Pt | null; was: Map<string, Pt[]>; book: SavedGrid } | null = null;
canvas.addEventListener('pointerdown', (e) => {
  if (e.button) return;
  lastEdit = '';
  const add = e.ctrlKey || e.metaKey, dot = near(e);
  down = { x: e.offsetX, y: e.offsetY, dot, box: add && !dot, moved: false, from: onGround(e), was: new Map(book.lines.map((l) => [l.id, structuredClone(l.pts)])), book: book.save() };
  orbit.enabled = !dot && !add;
  if (!orbit.enabled) canvas.setPointerCapture(e.pointerId);
}, { capture: true });
canvas.addEventListener('pointermove', (e) => {
  if (!down) { canvas.style.cursor = near(e) ? 'pointer' : drawing ? 'crosshair' : ''; return; }
  if (!down.moved && Math.hypot(e.offsetX - down.x, e.offsetY - down.y) < 4) return;
  down.moved = true;
  if (down.box) { marquee = [down.x, down.y, e.offsetX, e.offsetY]; return; }
  if (!down.dot || e.ctrlKey || e.metaKey) return;
  // (a tower dragged goes along the ground, and the picked ones with it)
  if (!has(down.dot)) pick([down.dot]);
  const g = onGround(e), was = down.was;
  if (!g || !down.from) return;
  if (picked.some(isYard)) {
    const d: Pt = [g[0] - down.from[0], g[1] - down.from[1]], before = down.book.yards ?? [];
    step('drag', () => { for (const id of yardIds()) {
      const y = before.find((v) => v.id === id)!, a = ((y.turn_deg ?? 0) * Math.PI) / 180, r = d[0] * Math.cos(a) + d[1] * Math.sin(a), f = d[1] * Math.cos(a) - d[0] * Math.sin(a), ps = picked.filter((p) => p.id === id && p.n >= 0);
      if (!ps.length) answer(book.setYards([{ id, at: [y.at[0] + d[0], y.at[1] + d[1]] }]));
      for (const p of ps) { const o = p.n % 32 === 21 ? y.added?.[(p.n >> 5) - Object.keys(y.own ?? {}).length] : y.own?.[p.n]; answer(book.setParts(id, [p.n], { right: +((o?.right ?? 0) + r).toFixed(2), forward: +((o?.forward ?? 0) + f).toFixed(2) })); book.held = true; }
      book.held = true;
    } });
    return;
  }
  const o = was.get(down.dot.id)![down.dot.n], by: Pt = picked.length > 1 ? [g[0] - down.from[0], g[1] - down.from[1]] : [g[0] - o[0], g[1] - o[1]];
  step('drag', () => answer(book.set(lineIds().map((id) => ({ id, pts: was.get(id)!.map((p, n) => (has({ id, n }) ? [p[0] + by[0], p[1] + by[1]] as Pt : p)) })))));
});
canvas.addEventListener('pointerup', (e) => {
  const d = down, add = e.ctrlKey || e.metaKey;
  down = null; orbit.enabled = true;
  if (!d) return;
  if (d.box && marquee) {
    const [a, b, c, f] = marquee, inside = dots.filter((s) => s.x > Math.min(a, c) && s.x < Math.max(a, c) && s.y > Math.min(b, f) && s.y < Math.max(b, f) && !has(s)).map(({ id, n }) => ({ id, n }));
    marquee = null;
    pick([...picked, ...inside]);
    return;
  }
  if (d.moved) return;
  if (drawing && !add) {
    const g = onGround(e);
    if (!g) return;
    if (drawing.yard) { drawing = null; const w = answer(book.placeYards([{ ...newYard, at: g }])); if (w.ok) pick([{ id: w.ids[0], n: -1 }]); return; }
    const l = drawing.id ? book.get(drawing.id) : null;
    if (l) answer(book.addTower(l.id, l.pts.length, g)); else { const w = answer(book.place([{ tower: newTower, kv: newTower === 'delta' ? 330 : newTower === 'low' || newTower === 'terminal' ? 33 : 161, twin: newTower === 'delta', pts: [g] }])); if (w.ok) drawing.id = w.ids[0]; }
    pick([{ id: drawing.id!, n: book.get(drawing.id!)!.pts.length - 1 }]);
    return;
  }
  if (d.dot) { const p = d.dot; pick(add ? (has(p) ? picked.filter((x) => x.id !== p.id || x.n !== p.n) : [...picked, p]) : [p]); return; }
  if (!add) pick([]);
});
addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement | null)?.closest?.('input, textarea, select')) return;
  const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
  if (mod && k === 'z') { e.preventDefault(); lastEdit = ''; if (!(e.shiftKey ? book.redo() : book.undo())) say(e.shiftKey ? 'Nothing to do again.' : 'Nothing to undo.', 2); }
  else if (mod && k === 'd') { e.preventDefault(); const w = yardIds().length ? answer(book.duplicateYards(yardIds())) : answer(book.duplicate(lineIds())); if (w.ok) pick(w.ids.map((id) => ({ id, n: isYard({ id }) ? -1 : 0 }))); }
  else if (mod && k === 'a') { e.preventDefault(); pick(book.lines.flatMap((l) => l.pts.map((_, n) => ({ id: l.id, n })))); }
  else if (k === 'delete' || k === 'backspace') takeOut();
  else if (k === 'escape' || k === 'enter') { if (drawing) { drawing = null; told(); } else pick([]); }
  else if (k === 'f' && picked.length) frameOn(picked[0]);
});

// ------------------------------------------------------------------ views: from and to in map axes, heights over the ground there
const tab2 = (a: V3, b: V3, fov: number): [V3, V3, number] => [[...onMap(PLOTS[0], a[0], a[1]), a[2]], [...onMap(PLOTS[0], b[0], b[1]), b[2]], fov];
const VIEWS: Record<string, [V3, V3, number?]> = {
  'All of it': [[430, -760, 210], [-60, 60, 10], 50], 'Three arms': [[-296, -92, 1.7], [-330, -10, 21], 50], Corner: [[52, -86, 1.7], [0, 0, 20], 52], Slim: [[-232, -262, 1.7], [-280, -190, 18], 50], Wide: [[-306, 158, 1.7], [-380, 240, 19], 50],
  Tall: [[-196, 352, 1.7], [-260, 440, 23], 52], 'Into the ground': [[44, 372, 1.7], [0, 440, 22], 50], 'Flower Street': [[48, -286, 1.7], [24, -312, 10], 52], 'Low line': [[166, -238, 1.7], [150, -215, 11], 50],
  'At the foot': [[-325, -20.5, 1.65], [-330, -10, 3.2], 60], 'Looking up': [[-331.2, -11.5, 1.6], [-329.6, -9.4, 34], 70], 'String, close': [[-338, -16, 23], [-334, -10, 23.6], 40], 'Top, close': [[-318, -24, 37], [-330, -10, 33], 45],
  'Mid span': [[-165, -40, 1.7], [-330, -10, 16], 50], 'Along the line': [[-1360, -52, 1.7], [-330, -10, 14], 30], Far: [[-300, -2600, 60], [0, 0, 25], 18], 'From the air': [[-900, -900, 420], [-200, 60, 0], 45], Above: [[-330, -12, 160], [-330, -10, 0], 45],
  // (Tabora's by the measured frame: src/render/grid/tabora.ts; the first ones stand where Street View's car stood)
  'Tabora, from Flower St': tab2([60, 1, 2.4], [38, -2, 4.5], 78), 'Tabora, gate': tab2([54, -5, 2.2], [40, -8, 2.6], 60), 'Tabora, tower': tab2([59, -4, 2.2], [46.8, 0.5, 9], 62), 'Tabora, from Nii Amarkai St': tab2([-46, -9, 2.4], [-30, 0, 2], 70), 'Tabora, busbars from outside': tab2([2, -20, 2.6], [-1, 4, 5], 60),
  'Tabora, inside': tab2([20, -8, 1.7], [22, 12, 2], 70), 'Tabora, aisle': tab2([-1.5, -11, 1.7], [-2.5, 6, 3.4], 65), 'Tabora building': tab2([-15, -8, 1.7], [-26, 9, 2.5], 65), 'Tabora, over it': tab2([52, -30, 26], [0, 4, 0], 50), 'Tabora, above': tab2([-1, 3.8, 88], [-1, 4, 0], 45),
  Bulk: [[372, -505, 26], [428, -436, 4], 50], 'Bulk, gantry': [[452, -505, 1.7], [430, -462, 9], 60], 'Bulk, aisle': [[437.5, -462, 1.7], [434, -440, 4.5], 65], 'Bulk transformer': [[421, -419, 1.7], [431, -406, 4], 65], 'Bulk transformer, cables': [[421, -388, 1.7], [431, -404, 4], 65], 'Bulk building': [[405, -432, 1.7], [388, -440, 3], 60], 'Bulk, busbars': [[436, -445, 1.7], [410, -436, 6.5], 65], 'Bulk, above': [[428, -440.3, 125], [428, -440, 0], 45], 'Bulk, far': [[60, -900, 40], [430, -440, 5], 20],
};
function look(c: V3, t: V3, fov = 50): void { camera.position.copy(T([c[0], c[1], height(c[0], c[1]) + c[2]])); orbit.target.copy(T([t[0], t[1], height(t[0], t[1]) + t[2]])); camera.fov = fov; camera.updateProjectionMatrix(); orbit.update(); }
function frameOn(p: Pick): void { const at = book.getYard(p.id)?.at; if (at) { look([at[0] - 45, at[1] - 60, 24], [...at, 3]); return; } const l = book.get(p.id); if (!l) return; const [x, y] = l.pts[p.n], h = TOWERS[l.own[p.n]?.tower ?? l.tower].height_m, d = camera.position.clone().sub(orbit.target).setY(0).normalize(); look([x + d.x * h * 1.7, y - d.z * h * 1.7, h * 0.35], [x, y, h * 0.52]); }

// ------------------------------------------------------------------ the panel
const KIND = Object.entries(TOWERS).map(([value, t]) => ({ value, label: t.label }));
function measured(p: Pick): { steps: number; high: number; span: number | null; clear: number | null; stout: boolean } | null {
  const t = grid.towers(), c = grid.clearances();
  let at = 0, sp = 0;
  for (const l of laid) { if (l.id === p.id) { const o = (at + p.n) * 12; return o < t.length ? { steps: t[o + 6], high: t[o + 9], stout: t[o + 5] > 0, span: null, clear: p.n < l.n - 1 && Number.isFinite(c[sp + p.n]) ? c[sp + p.n] : null } : null; } at += l.n; sp += Math.max(0, l.n - 1); }
  return null;
}
const GEAR_KIND = GEAR.map((label, value) => ({ value: String(value), label })).filter((g) => g.value !== '17');
let newYard: Partial<Yard> = { kv: 161 }, newGear = 16;
function yardItems(y: Yard): Items {
  const ps = picked.filter((p) => p.id === y.id && p.n >= 0), n = ps[0]?.n, o = n === undefined ? null : n % 32 === 21 ? y.added[(n >> 5) - Object.keys(y.own).length] : y.own[n] ?? {}, gone = Object.entries(y.own).filter(([, v]) => v.hidden), t = things().find((v) => v.id === y.id && v.n === n);
  return [
    o && group(ps.length > 1 ? `${ps.length} parts` : partName(n), [
      ps.length === 1 && t && row('Is', GEAR[t.gear]),
      slider('To the right', o.right ?? 0, [-60, 60, 0.1], (x) => part({ right: x }), { suffix: 'm' }), slider('Forward', o.forward ?? 0, [-60, 60, 0.1], (x) => part({ forward: x }), { suffix: 'm' }), slider('Turned', o.turn_deg ?? 0, [-180, 180, 1], (x) => part({ turn_deg: x }), { suffix: '°' }),
      buttons(button('Take it out', takeOut), n % 32 !== 21 && button('As laid out', () => part({ right: null, forward: null, turn_deg: null })), button('The whole yard', () => pick([{ id: y.id, n: -1 }]))),
    ], { tone: 'selection', key: 'part' }),
    group('Substation', [
      text('Name', y.name, (x) => editYard({ name: x })),
      select('High voltage', String(y.kv), [{ value: '161', label: '161 kV, open' }, { value: '33', label: '33 kV, neighbourhood' }], (x) => editYard({ kv: Number(x) as 161 | 33, transformer: x === '33' ? 'small' : 'fins' })),
      slider('Lines in', y.lines, [0, 12, 1], (x) => editYard({ lines: x })), y.kv === 33 && select('Laid out', y.layout, [{ value: 'rows', label: 'Lines down to transformers' }, { value: 'sides', label: 'Bays both sides, transformers apart' }], (x) => editYard({ layout: x as Yard['layout'] })),
      y.layout === 'sides' && y.kv === 33 ? group('The transformers\' pen', [slider('To the right', y.pen_at[0], [-60, 60, 0.1], (x) => editYard({ pen_at: [x, y.pen_at[1]] }), { suffix: 'm' }), slider('Forward', y.pen_at[1], [-60, 60, 0.1], (x) => editYard({ pen_at: [y.pen_at[0], x] }), { suffix: 'm' }), slider('Turned', y.pen_turn_deg, [-180, 180, 0.5], (x) => editYard({ pen_turn_deg: x }), { suffix: '°' })]) : toggle('Lines come by cable', y.cables, (x) => editYard({ cables: x })),
      slider('Transformers', y.transformers, [0, 8, 1], (x) => editYard({ transformers: x })),
      select('Transformer', y.transformer, [{ value: 'fins', label: 'Big, with fins' }, { value: 'fans', label: 'Big, with fans' }, { value: 'small', label: 'Small, 33/11 kV' }], (x) => editYard({ transformer: x as Transformer })),
      select('Transformers\' paint', y.paint, [['', 'Grey, as they come'], ['#3f5a46', 'Green'], ['#8f8a72', 'Buff'], ['#4d6a86', 'Blue-grey']].map(([value, label]) => ({ value, label })), (x) => editYard({ paint: x })),
      toggle('Fire walls between', y.fire_walls, (x) => editYard({ fire_walls: x })),
      select('Control building', y.building, [{ value: 'none', label: 'None' }, { value: 'left', label: 'On the left' }, { value: 'right', label: 'On the right' }], (x) => editYard({ building: x as Yard['building'] })),
      y.building !== 'none' && slider('Its length', y.building_m[0], [5, 40, 0.5], (x) => editYard({ building_m: [x, y.building_m[1]] }), { suffix: 'm' }), y.building !== 'none' && slider('Its depth', y.building_m[1], [4, 30, 0.5], (x) => editYard({ building_m: [y.building_m[0], x] }), { suffix: 'm' }),
      toggle('Floodlights', y.floodlights, (x) => editYard({ floodlights: x })),
      y.bounds ? row('About it', `${y.bounds.walls.length} walls and fences, ${y.bounds.gates.length} gates of its own`) : select('About it', y.wall, [{ value: 'none', label: 'Nothing' }, { value: 'block', label: 'A block wall' }, { value: 'mesh', label: 'A mesh fence' }], (x) => editYard({ wall: x as Yard['wall'] })), select('Ground', y.ground, [{ value: 'gravel', label: 'Gravel' }, { value: 'earth', label: 'As it is' }, { value: 'concrete', label: 'Concrete' }], (x) => editYard({ ground: x as Yard['ground'] })),
      slider('Turned', y.turn_deg, [-180, 180, 1], (x) => editYard({ turn_deg: x }), { suffix: '°' }), slider('Age', y.age, [0, 1, 0.01], (x) => editYard({ age: x }), { hint: '0 new, 1 old and rusty' }),
      select('Add', String(newGear), GEAR_KIND, (x) => { newGear = Number(x); told(); }),
      buttons(button('Add it to the yard', () => { const w = answer(book.addThing(y.id, { gear: newGear, right: -5, forward: 14 })); if (w.ok) pick([{ id: y.id, n: (Object.keys(y.own).length + y.added.length - 1) * 32 + 21 }]); }), gone.length > 0 && button(`Put back what was taken out (${gone.length})`, () => answer(book.setParts(y.id, gone.map(([k]) => Number(k)), { hidden: null })))),
      buttons(button('Duplicate', () => { const w = answer(book.duplicateYards([y.id])); if (w.ok) pick([{ id: w.ids[0], n: -1 }]); }), button(y.hidden ? 'Show' : 'Hide', () => editYard({ hidden: !y.hidden })), button('Delete', () => { answer(book.removeYards([y.id])); pick([]); })),
    ], { tone: 'selection', key: 'yard' }),
  ];
}
function selected(): Items {
  const y0 = picked[0] && book.getYard(picked[0].id);
  if (y0) return yardItems(y0);
  const p = picked[0], l = p ? book.get(p.id) : null;
  if (!l) return [note('Nothing picked. Click a dot at a tower\'s foot, or draw a line.', { inline: true })];
  const o = l.own[p.n] ?? {}, m = measured(p), next = l.pts[p.n + 1], span = next ? Math.hypot(next[0] - l.pts[p.n][0], next[1] - l.pts[p.n][1]) : null, ids = lineIds();
  return [
    group(picked.length > 1 ? `${picked.length} towers` : `Tower ${p.n + 1} of ${l.pts.length}`, [
      select('Its kind', o.tower ?? '', [{ value: '', label: `As the line: ${TOWERS[l.tower].label}` }, ...KIND], (x) => own({ tower: x ? (x as TowerKind) : null })),
      select('Its foot', String(o.steps ?? ''), [{ value: '', label: 'As the wires need' }, ...[-2, -1, 0, 1, 2, 3, 4, 5, 6].map((n) => ({ value: String(n), label: n ? `${n > 0 ? '+' : '−'}${Math.abs(n) * 3} m` : 'Standard' }))], (x) => own({ steps: x === '' ? null : Number(x) })),
      select('Build', o.stout === undefined ? '' : o.stout ? 'stout' : 'slim', [{ value: '', label: 'As the line needs' }, { value: 'slim', label: 'Light: wires hang from it' }, { value: 'stout', label: 'Stout: wires pull on it' }], (x) => own({ stout: x === '' ? null : x === 'stout' })),
      m && row('Stands', `${m.high.toFixed(1)} m high${m.stout ? ', stout' : ''}`),
      span !== null && row('To the next', `${Math.round(span)} m${m?.clear != null ? `, wires ${m.clear.toFixed(1)} m over the ground` : ''}`),
      next && toggle('Wires to the next tower', !l.gaps.includes(p.n), (x) => edit({ gaps: x ? l.gaps.filter((g) => g !== p.n) : [...l.gaps, p.n] })),
      buttons(button('Look at it', () => frameOn(p)), next && button('A tower between', () => { answer(book.addTower(l.id, p.n + 1, [(l.pts[p.n][0] + next[0]) / 2, (l.pts[p.n][1] + next[1]) / 2])); pick([{ id: l.id, n: p.n + 1 }]); }), button('Delete', takeOut)),
    ], { tone: 'selection', key: 'tower' }),
    group(ids.length > 1 ? `${ids.length} lines` : 'Its line', [
      ids.length === 1 && text('Name', l.name, (x) => edit({ name: x })),
      select('Towers', l.tower, KIND, (x) => edit({ tower: x as TowerKind })),
      select('Voltage', String(l.kv), [33, 161, 330].map((n) => ({ value: String(n), label: `${n} kV` })), (x) => edit({ kv: Number(x) as Volts })),
      toggle('Two wires a phase', l.twin, (x) => edit({ twin: x })),
      slider('Wires over the ground, least', l.clearance_m, [4, 25, 0.5], (x) => edit({ clearance_m: x }), { suffix: 'm' }),
      slider('Slack', l.slack, [0.4, 2.5, 0.05], (x) => edit({ slack: x })),
      slider('Age', l.age, [0, 1, 0.01], (x) => edit({ age: x }), { hint: '0 new, 1 old and rusty' }),
      toggle('Red lamps on top', l.lamps, (x) => edit({ lamps: x })),
      buttons(button('Go on drawing', () => { drawing = { id: l.id }; told(); }), button('Duplicate', () => { const w = answer(book.duplicate(ids)); if (w.ok) pick(w.ids.map((id) => ({ id, n: 0 }))); }), button(l.hidden ? 'Show' : 'Hide', () => edit({ hidden: !l.hidden })), button('Delete line', () => { answer(book.remove(ids)); })),
    ], { tone: 'selection', key: 'line' }),
  ];
}
function Table(): ReactNode {
  const all = book.lines.flatMap((l) => l.pts.map((_, n) => ({ id: l.id, n, l }))), last = useRef(-1);
  const click = (i: number, e: React.MouseEvent): void => {
    const p = { id: all[i].id, n: all[i].n };
    if (e.shiftKey && last.current >= 0) { const [a, b] = [Math.min(last.current, i), Math.max(last.current, i)]; pick(all.slice(a, b + 1).map(({ id, n }) => ({ id, n }))); return; }
    last.current = i;
    pick(e.ctrlKey || e.metaKey ? (has(p) ? picked.filter((x) => x.id !== p.id || x.n !== p.n) : [...picked, p]) : [p]);
  };
  return <div className="li-table" role="grid">{all.map(({ id, n, l }, i) => <div key={`${id}/${n}`}>
    {n === 0 && <div className="li-row li-headrow"><span>{l.name}</span><span /><span>{l.kv} kV</span><span>{l.pts.length}</span></div>}
    <button type="button" className={`li-row${has({ id, n }) ? ' on' : ''}${l.hidden ? ' off' : ''}`} style={{ width: '100%' }} onClick={(e) => click(i, e)} onDoubleClick={() => frameOn({ id, n })}>
      <span>Tower {n + 1}{l.own[n]?.tower ? `, ${TOWERS[l.own[n].tower!].label.toLowerCase()}` : ''}</span><span /><span /><span>{l.pts[n + 1] && !l.gaps.includes(n) ? `${Math.round(Math.hypot(l.pts[n + 1][0] - l.pts[n][0], l.pts[n + 1][1] - l.pts[n][1]))} m` : ''}</span></button></div>)}</div>;
}
const CALLS = ['describe', 'list', 'get', 'place', 'set', 'setTowers', 'addTower', 'removeTowers', 'remove', 'duplicate', 'listYards', 'getYard', 'placeYards', 'setYards', 'setParts', 'addThing', 'removeYards', 'duplicateYards', 'save', 'undo', 'redo'];
function Agent(): ReactNode {
  const [src, setSrc] = useState('book.place([{ tower: "three", pts: [[0, -80], [320, -60], [640, -90]] }])'), [out, setOut] = useState('');
  const run = (): void => {
    try {
      const m = /^\s*(?:book\.)?([a-zA-Z]+)\(([\s\S]*)\)\s*;?\s*$/.exec(src);
      if (!m || !CALLS.includes(m[1])) throw new Error(`One call a time: ${CALLS.join(', ')}`);
      // (what is typed here runs in this dev page alone, as typed in its console)
      const args = new Function(`return [${m[2]}]`)() as unknown[], r = (book as unknown as Record<string, (...a: unknown[]) => unknown>)[m[1]](...args);
      setOut(JSON.stringify(r, null, 1) ?? 'done');
    } catch (e) { setOut(e instanceof Error ? e.message : String(e)); }
  };
  return <div className="li-agent"><textarea aria-label="A call" rows={5} value={src} spellCheck={false} onChange={(e) => setSrc(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) run(); }} /><button type="button" className="btn" onClick={run}>Run (⌘↵)</button><pre>{out}</pre></div>;
}
function sceneTab(): Items {
  const s = grid.stats, R = (i: number, label: string, max: number): ReturnType<typeof slider> => slider(label, state.reach[i], [0, max, max / 200], (x) => { state.reach[i] = x; grid.reach(...state.reach); told(); }, { suffix: 'm' });
  return [
    group('View', [custom('views', () => <div className="li-views">{Object.keys(VIEWS).map((n) => <button key={n} type="button" className="btn" onClick={() => look(...VIEWS[n])}>{n}</button>)}</div>)]),
    group('Light', [slider('Sun, compass', state.sunAz, [0, 360, 1], (x) => { state.sunAz = x; sun(); told(); }, { suffix: '°' }), slider('Sun, height', state.sunEl, [4, 88, 1], (x) => { state.sunEl = x; sun(); told(); }, { suffix: '°' }), toggle('Night', state.night, (x) => { night(x); told(); })]),
    group('Quality', [
      select('Preset', q.preset, ['low', 'medium', 'high', 'ultra'].map((x) => ({ value: x, label: x[0].toUpperCase() + x.slice(1) })), (x) => { const p = new URLSearchParams(location.search); p.set('q', x); location.search = p.toString(); }),
      R(0, 'Every angle and plate to', 300), R(1, 'Every member to', 2000), R(2, 'Towers to', 12000), R(3, 'Wires to', 2500),
      row('Drawn now', `${s.draws} draws, ${s.tris.toLocaleString()} triangles`), row('Towers near', String(s.near)), toggle('The grid', state.shown, (x) => { state.shown = x; grid.setShown(x); told(); }),
    ]),
    group('Keep', [note('Everything is kept in this browser as you change it.', { inline: true }), buttons(button('Copy as JSON', () => { void navigator.clipboard.writeText(JSON.stringify(book.save(), null, 1)); say('Copied.', 2); }), button('Paste JSON', () => { void navigator.clipboard.readText().then((t) => { book.load(JSON.parse(t) as SavedGrid); say('Loaded.', 2); }).catch((e: Error) => say(e.message, 8)); }), button('Start again', () => { start(); say('Back to the start.'); }))]),
  ];
}
const items = (): Items => [
  group('Add a line', [select('Towers', newTower, KIND, (x) => { newTower = x as TowerKind; told(); }), row('Stands', `${TOWERS[newTower].height_m} m, one each ${TOWERS[newTower].span_m} m or so; ${TOWERS[newTower].wires}`),
    button(drawing ? 'Click where each tower goes (Esc ends)' : 'Draw it', () => { drawing = drawing ? null : { id: null }; told(); }, { active: !!drawing && !drawing.yard })], { tone: 'create', key: 'add' }),
  group('Add a substation', [select('Kind', String(newYard.kv), [{ value: '161', label: '161 kV, open, big transformers' }, { value: '33', label: '33 kV, walled, in a neighbourhood' }], (x) => { newYard = x === '33' ? { kv: 33, transformer: 'small', cables: true, wall: 'block' } : { kv: 161 }; told(); }),
    button(drawing?.yard ? 'Click where it goes (Esc ends)' : 'Place it', () => { drawing = drawing ? null : { id: null, yard: true }; told(); }, { active: !!drawing?.yard })], { tone: 'create', key: 'addyard' }),
  tabs('grid-playground', [tab('one', picked.length > 1 ? `Selected (${picked.length})` : 'Selected', selected()), tab('all', 'Lines', [custom('yards', () => <div className="li-table">{book.yards.map((y) => <button key={y.id} type="button" className={`li-row${picked.some((p) => p.id === y.id) ? ' on' : ''}${y.hidden ? ' off' : ''}`} style={{ width: '100%' }} onClick={() => pick([{ id: y.id, n: -1 }])} onDoubleClick={() => look([y.at[0] - 60, y.at[1] - 60, 30], [...y.at, 3])}><span>{y.name}</span><span /><span>{y.kv} kV</span><span /></button>)}</div>), custom('table', () => <Table />), note('Ctrl or ⌘ click adds a tower, Shift a run, a double click goes to it.', { inline: true })]), tab('scene', 'Scene', sceneTab()),
    tab('agent', 'Agent', [note('What an agent calls, and what it hears back. The panel uses the same functions.', { inline: true }), custom('agent', () => <Agent />)])]),
];
function Side(): ReactNode {
  useSyncExternalStore((f) => { hear.add(f); return () => hear.delete(f); }, () => version);
  return <aside className="clay pg-panel veh-float" aria-label="Power grid">
    <div className="veh-float-head pg-head"><a className="pg-home" href="/playground.html"><ArrowLeft size={13} /> All pages</a><span className="pg-title"><UtilityPole size={14} /> Power grid</span></div>
    <div className="veh-float-body"><Panel body items={items()} /></div>
  </aside>;
}

// ------------------------------------------------------------------ the frame
let lastT = 0;
function draw(dt: number): void {
  camera.updateMatrixWorld();
  const agl = camera.position.y - height(camera.position.x, -camera.position.z);
  sky.follow(camera);
  viewCull.update(camera, q.shadowCascades > 0 ? (lighting?.sun.position ?? null) : null);
  grid.update(camera, renderer);
  lights?.frame(camera, state.night, 0, 3);
  if (lighting) { lighting.update(agl); lighting.render(dt); } else { lights?.bind(true); mainCull.begin(scene, camera); renderer.render(scene, camera); mainCull.end(); lights?.bind(false); }
}
function size(): void {
  if (!ui) { canvas.style.right = '0'; canvas.style.width = '100%'; }
  const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
  renderer.setSize(w, h, false); lighting?.setSize();
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener('resize', size);
function loop(t: number): void {
  requestAnimationFrame(loop);
  const dt = Math.min(0.1, (t - lastT) / 1000 || 0.016);
  lastT = t;
  orbit.update();
  draw(dt);
  if (ui) overlay();
  if (sayUntil && t > sayUntil) { sayUntil = 0; noteEl.textContent = drawing ? 'Click where each tower goes. Esc ends.' : ''; }
}
function start(): void { book.load({ version: 1, lines: [] }); book.held = true; answer(book.placeYards(YARDS)); answer(book.place(START)); book.held = false; pick([]); }
async function shot(name: string): Promise<string> { draw(0.016); const r = await fetch(`/__shot/${name}.jpg`, { method: 'POST', body: canvas.toDataURL('image/jpeg', 0.92) }); return r.ok ? name : `HTTP ${r.status}`; }
/** ms a frame with the grid and without, in turns, a wait for the card at each sample's end */
async function cost(o: { rounds?: number; frames?: number } = {}): Promise<Record<string, number>> {
  const { rounds = 9, frames: n = 24 } = o, gl = renderer.getContext(), one = new Uint8Array(4), out: Record<string, number[]> = { off: [], on: [] };
  const sync = (): void => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one); renderer.resetState(); };
  for (let r = 0; r <= rounds; r++) for (const k of r % 2 ? ['on', 'off'] : ['off', 'on']) {
    grid.setShown(k === 'on');
    for (let i = 0; i < 12; i++) draw(0.016);
    sync();
    const t = performance.now();
    for (let i = 0; i < n; i++) draw(0.016);
    sync();
    if (r) out[k].push((performance.now() - t) / n);
    await new Promise((d) => { setTimeout(d, 10); });
  }
  grid.setShown(state.shown);
  // (the median, and `least`: the mean of the three quickest, for a machine other programs are also using)
  return Object.fromEntries(Object.entries(out).flatMap(([k, x]) => { x.sort((a, b) => a - b); const m = Math.min(3, x.length); return [[k, +x[x.length >> 1].toFixed(3)], [`${k}_least`, +(x.slice(0, m).reduce((a, b) => a + b, 0) / m).toFixed(3)]]; }));
}
async function main(): Promise<void> {
  say('Setting up…', 60);
  viewCull.setMargin(q.viewCull);
  if (q.light) {
    lighting = await (await import('../render/lighting')).createLighting({ renderer, scene, camera, sky, q });
    lighting.local = lights; lighting.setGround(height);
    compileAheadFor(renderer, () => lighting!.post.composer.inputBuffer);
  }
  size(); night(false);
  const g = await ground(renderer, q);
  scene.add(g.mesh, g.blocks, yardGround([], new Float32Array(0), new Float32Array(0)));
  await Promise.all([grid.load(renderer), fences(renderer, shared, q)]);
  const kept = params.has('fresh') ? null : localStorage.getItem(KEPT);
  try { if (kept) book.load(JSON.parse(kept) as SavedGrid); else start(); } catch (e) { console.error(e); start(); say('What this browser kept could not be read: started again.'); }
  look(...(VIEWS[params.get('view') ?? ''] ?? VIEWS['All of it']));
  if (ui) createRoot(document.getElementById('pg-panel')!).render(<Side />);
  say('', 0.1);
  if (params.get('hold') !== '1') requestAnimationFrame(loop);
}
const ready = main().catch((e: unknown) => { console.error(e); say(e instanceof Error ? e.message : String(e), 60); throw e; });
Object.assign(window, { __grid: { ready, book, grid, camera, renderer, scene, VIEWS, draw: (n = 1) => { for (let i = 0; i < n; i++) draw(0.016); }, look, view: (n: string) => look(...VIEWS[n]), pick, sun: (az: number, el: number) => { state.sunAz = az; state.sunEl = el; sun(); }, night, shot, cost,
  get info() { return { preset: q.preset, ...grid.stats, programs: renderer.info.programs?.length, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, glError: renderer.getContext().getError() }; } } });
