// The core's list of everything drawn, and the test for who sees it, on a page of their own (playground/core.html, dev only; docs/core/README.md parts 1 and 2): the game's own code
// (src/core/scene, src/render/{mainCull,occlusion,stillMatrices}.ts, wasm/accra-core, wasm/accra-vis) round a made-up street. Left: what the camera sees. Right: the same moment from
// above, each thing's boxes in the colour of what became of them. Nothing here tells the core anything but what a new thing would.
//   ?q=<preset>&qset=seen:0  as in the game   &ui=0  the views alone   &hold=1  draws only when asked (__core.draw())
// window.__core: { ready, drawn, occlusion, state, draw(), prove(), waits(), put(kind), clear(), stats() }
import { useSyncExternalStore, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowLeft, Eye } from 'lucide-react';
import * as THREE from 'three';
import '../editor/ui/carsLibrary.css';
import './playground.css';
import '@sculptor/styles.css';
import '../editor/editor.css';
import { getQuality } from '../core/quality';
import { drawn } from '../core/scene';
import { readShaders } from '../core/scene/corners';
import { CopyStore, copiesReady, fillCopies } from '../core/scene/copies';
import { Panel } from '../editor/ui/panel/Panel';
import { button, buttons, group, note, row, slider, toggle, type Items } from '../editor/ui/panel/items';
import { mainCull } from '../render/mainCull';
import { occlusion } from '../render/occlusion';
import { stillMatrices } from '../render/stillMatrices';
import { viewCull } from '../render/viewCull';
import { SeenShades } from '../render/lighting/seenShades';
import { createSun, type CityShadow } from '../render/lighting/sunShadow';

const params = new URLSearchParams(location.search);
if (!params.has('q')) params.set('q', 'high');
const q = getQuality(params), ui = params.get('ui') !== '0';
const canvas = document.getElementById('pg-view') as HTMLCanvasElement, noteEl = document.getElementById('pg-note')!;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, q.pixelRatioCap)); renderer.autoClear = false;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, 0.1, 2000), above = new THREE.PerspectiveCamera(45, 1, 1, 3000), over = new THREE.Scene();
scene.background = new THREE.Color(0xa9c4dd); scene.add(new THREE.HemisphereLight(0xdde8ff, 0x6b5b45, 2.2));
// (the game's own sun and cascades: src/render/lighting/sunShadow.ts, and what leaves casters out of them)
const sun = createSun(3, 1024), shadow = sun.shadow as CityShadow; sun.color.set(0xfff0d8); sun.intensity = 2.4; sun.position.set(-60, 70, 50).normalize(); scene.add(sun); shadow.far = 400;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
const shades = new SeenShades(shadow); shadow.onCascade = (i) => { mainCull.shadows(i); if (i >= 0) shades.drawing(i); };

// ------------------------------------------------------------------ the street
const mat = (c: number): THREE.MeshLambertMaterial => new THREE.MeshLambertMaterial({ color: c }), cube = new THREE.BoxGeometry(1, 1, 1);
const PAINT = [0xd9c39a, 0xc98f6b, 0xb7c4b1, 0xe0d6c2, 0xa9b7c6].map(mat);
let wallKey = -1;
/** a block of wall (x east, n north, its middle; m), and its faces told as what hides things, as a building chunk's or a compound's are in the game */
function block(x: number, n: number, w: number, d: number, h: number, m: THREE.Material): void {
  const o = new THREE.Mesh(cube, m); o.scale.set(w, h, d); o.position.set(x, h / 2, -n); o.name = 'wall'; scene.add(o);
  const c = [[x - w / 2, n - d / 2], [x + w / 2, n - d / 2], [x + w / 2, n + d / 2], [x - w / 2, n + d / 2]], f: number[] = [];
  c.forEach((a, i) => { const b = c[(i + 1) % 4]; f.push(a[0], a[1], b[0], b[1], 0, h, 0, -1, -1, -1, -1); });
  occlusion.addWalls(wallKey--, new Float32Array(f));
}
const movers: ((t: number) => void)[] = [], put: THREE.Object3D[] = [];
let seed = 5;
const rnd = (): number => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
/** the kinds a new thing comes in, each made with no word to the core but the one that moves its corners in its shader, which says so on that line */
const KINDS: Record<string, { says: string; make: (x: number, n: number) => THREE.Object3D }> = {
  'A plain thing': { says: 'a mesh, by its corners', make: (x, n) => { const o = new THREE.Mesh(new THREE.SphereGeometry(0.9, 24, 16), mat(0x3b82c4)); o.position.set(x, 0.9, -n); return o; } },
  '300 copies': { says: 'one draw, boxed by the square of ground', make: (x, n) => {
    const o = new THREE.InstancedMesh(new THREE.ConeGeometry(0.3, 0.9, 12), mat(0xd9662b), 300), m = new THREE.Matrix4();
    for (let i = 0; i < 300; i++) o.setMatrixAt(i, m.makeTranslation(x + (rnd() - 0.5) * 50, 0.45, -n + (rnd() - 0.5) * 50)); return o; } },
  'One in another': { says: 'a turning arm with a ball on it: found inside its group', make: (x, n) => {
    const g = new THREE.Group(), arm = new THREE.Mesh(cube, mat(0x444a55)), ball = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 12), mat(0xd64545)); arm.scale.set(4, 0.15, 0.15); arm.position.y = 2.4; ball.position.set(2, 2.4, 0);
    g.add(arm, ball); g.position.set(x, 0, -n); movers.push((t) => { g.rotation.y = t; }); return g; } },
  'One that drives': { says: 'boxed again as it goes', make: (x, n) => { const o = new THREE.Mesh(cube, mat(0xe8b93c)); o.scale.set(4.2, 1.4, 1.8); movers.push((t) => { o.position.set(x + Math.sin(t * 0.4) * 45, 0.8, -n); }); return o; } },
  'A shader that sways it': { says: 'its line says /* core: room 1 */', make: (x, n) => sways(x, n, true) },
  'A shader that says nothing': { says: 'kept by its sphere, never by its corners', make: (x, n) => sways(x, n, false) },
};
const clock = { value: 0 };
function sways(x: number, n: number, says: boolean): THREE.Object3D {
  const m = new THREE.MeshLambertMaterial({ color: says ? 0x4e9a4e : 0x8a5fb0, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => { s.uniforms.uT = clock; s.vertexShader = `uniform float uT;\n${s.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed.x += sin(uT * 2.0 + position.y) * position.y * 0.3;${says ? ' /* core: room 1 */' : ''}`); };
  m.customProgramCacheKey = () => `core-sway-${says}`;
  const g = new THREE.PlaneGeometry(1.2, 3, 1, 8); g.translate(0, 1.5, 0); g.computeBoundingSphere(); g.boundingSphere!.radius += 1;
  const o = new THREE.Mesh(g, m); o.position.set(x, 0, -n); return o;
}
function add(kind: string, x?: number, n?: number): THREE.Object3D {
  const f = new THREE.Vector3(); camera.getWorldDirection(f);
  const o = KINDS[kind].make(x ?? camera.position.x + f.x * 12, n ?? -(camera.position.z + f.z * 12)); o.name = kind; scene.add(o); put.push(o); return o;
}
function street(): void {
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), mat(0x8c8377)); ground.name = 'ground'; scene.add(ground);
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) block(-120 + i * 30, s * (17 + rnd() * 3), 16 + rnd() * 8, 14, 5 + rnd() * 11, PAINT[Math.floor(rnd() * 5)]);
  for (const s of [-1, 1]) block(0, s * 52, 230, 0.3, 2.4, PAINT[3]);                       // a compound wall behind them, no higher than a wall is
  const kinds = Object.keys(KINDS);
  for (let i = 0; i < 48; i++) add(kinds[i % kinds.length], (rnd() - 0.5) * 230, (rnd() < 0.3 ? 0 : rnd() < 0.5 ? 1 : -1) * (30 + rnd() * 50) + (rnd() - 0.5) * 6);
}

/** 600 posts from the one store of placed things (src/core/scene/copies.ts), by squares of ground as chunks come in the game: a round one near, a square one beyond 40 m, a flat stone that casts nothing */
const posts = new CopyStore('posts', { own: 3, step: 4 });
{ const own = { color: [0, 3] as [number, number] }, round = new THREE.CylinderGeometry(0.12, 0.16, 2.6, 14), square = new THREE.BoxGeometry(0.26, 2.6, 0.26); round.translate(0, 1.3, 0); square.translate(0, 1.3, 0);
  const a = posts.mesh({ geometry: round, material: mat(0xffffff), name: 'props', casts: true, own }), b = posts.mesh({ geometry: () => square, material: mat(0xffffff), name: 'props', casts: true, own }), c = posts.mesh({ geometry: new THREE.BoxGeometry(0.5, 0.1, 0.5), material: mat(0x333333), name: 'detail_stones' });
  posts.kind(0, { levels: [[a, 40], [b, 1000]], lift: 1.3, ball: 1.4, high: 2.6 }); posts.kind(1, { levels: [[c, 60]], lift: 0, ball: 0.4 });
  let s = 11; const r = (): number => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  for (let k = 0; k < 30; k++) { for (let i = 0; i < 20; i++) { const x = -120 + (k % 6) * 40 + r() * 40, n = -100 + Math.floor(k / 6) * 40 + r() * 40, t = 0.6 + r() * 0.8; posts.put(x, n, 0, r() * 6, t, t, t, 0, r(), r(), 0.2); posts.put(x + 0.6, n, 0, 0, 1, 1, 1, 1); } posts.end(k); } }

// ------------------------------------------------------------------ the two views
const state = { walk: true, turn: 0, boxes: true, list: true, walls: true, shades: true, time: 0, proof: '' };
const lines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false })); lines.frustumCulled = false;
const cone = new THREE.CameraHelper(camera); over.add(lines, cone);
const EDGES = [0, 1, 1, 3, 3, 2, 2, 0, 4, 5, 5, 7, 7, 6, 6, 4, 0, 4, 1, 5, 2, 6, 3, 7], SEEN = [0.2, 0.85, 0.4], BEHIND = [0.95, 0.25, 0.2], ASIDE = [0.95, 0.75, 0.2], EVER = [0.75, 0.75, 0.8];
const eye = new THREE.Frustum(), vp = new THREE.Matrix4(), b3 = new THREE.Box3();
/** every thing's boxes: green where the camera may see it, red behind walls, yellow out of the picture */
function boxes(): void {
  const p: number[] = [], c: number[] = [];
  eye.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  if (state.boxes) drawn.each((o, how) => {
    if (o.name === 'ground') return;
    if (how === 'always') { b3.setFromObject(o); if (!b3.isEmpty()) box([b3.min.x, b3.min.y, b3.min.z, b3.max.x, b3.max.y, b3.max.z], 0, EVER); return; }
    const l = drawn.boxesOf(o); if (!l) return;
    for (let i = 0; i < l.length; i += 7) { b3.min.set(l[i], l[i + 1], l[i + 2]); b3.max.set(l[i + 3], l[i + 4], l[i + 5]); box(l, i, !eye.intersectsBox(b3) ? ASIDE : l[i + 6] ? BEHIND : SEEN); }
  });
  function box(l: ArrayLike<number>, i: number, col: number[]): void { for (const e of EDGES) { p.push(l[i + (e & 1 ? 3 : 0)], l[i + (e & 2 ? 4 : 1)], l[i + (e & 4 ? 5 : 2)]); c.push(...col); } }
  lines.geometry.dispose(); lines.geometry = new THREE.BufferGeometry(); lines.geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); lines.geometry.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
}
let calls = 0, all = 0, cast = 0;
/** the camera's view, as the game draws it; `whole`: with nothing left out */
function eyeView(whole = false): void {
  const w = canvas.width / renderer.getPixelRatio(), h = canvas.height / renderer.getPixelRatio();
  renderer.setViewport(0, 0, w / 2, h); renderer.setScissor(0, 0, w / 2, h); renderer.setScissorTest(true); renderer.clear();
  drawn.enabled = state.list && !whole; renderer.info.reset(); renderer.shadowMap.needsUpdate = true; sun.castShadow = true;
  if (state.shades) shades.ask(camera, sun.position, true); else occlusion.sun = null;
  viewCull.setMargin(state.list && !whole ? q.viewCull || 8 : 0); viewCull.update(camera, sun.position); fillCopies(camera.position);
  shadow.beginFrame(camera, sun.position); mainCull.begin(scene, camera); if (state.shades) shades.choose(camera, true);
  renderer.render(scene, camera); mainCull.end();
}
function draw(dt = 0.016): void {
  state.time += dt; clock.value = state.time; for (const f of movers) f(state.time);
  if (state.walk) { camera.position.set(-110 + ((state.time * 3) % 220), 1.7, 0); state.turn += dt * 0.35; }
  camera.rotation.set(0, state.turn, 0); camera.updateMatrixWorld();
  occlusion.enabled = state.walls; occlusion.update(camera, 1.7);
  eyeView(); calls = renderer.info.render.calls; cast = casters(); all = scene.children.length;
  const w = canvas.width / renderer.getPixelRatio(), h = canvas.height / renderer.getPixelRatio();
  boxes(); above.position.set(camera.position.x, 215, camera.position.z + 90); above.lookAt(camera.position.x, 0, camera.position.z + 4); above.updateMatrixWorld(); cone.update();
  renderer.setViewport(w / 2, 0, w / 2, h); renderer.setScissor(w / 2, 0, w / 2, h); renderer.clear(); scene.updateMatrixWorld(); sun.castShadow = false; renderer.render(scene, above); renderer.render(over, above);
}
function size(): void {
  if (!ui) { canvas.style.right = '0'; canvas.style.width = '100%'; }
  const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight; renderer.setSize(w, h, false);
  camera.aspect = above.aspect = w / 2 / h; camera.updateProjectionMatrix(); above.updateProjectionMatrix();
}
addEventListener('resize', size);
/** the same moment with everything in and with what the core leaves out, at `n` moments of the walk: how many pixels differ (it must be none), and how much was left out */
async function prove(n = 40): Promise<{ views: number; wrong: number; most: number; out: number }> {
  shadow.stagger = false;
  const gl = renderer.getContext(), W = Math.floor(canvas.width / 2), H = canvas.height, a = new Uint8Array(W * H * 4), b = new Uint8Array(W * H * 4), r = { views: n, wrong: 0, most: 0, out: 0 };
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 5; k++) { draw(0.05); await new Promise((f) => { setTimeout(f, 8); }); }
    eyeView(true); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, a); eyeView(); r.out += drawn.last.out; gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, b);
    let d = 0; for (let k = 0; k < a.length; k += 4) if (Math.abs(a[k] - b[k]) > 3 || Math.abs(a[k + 1] - b[k + 1]) > 3 || Math.abs(a[k + 2] - b[k + 2]) > 3) d++;
    if (d) r.wrong++; r.most = Math.max(r.most, d);
  }
  shadow.stagger = true; r.out = Math.round(r.out / n); const drew = waits(); if (!drew) r.wrong++;
  state.proof = !drew ? 'a thing that waits to be drawn was left out' : r.wrong ? `${r.wrong} of ${n} views differ, up to ${r.most} pixels` : `${n} views, not one pixel differs; ${r.out} things left out in each`; told(); return r;
}

/** casters left out of any cascade, by the answer in use */
function casters(): number { return mainCull.unshaded === null && !drawn.unshaded.length ? 0 : drawn.last.none; }
/** The same walk twice, frame by frame, with what is left out and with everything: the far cascades stand for some frames there, as in the game. `turn`: how it looks round (radians a frame) */
async function replay(n = 60, turn = 0.02): Promise<{ frames: number; wrong: number; most: number; noShade: number; again: number }> {
  const gl = renderer.getContext(), W = Math.floor(canvas.width / 2), H = canvas.height, kept: Uint8Array[] = [], forced: boolean[] = [], r = { frames: n, wrong: 0, most: 0, noShade: 0, again: 0 }, t0 = state.time, a0 = state.turn, stale = shadow.stale!;
  n += n & 1; const walk = state.walk; state.walk = false;
  for (const whole of [false, true]) {
    state.time = t0; state.turn = a0; shadow.skipped = true;
    for (let i = 0; i < n; i++) {
      clock.value = state.time += 0.016; for (const f of movers) f(state.time);
      camera.position.set(-90 + i * 0.12, 1.7, Math.sin(i * 0.05) * 1.5); state.turn = a0 + (i < n / 2 ? i * turn : (n - i) * turn * 1.6); camera.rotation.set(0, state.turn, 0); camera.updateMatrixWorld();
      occlusion.enabled = state.walls; occlusion.update(camera, 1.7);
      // (where the first go had to draw every cascade again, the second does: each stands on its own grid of texels)
      let all = false; shadow.stale = whole ? null : (c) => { const s = stale(c); all ||= s; return s; }; if (whole && forced[i]) shadow.skipped = true;
      eyeView(whole); const b = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, b); await new Promise((f) => { setTimeout(f, whole ? 0 : 6); });
      if (!whole) { kept.push(b); forced.push(all); r.noShade += drawn.last.none; if (all) r.again++; continue; }
      const a = kept[i]; let d = 0; for (let k = 0; k < a.length; k += 4) if (Math.abs(a[k] - b[k]) > 3 || Math.abs(a[k + 1] - b[k + 1]) > 3 || Math.abs(a[k + 2] - b[k + 2]) > 3) d++;
      if (d) r.wrong++; r.most = Math.max(r.most, d);
    }
  }
  shadow.stale = stale; state.walk = walk; r.noShade = Math.round(r.noShade / n); return r;
}

/** that the proof can fail: at `n` moments one caster whose shadow may be seen is left out too; how many of them show it */
async function breaks(n = 12): Promise<number> {
  const gl = renderer.getContext(), W = Math.floor(canvas.width / 2), H = canvas.height, a = new Uint8Array(W * H * 4), b = new Uint8Array(W * H * 4), choose = shades.choose.bind(shades); let shown = 0; shadow.stagger = false;
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 5; k++) { draw(0.05); await new Promise((f) => { setTimeout(f, 8); }); }
    eyeView(); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, a);
    shades.choose = (c, l) => { choose(c, l); if (!mainCull.unshaded) return; const off = new Set(mainCull.unshaded.flat()), more: THREE.Object3D[] = []; scene.traverse((o) => { if (o.name === 'wall' && !off.has(o)) more.push(o); }); mainCull.unshaded = mainCull.unshaded.map((l) => [...l, ...more]); };
    eyeView(); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, b); shades.choose = choose; for (let k = 0; k < a.length; k += 4) if (Math.abs(a[k] - b[k]) > 3) { shown++; break; }
  }
  shadow.stagger = true; return shown;
}

/** a thing put there to be drawn once wherever the camera looks, and taken away then (as what is warmed at load is), behind the camera: whether it was drawn (it must be: 30 Dec 2026, 34 of them stood for ever) */
function waits(): boolean {
  let n = 0; const o = new THREE.InstancedMesh(cube, PAINT[0], 1), f = new THREE.Vector3(); camera.getWorldDirection(f); o.setMatrixAt(0, new THREE.Matrix4().makeTranslation(camera.position.x - f.x * 40, 1, camera.position.z - f.z * 40));
  o.frustumCulled = false; o.onAfterRender = () => { n++; }; scene.add(o); eyeView(); eyeView(); o.removeFromParent(); o.dispose(); return n === 2;
}

// ------------------------------------------------------------------ the panel
let version = 0; const hear = new Set<() => void>();
function told(): void { version++; for (const f of hear) f(); }
function items(): Items {
  const s = drawn.stats(), o = occlusion.stats();
  return [
    group('What the colours are', [row('Green', 'the camera may see it: drawn'), row('Red', 'only behind walls: left out'), row('Yellow', 'out of the picture: left out'), row('Grey', 'its place is not known: always drawn')]),
    group('The camera', [toggle('Walks down the street', state.walk, (v) => { state.walk = v; told(); }), slider('Looks (degrees)', Math.round(THREE.MathUtils.radToDeg(state.turn) % 360), [-360, 360, 1], (v) => { state.turn = THREE.MathUtils.degToRad(v); state.walk = false; told(); }) ]),
    group('What is on', [toggle('Leave out what is not seen', state.list, (v) => { state.list = v; told(); }), toggle('Leave out shadows nobody sees', state.shades, (v) => { state.shades = v; told(); }), toggle('Walls hide things', state.walls, (v) => { state.walls = v; told(); }), toggle('Draw the boxes', state.boxes, (v) => { state.boxes = v; told(); })]),
    group('Now', [row('Posts in the store', `${posts.placed}, in the lists ${posts.counts([0, 1, 2])}, in the picture ${posts.seen(0) + posts.seen(1) + posts.seen(2)}`), row('Things in the list', s?.rows ?? 'off'), row('Left out', s?.out ?? 0), row('Draws in the camera’s view', `${calls} of ${s?.rows ?? all}`), row('Shade nothing that is seen', state.shades && state.list ? `${cast} casters` : 'not asked'), row('Boxes', s ? `${s.boxes}, ${s.hidden} behind walls` : 'none'), row('Keeping them', `${s?.keepUs ?? 0} µs a frame`), row('Asking', `${s?.lookUs ?? 0} µs a frame`), row('The walls, in their worker', `${o.ms} ms`)]),
    group('Prove it', [buttons(button('Hold 40 moments against each other', () => { void prove(); })), row('Found', state.proof || 'not asked yet'), note('Each moment is drawn twice, with everything and with what is left out. The two must be the same picture.')]),
    group('Put something new in front of the camera', [...Object.entries(KINDS).map(([k, v]) => row(v.says, <button className="btn" onClick={() => { add(k); told(); }}>{k}</button>)), buttons(button('Take out what was put', () => { clear(); told(); }))]),
  ];
}
function clear(): void { for (const o of put) o.removeFromParent(); put.length = 0; movers.length = 0; }
function Side(): ReactNode {
  useSyncExternalStore((f) => { hear.add(f); return () => hear.delete(f); }, () => version);
  return <aside className="clay pg-panel veh-float" aria-label="What gets drawn">
    <div className="veh-float-head pg-head"><a className="pg-home" href="/playground.html"><ArrowLeft size={13} /> All pages</a><span className="pg-title"><Eye size={14} /> What gets drawn</span></div>
    <div className="veh-float-body"><Panel body items={items()} /></div>
  </aside>;
}

let last = 0, beat = 0;
function loop(t: number): void { draw(Math.min(0.05, (t - last) / 1000)); last = t; if (++beat % 15 === 0) told(); requestAnimationFrame(loop); }
/** as the lighting flags what comes into the game's scene (src/render/lighting) */
const flag = (o: THREE.Object3D): void => o.traverse((x) => { x.receiveShadow = true; x.castShadow = x.name !== 'ground'; });
scene.addEventListener('childadded', (e) => flag(e.child));
async function main(): Promise<void> {
  noteEl.textContent = 'Setting up…'; stillMatrices(scene); if (q.seen > 0) readShaders(renderer);
  await drawn.start(scene, q.seen, renderer); occlusion.start(scene, q.occlusion || 400); occlusion.ground = { heights: (xy) => new Float32Array(xy.length / 2), version: () => 0 }; size(); street(); await copiesReady; scene.add(posts.group);
  for (let i = 0; i < 30; i++) { draw(); await new Promise((f) => { setTimeout(f, 8); }); }
  noteEl.textContent = q.seen > 0 ? 'Left: what the camera sees. Right: the same moment from above.' : 'The list is off (seen:0): everything is drawn.';
  if (ui) createRoot(document.getElementById('pg-panel')!).render(<Side />);
  if (params.get('hold') !== '1') requestAnimationFrame(loop);
}
const ready = main();
declare global { interface Window { __core: unknown } }
window.__core = { ready, drawn, occlusion, state, draw, prove, replay, breaks, waits, shadow, sun, put: add, clear, stats: () => ({ posts: { placed: posts.placed, in: posts.counts([0, 1, 2]), seen: posts.seen(0) + posts.seen(1) + posts.seen(2), ...posts.last }, list: drawn.stats(), walls: occlusion.stats(), calls }) };
