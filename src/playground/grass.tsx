// The grass on a page of its own (playground/grass.html, dev only; docs/worklog/grass-session.md): the game's own
// terrain shader, blades and patches' map (src/render/terrain.ts, grass.ts, turfMap.ts) on a flat field, so a setting
// is seen with nothing else in the way. One field of grass, as the editor places one (a grass patch: its outline and
// nodes), on bare earth; the panel is that field's settings, so what is changed there changes all the grass (Kobina,
// 20 Dec 2026: "I expect that settings will be for a given field of grass ... where is the bounding path and node").
// Its nodes are picked by a click (Ctrl or Cmd adds and takes out, Shift picks a run along the outline: the editor's
// rule) and dragged; a double click on the outline adds one, Delete takes the picked ones out. Kept in this browser only.
//   ?q=<preset>&qset=...   as in the game     &view=<name>   one of VIEWS     &ui=0   the field alone     &ground=0   plain earth
// The settings are the editor's own (src/editor/panels/grassSettings.ts).
// The HUD (top left): the frame's numbers and the view's, four times a second; it and the panel fold to their heads (kept).
// window.__grass: { ready, set([field]), patches(): [field], look(cam, to), views } for tools/grass/playshots.mjs
import { useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowLeft, ChevronDown, ChevronUp, Gauge, Sprout } from 'lucide-react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { getQuality } from '../core/quality';
import { initGround } from '../gen/groundKernel';
import { nodeBounds, slopeMips } from '../gen/terrainMaps';
import type { HeightGrid, TerrainData } from '../gen/terrainSampler';
import { defaultGrass, edgeText, grassOf, patchCells, patchesIn, type GPt, type GrassPatchRec, type GrassRec } from '../grass/settings';
import { GrassBlades } from '../render/grass';
import { grassWindSync } from '../render/grassGlsl';
import { GroundPaint } from '../render/groundPaint';
import { loadKtx2 } from '../render/ktx2';
import type { SharedUniforms } from '../render/materials';
import { TerrainRenderer } from '../render/terrain';
import { TurfMap, setGrassDry, turfRows } from '../render/turfMap';
import { grassCounts, grassMowing, grassReach, grassSettings } from '../editor/panels/grassSettings';
import { Panel } from '../editor/ui/panel/Panel';
import { button, buttons, group, note, row, section, select, slider, type Items } from '../editor/ui/panel/items';
import '../editor/ui/carsLibrary.css';
import './playground.css';
import '@sculptor/styles.css';
import '../editor/editor.css';

const params = new URLSearchParams(location.search), q = getQuality(params);
const canvas = document.getElementById('pg-view') as HTMLCanvasElement, svg = document.getElementById('gr-lines') as unknown as SVGSVGElement;
const say = (t: string) => { document.getElementById('pg-note')!.textContent = t; };

// ---- the field (its state: what the panel and the lines show)
const box = (x: number, y: number, w: number, h: number): GPt[] => [[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]];
const fresh = (): GrassPatchRec => ({ id: 'field', name: 'Grass field', kind: 1, ring: box(0, 62, 68, 105), orig: [], fullness: 1, edge: [0, 0, 0, 0], rec: defaultGrass() });
const KEY = 'accra.grassPlayground.field', KEY_ALL = 'accra.grassPlayground.all';
// (the grass the field is not: none, its ground earth. `all` keeps only what is the same for all grass: the reach)
// (the ground's picture over plain earth: 1 all of it, 0 none, the blades over bare earth)
let all = defaultGrass(), groundOp = params.get('ground') === '0' ? 0 : 1;
let showGround: () => void = () => {};
// (picked: its outline and nodes drawn, its settings in the panel; a click in it picks it, outside or Escape unpicks)
let field = fresh(), picked = true, nodes: number[] = [], last = -1, version = 0;
try { const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as GrassPatchRec | null; if (s && Array.isArray(s.ring) && s.ring.length >= 3 && params.get('ui') !== '0') field = { ...fresh(), ...s, rec: grassOf(s.rec) }; } catch { /* (a fresh one) */ }
try { const s = JSON.parse(localStorage.getItem(KEY_ALL) ?? 'null') as { rec?: GrassRec } | null; if (s && params.get('ui') !== '0') all = grassOf(s.rec); } catch { /* (the defaults) */ }
// (the ground switch is not kept: off, a fresh load showed only blades over brown, and read as broken)
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(field)); localStorage.setItem(KEY_ALL, JSON.stringify({ rec: all })); } catch { /* (not kept) */ } };
const listeners = new Set<() => void>();
let lay: () => void = () => {};
const changed = (ground = true) => {
  version++;
  for (const f of listeners) f();
  if (!ground) return;
  lay();
  keep();
};
const edit = (f: (p: GrassPatchRec, r: GrassRec) => void) => { field.rec ??= defaultGrass(); f(field, field.rec); changed(); };
const editAll = (f: (r: GrassRec) => GrassRec) => { all = f(structuredClone(all)); changed(); };
const area = (l: GPt[]): number => Math.abs(l.reduce((s, [x, y], i) => { const [u, v] = l[(i + 1) % l.length]; return s + x * v - u * y; }, 0)) / 2;

function items(): Items {
  const view = group('View', [
    slider('Ground texture', Math.round(groundOp * 100), [0, 100, 5], (v) => { groundOp = v / 100; showGround(); changed(false); }, { suffix: '%', hint: 'How much of the ground\'s own grass picture shows under the blades: 0% plain bare earth' }),
    buttons(...Object.keys(VIEWS).map((k) => button(k, () => look(...VIEWS[k])))),
    row('In view at eye level', `about ${grassCounts({ ...(field.rec ?? defaultGrass()), reach: all.reach }, q).blades.toLocaleString()} blades`),
    select('Quality', q.preset, ['low', 'medium', 'high', 'ultra'].map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1) })), (v) => { params.set('q', v); location.search = params.toString(); }),
  ], { key: 'grass-view' });
  if (!picked) return [group('Grass field', [note('No field picked. Click in the grass field to pick it.', { inline: true })], { key: 'grass-pg' }), view];
  const p = field, r = p.rec ?? defaultGrass(), ring = p.ring, on = nodes.length ? nodes : ring.map((_, i) => i);
  const lv = ring.map((_, i) => p.edge?.[i] ?? 0), at = nodes.length ? (nodes.length === 1 ? 'this node' : `the ${nodes.length} nodes`) : 'all round';
  const edge = (k: number) => edit((x) => { x.edge = ring.map((_, i) => (on.includes(i) ? k : x.edge?.[i] ?? 0)); });
  const change = (f: (x: GrassRec) => GrassRec) => edit((x) => { x.rec = f(structuredClone(x.rec ?? defaultGrass())); });
  const none = q.grassBlades === 0 && note('Blades are drawn on High and Ultra; on this quality the ground\'s grass shader shows the grass.', { inline: true });
  return [
    group('Grass field', [
      none,
      note('Every setting here is this field\'s: all the grass you see. Click a node to pick it (Ctrl or ⌘ adds, Shift picks a run), drag it to move it, double-click the outline to add one, Delete to take the picked out. A click outside the field or Escape unpicks it.', { inline: true }),
      row('Field', `${Math.round(area(ring)).toLocaleString()} m², ${ring.length} nodes`),
      section('Edge', [
        row('Edge', edgeText(lv)),
        slider('Sharpness', Math.round(Math.max(...on.map((i) => lv[i])) * 100), [0, 100, 5], (v) => edge(v / 100), { suffix: '%' }),
        buttons(button(`Natural, ${at}`, () => edge(0)), button(`Sharp, ${at}`, () => edge(1))),
      ]),
      slider('Fullness', Math.round((p.fullness ?? 0.8) * 100), [0, 100, 5], (v) => edit((x) => { x.fullness = v / 100; }), { suffix: '%', hint: 'How much of the ground in its outline grows grass' }),
      grassMowing(r, change),
      ...grassSettings(r, q, change, false),
      section('Reach', grassReach(all, q, editAll), { open: false }),
      buttons(
        button('Reset to defaults', () => change(() => defaultGrass()), { title: 'Every grass setting of the field back to the defaults: wild grass' }),
        button('Start again', () => { field = fresh(); all = defaultGrass(); nodes = []; changed(); }, { title: 'The field\'s outline and settings as they first were' })),
    ], { key: 'grass-pg' }),
    view,
  ];
}
// ---- folding the panel and the HUD (kept in this browser); the view takes the page while the panel is folded
const KEY_FOLD = 'accra.grassPlayground.fold';
const fold = { panel: false, hud: false };
try { Object.assign(fold, JSON.parse(localStorage.getItem(KEY_FOLD) ?? '{}')); } catch { /* (both open) */ }
let resize: () => void = () => {};
const setFold = (k: keyof typeof fold) => {
  fold[k] = !fold[k];
  try { localStorage.setItem(KEY_FOLD, JSON.stringify(fold)); } catch { /* (not kept) */ }
  document.body.classList.toggle('pg-wide', fold.panel);
  if (k === 'panel') resize();
  version++; hudVersion++;
  for (const f of listeners) f();
  for (const f of hudListeners) f();
};
const Fold = ({ k, what }: { k: keyof typeof fold; what: string }) => (
  <button className="veh-ghost" title={fold[k] ? `Show ${what}` : `Fold ${what}`} aria-expanded={!fold[k]} onClick={() => setFold(k)}>
    {fold[k] ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
  </button>
);

function GrassPanel() {
  useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, () => version);
  return (
    // (clay: the editor's controls' tokens and type are scoped to it: src/editor/vendor/sculptor/styles.css)
    <aside className={`clay pg-panel veh-float${fold.panel ? ' pg-folded' : ''}`} aria-label="Grass playground">
      <div className="veh-float-head pg-head">
        <a className="pg-home" href="/playground.html" title="Back to every playground"><ArrowLeft size={14} /> Home</a>
        <span className="pg-title"><Sprout size={14} /> Grass</span>
        <Fold k="panel" what="the settings" />
      </div>
      {!fold.panel && <div className="veh-float-body"><Panel body items={items()} /></div>}
    </aside>
  );
}

// ---- the HUD: the frame's numbers (taken in frame(), no allocation there) and the view's, shown four times a second
const RING = 120, gaps = new Float32Array(RING), cpus = new Float32Array(RING), sorted = new Float32Array(RING);
let ringN = 0, ringAt = 0, lastT = 0, shownAt = 0, hudVersion = 0;
const hudListeners = new Set<() => void>();
const hud = { fps: 0, p50: 0, p99: 0, worst: 0, cpu: 0, cpuMax: 0, calls: 0, tris: 0, programs: 0, geos: 0, texs: 0, grassMs: 0, drawn: 0, fields: 0, standIns: 0, gpuMB: 0 };
let blades: GrassBlades | null = null;
const pct = (a: Float32Array, n: number, p: number) => { sorted.set(a); const v = sorted.subarray(0, n); v.sort(); return v[Math.min(n - 1, Math.floor(p * n))]; };
function tick(t: number, cpu: number): void {
  if (lastT) { gaps[ringAt] = t - lastT; cpus[ringAt] = cpu; ringAt = (ringAt + 1) % RING; ringN = Math.min(RING, ringN + 1); }
  lastT = t;
  if (t - shownAt < 250 || !ringN || fold.hud || params.get('ui') === '0') return;
  shownAt = t;
  const n = ringN, src = ringN < RING ? gaps.subarray(0, n) : gaps, cs = ringN < RING ? cpus.subarray(0, n) : cpus;
  hud.p50 = pct(src, n, 0.5); hud.p99 = pct(src, n, 0.99); hud.worst = pct(src, n, 1); hud.fps = 1000 / hud.p50;
  hud.cpu = pct(cs, n, 0.5); hud.cpuMax = pct(cs, n, 1);
  const i = renderer.info;
  hud.calls = i.render.calls; hud.tris = i.render.triangles; hud.programs = i.programs?.length ?? 0; hud.geos = i.memory.geometries; hud.texs = i.memory.textures;
  if (blades) { const st = blades.stats(); hud.grassMs = st.fieldMs; hud.drawn = st.drawn; hud.fields = st.fields; hud.standIns = st.standIns; hud.gpuMB = st.gpuBytes / 2 ** 20; }
  hudVersion++;
  for (const f of hudListeners) f();
}
const Kv = ({ k, v }: { k: string; v: string }) => <div className="kv"><span>{k}</span><b>{v}</b></div>;
const f1 = (v: number) => v.toFixed(1), f2 = (v: number) => v.toFixed(2), big = (v: number) => (v >= 1e6 ? `${(v / 1e6).toFixed(2)} M` : v >= 1e4 ? `${(v / 1e3).toFixed(1)} k` : String(Math.round(v)));
function GrassHud() {
  useSyncExternalStore((f) => { hudListeners.add(f); return () => hudListeners.delete(f); }, () => hudVersion);
  const c = camera.position, tg = controls.target, dx = tg.x - c.x, dy = tg.y - c.y, dz = tg.z - c.z, flat = Math.hypot(dx, dz);
  const heading = ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360, pitch = (Math.atan2(dy, flat) * 180) / Math.PI;
  const pr = renderer.getPixelRatio(), w = Math.round(canvas.clientWidth * pr), h = Math.round(canvas.clientHeight * pr);
  return (
    <aside className={`clay pg-hud veh-float${fold.hud ? ' pg-folded' : ''}`} aria-label="Frame and view">
      <div className="veh-float-head pg-head">
        <span className="pg-title"><Gauge size={14} /> {fold.hud ? `${f1(hud.fps)} fps · ${f2(hud.p50)} ms` : 'Perf and view'}</span>
        <Fold k="hud" what="the numbers" />
      </div>
      {!fold.hud && (
        <div className="pg-hud-body">
          <div className="pg-hud-sec">Frame, last {ringN} frames</div>
          <Kv k="fps (median)" v={f1(hud.fps)} />
          <Kv k="Frame, half / 99% / worst" v={`${f2(hud.p50)} / ${f2(hud.p99)} / ${f2(hud.worst)} ms`} />
          <Kv k="CPU, half / worst" v={`${f2(hud.cpu)} / ${f2(hud.cpuMax)} ms`} />
          <Kv k="Draw calls" v={String(hud.calls)} />
          <Kv k="Triangles" v={big(hud.tris)} />
          <Kv k="Programs / geometries / textures" v={`${hud.programs} / ${hud.geos} / ${hud.texs}`} />
          {blades && <>
            <div className="pg-hud-sec">Grass</div>
            <Kv k="Ground fields remade" v={`${hud.fields}, ${f2(hud.grassMs)} ms each`} />
            <Kv k="Things on it / stand-ins" v={`${hud.drawn} / ${hud.standIns}`} />
            <Kv k="Grass GPU memory" v={`${f1(hud.gpuMB)} MB`} />
          </>}
          <div className="pg-hud-sec">View</div>
          <Kv k="Eye (east, north)" v={`${f1(c.x)}, ${f1(-c.z)} m`} />
          <Kv k="Above the ground" v={`${f2(c.y - H)} m`} />
          <Kv k="Heading / pitch" v={`${Math.round(heading)}° / ${Math.round(pitch)}°`} />
          <Kv k="To the target" v={`${f1(Math.hypot(dx, dy, dz))} m`} />
          <Kv k="Field of view" v={`${Math.round(camera.fov)}° vertical`} />
          <Kv k="Drawn at" v={`${w} × ${h} (${f2(pr)}x), ${q.preset}`} />
          <div className="pg-foot">Half: the median frame. Frame times are capped by the screen's rate (vsync): the CPU line is not. Measure costs with the N-pass tool, not here.</div>
        </div>
      )}
    </aside>
  );
}

// ---- the field: 10 km of level ground 20 m up, all of it grass to the class grid
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
// (three counts a program's units against the fragment stage's limit; the terrain's 17 are legal under the combined
// one, as the game sets it: src/main.ts)
renderer.capabilities.maxTextures = renderer.getContext().getParameter(renderer.getContext().MAX_COMBINED_TEXTURE_IMAGE_UNITS) as number;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.62;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.1, 20000);
scene.background = new THREE.Color(0x9fb9cc);
const sun = new THREE.DirectionalLight(0xfff1dd, 5.5);
sun.position.set(-40, 62, 46);
scene.add(sun, new THREE.HemisphereLight(0xbcd4ee, 0x8a7358, 1.4));
const controls = new OrbitControls(camera, canvas);
controls.maxPolarAngle = Math.PI / 2 - 0.01;
const H = 20;
type V3 = [number, number, number];
/** (east, north, metres up) */
const VIEWS: Record<string, [V3, V3]> = {
  'Corner': [[38, 4, 2], [20, 40, 0]], 'Eye level': [[0, 4, 1.7], [0, 90, 0]], 'Edge': [[35.5, 40, 0.9], [33.5, 43, 0]],
  'In it': [[0, 40, 1.7], [0, 90, 0]], 'From 30 m': [[0, -35, 30], [0, 55, 0]], '25 m up': [[34, 55, 25], [34, 55.1, 0]], '60 m up': [[0, 60, 60], [0, 60.1, 0]], '150 m up': [[0, 50, 150], [0, 50.1, 0]],
};
function look(c: V3, t: V3): void {
  camera.position.set(c[0], H + c[2], -c[1]);
  controls.target.set(t[0], H + t[2], -t[1]);
  controls.update();
}

async function main(): Promise<void> {
  say('Growing the grass…');
  await initGround();
  const flat = (b: number, res: number): HeightGrid => { const n = (2 * b) / res; return { data: new Uint16Array(n * n).fill(H * 10), w: n, h: n, bounds: [-b, -b, b, b], res }; };
  const data: TerrainData = { detail: flat(5120, 40), ring: flat(40000, 1000), hOffset: 0, hStep: 0.1 };
  const maps = { slopeDetail: slopeMips(data.detail, data.hStep), slopeRing: slopeMips(data.ring, data.hStep), nodeBounds: nodeBounds(data), coverRing: { data: new Uint8Array(80 * 80), w: 80, h: 80 } };
  const blank = new THREE.DataArrayTexture(new Uint8Array(8), 1, 1, 2);
  blank.needsUpdate = true;
  const shared: SharedUniforms = { uNight: { value: 0 }, uNightTex: { value: blank }, uGroundRect: { value: new THREE.Vector4(-5120, 5120, 1 / 10240, 1 / 10240) },
    uNightWin: { value: new THREE.Vector4(1, 1, 0, 0) }, uNightSize: { value: 1 }, uHaze: { value: 40000 }, uFadeR: { value: 4000 }, uWet: { value: 0 }, uGrass: { value: new THREE.Vector4(0, 0.4, 0, 1) } };
  const terrain = new TerrainRenderer(data, maps, shared, { value: new THREE.Vector3() }, { mode: 'cdlod', ratio: q.terrainRatio, rings: q.terrainRings, splatFar: q.splatFar, splat: q.splat,
    grass: q.grass, grassCanopy: q.grassCanopy, groundDetail: q.groundDetail, water: false });
  // (the city's colour from the air: one grass green)
  const mac = new THREE.DataTexture(new Uint8Array([104, 112, 66, 255]), 1, 1);
  mac.colorSpace = THREE.SRGBColorSpace;
  mac.needsUpdate = true;
  terrain.setMacro(mac, mac, null);
  scene.add(terrain.object);
  // (bare earth, ground class 1, round the field: only the field grows grass)
  const N = 1024, classes = new Uint8Array(N * N).fill(1);
  terrain.setClasses(classes, N, N);
  const gp = new GroundPaint(classes, N, N, -5120, 5120, -5000, -5000, 500, turfRows(N, q.grassTurf));
  terrain.setPaint(true, gp.texture);
  const turf = gp.turfRows > 0 ? new TurfMap(renderer, gp, q.grassTurf, data.detail.bounds, q.grassBlades > 0) : null;
  if (turf) turf.onNeed = () => terrain.setTurf();
  setGrassDry(all, null);
  // (plain earth in the ground's place: the blades' own look, with none of the ground's grass picture under them)
  // (laid on the ground, drawn over it by a depth offset at 1 - the opacity, alone and opaque at 0. Blended among the
  // opaque draws, after the ground and before the blades (their renderOrder is -8 up, grass.ts), writing no depth: drawn
  // after them it covered the foot of every blade within the offset, all of a 30 mm cut)
  terrain.object.renderOrder = -20;
  const earthMat = new THREE.MeshStandardMaterial({ color: 0x6b5138, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4,
    blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  const earth = new THREE.Mesh(new THREE.PlaneGeometry(10240, 10240).rotateX(-Math.PI / 2), earthMat);
  earth.position.y = H;
  earth.renderOrder = -19;
  scene.add(earth);
  showGround = () => {
    terrain.object.visible = groundOp > 0;
    earth.visible = groundOp < 1;
    const see = groundOp > 0;
    earthMat.blending = see ? THREE.CustomBlending : THREE.NormalBlending;
    earthMat.depthWrite = !see;
    earthMat.opacity = 1 - groundOp;
  };
  showGround();
  const tex = await loadKtx2(renderer, ['ground_albedo.ktx2', 'ground_normal.ktx2', 'ground_orm.ktx2'].map((f) => `${import.meta.env.BASE_URL}textures/${f}`), { repeat: true, color: [true, false, false], aniso: q.texAniso });
  terrain.setGroundTextures(tex.textures[0], tex.textures[1], tex.textures[2]);
  Object.assign((window as unknown as { __grass: object }).__grass, { terrain, shared, paint: gp });
  let grass: GrassBlades | null = null;
  lay = () => {
    const list = patchesIn([field]);
    gp.overlay(patchCells(list, [field.kind], (o) => classes[o], N, N, -5120, 5120));
    turf?.set(list);
    setGrassDry(all, null);
    grass?.set(all);
    grass?.setPatches(list);
  };
  const size = () => {
    const full = params.get('ui') === '0' || fold.panel, w = full ? innerWidth : innerWidth - 408, h = innerHeight;
    canvas.style.right = full ? '0' : ''; canvas.style.width = full ? '100%' : '';
    renderer.setPixelRatio(Math.min(devicePixelRatio, q.pixelRatioCap));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  addEventListener('resize', size);
  resize = size;
  size();
  look(...(VIEWS[params.get('view') ?? ''] ?? VIEWS.Corner));
  renderer.info.autoReset = false;
  const frame = (t: number) => {
    requestAnimationFrame(frame);
    const t0 = performance.now();
    renderer.info.reset();
    controls.update();
    camera.position.y = Math.max(camera.position.y, H + 0.15);
    camera.updateMatrixWorld();
    const agl = camera.position.y - H;
    shared.uGrass.value.x = t / 1000;
    terrain.update(camera, agl);
    turf?.update(camera.position);
    grass?.update(camera, agl);
    grassWindSync();
    renderer.render(scene, camera);
    if (params.get('ui') !== '0') lines();
    tick(t, performance.now() - t0);
  };
  requestAnimationFrame(frame);
  if (q.grassBlades > 0) {
    const g = new GrassBlades({ renderer, scene, camera, q, shared, terrain, groundAt: () => H, sceneTarget: () => null, layer: 0 });
    await g.warm();
    g.setClasses(classes, N, N, -5120, 5120);
    grass = g;
    blades = g;
    Object.assign((window as unknown as { __grass: object }).__grass, { grass: g });
    if (turf) turf.onChange = () => g.groundChanged();
  }
  lay();
  say(q.grassBlades > 0 ? '' : 'This preset draws no blades: the ground\'s grass shader alone.');
}

// ---- the outline and its nodes, over the view; picking and dragging them
const at = new THREE.Vector3();
const onScreen = ([x, y]: GPt): [number, number] | null => { at.set(x, H, -y).project(camera); return at.z > 1 ? null : [((at.x + 1) / 2) * canvas.clientWidth, ((1 - at.y) / 2) * canvas.clientHeight]; };
let drawn = '';
function lines(): void {
  if (!picked) { if (drawn) svg.innerHTML = drawn = ''; return; }
  const p = field, c = p.ring.map(onScreen);
  let s = '';
  c.forEach((a, i) => {
    const j = (i + 1) % c.length, b = c[j], cut = ((p.edge?.[i] ?? 0) + (p.edge?.[j] ?? 0)) / 2;
    if (a && b) s += `<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}" stroke="#fff" stroke-opacity=".8" stroke-width="1.5" ${cut === 1 ? '' : `stroke-dasharray="${(3 + 6 * cut).toFixed(1)} ${(6 * (1 - cut)).toFixed(1)}"`}/>`;
  });
  c.forEach((a, i) => {
    if (!a) return;
    const on = nodes.includes(i), z = 5, look2 = `fill="${on ? '#ffb02e' : '#fff'}" stroke="#111"`;
    // (round where the edge is natural, square where it is sharp)
    s += `<rect x="${(a[0] - z).toFixed(1)}" y="${(a[1] - z).toFixed(1)}" width="${2 * z}" height="${2 * z}" rx="${(z * (1 - (p.edge?.[i] ?? 0))).toFixed(1)}" ${look2}/>`;
  });
  if (s !== drawn) svg.innerHTML = drawn = s;
}
const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -H), hit = new THREE.Vector3();
const groundAt = (e: PointerEvent): GPt | null => {
  ray.setFromCamera(new THREE.Vector2((e.offsetX / canvas.clientWidth) * 2 - 1, 1 - (e.offsetY / canvas.clientHeight) * 2), camera);
  return ray.ray.intersectPlane(plane, hit) ? [hit.x, -hit.z] : null;
};
const within = ([x, y]: GPt, r: GPt[]): boolean => { let on = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) on = !on; return on; };
let drag = -1, down: [number, number] | null = null;
// (before the orbit's own listener: a press on a node holds the camera)
canvas.addEventListener('pointerdown', (e) => {
  down = [e.offsetX, e.offsetY];
  drag = !picked ? -1 : field.ring.findIndex((p) => { const s = onScreen(p); return !!s && Math.hypot(s[0] - e.offsetX, s[1] - e.offsetY) < 10; });
  controls.enabled = drag < 0;
  if (drag >= 0) canvas.setPointerCapture(e.pointerId);
}, { capture: true });
canvas.addEventListener('pointermove', (e) => {
  if (drag < 0 || !down || Math.hypot(e.offsetX - down[0], e.offsetY - down[1]) < 4) return;
  const g = groundAt(e);
  if (!g) return;
  down = [-1e3, -1e3];
  field.ring[drag] = g;
  changed();
});
canvas.addEventListener('pointerup', (e) => {
  const click = !!down && Math.hypot(e.offsetX - down[0], e.offsetY - down[1]) < 4, n = drag;
  down = null;
  drag = -1;
  controls.enabled = true;
  if (!click) return;
  if (n >= 0) {
    if (e.ctrlKey || e.metaKey) nodes = nodes.includes(n) ? nodes.filter((k) => k !== n) : [...nodes, n];
    else if (e.shiftKey && last >= 0) { nodes = []; const c = field.ring.length; for (let k = last; ; k = (k + 1) % c) { nodes.push(k); if (k === n) break; } }
    else nodes = [n];
    if (!e.shiftKey) last = n;
  } else {
    const g = groundAt(e);
    nodes = [];
    last = -1;
    if (g) picked = within(g, field.ring);
  }
  changed(false);
});
// (a double click on the outline: a node there, its edge between its neighbours')
canvas.addEventListener('dblclick', (e) => {
  if (!picked) return;
  const ring = field.ring, m: [number, number] = [e.offsetX, e.offsetY];
  let best = -1, bd = 12, t = 0;
  ring.forEach((a, i) => {
    const sa = onScreen(a), sb = onScreen(ring[(i + 1) % ring.length]);
    if (!sa || !sb) return;
    const dx = sb[0] - sa[0], dy = sb[1] - sa[1], l = dx * dx + dy * dy || 1, u = Math.max(0, Math.min(1, ((m[0] - sa[0]) * dx + (m[1] - sa[1]) * dy) / l));
    const d = Math.hypot(sa[0] + u * dx - m[0], sa[1] + u * dy - m[1]);
    if (d < bd) { bd = d; best = i; t = u; }
  });
  if (best < 0 || t < 0.02 || t > 0.98) return;
  const a = ring[best], b = ring[(best + 1) % ring.length], j = best + 1, ed = field.edge ?? ring.map(() => 0);
  ring.splice(j, 0, [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
  ed.splice(j, 0, ((ed[best] ?? 0) + (ed[(best + 1) % ed.length] ?? 0)) / 2);
  field.edge = ed;
  nodes = [j];
  last = j;
  changed();
});
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && picked && !(e.target as HTMLElement | null)?.closest?.('input, textarea, select')) { picked = false; nodes = []; changed(false); return; }
  if (!picked) return;
  if ((e.key !== 'Delete' && e.key !== 'Backspace') || !nodes.length || (e.target as HTMLElement | null)?.closest?.('input, textarea, select')) return;
  if (field.ring.length - nodes.length < 3) { say('A field keeps three nodes at least.'); setTimeout(() => say(''), 2500); return; }
  const out = new Set(nodes);
  field.ring = field.ring.filter((_, i) => !out.has(i));
  field.edge = (field.edge ?? []).filter((_, i) => !out.has(i));
  nodes = [];
  last = -1;
  changed();
});

const ready = main();
ready.catch((e: unknown) => { console.error(e); say(`The grass did not start: ${e instanceof Error ? e.message : String(e)}`); });
document.body.classList.toggle('pg-wide', fold.panel && params.get('ui') !== '0');
if (params.get('ui') !== '0') createRoot(document.getElementById('pg-panel')!).render(<><GrassHud /><GrassPanel /></>);
(window as unknown as { __grass: unknown }).__grass = { ready, look, views: VIEWS, patches: () => [field], set: (l: GrassPatchRec[]) => { field = l[0] ?? fresh(); nodes = []; changed(); } };
