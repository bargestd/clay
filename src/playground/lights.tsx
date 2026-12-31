// The lights on a page of their own (playground/lights.html, dev only; docs/research/placeable-lights): a compound at night
// (lightsSet.ts) lit by the game's own light system (src/render/lights with its shapes on, wasm/accra-lights), every light
// placed, picked, dragged and set here, by hand or by an agent, through one set of functions (src/render/lights/doc.ts
// LightBook). Nothing of the city. Kobina, 27 Dec 2026: "start from a playground"; wired into the game and the editor after.
//   ?q=<preset>&qset=...  as in the game   &ui=0  the view alone   &view=<name>  one of VIEWS   &fresh=1  not what this browser kept
//   &person=0  nobody   &hold=1  draws only when asked (__lights.draw(n))
// A click picks a light, Ctrl or ⌘ adds or takes out, Ctrl or ⌘ and a drag boxes them in; Shift is a run in the list only.
// window.__lights: { ready, book, draw(n), look(cam, to, fov), view(name), pick(ids), set({hour, wet, lux, solo, time}), cost(o), info }
import { useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowLeft, Lightbulb } from 'lucide-react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import '../editor/ui/carsLibrary.css';
import './playground.css';
import '@sculptor/styles.css';
import '../editor/editor.css';
import './lights.css';
import { getQuality } from '../core/quality';
import { Panel } from '../editor/ui/panel/Panel';
import { button, buttons, custom, group, note, row, select, slider, tab, tabs, toggle, type Items } from '../editor/ui/panel/items';
import type { Human } from '../human/spawn';
import type { Variant } from '../human/archetypes';
import { E, T, badgeAt, badgeOf, dirOf, draw as drawLights, gripAt, px, spotFor, type Handle, type LightView } from '../editor/lights/view';
import { lightSections } from '../editor/lights/pane';
import { LocalLights } from '../render/lights';
import { DEF, FIELDS, KINDS, LightBook, TYPES, type LightDoc, type SavedLights, type Surface, type Vec3, type Wrote } from '../render/lights/doc';
import { DAY_GRADE, Post } from '../render/lighting/post';
import { FLOORS, PAINTS, ROOMS, TRIES, UP, testRoom } from './lightsRoom';
import type { RoomDoc } from '../render/lights/bounce';
import { BAY_KINDS, BAY_X, ENTITIES, MODELS, ROADS, SHOWN, START, compound, wet } from './lightsSet';

const params = new URLSearchParams(location.search);
if (!params.has('q')) params.set('q', 'high');
const q = getQuality(params), ui = params.get('ui') !== '0', lampSet = params.get('set') === 'lamps', roomSet = params.get('set') === 'room', KEPT = roomSet ? 'lights-playground-room' : lampSet ? 'lights-playground-lamps' : 'lights-playground';
const canvas = document.getElementById('pg-view') as HTMLCanvasElement, svg = document.getElementById('li-lines') as unknown as SVGSVGElement, noteEl = document.getElementById('pg-note')!;
let sayUntil = 0;
const say = (t: string, s = 4): void => { noteEl.textContent = t; sayUntil = performance.now() + s * 1000; };

// ------------------------------------------------------------------ the view, as the game sets it up
const renderer = new THREE.WebGLRenderer({ canvas, antialias: q.antialias && !q.light, preserveDrawingBuffer: true, powerPreference: 'high-performance', stencil: true });
renderer.capabilities.maxTextures = renderer.getContext().getParameter(renderer.getContext().MAX_COMBINED_TEXTURE_IMAGE_UNITS) as number;
renderer.setPixelRatio(Number(params.get('dpr')) || Math.min(devicePixelRatio, q.pixelRatioCap));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.type = THREE.PCFShadowMap;
const lights = LocalLights.install(renderer, q, true, true, roomSet)!;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.05, 400), orbit = new OrbitControls(camera, canvas);
orbit.maxPolarAngle = Math.PI * 0.94;
const NIGHT = new THREE.Color(0x070a12), hemi = new THREE.HemisphereLight(0x32425f, 0x1a1612, 0.8), moon = new THREE.DirectionalLight(0x9db4d8, 0.12);
scene.background = NIGHT;
moon.position.set(-20, 40, 12);
scene.add(hemi, moon);
const room = roomSet ? testRoom() : null, set = room ?? compound();
scene.add(set.group);
lights.attach(scene);
const post = q.light ? new Post(renderer, scene, camera, { ao: q.ao, aoSamples: q.aoSamples, bloom: q.bloom, aa: q.aa }) : null;
const state = { hour: 20, wet: 0.8, lux: false, time: -1, exposure: lampSet ? 0.45 : 1.6, everyCopy: false, solo: false, sky: 1, day: false,
  /** the test room: its door 0 open to 1 shut, its paints, the window blocked, looked into from outside; the bounced light on, and alone */
  door: 0, walls: 'cream', walls2: 'cream', floor: 'terrazzo', blind: true, cut: false, bounce: true, alone: false, lamp: 'recessed' };
let rooms: RoomDoc[] = structuredClone(ROOMS);
if (roomSet) state.exposure = 1.1;
function grade(): void {
  const g = { ...DAY_GRADE, saturation: 0.95, balance: [1, 1, 1.04] as Vec3, exposure: state.day ? 0.9 : state.exposure };
  if (post) { post.setGrade(state.lux ? { ...DAY_GRADE, tone: 2, exposure: 0.8 } : g); post.setNight(!state.lux && !state.day); }
  else { renderer.toneMapping = state.lux ? THREE.NeutralToneMapping : THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = state.lux ? 0.8 : state.exposure; }
}

// ------------------------------------------------------------------ places: map axes (east, north, up) and three's
const RAY = new THREE.Raycaster(), DOWN = new THREE.Vector3(0, -1, 0);
/** the ways a lamp may be fixed: down, up, the four sides and between */
const WAYS: THREE.Vector3[] = [];
for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) if (x || y || z) WAYS.push(new THREE.Vector3(x, y, z).normalize());
function surface(at: Vec3, within: number): Surface | null {
  let best: Surface | null = null, d = within;
  for (const w of WAYS) {
    RAY.set(T(at), w);
    RAY.far = within * 1.8;
    const h = RAY.intersectObjects(set.fixed, false)[0];
    if (!h?.face) continue;
    const n = h.face.normal, off = -h.distance * w.dot(n);
    if (off >= 0 && off < d) { d = off; best = { point: E(h.point), normal: E(n) }; }
  }
  return best;
}
const book = new LightBook({
  surface,
  measure: (at, f) => { const r = lights.luxAt(T(at), T(f).normalize(), night()), from: { key: number; lux: number }[] = []; for (let i = 1; i < r.length; i += 2) from.push({ key: r[i], lux: r[i + 1] }); return { lux: r[0], from }; },
  changed: () => changed(),
  ground: (x, y) => { RAY.set(new THREE.Vector3(x, 30, -y), DOWN); RAY.far = 60; return RAY.intersectObjects(set.ground, false)[0]?.point.y ?? null; },
});
const night = (): boolean => state.hour >= 18 || state.hour < 6;

// ------------------------------------------------------------------ what is picked, and the page's own changes
let picked: string[] = [], version = 0, lastEdit = '', lastAt = 0, placing = '', spot: { at: Vec3; lux: number; from: { id: string; lux: number }[] } | null = null;
const hear = new Set<() => void>();
function told(): void { version++; for (const f of hear) f(); }
function changed(): void {
  picked = picked.filter((id) => book.get(id));
  book.solo = state.solo ? picked : [];
  lights.setPlaced('placed', book.defs());
  lights.rooms?.setLights(book.defs());
  if (!params.has('fresh')) try { localStorage.setItem(KEPT, JSON.stringify(book.save())); } catch { /* full: the page still works */ }
  told();
}
const pick = (ids: string[]): void => { picked = ids; if (state.solo) changed(); else told(); };
const answer = (w: Wrote): Wrote => { if (w.refused.length) say(w.refused.join('\n'), 8); else if (w.adjusted.length) say(w.adjusted.join('\n'), 5); return w; };
/** the same fields set again within a second: one undo step (a slider's drag, a handle's) */
function edit(patch: Partial<LightDoc>, ids = picked): void {
  const k = `${ids}|${Object.keys(patch)}`, t = performance.now();
  book.held = k === lastEdit && t - lastAt < 1000;
  lastEdit = k; lastAt = t;
  answer(book.set(ids.map((id) => ({ id, ...patch })), { on: state.everyCopy ? 'model' : 'copy' }));
  book.held = false;
}

// ------------------------------------------------------------------ handles
let reachAt = '', reachD = 0;
function reachTo(p: THREE.Vector3, f: THREE.Vector3): number {
  const k = `${p.toArray()}${f.toArray()}`;
  if (k === reachAt) return reachD;
  reachAt = k;
  RAY.set(p, f); RAY.near = 0.1; RAY.far = 60;
  reachD = RAY.intersectObjects(set.fixed, false)[0]?.distance ?? 4;
  RAY.near = 0;
  return reachD;
}

const view: LightView = { camera, get width() { return canvas.clientWidth; }, get height() { return canvas.clientHeight; }, edit: (p) => edit(p), reachTo, plane: (l) => book.plane(l),
  hit: (r) => { RAY.ray.copy(r); RAY.far = 200; return RAY.intersectObjects(set.group.children, false)[0]?.point ?? null; } };
let shownNow: { id: string; x: number; y: number }[] = [], grips: Handle[] = [], drawnSvg = '', marquee: [number, number, number, number] | null = null;
function overlay(): void {
  const d = drawLights(book.all(), picked, (l) => l.hidden || book.dead(l.id), view);
  let s = d.svg;
  shownNow = d.shown; grips = d.grips;
  if (spot) { const c = px(T(spot.at), view); if (c) s += `<path d="M${c[0] - 7} ${c[1]}h14M${c[0]} ${c[1] - 7}v14" stroke="#fff" stroke-width="1.6"/><text x="${c[0] + 10}" y="${c[1] - 8}" fill="#fff">${spot.lux < 10 ? spot.lux.toFixed(1) : Math.round(spot.lux)} lux</text>`; }
  if (marquee) { const [a, b, c, d] = marquee; s += `<rect x="${Math.min(a, c)}" y="${Math.min(b, d)}" width="${Math.abs(c - a)}" height="${Math.abs(d - b)}" fill="#ff8a1f22" stroke="#ff8a1f"/>`; }
  if (s !== drawnSvg) svg.innerHTML = drawnSvg = s;
}

// ------------------------------------------------------------------ the mouse and the keys
const rayAt = (e: PointerEvent): THREE.Ray => { RAY.setFromCamera(new THREE.Vector2((e.offsetX / canvas.clientWidth) * 2 - 1, 1 - (e.offsetY / canvas.clientHeight) * 2), camera); return RAY.ray.clone(); };
function under(e: PointerEvent, any = false): { point: THREE.Vector3; normal: THREE.Vector3; fixed: boolean } | null {
  rayAt(e); RAY.far = 200;
  const h = RAY.intersectObjects(any ? set.group.children : set.fixed, false)[0];
  return h?.face ? { point: h.point, normal: h.face.normal.clone(), fixed: set.fixed.includes(h.object) } : null;
}
/** a new light of this kind where the surface was clicked: on a wall or under a ceiling it is fixed there and faces out; over the
 *  ground it stands as high as its kind does */
function placeAt(kind: string, h: { point: THREE.Vector3; normal: THREE.Vector3 }): void {
  const w = answer(book.place([{ kind, ...spotFor(kind, h) }]));
  if (w.ok) pick(w.ids);
}
let down: { x: number; y: number; grip: Handle | null; badge: string | null; box: boolean; moved: boolean } | null = null;
const near = (e: PointerEvent): string | null => badgeAt(shownNow, e.offsetX, e.offsetY);
canvas.addEventListener('pointerdown', (e) => {
  if (e.button) return;
  lastEdit = '';          // (each press its own undo step)
  const add = e.ctrlKey || e.metaKey, grip = add ? null : gripAt(grips, e.offsetX, e.offsetY, view), badge = grip ? null : near(e);
  down = { x: e.offsetX, y: e.offsetY, grip, badge, box: add && !badge, moved: false };
  orbit.enabled = !grip && !badge && !add;
  if (!orbit.enabled) canvas.setPointerCapture(e.pointerId);
}, { capture: true });
canvas.addEventListener('pointermove', (e) => {
  if (!down) { const g = gripAt(grips, e.offsetX, e.offsetY, view); canvas.style.cursor = g || near(e) ? 'pointer' : placing ? 'crosshair' : ''; canvas.title = g?.title ?? ''; return; }
  if (!down.moved && Math.hypot(e.offsetX - down.x, e.offsetY - down.y) < 4) return;
  down.moved = true;
  if (down.grip) { const id = down.grip.id; (grips.find((g) => g.id === id) ?? down.grip).drag(rayAt(e)); }
  else if (down.box) marquee = [down.x, down.y, e.offsetX, e.offsetY];
  else if (down.badge && picked.includes(down.badge) && !(e.ctrlKey || e.metaKey)) {
    // (dragged over things it stays as far off what is under it as a lamp fixed there is)
    const l = book.get(down.badge)!, h = under(e);
    if (h) edit({ at_m: h.normal.y > 0.7 ? [h.point.x, -h.point.z, l.at_m[2]] : E(h.point.addScaledVector(h.normal, 0.07 + (l.type === 'point' ? l.bulb_radius_m : 0))) }, [down.badge]);
  }
});
canvas.addEventListener('pointerup', (e) => {
  const d = down, add = e.ctrlKey || e.metaKey;
  down = null;
  orbit.enabled = true;
  if (!d) return;
  if (d.box && marquee) {
    const [a, b, c, f] = marquee, inside = shownNow.filter((s) => s.x > Math.min(a, c) && s.x < Math.max(a, c) && s.y > Math.min(b, f) && s.y < Math.max(b, f)).map((s) => s.id);
    marquee = null;
    pick([...new Set([...picked, ...inside])]);
    return;
  }
  if (d.moved || d.grip) return;
  if (placing && !add) { const h = under(e); if (h) placeAt(placing, h); placing = ''; told(); return; }
  if (d.badge) { pick(add ? (picked.includes(d.badge) ? picked.filter((i) => i !== d.badge) : [...picked, d.badge]) : [d.badge]); return; }
  if (add) return;
  const h = under(e, true);
  if (h) { const m = book.measure({ at_m: E(h.point), facing: E(h.normal) }); spot = { at: E(h.point), lux: m.lux, from: m.from }; }
  pick([]);
});
addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement | null)?.closest?.('input, textarea, select')) return;
  const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
  if (mod && k === 'z') { e.preventDefault(); lastEdit = ''; if (!(e.shiftKey ? book.redo() : book.undo())) say(e.shiftKey ? 'Nothing to do again.' : 'Nothing to undo.', 2); }
  else if (mod && k === 'd') { e.preventDefault(); const w = answer(book.duplicate(picked)); if (w.ok) pick(w.ids); }
  else if (mod && k === 'a') { e.preventDefault(); pick(book.all().map((l) => l.id)); }
  else if (k === 'delete' || k === 'backspace') takeOut();
  else if (k === 'escape') { placing = ''; spot = null; pick([]); }
  else if (k === 'f' && picked.length) frameOn(picked[0]);
});
/** the lights placed go; an entity's own are hidden on that copy (it can be brought back) */
function takeOut(): void {
  if (!picked.length) return;
  const own = picked.filter((id) => !id.includes('/')), theirs = picked.filter((id) => id.includes('/'));
  if (theirs.length) { answer(book.set(theirs.map((id) => ({ id, hidden: true })))); book.held = true; }
  if (own.length) answer(book.remove(own));
  book.held = false;
  if (theirs.length) say('An entity keeps its lights: hidden on this copy.');
}

// ------------------------------------------------------------------ views
const VIEWS: Record<string, [Vec3, Vec3, number?]> = {
  Compound: [[9.5, -17.5, 6.5], [-2, -2, 0.8]], Porch: [[1.6, -3.2, 1.65], [-4.6, 3.0, 1.5]], Kiosk: [[-5.6, -11.5, 1.65], [-8.4, -6.7, 1.3]], Road: [[-17, -11.6, 1.65], [0, -10.4, 1.2]], Person: [[-4.6, -2.4, 1.6], [-1.9, -1.4, 1.1], 42],
  Lantern: [[1.9, -9.0, 1.45], [0.3, -6.5, 0.7], 45], Gate: [[5.3, -12.6, 1.65], [5.3, -2, 1.5]], 'Side wall': [[-4.5, -4.6, 1.65], [-11, -1.6, 1.2]], 'Behind the wall': [[-15.5, -4.2, 1.65], [-10.9, -2.2, 1.2]],
  ...(roomSet ? { Room: [[3.6, 0.35, 1.6], [1.2, 3.9, 1.35], 74], 'The ceiling': [[0.5, 0.5, 1.1], [2.4, 3.4, 2.6], 78], 'Through the door': [[1.2, 2.4, 1.6], [5.2, 3.6, 1.1], 66], 'Small room': [[5.9, 0.3, 1.65], [4.6, 4.2, 1.1], 76], 'From the small room': [[5.9, 4.6, 1.6], [2.4, 2.4, 1.2], 70], 'Under the table': [[2.9, 1.2, 0.35], [1.5, 2.5, 0.25], 60], 'Looking up': [[2, 1.0, 0.6], [2, 2.6, 2.8], 88], 'From outside': [[8.5, -5.5, 5.2], [2.9, 2.6, 0.9], 48] } as Record<string, [Vec3, Vec3, number]> : {}),
  'Lamp shed': [[-9, 10.2, 1.8], [2, 16, 1.7], 70], 'Lamp wall': [[1.4, 30.2, 1.9], [0.6, 23, 1.7], 62], 'Lamp poles': [[-6, 58, 3.4], [2, 34, 3.6], 62], Torches: [[-12.0, 22.0, 1.15], [-12.25, 23.05, 0.78], 40],
  ...Object.fromEntries([0, 1, 2, 3, 4, 5].flatMap((i) => [[`Wall ${i + 1}`, [[-5.7 + i * 2.6, 24.3, 1.9], [-6.6 + i * 2.6, 23.15, 2.25], 45]], [`Pole ${i + 1}`, [[-18.6 + i * 8, 36.2, [2.1, 3.1, 4.6, 5.6, 7.6, 9.6][i]], [-20 + i * 8, 34, [1.6, 2.8, 4.9, 5.9, 7.9, 9.9][i]], 50]], [`Foot ${i + 1}`, [[-18.2 + i * 8, 31.6, 1.65], [-20 + i * 8, 34, 0.5], 50]]] as [string, [Vec3, Vec3, number]][])),
  ...Object.fromEntries(BAY_KINDS.map((k, i) => [`Bay ${i + 1}`, [[BAY_X(i) + 0.35, 13.9, 1.65], [BAY_X(i), 15.4, 2.35], 48]] as [string, [Vec3, Vec3, number]])),
  Above: [[0, -3.02, 30], [0, -3, 0]], Slant: [[24, -26, 22], [0, -3, 0]],
};
const ROOM_VIEWS = ['Room', 'The ceiling', 'Through the door', 'Small room', 'From the small room', 'Under the table', 'Looking up', 'From outside'];
function look(c: Vec3, t: Vec3, fov = 50): void { camera.position.copy(T(c)); orbit.target.copy(T(t)); camera.fov = fov; camera.updateProjectionMatrix(); orbit.update(); }
function frameOn(id: string): void { const l = book.get(id); if (!l) return; const p = T(l.at_m), d = camera.position.clone().sub(orbit.target).normalize(); orbit.target.copy(p); camera.position.copy(p).addScaledVector(d, Math.min(7, Math.max(2, l.reach_m * 0.5))); orbit.update(); }
/** the eye at the light, looking the way it shines */
function lookThrough(l: LightDoc): void { const p = T(l.at_m), f = dirOf(l); camera.position.copy(p).addScaledVector(f, 0.05); orbit.target.copy(p).addScaledVector(f, Math.min(5, l.reach_m)); camera.fov = l.type === 'spot' ? Math.min(110, l.beam_gone_deg * 2) : 95; camera.updateProjectionMatrix(); orbit.update(); }

// ------------------------------------------------------------------ the panel
function selected(): Items {
  const l = picked.length ? book.get(picked[0]) : null;
  if (!l) return [note('Nothing picked. Click a light in the view or in All lights; click the ground to read the light there.', { inline: true }),
    spot && row('Light there', `${spot.lux} lux`), ...(spot?.from ?? []).map((f, i) => row(book.get(f.id)?.name ?? f.id, `${f.lux} lux`, { key: `s${i}` }))];
  const ent = l.id.includes('/'), e = ent ? book.entities.find((x) => x.id === l.id.split('/')[0])! : null, copies = e ? book.entities.filter((x) => x.model === e.model).length : 0, own = Object.keys(book.changesOf(l.id)) as (keyof LightDoc)[];
  return [
    picked.length > 1 && note(`${picked.length} lights: what you change is set on all of them. The values shown are ${l.name}'s.`, { inline: true }),
    ent && group(`${book.models[e!.model].label}'s light`, [
      select('A change is for', state.everyCopy ? 'model' : 'copy', [{ value: 'copy', label: 'This copy' }, { value: 'model', label: `Every ${book.models[e!.model].label.toLowerCase()} (${copies})` }], (v) => { state.everyCopy = v === 'model'; told(); }),
      row('This copy has its own', own.length ? own.map((k) => FIELDS[k]?.label ?? k).join(', ') : 'nothing'),
      own.length > 0 && buttons(button('Back to the model', () => answer(book.revert(picked))), button('Make it the model\'s', () => answer(book.apply(picked)))),
      book.dead(l.id) && note('This lamp is one of those that do not work on its road (Scene, Working lamps).', { inline: true, tone: 'warn' }),
    ], { tone: 'selection', key: 'entity' }),
    group(l.name, lightSections(l, { edit, own: new Set(picked.length === 1 ? own : []), candela: (x) => lights.candela(TYPES.indexOf(x.type), x.lumens, x.beam_full_deg, x.beam_gone_deg), place: [[-30, 30, 0.01], [-30, 30, 0.01], [0, 15, 0.01]] },
      book.plane(l) ? 'a surface: its light stops there' : 'nothing within 35 cm'), { tone: 'selection', key: 'light' }),
    buttons(button('Look through', () => lookThrough(l)), button(state.solo ? 'All lights' : 'Solo', () => { state.solo = !state.solo; changed(); }, { active: state.solo }), button('Duplicate', () => { const w = answer(book.duplicate(picked)); if (w.ok) pick(w.ids); }), button(ent ? 'Hide' : 'Delete', takeOut)),
  ];
}
function Table(): ReactNode {
  const all = book.all(), last = useRef(-1);
  const click = (i: number, e: React.MouseEvent): void => {
    const id = all[i].id;
    if (e.shiftKey && last.current >= 0) { const [a, b] = [Math.min(last.current, i), Math.max(last.current, i)]; pick(all.slice(a, b + 1).map((l) => l.id)); return; }
    last.current = i;
    pick(e.ctrlKey || e.metaKey ? (picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id]) : [id]);
  };
  return <div className="li-table" role="grid">
    <div className="li-row li-headrow"><span>Light</span><span>Shape</span><span>lm</span><span>Reach</span></div>
    {all.map((l, i) => <button key={l.id} type="button" className={`li-row${picked.includes(l.id) ? ' on' : ''}${l.hidden || book.dead(l.id) ? ' off' : ''}`} onClick={(e) => click(i, e)} onDoubleClick={() => frameOn(l.id)}>
      <span title={l.id}><i style={{ background: badgeOf(l) }} />{l.id.includes('/') ? `${l.id.split('/')[0]}: ${l.name}` : l.name}</span><span>{l.type}</span><span>{l.lumens.toLocaleString()}</span><span>{l.reach_m} m</span></button>)}
  </div>;
}
function Agent(): ReactNode {
  const [src, setSrc] = useState('book.place([{ kind: "warm_bulb", at_m: [5.3, 2, 2.4] }])'), [out, setOut] = useState('');
  const run = (): void => {
    try {
      const m = /^\s*(?:book\.)?([a-zA-Z]+)\(([\s\S]*)\)\s*;?\s*$/.exec(src);
      const calls = room ? [...CALLS, ...Object.keys(ROOM_CALLS)] : CALLS;
      if (!m || !calls.includes(m[1])) throw new Error(`One call a time: ${calls.join(', ')}`);
      // (what is typed here runs in this dev page alone, as typed in its console)
      const args = new Function(`return [${m[2]}]`)() as unknown[], from = m[1] in ROOM_CALLS ? ROOM_CALLS : book, r = (from as unknown as Record<string, (...a: unknown[]) => unknown>)[m[1]](...args);
      if (r instanceof Promise) { void r.then((v) => setOut(JSON.stringify(v, null, 1))); return; }
      setOut(JSON.stringify(r, null, 1) ?? 'done');
    } catch (e) { setOut(e instanceof Error ? e.message : String(e)); }
  };
  return <div className="li-agent"><textarea aria-label="A call" rows={5} value={src} spellCheck={false} onChange={(e) => setSrc(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) run(); }} /><button type="button" className="btn" onClick={run}>Run (⌘↵)</button><pre>{out}</pre></div>;
}
const CALLS = ['describe', 'kinds', 'list', 'get', 'place', 'set', 'revert', 'apply', 'remove', 'duplicate', 'setRoad', 'measure', 'save', 'undo', 'redo'];
let newKind = 'warm_bulb';
function sceneTab(): Items {
  return [
    ...(roomSet ? roomItems() : []),
    group('View', [
      custom('views', () => <div className="li-views">{Object.keys(VIEWS).filter((v) => !roomSet || ROOM_VIEWS.includes(v)).filter((v) => !/^(Bay|Wall|Pole|Foot) \d/.test(v) || lampSet).map((v) => <button key={v} type="button" className="btn" onClick={() => look(...VIEWS[v])}>{v}</button>)}</div>),
      toggle('Light as colours (lux)', state.lux, (v) => { state.lux = v; lights.lux = v; grade(); told(); }, { hint: 'The light on every surface, whatever its colour. Click a place for its number.' }),
      state.lux && custom('scale', () => <div className="li-scale"><i /><span>0.1</span><span>1</span><span>10</span><span>100</span><span>1,000 lux</span></div>),
      slider('Exposure', state.exposure, [0.3, 5, 0.05], (v) => { state.exposure = v; grade(); told(); }),
    ]),
    group('The place', [
      toggle('Daylight', state.day, (v) => { state.day = v; state.hour = v ? 12 : 20; skyLight(); grade(); changed(); }, { hint: 'Noon, to look at the lamps themselves. Those that come on at dusk go out.' }),
      slider('Hour', state.hour, [0, 23.9, 0.1], (v) => { state.hour = v; changed(); }, { suffix: 'h', hint: 'It stays dark here at any hour; the lamps come on and go off by it.' }),
      slider('Wet ground', state.wet, [0, 1, 0.05], (v) => { state.wet = v; wet.value = v; told(); }),
      slider('Night sky', state.sky, [0, 4, 0.05], (v) => { state.sky = v; skyLight(); told(); }),
      ...Object.entries(book.roads).map(([id, r]) => slider('Working lamps on the road', r.working_share, [0, 1, 0.05], (v) => answer(book.setRoad(id, v)), { hint: `${r.label}: the same lamps are dead every time.` })),
    ]),
    group('What is shown', [button(lampSet ? 'The compound' : 'Every lamp there is', () => { const p = new URLSearchParams(location.search); if (lampSet) p.delete('set'); else p.set('set', 'lamps'); p.delete('view'); location.search = String(p); })]),
    group('Quality', [
      select('Preset', q.preset, ['low', 'medium', 'high', 'ultra'].map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1) })), (v) => { const p = new URLSearchParams(location.search); p.set('q', v); location.search = p.toString(); }),
      row('Lights drawn', q.lights ? `${lights.kept} of at most ${q.lights}` : `the glow of ${lights.kept}, no light cast`),
      row('Shine on one pixel', q.lights ? `about ${q.lightsPerPixel}` : 'none'),
      row('With a shadow', q.lightShadows ? `at most ${q.lightShadows}` : 'none: walls still stop light'),
    ]),
    group('Keep', [note('Everything is kept in this browser as you change it.', { inline: true }), buttons(button('Copy as JSON', () => { void navigator.clipboard.writeText(JSON.stringify(book.save(), null, 1)); say('Copied.', 2); }), button('Paste JSON', () => { void navigator.clipboard.readText().then((t) => { book.step(); book.load(JSON.parse(t) as SavedLights); say('Loaded.', 2); }).catch((e: Error) => say(e.message, 8)); }), button('Start again', () => { book.step(); start(); say('Back to the start. ⌘Z brings yours back.'); }))]),
  ];
}
const items = (): Items => [
  group('Add a light', [
    select('Kind', newKind, Object.entries(KINDS).map(([value, k]) => ({ value, label: k.label })), (v) => { newKind = v; if (placing) placing = v; told(); }),
    row('Gives', `${(KINDS[newKind].set.lumens ?? 0).toLocaleString()} lm${KINDS[newKind].from === 'estimate' ? ', our estimate' : ', from a data sheet or a test'}`),
    button(placing ? 'Click where it goes (Esc stops)' : 'Place it', () => { placing = placing ? '' : newKind; told(); }, { active: !!placing }),
  ], { tone: 'create', key: 'add' }),
  tabs('lights-playground', [tab('one', picked.length > 1 ? `Selected (${picked.length})` : 'Selected', selected()), tab('all', 'All lights', [custom('table', () => <Table />), note('Ctrl or ⌘ click adds a light, Shift a run, a double click goes to it.', { inline: true })]), tab('scene', 'Scene', sceneTab()),
    tab('agent', 'Agent', [note('What an agent calls, and what it hears back. The panel uses the same functions.', { inline: true }), custom('agent', () => <Agent />)])]),
];
function Side(): ReactNode {
  useSyncExternalStore((f) => { hear.add(f); return () => hear.delete(f); }, () => version);
  return <aside className="clay pg-panel veh-float" aria-label="Lights">
    <div className="veh-float-head pg-head"><a className="pg-home" href="/playground.html"><ArrowLeft size={13} /> All pages</a><span className="pg-title"><Lightbulb size={14} /> Lights</span></div>
    <div className="veh-float-body"><Panel body items={items()} /></div>
  </aside>;
}

// ------------------------------------------------------------------ the frame
/** by day: a plain noon, to look at the lamps themselves */
const skyLight = (): void => {
  hemi.color.setHex(state.day ? 0xffffff : 0x32425f); hemi.groundColor.setHex(state.day ? 0xa89880 : 0x1a1612); moon.color.setHex(state.day ? 0xfff1dc : 0x9db4d8);
  if (state.day) { hemi.intensity = 1.5; moon.intensity = 2.2; NIGHT.setHex(0x8fb0d4); return; }
  hemi.intensity = 0.8 * state.sky; moon.intensity = 0.06 * state.sky; NIGHT.setHex(0x070a12).multiplyScalar(Math.max(0.2, state.sky)); };
let person: Human | null = null, clock = 0, lastT = 0, frames = 0;
const personAt = new THREE.Vector3();
function draw(dt: number): void {
  clock = state.time >= 0 ? state.time : clock + dt;
  camera.updateMatrixWorld();
  lights.time = clock; lights.hour = state.hour;
  // (they breathe and shift their weight: the lights by them have their shadow drawn again, ten times a second)
  if (person && frames++ % 6 === 0) lights.touch(personAt, 1.1);
  person?.update(dt);
  person?.beforeRender(camera);
  lights.frame(camera, night(), 0, 3);
  lights.drawShadows(scene, camera);
  lights.bind(true);
  if (post) post.render(dt); else renderer.render(scene, camera);
  lights.bind(false);
  person?.afterRender();
}
function size(): void {
  if (!ui) { canvas.style.right = '0'; canvas.style.width = '100%'; }
  const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
  renderer.setSize(w, h, false); post?.setSize();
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
  if (sayUntil && t > sayUntil) { sayUntil = 0; noteEl.textContent = placing ? 'Click a wall, a ceiling or the ground.' : ''; }
}
// ------------------------------------------------------------------ the test room
let doorWas = '';
/** the room as its settings have it */
function dress(): void {
  if (!room) return;
  room.paint('walls', PAINTS[state.walls].rgb); room.paint('walls2', PAINTS[state.walls2].rgb); room.paint('floor', FLOORS[state.floor].rgb);
  room.setDoor(state.door); room.blind(state.blind); room.cut(state.cut);
  const r = lights.rooms;
  // (the lamps' shadows are kept: told that the door and the board moved)
  const at = [state.door, state.blind].join();
  if (at !== doorWas) { doorWas = at; lights.touch(T([4.5, 3.4, 1]), 6); }
  if (r) { r.on = state.bounce; r.alone = state.alone; r.door = state.door; }
}
/** what the light bounces off, told again: every lamp is traced again */
const sceneOf = (): void => { if (room) { room.group.updateMatrixWorld(true); lights.rooms?.setScene([room.group]); } };
/** the big room's lamp in place of the one there */
function tryLamp(k: string): void {
  state.lamp = k;
  const was = book.all().find((l) => l.name === 'Room lamp');
  book.held = true;
  if (was) book.remove([was.id]);
  answer(book.place([{ kind: TRIES[k].kind, ...spotFor(TRIES[k].kind, { point: T([2, 2.5, UP]), normal: new THREE.Vector3(0, -1, 0) }), name: 'Room lamp', lit: 'always', behaviour: 'steady', lumens: 1200 }]));
  book.held = false;
}
/** a box for the room a place is in, as the walls about it say; put in place of the one that holds that place */
async function findRoom(at: Vec3): Promise<RoomDoc | null> {
  if (!lights.rooms) return null;
  const b = await lights.rooms.propose(at), i = rooms.findIndex((r) => at.every((v, k) => v >= r.low_m[k] && v <= r.high_m[k])), was = rooms[i];
  const r: RoomDoc = { id: was?.id ?? `room-${rooms.length + 1}`, name: was?.name ?? `Room ${rooms.length + 1}`, strength: was?.strength ?? 1, ...b };
  rooms = was ? rooms.map((x, k) => (k === i ? r : x)) : [...rooms, r];
  keepRooms();
  return r;
}
/** what an agent calls for the rooms, and what the panel does too */
const ROOM_CALLS = {
  rooms: () => rooms.map((d) => ({ ...d, ...lights.rooms?.state().find((s) => s.id === d.id) })),
  findRoom: (o: { at_m: Vec3 }) => findRoom(o.at_m),
  setRoom(o: Partial<RoomDoc> & { id: string }) {
    const i = rooms.findIndex((r) => r.id === o.id);
    if (i < 0) return { ok: false, refused: [`no room '${o.id}': ${rooms.map((r) => r.id).join(', ')}`] };
    const n = { ...rooms[i], ...o };
    const bad = [n.low_m, n.high_m].some((c) => !Array.isArray(c) || c.length !== 3 || c.some((v) => !Number.isFinite(v))) || n.low_m.some((v, k) => n.high_m[k] - v < 0.5) || !(n.strength >= 0 && n.strength <= 3);
    if (bad) return { ok: false, refused: ['low_m and high_m are [east, north, up], at least 0.5 m apart each way; strength is 0 to 3'] };
    rooms = rooms.map((r, k) => (k === i ? n : r));
    keepRooms();
    return { ok: true, ids: [o.id] };
  },
};
function keepRooms(): void { lights.rooms?.setRooms(rooms); if (!params.has('fresh')) try { localStorage.setItem(`${KEPT}-rooms`, JSON.stringify({ rooms, walls: state.walls, walls2: state.walls2, floor: state.floor, door: state.door, lamp: state.lamp })); } catch { /* full: the page still works */ } told(); }
let paintWait = 0;
function repaint(o: Partial<typeof state>): void { Object.assign(state, o); dress(); keepRooms(); clearTimeout(paintWait); paintWait = window.setTimeout(sceneOf, 60); }
function roomItems(): Items {
  const r = lights.rooms, st = r?.state() ?? [], opts = (o: Record<string, { label: string }>) => Object.entries(o).map(([value, x]) => ({ value, label: x.label }));
  return [
    group('Bounced light', [
      !r && note(`None on ${q.preset}: a room there has only what its lamps throw straight.`, { inline: true }),
      toggle('Bounced light', state.bounce, (v) => { state.bounce = v; dress(); told(); }, { hint: 'Off, the room as the game has it today.' }),
      toggle('Show it alone', state.alone, (v) => { state.alone = v; dress(); told(); }, { hint: 'What comes back off the walls, without what the lamps throw straight.' }),
      select('Lamp', state.lamp, opts(TRIES), (v) => { tryLamp(v); keepRooms(); }),
      slider('Door shut', state.door, [0, 1, 0.01], (v) => { state.door = v; dress(); keepRooms(); }),
      toggle('Window blocked', state.blind, (v) => repaint({ blind: v })),
      select('Walls', state.walls, opts(PAINTS), (v) => repaint({ walls: v })), select("Small room's walls", state.walls2, opts(PAINTS), (v) => repaint({ walls2: v })), select('Floor', state.floor, opts(FLOORS), (v) => repaint({ floor: v })),
      ...st.map((s, i) => row(rooms[i]?.name ?? s.id, s.traced >= 1 ? `${s.points} points, traced in ${(s.ms / 1000).toFixed(1)} s` : `tracing, ${Math.round(s.traced * 100)}%`, { key: `t${s.id}` })),
    ], { tone: 'selection', key: 'bounced' }),
    ...rooms.map((d, i) => group(d.name, [
      slider('Strength', d.strength, [0, 3, 0.05], (v) => { ROOM_CALLS.setRoom({ id: d.id, strength: v }); }, { hint: '1 is as in life.' }),
      ...(['East', 'North', 'Up'] as const).flatMap((n, k) => (['low_m', 'high_m'] as const).map((e) => slider(`${n}, ${e === 'low_m' ? 'from' : 'to'}`, d[e][k], [-1, 8, 0.01], (v) => { const c = [...d[e]] as Vec3; c[k] = v; const w = ROOM_CALLS.setRoom({ id: d.id, [e]: c }); if (!w.ok) say(w.refused!.join()); }, { suffix: 'm' }))),
      button('Find its walls again', () => { void findRoom([0, 1, 2].map((k) => (d.low_m[k] + d.high_m[k]) / 2) as Vec3); }),
    ], { key: d.id, open: false } as Parameters<typeof group>[2])),
  ];
}
/** the lamp shed: one of each lamp */
function showLamps(): void {
  book.load({ version: 1, lights: [], models: {}, entities: [], roads: {} });
  book.held = true;
  answer(book.place(SHOWN.map(({ kind, on, out, set: s }) => ({ kind, ...spotFor(kind, { point: T(on), normal: T(out) }), ...s }))));
  book.held = false;
}
function start(): void { if (roomSet) { book.load({ version: 1, lights: [], models: {}, entities: [], roads: {} }); tryLamp('recessed'); return; } if (lampSet) { showLamps(); return; } book.load({ version: 1, lights: [], models: structuredClone(MODELS), entities: structuredClone(ENTITIES), roads: structuredClone(ROADS) }); book.held = true; book.place(START); book.held = false; pick([]); }

/** GPU and CPU time a frame, the lights on against off in turns, many frames a sample with a wait for the card at its end */
async function cost(o: { rounds?: number; frames?: number; lamps?: boolean } = {}): Promise<Record<string, number>> {
  const { rounds = 9, frames: n = 24 } = o, gl = renderer.getContext(), px1 = new Uint8Array(4), all = book.defs(), out: Record<string, number[]> = {};
  const plain = all.slice();
  for (let i = 0; i < plain.length; i += DEF) { plain[i + 3] = plain[i + 3] === 1 || plain[i + 3] === 5 ? 1 : 0; plain[i + 20] = 0; plain[i + 29] = 0; plain[i + 32] = 0; }
  const noShadow = all.slice();
  for (let i = 0; i < all.length; i += DEF) noShadow[i + 29] = 0;
  const kinds: Record<string, () => void> = { none: () => lights.setPlaced('placed', null), points: () => lights.setPlaced('placed', plain), shapes: () => lights.setPlaced('placed', noShadow), full: () => lights.setPlaced('placed', all) };
  if (q.lightShadows) kinds.redrawn = kinds.full;
  if (o.lamps) {
    // (the lamps against the plain lit faces they stand in for, those timed twice: how far two timings of one thing differ)
    const bare = all.slice();
    for (let i = 0; i < all.length; i += DEF) bare[i + 33] = 0;
    for (const k of Object.keys(kinds)) delete kinds[k];
    Object.assign(kinds, { bare: () => lights.setPlaced('placed', bare), lamps: () => lights.setPlaced('placed', all), again: () => lights.setPlaced('placed', bare) });
  }
  const sync = (): void => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px1); renderer.resetState(); };
  const names = Object.keys(kinds);
  for (let r = 0; r <= rounds; r++) for (let k = 0; k < names.length; k++) {
    const name = names[(k + r) % names.length];
    kinds[name]();
    for (let i = 0; i < 12; i++) draw(0.016);
    sync();
    const t = performance.now();
    for (let i = 0; i < n; i++) { if (name === 'redrawn') lights.touch(personAt, 200); draw(0.016); }
    sync();
    if (r) (out[name] ??= []).push((performance.now() - t) / n);
    await new Promise((d) => { setTimeout(d, 10); });
  }
  changed();
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, +v.sort((a, b) => a - b)[v.length >> 1].toFixed(3)]));
}

async function main(): Promise<void> {
  if (room && !params.has('fresh')) try { const k = JSON.parse(localStorage.getItem(`${KEPT}-rooms`) ?? 'null') as ({ rooms: RoomDoc[] } & Partial<typeof state>) | null; if (k) { const { rooms: r, ...s } = k; rooms = r; Object.assign(state, s); } } catch (e) { console.error(e); }
  if (room) { dress(); sceneOf(); lights.rooms?.setRooms(rooms); if (lights.rooms) lights.rooms.heard = told; }
  size(); skyLight(); grade();
  wet.value = state.wet;
  const kept = params.has('fresh') ? null : localStorage.getItem(KEPT);
  try { if (kept) book.load(JSON.parse(kept) as SavedLights); else start(); } catch (e) { console.error(e); start(); say('What this browser kept could not be read: started again.'); }
  look(...(VIEWS[params.get('view') ?? ''] ?? (roomSet ? VIEWS.Room : lampSet ? VIEWS['Lamp shed'] : VIEWS.Compound)));
  if (ui) createRoot(document.getElementById('pg-panel')!).render(<Side />);
  if (params.get('hold') !== '1') requestAnimationFrame(loop);
  if (params.get('person') !== '0') await somebody().catch((e: unknown) => { console.error(e); say('Nobody came: Adam\'s kit did not load.'); });
}
/** somebody in the yard, from Adam's kit as it is */
async function somebody(): Promise<void> {
  const [{ HumanKit }, { PRESET_OUTFITS, presetItems, wardrobeOf }] = await Promise.all([import('../human/spawn'), import('../human/wardrobe/look/library')]);
  const kit = await HumanKit.load({ pool: 1 });
  const arch = await fetch(new URL('archetypes.json', kit.packUrl)).then((r) => r.json() as Promise<{ variants: Variant[] }>);
  const dna = structuredClone(arch.variants.find((v) => v.band === 'adult' && v.sex === 'f')!.dna);
  dna.hair = { ...dna.hair, slot: '', style: 'feed-in-cornrows' };
  dna.wardrobe = wardrobeOf(dna, { items: presetItems(PRESET_OUTFITS[0], kit.library, { age: dna.body.age, sex: dna.body.sex }) });
  const h = await kit.spawn(dna, { ladder: q.preset === 'low' ? 3 : q.preset === 'medium' ? 2 : 1, id: 'lights' });
  h.setFace({ idle: true });
  h.object.position.copy(T(set.person.at));
  h.object.rotation.y = Math.PI - (set.person.faces * Math.PI) / 180;
  h.object.traverse((o) => { o.castShadow = true; });
  personAt.copy(h.object.position).setY(0.9);
  scene.add(h.object);
  person = h;
}
const ready = main();
ready.catch((e: unknown) => { console.error(e); say(e instanceof Error ? e.message : String(e), 60); });
Object.assign(window, { __lights: { ready, room, tryLamp, roomCalls: ROOM_CALLS, renderTarget: class extends THREE.WebGLRenderTarget { constructor(w: number, h: number) { super(w, h, { type: THREE.FloatType }); } }, rooms: () => lights.rooms, findRoom, book, lights, scene, camera, renderer, info: renderer.info, views: Object.keys(VIEWS), look, view: (n: string) => look(...VIEWS[n]), pick, cost, state, handles: () => grips.map((g) => { const c = px(g.at, view); return { id: g.id, x: c?.[0], y: c?.[1] }; }), badges: () => shownNow, person: () => person,
  draw: (n = 1) => { for (let i = 0; i < n; i++) draw(0.016); if (ui) overlay(); },
  set: (o: Partial<typeof state>) => { Object.assign(state, o); lights.lux = state.lux; wet.value = state.wet; dress(); if (o.walls ?? o.walls2 ?? o.floor ?? o.blind) sceneOf(); skyLight(); grade(); changed(); } } });
