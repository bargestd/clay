// The shore on a page of its own (playground/shore.html, dev only; docs/research/sea-shore/CONTRACT.md): the game's own
// terrain on Labadi's real beach under the game's plain sky, with nothing else: no city, plants, people, traffic
// or sea simulation, only a still sheet of water at the sea's level, and no sound until a key is pressed (shoreLife.ts) (Kobina, 22 Dec 2026: "test in isolation so not load the
// machine"). Since 24 Dec 2026 the sea on it is the game's own. The sand's kinds as the presets have them (src/shore/settings.ts SHORE_FIELDS), sand patches drawn on the beach and the kinds' own settings, in the editor's panel. Kept in this browser.
//   ?q=<preset>&qset=...   as in the game   &sand=0   the sand as it was   &view=<name>   one of VIEWS   &ui=0   the beach alone
//   &hold=1   draws only when asked (__shore.draw(n)): nothing runs between the shots
// A wrack line and a track are lines: made in front of you, their nodes edited the same way.
//   &wash=0|1|2   no wash; a back-and-forth edge of our own (wasm/accra-shore wash.rs StandIn); the game's sea itself (the default)
// The panel's first groups are what Kobina asked on 24 Dec 2026 to be able to try: rain, drop and lift, the canoe, boats under way, sand
// and water, and the page's time (shoreFive.ts).
//   &life=1   the game's player and a car, a horse, a dog, a goat and a hen, and each mark they tell of drawn (shoreLife.ts)
// Drag to look, W A S D and Q E to move (Shift faster). A click in a patch picks it, a click on a node picks the node (Ctrl or
// ⌘ adds, Shift a run), a drag moves it, a double-click on the outline adds one, Delete takes the picked out.
// window.__shore: { ready, look(x, y, agl, heading, pitch), draw(n), shot(name), views, patches, kinds, set(patches, kinds?),
//   wet(k), sun(elevation, heading), water(on), play(seconds), key(code, down), life, terrain, camera, ground, map }
import { useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowLeft, Waves } from 'lucide-react';
import * as THREE from 'three';
import { getQuality } from '../core/quality';
import { DATA_ROOT, fetchJson, type Manifest } from '../data/manifest';
import { sandKindSettings, sandPatchSettings } from '../editor/panels/sandSettings';
import { beachSettings, printShapeSettings, trackSettings, wrackSettings, splashSettings } from '../editor/panels/shoreLineSettings';
import { Panel } from '../editor/ui/panel/Panel';
import { button, buttons, check, group, note, row, select, slider, toggle, type Items } from '../editor/ui/panel/items';
import { initGround } from '../gen/groundKernel';
import { MeshGround, TerrainSampler, type TerrainData } from '../gen/terrainSampler';
import { setFade } from '../render/fade';
import { GroundPaint } from '../render/groundPaint';
import { loadKtx2 } from '../render/ktx2';
import { DAY_GRADE, Post } from '../render/lighting/post';
import type { SharedUniforms } from '../render/materials';
import { sandU, setSandSparkle } from '../render/shore/sandGlsl';
import { SandMap, sandPlaces } from '../render/shore/sandMap';
import { Sky } from '../render/sky';
import { TerrainRenderer } from '../render/terrain';
import { turfRows } from '../render/turfMap';
import { SAND_KINDS, SHORE_FIELDS, copyKind, freshPatch, kindsOf, kindsToSave, patchOf, withoutKind, type SandKindRec, type SandPatchRec, type SPt } from '../shore/settings';
import { Beach } from '../render/shore/beach';
import { Waders } from '../render/shore/waders';
import { droppedIn } from '../shore/client';
import { SPLASH_POINT, splashOf, type SplashPointRec } from '../shore/splash';
import { beachOf, trackOf, wrackOf, type BeachRec, type TrackRec, type WrackRec } from '../shore/lines';
import { SandNear } from '../shore/near';
import { PRINT_SHAPES, PRINT_SHAPE_MOST, shapesOf, shapesToSave, type PrintShapeRec } from '../shore/prints';
import { shoreNow } from '../shore/clock';
import { Weather } from '../render/weather';
import { setRainWet } from '../render/rainWet';
import { shoreCraft, type ShoreCraft } from './shoreCraft';
import { shoreFive, type ShoreFive } from './shoreFive';
import type { ShoreLife } from './shoreLife';
import { shoreFish, type ShoreFish } from './shoreFish';
import { shoreRide, type ShoreRide } from './shoreRide';
import { shoreSwim, type ShoreSwim } from './shoreSwim';
import type { RealSea } from './shoreSea';
import { BLOWS, BOAT, HOLES_MOST, HULL_HOLE, boatDiff, boatOf, engineOf, holeOf, howSay, loadRange, usualOf, type BoatSet, type HullHoleRec } from '../shore/boats';
import type { AssetPlace } from '../data/worldEdits';
import { castSun } from '../npc/materials';
import type { TerrainMaps, WorldInit, WorldLater, WorldResponse } from '../workers/protocol';
import '../editor/ui/carsLibrary.css';
import './playground.css';
import '@sculptor/styles.css';
import '../editor/editor.css';

const CANOE_AT: readonly [number, number] = [0, -24];
type Pose = [x: number, y: number, agl: number, heading: number, pitch: number];
// (Labadi's beach runs east by north, 75 degrees; inland is 345)
const AL: SPt = [0.966, 0.259], IN: SPt = [-0.259, 0.966], O: SPt = [8998, -5308];
/** `a` metres along the shore and `i` metres inland of the water's edge by La Palm's beach */
const at = (a: number, i: number): SPt => [O[0] + a * AL[0] + i * IN[0], O[1] + a * AL[1] + i * IN[1]];
/** (metres east and north of the city's centre, above the ground, compass heading, pitch) */
const VIEWS: Record<string, Pose> = {
  'Eye level': [...at(0, 24), 1.65, 60, -14], 'Feet': [...at(0, 24), 1.2, 75, -62], 'Wet edge': [...at(0, 8), 1.6, 110, -24], 'Seaward': [...at(0, 34), 1.7, 165, -10],
  'Low sun side': [...at(0, 24), 0.5, 250, -8], 'Oblique 30 m': [...at(-20, 22), 30, 75, -35], '25 m up': [...at(0, 22), 25, 345, -89], '60 m up': [...at(0, 22), 60, 345, -89], '150 m up': [...at(0, 22), 150, 345, -89],
};
const params = new URLSearchParams(location.search), q = getQuality(params), hold = params.get('hold') === '1', ui = params.get('ui') !== '0';
// (the game's own values, on since 25 Dec 2026; the beach as it was before with `sand=0`)
if (params.get('sand') === '0') for (const k of SHORE_FIELDS) q[k] = 0;
const canvas = document.getElementById('pg-view') as HTMLCanvasElement, svg = document.getElementById('gr-lines') as unknown as SVGSVGElement;
const say = (t: string) => { document.getElementById('pg-note')!.textContent = t; };

// ---- what is on the beach (kept in this browser), what is picked
const KEY = 'accra.shorePlayground';
let kinds: SandKindRec[] = kindsOf(undefined), patches: SandPatchRec[] = [], wracks: WrackRec[] = [], tracks: TrackRec[] = [], shapes: PrintShapeRec[] = shapesOf(undefined), points: SplashPointRec[] = [], own: BeachRec = beachOf(undefined), shapeOpen = 'trainer';
/** which of the three lists the picked one is in */
type What = 'patch' | 'wrack' | 'track' | 'splash';
let what: What = 'patch', beach: Beach | null = null, picked = -1, kindOpen = 'trodden', nodes: number[] = [], last = -1, version = 0, seq = 1;
const world0 = { wet: 0, rain: 0, sunEl: 45, sunHd: 215, water: true, sparkle: 1 };
/** what else stands here, a list from each group that puts something down */
const others = new Map<string, AssetPlace[]>();
let five: ShoreFive | null = null, craft: ShoreCraft | null = null, ride: ShoreRide | null = null, swim: ShoreSwim | null = null, angle: ShoreFish | null = null, live: ShoreLife | null = null, stand: { step(dt: number): void; block(): Float32Array | null; time: number } | null = null;
const washOn = Number(params.get('wash') ?? 2);
if (washOn !== 2) q.surf = q.hulls = q.wakes = q.wakeSpray = q.rainLook = 0;
let real: RealSea | null = null;
/** who stands in the water, told to the sea's pass each frame (src/render/shore/waders.ts): him, or his car's two axles, and the horse by her last hoofprint */
let waders: Waders | null = null;
const waderAt = new Float32Array(3);
const wade = (): void => {
  const sea = real?.sea;
  if (!sea || !live || !(q.shoreWater > 0)) return;
  const p = live.player(), m = live.marks, b = p ? real!.block(true) : null, w = (waders ??= new Waders()), how = live.game.where(waderAt);
  if (!w.begin(b, how >= 2)) return;
  const add = (x: number, y: number, round: number): void => w.add(x, ground!.heightAt(x, y), -y, real!.level(x, -y), round);
  const bed = (x: number, z: number): number => ground!.heightAt(x, -z), level = (x: number, z: number): number => real!.level(x, z);
  if (how === 3) w.swims(waderAt[0], waderAt[1], waderAt[2], bed, level);
  else if (how === 2) w.drives(waderAt[0], waderAt[1], waderAt[2], bed, level); else if (p) add(p[0], p[1], 0.9);
  for (let i = m.length - 1, n = 0; i >= 0 && n < 40; i--, n++) if (m[i].what === 2) { add(m[i].x, -m[i].z, 1.8); break; }
  w.end(b, sea.pass.waders);
};
/** the canoe to try things on, on the game's own sea (`wash=2`): how she is, her holes, and what a click on her does */
const canoe: { on: boolean; asset: string; boat: typeof BOAT; holes: HullHoleRec[]; with: keyof typeof STRIKES } = { on: false, asset: 'accra/canoe#18', boat: { ...BOAT }, holes: [], with: 'none' };
/** any open boat there is */
const HULLS = [['accra/canoe-small#1', 'Dugout, 6 m'], ['accra/canoe#18', 'Canoe, 14 m'], ['accra/canoe-large#0', 'Large canoe, 17 m'], ['accra/canoe-largest#0', 'Purse-seine canoe, 21 m'], ['accra/fishing-boat', 'Fishing boat']];
const STRIKES = { none: ['Nothing', null], bullet: ['A bullet', () => BLOWS.bullet()], blow: ['An axe', () => BLOWS.blow()], rock: ['A rock', () => BLOWS.rock(60)], crash: ['A crash', () => BLOWS.crash(150)] } as const;
/** where she is on the water now, and which way: her middle, the way her bow points (x, z of the world) */
const herNow = (): { m: THREE.Matrix4; p: THREE.Vector3; d: THREE.Vector3 } | null => {
  const m = canoe.on ? real?.floods?.stands('canoe') ?? null : null;
  return m && { m, p: new THREE.Vector3().setFromMatrixPosition(m), d: new THREE.Vector3(1, 0, 0).transformDirection(m).setY(0).normalize() };
};
/** `f` as soon as she is there: she is a second or two coming (a button pressed in it did nothing, 24 Dec 2026) */
const whenHer = (f: () => void, tries = 50): void => { if (herNow()) f(); else if (canoe.on && tries > 0) setTimeout(() => whenHer(f, tries - 1), 200); };
/** the eye by her: `on` m along her from her middle, `off` m from it on the side toward the beach, `up` m over the water, looking at her middle there */
const seeHer = (on: number, off: number, up: number): void => {
  const h = herNow();
  if (!h) { const n = five?.sends; whenHer(() => { if (five?.sends === n) seeHer(on, off, up); }); return; }      // (sent elsewhere meanwhile, the eye stays there)
  const s = new THREE.Vector3(h.d.z, 0, -h.d.x);      // (one of her sides: the one the beach is on)
  if (s.x * IN[0] - s.z * IN[1] < 0) s.negate();
  const e = h.p.clone().addScaledVector(h.d, on).addScaledVector(s, off), t = h.p.clone().addScaledVector(h.d, on * 0.35), y = (real?.level(h.p.x, h.p.z) ?? 0);
  five?.free();
  camera.position.set(e.x, y + up, e.z);
  hd = (Math.atan2(t.x - e.x, -(t.z - e.z)) * 180) / Math.PI; pt = (Math.atan2(0.1 - up, Math.hypot(t.x - e.x, t.z - e.z)) * 180) / Math.PI;
  aim();
};
/** a hole in the side of her the eye is on, `over` m over the water there now */
const holeHer = (over: number): void => {
  const f = real?.floods, h = herNow();
  if (!f || !h) { whenHer(() => holeHer(over)); return; }
  const s = new THREE.Vector3(0, 0, 1).transformDirection(h.m), near = s.dot(camera.position.clone().sub(h.p)) > 0, on = 0.44 + 0.12 * ((canoe.holes.length * 0.618) % 1), y = (f.how('canoe')?.down ?? 0) + over;
  // (from her own waterline, as she lies at rest and as low as the water in her has put her: measured from the wave then passing, a hole made on a crest was dry)
  let best = 0, d = 1e9;
  for (let a = 0; a <= 90; a += 1) { const o = Math.abs(f.spot('canoe', on, near ? a : 180 - a)!.at.y - y); if (o < d) { d = o; best = near ? a : 180 - a; } }
  void f.strike(f.spot('canoe', on, best, true)!.at, (STRIKES[canoe.with][1] ?? STRIKES.blow[1])()).then((r) => { if (r) { canoe.holes = r.holes; changed(false); } });
};
let layCanoe: () => void = () => {}, loadLife: () => Promise<void> = () => Promise.resolve();
let lay: () => void = () => {}, light: () => void = () => {}, look: (...p: Pose) => void = () => {};
if (ui) try {
  const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { kinds?: SandKindRec[]; patches?: SandPatchRec[]; wracks?: WrackRec[]; tracks?: TrackRec[]; shapes?: PrintShapeRec[]; points?: SplashPointRec[]; own?: BeachRec } | null;
  if (s) { kinds = kindsOf(s.kinds); patches = (s.patches ?? []).filter((p) => Array.isArray(p.ring) && p.ring.length > 2).map(patchOf); wracks = (s.wracks ?? []).filter((l) => l.pts?.length > 1).map(wrackOf); tracks = (s.tracks ?? []).filter((l) => l.pts?.length > 1).map(trackOf); shapes = shapesOf(s.shapes); points = (s.points ?? []).map(splashOf); own = beachOf(s.own); }
} catch { /* (a bare beach) */ }
const listeners = new Set<() => void>();
const changed = (keep = true) => {
  version++;
  for (const f of listeners) f();
  if (!keep) return;
  lay();
  if (ui) try { localStorage.setItem(KEY, JSON.stringify({ kinds: kindsToSave(kinds), patches, wracks, tracks, shapes: shapesToSave(shapes), points, own })); } catch { /* (not kept) */ }
};
const box = (a: number, i: number, w: number, h: number): SPt[] => [at(a - w / 2, i - h / 2), at(a + w / 2, i - h / 2), at(a + w / 2, i + h / 2), at(a - w / 2, i + h / 2)];
const newId = (p: string) => { let id: string; do id = `${p}${seq++}`; while ([...patches, ...kinds, ...wracks, ...tracks, ...shapes, ...points].some((x) => x.id === id)); return id; };
type Thing = SandPatchRec | WrackRec | TrackRec | SplashPointRec;
const listOf = (w: What): Thing[] => (w === 'patch' ? patches : w === 'wrack' ? wracks : w === 'track' ? tracks : points), sel = (): Thing | undefined => listOf(what)[picked], nodesOf = (t: Thing): SPt[] => ('ring' in t ? t.ring : 'p' in t ? [t.p] : t.pts);
/** the picked one put in place of itself (null: taken out) */
const put = (t: Thing | null): void => { const l = listOf(what).flatMap((x, i) => (i === picked ? (t ? [t] : []) : [x])); if (what === 'patch') patches = l as SandPatchRec[]; else if (what === 'wrack') wracks = l as WrackRec[]; else if (what === 'track') tracks = l as TrackRec[]; else points = l as SplashPointRec[]; if (!t) { picked = -1; nodes = []; } changed(); };
const change = <T extends Thing>(f: (r: T) => void): void => { const t = sel(); if (t) { const c = structuredClone(t) as T; f(c); put(c); } };
const withNodes = (t: Thing, q: SPt[], edge?: number[]): Thing => ('ring' in t ? { ...t, ring: q, ...(edge ? { edge } : {}) } : 'p' in t ? { ...t, p: q[0] } : { ...t, pts: q });
/** a new one, picked */
const add = (w: What, t: Thing): void => { what = w; if (w === 'patch') patches = [...patches, t as SandPatchRec]; else if (w === 'wrack') wracks = [...wracks, t as WrackRec]; else if (w === 'track') tracks = [...tracks, t as TrackRec]; else points = [...points, t as SplashPointRec]; picked = listOf(w).length - 1; nodes = []; changed(); };
/** each kind as a square of its own, side by side on the dry sand (sharp edged, so each is plain), as damp as given */
const allKinds = (damp: number | null = null, side = 7): SandPatchRec[] => kinds.slice(0, 9).map((k, n) => ({ ...freshPatch(`k${n}`, box((n - 4) * (side + 1), 26, side, side)), name: k.name, kind: k.id, edge: [1, 1, 1, 1], damp }));

function items(): Items {
  const t = sel(), p = what === 'patch' ? patches[picked] : undefined, k = kinds.find((x) => x.id === kindOpen) ?? kinds[0];
  const beachPane = group('Beach', [
    ...beachSettings(own, (f) => { own = { ...own }; f(own); changed(); }),
    buttons(...Object.keys(VIEWS).map((n) => button(n, () => look(...VIEWS[n])))),
    slider('Wet all over', Math.round(world0.wet * 100), [0, 100, 5], (v) => { world0.wet = v / 100; light(); changed(false); }, { suffix: '%', hint: 'As rain leaves it: 60% dark and matt, 90% shining, 100% under a film of water' }),
    slider('Sun\'s height', world0.sunEl, [4, 88, 1], (v) => { world0.sunEl = v; light(); changed(false); }, { suffix: '°' }),
    slider('Sun\'s bearing', world0.sunHd, [0, 360, 5], (v) => { world0.sunHd = v; light(); changed(false); }, { suffix: '°' }),
    toggle('Water at the sea\'s level', world0.water, (v) => { world0.water = v; light(); changed(false); }),
    select('Quality', q.preset, ['low', 'medium', 'high', 'ultra'].map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1) })), (v) => { params.set('q', v); location.search = params.toString(); }),
    button(params.get('sand') === '0' ? 'Show the new sand' : 'Show the sand as it was', () => { if (params.get('sand') === '0') params.delete('sand'); else params.set('sand', '0'); location.search = params.toString(); }, { title: 'The game as it is now, from the same page' }),
    toggle('People, animals and a car', !!live, (v) => { if (v) { void loadLife(); return; } params.delete('life'); location.search = params.toString(); }, { hint: 'The game\'s own, and a coloured mark wherever a foot, hoof, paw or tyre touches the sand' }),
    q.shorePrints > 0 && button('Clear prints', () => beach?.prints?.clear(), { title: 'Every print made by walking gone; tracks laid by hand stay' }),
    q.sandKinds === 0 && note('This is the sand as the game has it now: kinds and patches are not drawn.', { inline: true }),
  ], { key: 'shore-beach' });
  const list = group('Sand patches', [
    row('On the beach', patches.length ? patches.map((x) => x.name).join(', ') : 'None: the beach is laid by itself'),
    buttons(
      button('New patch', () => { const g = here(); add('patch', freshPatch(newId('s'), box(g[0], g[1], 8, 6), p)); }, { title: 'A patch of sand in front of you' }),
      button('Every kind, side by side', () => { patches = allKinds(); picked = -1; nodes = []; changed(); }, { title: 'A square of each kind on the dry sand (in place of the patches there)' }),
      !!patches.length && button('Clear', () => { what = 'patch'; patches = []; picked = -1; nodes = []; changed(); })),
    !t && note('Click a patch or a line to pick it. Its nodes drag; a click on one picks it (Ctrl or ⌘ adds, Shift a run), a double-click on the outline adds one, Delete takes the picked out.', { inline: true }),
  ], { key: 'shore-list' });
  const linesPane = group('Lines on the beach', [
    row('Wrack lines', wracks.length ? wracks.map((x) => x.name).join(', ') : 'None'), row('Tracks', tracks.length ? tracks.map((x) => x.name).join(', ') : 'None'),
    buttons(button('New wrack line', () => { const g = here(); add('wrack', wrackOf({ id: newId('w'), name: `Wrack line ${wracks.length + 1}`, pts: [at(g[0] - 6, g[1]), at(g[0] - 2, g[1] + 0.6), at(g[0] + 2, g[1] - 0.4), at(g[0] + 6, g[1] + 0.3)] })); }, { title: 'Weed, shells and rubbish along a line in front of you' }),
      button('New track', () => { const g = here(); add('track', trackOf({ id: newId('t'), name: `Track ${tracks.length + 1}`, pts: [at(g[0] - 6, g[1] - 1), at(g[0], g[1]), at(g[0] + 6, g[1] + 2)] })); }, { title: 'Prints laid by hand in front of you, which stay' }),
      !!(wracks.length + tracks.length) && button('Clear', () => { wracks = []; tracks = []; picked = -1; nodes = []; changed(); })),
  ], { key: 'shore-lines' });
  const both = (r: WrackRec | TrackRec) => buttons(button('Duplicate', () => add(what, { ...structuredClone(r), id: newId(what[0]), pts: r.pts.map(([x, y]): SPt => [x + 2 * IN[0], y + 2 * IN[1]]) })),
    button(r.hidden ? 'Show' : 'Hide', () => change<WrackRec | TrackRec>((c) => { c.hidden = !c.hidden; })), button('Delete', () => put(null)));
  const line = !!t && what === 'wrack' ? group(t.name, [...wrackSettings(t as WrackRec, change), both(t as WrackRec)], { tone: 'selection', key: 'shore-line' })
    : !!t && what === 'track' ? group(t.name, [...trackSettings(t as TrackRec, shapes, change, (id) => { shapeOpen = id; changed(false); }), both(t as TrackRec)], { tone: 'selection', key: 'shore-line' }) : false;
  const spot = points[what === 'splash' ? picked : -1];
  const splashPane = group('Splash points', [
    row('Splash points', points.length ? points.map((x) => x.name).join(', ') : 'None'),
    buttons(button('New splash point', () => { const g = here(); add('splash', splashOf({ ...SPLASH_POINT, ...(points.at(-1) ?? {}), hidden: undefined, id: newId('p'), name: `Splash point ${points.length + 1}`, p: at(g[0], g[1]) })); }, { title: 'Water thrown up in front of you' }),
      !!points.length && button('Clear', () => { points = []; if (what === 'splash') picked = -1; changed(); })),
    q.shoreSplash === 0 && note('Splashes are off here.', { inline: true }),
  ], { key: 'shore-splashes' });
  const splashOne = !!spot && group(spot.name, [...splashSettings(spot, change),
    buttons(button('Duplicate', () => add('splash', { ...spot, id: newId('p'), name: `Splash point ${points.length + 1}`, p: [spot.p[0] + 2 * AL[0], spot.p[1] + 2 * AL[1]] })),
      button(spot.hidden ? 'Show' : 'Hide', () => change<SplashPointRec>((c) => { c.hidden = !c.hidden; })), button('Delete', () => put(null)))], { tone: 'selection', key: 'shore-splash' });
  const sh = shapes.find((x) => x.id === shapeOpen) ?? shapes[0];
  const shape = group('Print shapes', [
    select('Shape', sh.id, shapes.map((x) => ({ value: x.id, label: x.name })), (v) => { shapeOpen = v; changed(false); }),
    ...printShapeSettings(sh, tracks.filter((x) => x.shape === sh.id).length, (f) => { const c = structuredClone(sh); f(c); shapes = shapesOf(shapes.map((x) => (x.id === sh.id ? c : x))); changed(); }, {
      copy() { if (shapes.length >= PRINT_SHAPE_MOST) return; const c = { ...structuredClone(sh), id: newId('print-'), name: `${sh.name} 2`, from: sh.from ?? sh.id }; shapes = [...shapes, c]; shapeOpen = c.id; changed(); },
      remove() { shapes = shapes.filter((x) => x.id !== sh.id); shapeOpen = 'trainer'; changed(); },
      reset() { const m = PRINT_SHAPES.find((x) => x.id === sh.id)!; shapes = shapes.map((x) => (x.id === sh.id ? { ...m } : x)); changed(); },
    }),
  ], { key: 'shore-shapes' });
  const patch = !!p && group(p.name, [
    ...sandPatchSettings(p, kinds, nodes, change, (id) => { kindOpen = id; changed(false); }),
    buttons(button('Duplicate', () => add('patch', { ...structuredClone(p), id: newId('s'), ring: p.ring.map(([x, y]): SPt => [x + 10 * AL[0], y + 10 * AL[1]]) })),
      button(p.hidden ? 'Show' : 'Hide', () => change<SandPatchRec>((c) => { c.hidden = !c.hidden; })),
      button('Delete', () => put(null))),
  ], { tone: 'selection', key: 'shore-patch' });
  const kind = group('Sand kinds', [
    select('Kind', k.id, kinds.map((x) => ({ value: x.id, label: x.name })), (v) => { kindOpen = v; changed(false); }),
    ...sandKindSettings(k, patches.filter((x) => x.kind === k.id).length, (f) => { const c = structuredClone(k); f(c); kinds = kinds.map((x) => (x.id === k.id ? c : x)); changed(); }, {
      copy() { const c = copyKind(kinds, k.id, newId('kind-')); if (c) { kinds = [...kinds, c]; kindOpen = c.id; changed(); } },
      remove() { const w = withoutKind(kinds, patches, k.id); kinds = w.kinds; patches = w.patches; kindOpen = k.from ?? 'loose'; changed(); },
      reset() { const m = SAND_KINDS.find((x) => x.id === k.id)!; kinds = kinds.map((x) => (x.id === k.id ? structuredClone(m) : x)); changed(); },
    }),
  ], { key: 'shore-kinds' });
  const how = canoe.on ? real?.floods?.how('canoe') : null, her = (f: () => void) => { f(); layCanoe(); changed(false); };
  const canoePane = washOn === 2 && q.floodBodies > 0 && group('3. Canoe', [
    !canoe.on && buttons(button('Put a canoe in the water', () => { her(() => { canoe.on = true; }); seeHer(0, 5.2, 1.5); }, { title: 'Off this beach, past the first waves' })),
    canoe.on && select('Which boat', canoe.asset, HULLS.map(([value, label]) => ({ value, label })), (v) => her(() => { canoe.asset = v; canoe.boat = boatOf(undefined, usualOf(v)); canoe.holes = []; })),
    canoe.on && row('How she is', howSay(canoe.holes, how)),
    !!how && how.water > 0.005 && row('Water in her', `${(how.water * 1000).toFixed(0)} litres${how.state >= 2 ? '' : `, ${Math.round(how.full * 100)}% of what she holds`}${how.flow > 0.05 && how.state < 3 ? `; ${how.flow.toFixed(how.flow < 10 ? 1 : 0)} litres a second coming in` : how.flow < -0.5 ? `; ${(-how.flow).toFixed(0)} litres a second going out` : ''}`),
    canoe.on && select('A click on her is', canoe.with, Object.entries(STRIKES).map(([value, [label]]) => ({ value, label })), (v) => { canoe.with = v as typeof canoe.with; changed(false); }),
    canoe.on && slider('Load', canoe.boat.load, loadRange(canoe.asset), (v) => her(() => { canoe.boat.load = v; }), { suffix: ' kg' }),
    canoe.on && slider('Age', Math.round(canoe.boat.age * 100), [0, 100, 5], (v) => her(() => { canoe.boat.age = v / 100; }), { suffix: '%' }),
    canoe.on && !!engineOf(canoe.asset) && check('Engine on', canoe.boat.engine, (v) => her(() => { canoe.boat.engine = v; })), canoe.on && check('Somebody baling', canoe.boat.bail, (v) => her(() => { canoe.boat.bail = v; })),
    canoe.on && buttons(button('Hole her under the water', () => holeHer(-0.22), { title: 'On the side you see, a hand and a half under the waterline, with what is chosen above (an axe where it is nothing)' }),
      button('Hole her just above it', () => holeHer(0.12), { title: 'Dry until she is loaded, heels or meets a wave' })),
    canoe.on && buttons(button('Her side', () => seeHer(0, 5.2, 1.5)), button('Along the waterline', () => seeHer(-2.6, 2.4, 0.45)), button('Look down into her', () => seeHer(-1.2, 1.7, 3.1)), button('From inside, over a seat', () => seeHer(-3.4, 0.2, 1.75)), button('From further off', () => seeHer(-9, 9, 3.4))),
    canoe.on && buttons(
      canoe.holes.some((h) => !h.plug) && button('Board the holes up', () => her(() => { canoe.holes = canoe.holes.map((h) => ({ ...h, plug: true })); })),
      !!canoe.holes.length && button('Mend her', () => her(() => { canoe.holes = []; }), { title: 'Her holes gone; the water in her stays till it is baled' }),
      button('Take her away', () => her(() => { canoe.on = false; canoe.holes = []; }))),
    canoe.on && note(`${canoe.holes.length} of ${HOLES_MOST} holes. What she does comes from her load, her age and her holes, never from chance.`, { inline: true }),
  ], { key: 'shore-canoe' });
  const f = five;
  return [...(f ? [...f.time(), ...f.rain(), ...f.dropping()] : []), canoePane, ...(craft ? craft.items() : []), ...(ride ? ride.items() : []), ...(swim ? swim.items() : []), ...(angle ? angle.items() : []), ...(f ? [...f.boats(), ...f.together()] : []), beachPane, list, patch, linesPane, line, splashPane, splashOne, kind, shape];
}
function ShorePanel() {
  useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, () => version);
  return (
    <aside className="clay pg-panel veh-float" aria-label="Shore playground">
      <div className="veh-float-head pg-head">
        <a className="pg-home" href="/playground.html" title="Back to every playground"><ArrowLeft size={14} /> Home</a>
        <span className="pg-title"><Waves size={14} /> Shore</span>
      </div>
      <div className="veh-float-body"><Panel body items={items()} /></div>
    </aside>
  );
}

// ---- the ground from the game's world worker, which is then stopped
function world(m: Manifest, grade: boolean) {
  const w = new Worker(new URL('../workers/world.worker.ts', import.meta.url), { type: 'module', name: 'world' });
  let put: { data(d: TerrainData): void; maps(m: TerrainMaps): void; classes(c: { classes: Uint8Array; w: number; h: number }): void; fail(e: Error): void };
  const data = new Promise<TerrainData>((ok, no) => { put = { data: ok, fail: no } as typeof put; });
  const maps = new Promise<TerrainMaps>((ok) => { put.maps = ok; });
  const classes = new Promise<{ classes: Uint8Array; w: number; h: number }>((ok) => { put.classes = ok; });
  w.onmessage = (e: MessageEvent<WorldResponse>) => {
    const r = e.data;
    if (r.type === 'terrain') put.data(r.data);
    else if (r.type === 'terrainMaps') put.maps(r.maps);
    else if (r.type === 'ground') { put.classes(r); w.terminate(); }
    else if (r.type === 'error') put.fail(new Error(r.message));
  };
  w.postMessage({ type: 'init', dataRoot: DATA_ROOT, files: { overview: m.files.overview, terrain: m.files.terrain, ground: m.files.ground }, nightFar: 64, grade } satisfies WorldInit);
  w.postMessage({ type: 'ground' } satisfies WorldLater);
  return { data, maps, classes };
}

const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 90000);
let ground: TerrainSampler | null = null, hd = 0, pt = 0;
const aim = () => { camera.rotation.set(THREE.MathUtils.degToRad(pt), THREE.MathUtils.degToRad(-hd), 0, 'YXZ'); };
/** the beach in front of the eye (metres along the shore and inland) */
const here = (): SPt => {
  const a = THREE.MathUtils.degToRad(hd), d = Math.min(12, Math.max(4, camera.position.y)), x = camera.position.x + Math.sin(a) * d - O[0], y = -camera.position.z + Math.cos(a) * d - O[1];
  return [x * AL[0] + y * AL[1], x * IN[0] + y * IN[1]];
};

async function main(): Promise<object> {
  say('Bringing in the beach…');
  const manifest = await fetchJson<Manifest>('manifest.json'), detail = manifest.frame.detail, mf = manifest.files.macro;
  const w = world(manifest, q.grade);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: true, preserveDrawingBuffer: true });
  const gl = renderer.getContext();
  renderer.capabilities.maxTextures = gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS) as number;      // (as the game: src/main.ts)
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  setFade(q.fade, q.splatFar);
  setRainWet(q.rainWet);
  const scene = new THREE.Scene(), blank = new THREE.DataArrayTexture(new Uint8Array(8), 1, 1, 2);
  blank.needsUpdate = true;
  const shared: SharedUniforms = { uNight: { value: 0 }, uNightTex: { value: blank }, uGroundRect: { value: new THREE.Vector4(detail[0], detail[3], 1 / (detail[2] - detail[0]), 1 / (detail[3] - detail[1])) },
    uNightWin: { value: new THREE.Vector4(1, 1, 0, 0) }, uNightSize: { value: 1 }, uHaze: { value: 40000 }, uFadeR: { value: 2000 }, uWet: { value: 0 }, uGrass: { value: new THREE.Vector4(0, 0.4, 0, 1) } };
  const sky = new Sky(renderer, scene, shared);
  sky.fog.near = 9000; sky.fog.far = 40000;
  const post = new Post(renderer, scene, camera, { ao: 0, aoSamples: 16, bloom: false, aa: 'smaa' });
  // (the game's day look: src/render/lighting/index.ts)
  post.setGrade({ ...DAY_GRADE, exposure: 0.62, saturation: 0.92, contrast: 1.04, balance: [0.98, 1, 1.03] });
  if (q.rainWet > 1) void import('../render/poolMirror').then((m) => m.mirrorPools(post.composer, camera)).catch((e: unknown) => console.error('the puddles\' mirror', e));
  const origin = new THREE.Vector3();
  const [data, maps, macro] = await Promise.all([w.data, w.maps, loadKtx2(renderer, [mf.carpetHalf, mf.ringHalf].map((f) => DATA_ROOT + f)), initGround()]);
  const g = ground = new TerrainSampler(data), sm = washOn === 2 ? await import('./shoreSea') : null, bay = sm ? await sm.laySea(g, data, maps, q) : null;
  const terrain = new TerrainRenderer(data, maps, shared, { value: origin }, { mode: 'cdlod', ratio: q.terrainRatio, fine: q.terrainFine, rings: q.terrainRings, splatFar: q.splatFar,
    splat: q.splat, grass: 0, grassCanopy: 0, groundDetail: q.groundDetail, sandKinds: q.sandKinds, sandRelief: q.sandRelief, sandWindow: q.shoreSand, water: washOn === 2 && q.ocean >= 2, seaBed: bay ? q.surf : 0, rainRings: q.rainLook > 0 });
  terrain.u.uBedRelief.value = q.bedRelief;
  terrain.setMacro(macro.textures[0], macro.textures[1], null);
  scene.add(terrain.object);
  // (the sea: a still sheet at its mean level, enough to see where the sand goes under)
  const water = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x3f8f8c, roughness: 0.12, transparent: true, opacity: 0.72, depthWrite: false }));
  water.position.set(9000, 0, 5300);
  scene.add(water);
  const c = await w.classes, turf = turfRows(c.w, q.grassTurf), places = sandPlaces(c.w, c.h, turf, q.grassTurf);
  const gp = new GroundPaint(c.classes, c.w, c.h, detail[0], detail[3], detail[0], detail[1], manifest.frame.chunk, turf + places.rows);
  terrain.setPaint(true, gp.texture);
  const map = q.sandKinds > 0 ? new SandMap(renderer, gp, places.at) : null;
  if (map) map.onNeed = () => terrain.setSandMap();
  const tex = await loadKtx2(renderer, ['ground_albedo.ktx2', q.sandKinds > 0 && q.groundDetail > 0 ? 'ground_normal_sand.ktx2' : 'ground_normal.ktx2', 'ground_orm.ktx2'].map((f) => `${import.meta.env.BASE_URL}textures/${f}`),
    { repeat: true, color: [true, false, false], aniso: q.texAniso });
  terrain.setGroundTextures(tex.textures[0], tex.textures[1], tex.textures[2]);

  const size = () => {
    const wd = ui ? innerWidth - 408 : innerWidth;
    canvas.style.right = ui ? '' : '0'; canvas.style.width = ui ? '' : '100%';
    renderer.setPixelRatio(Math.min(devicePixelRatio, q.pixelRatioCap));
    renderer.setSize(wd, innerHeight, false);
    post.composer.setSize(wd, innerHeight, false);
    camera.aspect = wd / innerHeight; camera.updateProjectionMatrix();
  };
  addEventListener('resize', size);
  size();
  const sandNear = new SandNear(data.coast, (x, y) => gp.classAt(x, y));
  const drawnGround = new MeshGround(g), now = () => ({ kinds, patches, wracks, tracks, shapes, beach: own, splashes: points });
  if (q.sandKinds > 0) beach = new Beach({ q, renderer, scene, shared, terrain, near: sandNear, map: () => Promise.resolve(map), height: (x, y) => g.heightAt(x, y), heights: (xy) => drawnGround.heights(xy), sun: () => sky.sun.position, sea: (on) => (real ? real.block(on) : on ? stand?.block() ?? null : null), water: () => real?.water() ?? null, level: (x, z) => real?.level(x, z) ?? 0, rain: () => world0.rain,
    splash: { view: camera, composer: q.preset === 'low' ? null : post.composer, light: () => sky, fog: () => sky.fog.color } }, now());
  if (map) map.onChange = () => beach?.sandChanged();
  // the wash: a stand-in along the beach's own waterline, or the sea's (shoreSea.ts)
  if (washOn === 1 && q.shorePrints > 0 && data.coast) stand = await (await import('./shoreSea')).standIn(data.coast, O, AL, IN);
  if (sm && bay) real = await sm.realSea(bay, { data, ground: g, terrain, scene, shared, camera, renderer, composer: post.composer, sky, q, manifest, classes: c, splashes: () => beach?.splashes ?? null });
  layCanoe = () => {
    const p = at(CANOE_AT[0], CANOE_AT[1]), her: AssetPlace = { id: 'canoe', asset: canoe.asset, x: p[0], y: p[1], dz: 0, turn: 0.2, scale: [1, 1, 1], boat: boatDiff(canoe.boat, usualOf(canoe.asset)) ?? {} };
    void real?.boats([...(canoe.on ? [her] : []), ...[...others.values()].flat()], canoe.on ? canoe.holes.map((h) => ({ ...h, boat: 'canoe' })) : []);
  };
  if (ui && real) setInterval(() => { if (canoe.on && !document.hidden) changed(false); }, 500);
  await beach?.ready;
  lay = () => beach?.set(now());
  let lit = [3.5, 0.5];
  const weather = new Weather(scene, shared, q.rain, q.rainLook);
  light = () => {
    const e = THREE.MathUtils.degToRad(world0.sunEl), a = THREE.MathUtils.degToRad(world0.sunHd);
    sky.setSunDirection(new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)));
    const k = sky.sun.intensity / 2.5;
    lit = [3.5 * k, 0.5 * sky.fill];
    sky.sun.intensity = lit[0]; sky.hemi.intensity = lit[1]; scene.environmentIntensity = 1;      // (the game's day light: src/render/lighting/index.ts)
    setSandSparkle(q.sandSparkle, renderer.getPixelRatio());
    sandU.uSdG.value.x = world0.wet;
    water.visible = world0.water && !real;
  };
  look = (x, y, agl, heading, pitch) => { five?.free(); camera.position.set(x, g.heightAt(x, y) + agl, -y); hd = heading; pt = pitch; aim(); };
  light();
  lay();
  // (the page opens on what it is about: the sea on the sand, not a dune's back)
  { const v = VIEWS[params.get('view') ?? ''], [x, y] = at(-24, 13); look(...(v ?? (bay ? [x, y, 3.2, 85, -14] as Pose : VIEWS['Eye level']))); }
  let lifeOn: Promise<void> | null = null;
  loadLife = () => (lifeOn ??= (async () => {
    const m = await import('./shoreLife');
    live = m.shoreLife({ scene, renderer, camera, canvas, q, shared, ground: g, manifest, sun: () => sky.sun.position, at, heading: 75, tide: () => terrain.u.uTide.value,
      water: real ? { coast: data.coast, root: DATA_ROOT, sea: () => real!.sea, shore: () => real!.shore, edits: () => ({}) } : undefined,
      craft: real ? { runs: () => real!.runs(), assets: () => real?.assets ?? null, ground: (x, y) => g.heightAt(x, y) } : undefined,
      angling: real ? { scene, renderer, camera, shared, template: async (id) => { layCanoe(); for (let i = 0; i < 200 && !real?.assets; i++) await new Promise((r) => setTimeout(r, 50)); return real?.assets?.template(id) ?? null; }, pictures: q.fishPictures,
        caust: () => terrain.u.uCaust, level: (x, z) => real!.level(x, z), plain: () => (real!.sea ? null : 11.5) } : undefined });
    live.ready.catch((e: unknown) => console.error('who touches the sand', e));
    changed(false);
  })());
  if (params.get('life') === '1' && q.shorePrints > 0) await loadLife();
  const fix = five = shoreFive({ q, scene, renderer, camera, canvas, shared, ground: g, weather, rock: { albedo: tex.textures[0], normal: tex.textures[1] }, beach: () => beach, real, life: () => live, loadLife, at,
    back: (x, y) => [(x - O[0]) * AL[0] + (y - O[1]) * AL[1], (x - O[0]) * IN[0] + (y - O[1]) * IN[1]], look: (...p) => look(...p), eye: (x, y, z, heading, pitch) => { five?.free(); camera.position.set(x, z, -y); hd = heading; pt = pitch; aim(); }, heading: () => hd,
    changed, under, stand: (l) => { others.set('five', l); layCanoe(); }, her: () => { const h = herNow(); return h && { asset: canoe.asset, m: h.m }; } });
  if (real) craft = shoreCraft({ at, ground: (x, y) => g.heightAt(x, y), look: (...p) => look(...p), stand: (l) => { others.set('craft', l); layCanoe(); }, changed, scene, shared, camera, canvas, assets: () => real?.assets ?? null });
  if (real) ride = shoreRide({ at, look: (...p) => look(...p), life: () => live, loadLife, seat: () => fix.seat(), seated: () => fix.hands, free: () => fix.free(), waves: (m) => real!.waves(m), changed, wakes: q.wakes });
  if (real) swim = shoreSwim({ scene, at, ground: (x, y) => g.heightAt(x, y), life: () => live, loadLife, seat: () => fix.seat(), seated: () => fix.hands, free: () => fix.free(), changed });
  if (real) angle = shoreFish({ at, ground: (x, y) => g.heightAt(x, y), life: () => live, loadLife, seat: () => fix.seat(), seated: () => fix.hands, free: () => fix.free(), changed });
  changed(false);

  const v = new THREE.Vector3();
  let clock = shoreNow(), herTold = 0;
  /** a frame: the eye goes on by the wall's clock (`real` s), all else by the shore's, which may be slowed or held (src/shore/clock.ts) */
  const draw = (real_: number) => {
    const now_ = shoreNow(), dt = Math.min(0.1, Math.max(0, now_ - clock));
    clock = now_;
    const p = camera.position, own = !fix.hands, fast = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 6 : 1;
    v.set(axis('KeyD', 'KeyA'), 0, axis('KeyS', 'KeyW')).applyQuaternion(camera.quaternion);
    v.y += axis('KeyE', 'KeyQ');
    const h0 = g.heightAt(p.x, -p.z);
    if (own && v.lengthSq() > 0) { fix.moved(); p.addScaledVector(v, real_ * fast * Math.max(1.6, (p.y - Math.max(h0, 0)) * 0.8)); }
    const h = g.heightAt(p.x, -p.z);
    if (own) p.y = Math.max(p.y, h + 0.15);
    if (canoe.on && (herTold += real_) > 0.5) { herTold = 0; changed(false); }      // (the water in her, as it comes)
    // (the weather's share of the light, on the light as the sun has it)
    sky.sun.intensity = lit[0]; sky.hemi.intensity = lit[1];
    fix.frame(dt, real_);
    weather.overcastLight(sky.sun, sky.hemi, false, dt);
    castSun.value = Math.max(0, (weather.sunShare - 0.3) / 0.7);      // (no sun through a rain cloud, no sun's shadow: gone from half the rain on)
    world0.rain = weather.state.rain;
    // (the rings on the water painted on the ground, the lagoon behind the beach; by the page's own clock, which can be slowed)
    if (q.rainLook > 0) { terrain.setRain(weather.state.rain); terrain.u.uRainOn.value.z = shoreNow() % 3600; }
    const near = Math.min(2, Math.max(0.05, (p.y - Math.max(h, real ? 0 : h)) * 0.12));
    if (Math.abs(near - camera.near) > camera.near * 0.08) { camera.near = near; camera.updateProjectionMatrix(); }
    camera.updateMatrixWorld();
    sky.follow(camera);
    terrain.update(camera, p.y - Math.max(h, 0));
    map?.update(p);
    stand?.step(dt);
    const sand = sandNear.update(p.x, -p.z, p.y - h);
    beach?.update(p, sand);
    void live?.update(dt);
    real?.frame(dt, sky.sun.position, world0.rain, weather.sunShare);
    beach?.wash(p, origin, sand);
    craft?.step(dt);
    live?.game.told();
    if (real) weather.over(real.sea?.pass ?? null);
    wade();
    real?.dip?.before(performance.now() / 1000, weather.sunShare);
    post.render(dt);
    real?.dip?.after();
    if (ui) lines();
  };
  say('');
  if (!hold) {
    let was = performance.now();
    const loop = (t: number) => { requestAnimationFrame(loop); draw(Math.min(0.1, Math.max(0, (t - was) / 1000))); was = t; };
    requestAnimationFrame(loop);
  }
  const tick = () => new Promise((r) => setTimeout(r, 4)), still = () => (!map || map.settled) && (!beach || beach.settled);
  const api = {
    look, views: VIEWS, terrain, camera, ground: g, map, q, renderer, scene, near: sandNear,
    get prints() { return beach?.prints ?? null; }, get beach() { return beach; },
    /** wrack lines, tracks, print shapes, the beach's own weed and shells: what is given, the rest as it is */
    lines(o: { wracks?: (Partial<WrackRec> & { pts: SPt[] })[]; tracks?: (Partial<TrackRec> & { pts: SPt[] })[]; shapes?: PrintShapeRec[]; own?: Partial<BeachRec> }) {
      if (o.wracks) wracks = o.wracks.map((w, i) => wrackOf({ id: `w${i}`, ...w })); if (o.tracks) tracks = o.tracks.map((w, i) => trackOf({ id: `t${i}`, ...w }));
      if (o.shapes) shapes = shapesOf(o.shapes); if (o.own) own = beachOf({ ...own, ...o.own }); picked = -1; nodes = []; changed();
    },
    get wracks() { return wracks; }, get tracks() { return tracks; }, get shapes() { return shapes; },
    /** Splash points (src/shore/splash.ts), and something of `mass` kg gone into the water at `speed` m/s */
    points(l: (Partial<SplashPointRec> & { p: SPt })[]) { points = l.map((r, i) => splashOf({ ...SPLASH_POINT, id: `s${i}`, name: '', ...r })); changed(); }, get splashes() { return beach?.splashes ?? null; },
    drop(p: SPt, mass: number, speed: number, wide: number) { droppedIn(p[0], -p[1], mass, speed, wide); },
    get life() { return live; }, get stand() { return stand; }, get real() { return real; },
    /** canoes (or the open boat `asset`) on the real sea (`wash=2`): each `along` the beach and `out` to sea (m), turned (degrees), with what is wrong with her and her holes (src/shore/boats.ts) */
    async boats(l: { along: number; out: number; turn?: number; n?: number; asset?: string; lift?: number; boat?: BoatSet; holes?: Partial<HullHoleRec>[] }[]) {
      const places = l.map((b, i): AssetPlace => { const p = at(b.along, -b.out); return { id: `boat${i}`, asset: b.asset ?? `accra/canoe#${18 + ((b.n ?? i) % 4)}`, x: p[0], y: p[1], dz: b.lift ?? 0, turn: ((b.turn ?? 0) * Math.PI) / 180, scale: [1, 1, 1], ...(b.boat ? { boat: b.boat } : {}) }; });
      await real?.boats(places, l.flatMap((b, i) => (b.holes ?? []).map((h, k) => holeOf({ id: `h${i}-${k}`, name: '', boat: `boat${i}`, along: 0.5, round: 50, ...HULL_HOLE, seed: i * 7 + k + 1, ...h }))));
    },
    get floods() { return real?.floods ?? null; }, canoe, layCanoe, get five() { return five; }, get craft() { return craft; }, get ride() { return ride; }, get swim() { return swim; }, get angle() { return angle; }, weather,
    get patches() { return patches; }, get kinds() { return kinds; },
    set(l: SandPatchRec[], ks?: SandKindRec[]) { patches = l.map(patchOf); if (ks) kinds = kindsOf(ks); picked = -1; nodes = []; changed(); },
    allKinds, box, at,
    rain(k: number) { fix.pour(k); },
    wet(k: number) { world0.wet = k; light(); changed(false); }, sun(el: number, bearing: number) { world0.sunEl = el; world0.sunHd = bearing; light(); changed(false); },
    water(on: boolean) { world0.water = on; light(); changed(false); },
    /** one frame, `dt` s on (a check that keeps its own clock) */
    frame(dt: number) { draw(dt); },
    /** n frames of a 60th, until the patches' map has settled */
    async draw(n = 1) {
      // (a square of the map comes in between two frames: the picture is the one drawn after the last of them)
      for (let i = 0, fresh = false; i < n || (!fresh && i < 400); i++) { fresh = still(); draw(1 / 60); fresh &&= still(); await tick(); }
    },
    /** draws for `sec` seconds of the clock (the workers keep their own time); a key held down or let go, as the game hears it */
    async play(sec: number) { const end = performance.now() + sec * 1000; for (let was = performance.now(); was < end;) { await tick(); const t = performance.now(); if (t - was < 15) continue; draw(Math.min(0.1, (t - was) / 1000)); was = t; } },
    key(code: string, down: boolean) { dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, bubbles: true })); },
    /** what is drawn, saved by the dev server as <name>.jpg (tools/vite.shore.config.ts) */
    async shot(name: string) { await api.draw(3); await fetch(`/__shot/${name}.jpg`, { method: 'POST', body: canvas.toDataURL('image/jpeg', 0.92) }); return name; },
  };
  return api;
}

// ---- the picked patch's outline and nodes, over the view
const tmp = new THREE.Vector3();
const onScreen = ([x, y]: SPt, of?: Thing): [number, number] | null => { tmp.set(x, of && 'p' in of ? Math.max(0, ground!.heightAt(x, y)) + of.lift : ground!.heightAt(x, y), -y).project(camera); return tmp.z > 1 ? null : [((tmp.x + 1) / 2) * canvas.clientWidth, ((1 - tmp.y) / 2) * canvas.clientHeight]; };
let drawn = '';
function lines(): void {
  const p = sel(), edge = p && 'ring' in p ? p.edge : undefined;
  let s = '';
  // (a mark at each splash point: there is nothing to see between two splashes)
  if (ui) for (const x of points) { const a = x === p ? null : onScreen(x.p, x); if (a) s += `<circle cx="${a[0].toFixed(1)}" cy="${a[1].toFixed(1)}" r="6" fill="#7fd4ff" fill-opacity="${x.hidden ? 0.3 : 0.9}" stroke="#111"/>`; }
  if (p) {
    const c = nodesOf(p).map((n) => onScreen(n, p));
    c.forEach((a, i) => { const b = i + 1 < c.length ? c[i + 1] : what === 'patch' ? c[0] : null; if (a && b) s += `<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}" stroke="#fff" stroke-opacity=".8" stroke-width="1.5"/>`; });
    c.forEach((a, i) => { if (a) s += `<rect x="${(a[0] - 5).toFixed(1)}" y="${(a[1] - 5).toFixed(1)}" width="10" height="10" rx="${(5 * (1 - (edge?.[i] ?? 0))).toFixed(1)}" fill="${nodes.includes(i) ? '#ffb02e' : '#fff'}" stroke="#111"/>`; });
  }
  if (s !== drawn) svg.innerHTML = drawn = s;
}
const ray = new THREE.Raycaster();
/** the ground under the pointer: along its ray to the beach's surface */
const under = (e: MouseEvent, sea = false): SPt | null => {
  ray.setFromCamera(new THREE.Vector2((e.offsetX / canvas.clientWidth) * 2 - 1, 1 - (e.offsetY / canvas.clientHeight) * 2), camera);
  const o = ray.ray.origin, d = ray.ray.direction;
  if (d.y >= -1e-3) return null;
  let t = 0;
  for (let i = 0; i < 24; i++) { const h = ground!.heightAt(o.x + d.x * t, -(o.z + d.z * t)); t += (o.y + d.y * t - (sea ? Math.max(0, h) : h)) / -d.y * 0.9; }
  return [o.x + d.x * t, -(o.z + d.z * t)];
};
const within = ([x, y]: SPt, r: SPt[]): boolean => { let on = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) on = !on; return on; };
const offLine = (p: SPt, a: SPt, b: SPt): number => { const dx = b[0] - a[0], dy = b[1] - a[1], u = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(a[0] + u * dx - p[0], a[1] + u * dy - p[1]); };
const keys = new Set<string>(), axis = (a: string, b: string) => (keys.has(a) ? 1 : 0) - (keys.has(b) ? 1 : 0);
const typing = (e: Event) => !!(e.target as HTMLElement | null)?.closest?.('input, textarea, select');
let drag = -1, down: [number, number] | null = null;
if (ui) {
  addEventListener('keydown', (e) => {
    if (typing(e)) return;
    if (!e.metaKey && !e.ctrlKey) keys.add(e.code);
    const p = sel();
    if (e.key === 'Escape' && p) { picked = -1; nodes = []; changed(false); }
    if ((e.key === 'Delete' || e.key === 'Backspace') && p && 'p' in p) { put(null); return; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && p && nodes.length) {
      const least = what === 'patch' ? 3 : 2;
      if (nodesOf(p).length - nodes.length < least) { say(what === 'patch' ? 'A patch keeps three nodes at least.' : 'A line keeps two nodes at least.'); setTimeout(() => say(''), 2500); return; }
      const keep = <T,>(l: T[]) => l.filter((_, i) => !nodes.includes(i));
      const next = withNodes(p, keep(nodesOf(p)), 'ring' in p && p.edge ? keep(p.edge) : undefined);
      nodes = []; last = -1; put(next);
    }
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());
  canvas.addEventListener('pointerdown', (e) => {
    if (!ground) return;
    canvas.setPointerCapture(e.pointerId);
    down = [e.offsetX, e.offsetY];
    const t = sel();
    drag = t ? nodesOf(t).findIndex((p) => { const s = onScreen(p, t); return !!s && Math.hypot(s[0] - e.offsetX, s[1] - e.offsetY) < 10; }) : -1;
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!down || Math.hypot(e.offsetX - down[0], e.offsetY - down[1]) < 4) return;
    if (down[0] >= 0) { down = [-1e4, -1e4]; return; }
    if (drag < 0) { if (five?.hands) return; five?.moved(); hd -= e.movementX * 0.15; pt = Math.max(-89, Math.min(89, pt + e.movementY * 0.15)); aim(); return; }
    const t = sel(), g = under(e, what === 'splash');
    if (g && t) put(withNodes(t, nodesOf(t).map((r, j) => (j === drag ? g : r))));
  });
  /** the picked patch's outline under the pointer: which side, how far along it, how far off (pixels) */
  const onOutline = (e: MouseEvent): { i: number; t: number } | null => {
    const t = sel(), ring = t ? nodesOf(t) : [];
    let best: { i: number; t: number } | null = null, bd = 12;
    ring.forEach((a, i) => {
      if (what !== 'patch' && i === ring.length - 1) return;
      const sa = onScreen(a), sb = onScreen(ring[(i + 1) % ring.length]);
      if (!sa || !sb) return;
      const dx = sb[0] - sa[0], dy = sb[1] - sa[1], u = Math.max(0, Math.min(1, ((e.offsetX - sa[0]) * dx + (e.offsetY - sa[1]) * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(sa[0] + u * dx - e.offsetX, sa[1] + u * dy - e.offsetY);
      if (d < bd) { bd = d; best = { i, t: u }; }
    });
    return best;
  };
  canvas.addEventListener('pointerup', (e) => {
    const click = !!down && down[0] >= 0, n = drag;
    down = null; drag = -1;
    if (!click || !ground) return;
    if (n >= 0) {
      const c = nodesOf(sel()!).length;
      if (e.ctrlKey || e.metaKey) nodes = nodes.includes(n) ? nodes.filter((k) => k !== n) : [...nodes, n];
      else if (e.shiftKey && last >= 0) { nodes = []; for (let k = last; ; k = (k + 1) % c) { nodes.push(k); if (k === n) break; } } else nodes = [n];
      if (!e.shiftKey) last = n;
    } else {
      if (canoe.on && canoe.with !== 'none' && real?.floods) {
        // (the first of her along the pointer's ray)
        const f = real.floods, blow = STRIKES[canoe.with][1]!();
        ray.setFromCamera(new THREE.Vector2((e.offsetX / canvas.clientWidth) * 2 - 1, 1 - (e.offsetY / canvas.clientHeight) * 2), camera);
        const p = f.along(ray.ray);
        if (p) { void f.strike(p, blow).then((r) => { if (r) { canoe.holes = r.holes; changed(false); } }); return; }
      }
      if (five?.click(e)) return;
      const g = under(e);
      nodes = []; last = -1;
      if (onOutline(e)) { changed(false); return; }      // (on its own outline it stays picked: the first of a double-click)
      // (the one on top: the last laid)
      // (a line before the sand it lies on: within half a metre of it, or half a wrack's width)
      const byLine = (w: What, wide: (r: Thing) => number) => (g ? listOf(w).findLastIndex((r) => !r.hidden && nodesOf(r).some((b, i, l) => i > 0 && offLine(g, l[i - 1], b) < wide(r))) : -1);
      what = 'splash'; picked = points.findLastIndex((r) => { const a = onScreen(r.p, r); return !!a && Math.hypot(a[0] - e.offsetX, a[1] - e.offsetY) < 12; });
      if (picked >= 0) { changed(false); return; }
      what = 'track'; picked = byLine('track', (r) => 0.5 + ((r as TrackRec).count > 1 ? (r as TrackRec).spread / 2 : 0));
      if (picked < 0) { what = 'wrack'; picked = byLine('wrack', (r) => (r as WrackRec).width / 2); }
      if (picked < 0) { what = 'patch'; picked = g ? patches.findLastIndex((p) => !p.hidden && within(g, p.ring)) : -1; }
    }
    changed(false);
  });
  canvas.addEventListener('dblclick', (e) => {
    const p = sel(), at = p && !('p' in p) && onOutline(e);
    if (!at || at.t < 0.02 || at.t > 0.98) return;
    const { i: best, t } = at;
    const c = structuredClone(p), l = nodesOf(c), a = l[best], b = l[(best + 1) % l.length];
    if ('ring' in c && c.edge) c.edge.splice(best + 1, 0, (c.edge[best] + c.edge[(best + 1) % c.edge.length]) / 2);
    l.splice(best + 1, 0, [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
    nodes = [best + 1]; last = best + 1; put(c);
  });
  createRoot(document.getElementById('pg-panel')!).render(<ShorePanel />);
}
document.body.classList.toggle('pg-wide', !ui);

const shore: { ready: Promise<void>; views: typeof VIEWS } = { views: VIEWS, ready: Promise.resolve() };
(window as unknown as { __shore: object }).__shore = shore;
shore.ready = main().then((o) => { Object.defineProperties(shore, Object.getOwnPropertyDescriptors(o)); }, (e: unknown) => { console.error(e); say(`Could not start: ${e instanceof Error ? e.message : String(e)}`); throw e; });
