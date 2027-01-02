// What things are made of, on a page of their own (playground/physics.html, dev only; docs/research/physics-properties): a yard
// (physicsSet.ts) where anything can be dropped, struck, thrown, dragged, sunk and walked on, by the engine the game will use
// (wasm/accra-phys/src/matter in a worker, src/matter). Every number is set here, on one thing, every one of its kind or a material,
// by hand or by an agent, through one set of functions (src/matter/doc.ts MatterBook). Nothing of the city. Kobina, 27 Dec 2026:
// "build the playground on all my recommendations"; it is wired into the game and the editor after he has seen it.
//   ?q=<preset>&qset=...  as in the game   &ui=0  the view alone   &view=<name>  one of VIEWS   &fresh=1  not what this browser kept
//   &mute=1  no sound at all   &hold=1  time and draws only when asked (__matter.run(s), __matter.draw())
// window.__matter: { ready, book, hit(id, o), drop(id, m), sink(kind), throwAt(...), rain(v), leave(), back(), look, view(name), run(s), draw(), cost(o), log }
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowLeft, Boxes, Droplets, Footprints, Grab, Hammer, MousePointer2, MoveDown } from 'lucide-react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import '../editor/ui/carsLibrary.css';
import './playground.css';
import '@sculptor/styles.css';
import '../editor/editor.css';
import './lights.css';
import './physics.css';
import { getQuality } from '../core/quality';
import { Panel } from '../editor/ui/panel/Panel';
import { button, buttons, check, custom, group, note, row, section, select, slider, tab, tabs, toggle, type Items } from '../editor/ui/panel/items';
import { BusWriter, SH, type SoundMsg } from '../sound/bus';
import { setSoundOn, soundOn } from '../sound/master';
import { SoundMixer } from '../sound/mixer';
import { MATTER_CAPS } from '../matter/caps';
import { FIELDS, FROM, KEYS, MatterBook, field, type Card, type Fields, type Key, type Level, type SavedMatter, type Value } from '../matter/doc';
import { MatterDraw } from '../matter/draw';
import { fixedBox, matterMaterial, matterUniforms, setGrain } from '../matter/material';
import { EV, EV_REC, POSE, SLOTS, SOFT_ROOM, type Frame, type FromYard, type Lists, type ToYard } from '../matter/protocol';
import { carFor } from './physicsCars';
import { GROUND, TANK, start } from './physicsSet';

const params = new URLSearchParams(location.search);
if (!params.has('q')) params.set('q', 'high');
const q = getQuality(params), ui = params.get('ui') !== '0', held = params.get('hold') === '1', KEPT = 'materials-playground', caps = MATTER_CAPS[q.matter] ?? MATTER_CAPS[3];
const canvas = document.getElementById('pg-view') as HTMLCanvasElement, hud = document.getElementById('ph-hud')!, noteEl = document.getElementById('pg-note')!;
let sayUntil = 0;
const say = (t: string, s = 4): void => { noteEl.textContent = t; sayUntil = performance.now() + s * 1000; };

// ------------------------------------------------------------------ the engine, in its worker
const worker = new Worker(new URL('../workers/matter.worker.ts', import.meta.url), { type: 'module' });
const send = (m: ToYard, t: Transferable[] = []): void => worker.postMessage(m, t);
let asked = 0;
const waits = new Map<number, { done: (r: unknown) => void; fail: (e: Error) => void }>();
const call = (f: string, ...a: unknown[]): Promise<unknown> => new Promise((done, fail) => { waits.set(++asked, { done, fail }); send({ t: 'call', n: asked, f, a }); });
let lists!: Lists, book!: MatterBook, drawn!: MatterDraw, frame: Frame | null = null;
/** the two sets of numbers that go back and forth: one is being filled while the other is drawn */
const spare: { poses: Float32Array; soft: Float32Array }[] = [0, 1].map(() => ({ poses: new Float32Array(SLOTS * POSE), soft: new Float32Array(SOFT_ROOM) }));
let due = 0, clock = 0, waiting = false, onFrame: (() => void) | null = null;
function tick(dt: number): void {
  due += dt;
  if (waiting || !spare.length) return;
  const b = spare.pop()!;
  waiting = true;
  send({ t: 'tick', dt: Math.min(due, 0.06), ...b }, [b.poses.buffer, b.soft.buffer]);
  due = 0;
}
worker.onerror = (e) => { console.error(e.message); say(`The engine stopped: ${e.message}`, 60); };

// ------------------------------------------------------------------ the view
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Number(params.get('dpr')) || Math.min(devicePixelRatio, q.pixelRatioCap));
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.92;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(45, 1, 0.05, 400), orbit = new OrbitControls(camera, canvas);
orbit.maxPolarAngle = Math.PI * 0.497; orbit.maxDistance = 90; orbit.minDistance = 0.4;
orbit.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
const sun = new THREE.DirectionalLight(0xfff0dc, 3.1), hemi = new THREE.HemisphereLight(0xbfd4ea, 0x8a7760, 0.55), SUN = new THREE.Vector3(-0.52, 0.72, 0.62).normalize();
sun.castShadow = true; sun.shadow.mapSize.setScalar(q.preset === 'low' ? 1024 : 2048); sun.shadow.bias = -0.0002; sun.shadow.normalBias = 0.02;
Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 90 });
scene.add(sun, sun.target, hemi);
const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { uS: { value: SUN }, uR: matterUniforms.uRain },
  vertexShader: 'varying vec3 vD; void main() { vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform vec3 uS; uniform float uR; varying vec3 vD; void main() { vec3 d = normalize(vD); float h = max(d.y, 0.0);
    vec3 c = mix(vec3(0.72, 0.76, 0.78), vec3(0.13, 0.30, 0.62), pow(h, 0.55)); c = mix(c, vec3(0.42, 0.45, 0.48) * (0.7 + 0.4 * h), uR * 0.85);
    c += vec3(1.0, 0.8, 0.55) * (pow(max(dot(d, uS), 0.0), 500.0) * 6.0 + pow(max(dot(d, uS), 0.0), 9.0) * 0.16) * (1.0 - uR);
    if (d.y < 0.0) c = mix(c, vec3(0.30, 0.28, 0.26), smoothstep(-0.05, -0.5, d.y)); gl_FragColor = vec4(c, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }` }));
sky.renderOrder = -1;
const FOG = new THREE.Color(0.72, 0.76, 0.78);
scene.fog = new THREE.Fog(FOG, 35, 210);
function sunAndSky(): void {
  const r = state.rain;
  sun.intensity = 3.1 * (1 - 0.8 * r); hemi.intensity = 0.55 + 0.5 * r; FOG.setRGB(0.72, 0.76, 0.78).lerp(new THREE.Color(0.3, 0.32, 0.34), r * 0.8); scene.fog!.color.copy(FOG);
  const g = new THREE.PMREMGenerator(renderer), s = new THREE.Scene(), old = scene.environment;
  s.add(sky.clone());
  const tone = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
  scene.environment = g.fromScene(s, 0, 1, 500).texture; scene.environmentIntensity = 0.75;
  renderer.toneMapping = tone; old?.dispose(); g.dispose();
}
scene.add(sky);
const state = { rain: 0, felt: 0.6, tool: 'pick' as Tool, with: 'saloon', kmh: 40, dropH: 1.2, force: 500, level: 'this' as Level, slow: 1, more: false, sinkKind: 'drum' };
type Tool = 'pick' | 'hit' | 'drop' | 'drag' | 'walk' | 'sink';

// ------------------------------------------------------------------ sound: the game's own mixer, its materials' part
const mixer = params.get('mute') === '1' || !q.sfxVoices ? null : new SoundMixer(0, 0, q.sfxVoices);
let bus: BusWriter | null = null, seed = 1;
mixer?.attach({ sound: (m: SoundMsg) => { bus = m.sab ? new BusWriter(m.sab, true) : null; } }, true);
const V = new THREE.Vector3(), W = new THREE.Vector3();
function hear(set: number, loud: number, hard: boolean, pitch: number, x: number, y: number, z: number): void {
  if (!bus || set < 1) return;
  V.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
  const d = Math.max(0.6, V.length());
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  bus.shot(SH.matter + set, loud, d * 0.45, Math.max(-1, Math.min(1, V.x / d)), seed >>> 8, 0, pitch + (hard ? 10 : 0));
}

// ------------------------------------------------------------------ what happened, in words
interface Blow { text: string; sub: string; share: number; over: boolean; at: number }
const log: Blow[] = [], CODE = ['', 'stands', 'is marked', 'comes off', 'breaks'];
const joule = (j: number): string => (j >= 1e8 ? 'more than anything here' : j >= 9950 ? `${Math.round(j / 1000).toLocaleString()} kJ` : j >= 995 ? `${(j / 1000).toFixed(1)} kJ` : j >= 10 ? `${Math.round(j)} J` : `${j.toFixed(1)} J`);
function blow(e: Float32Array, o: number): void {
  const t = e[o + 4] >= 0 ? book.byN(e[o + 4]) : undefined, k = t && book.kindOf(t.kind), part = k?.parts[e[o + 5]]?.name, mat = lists.mats[e[o + 6]].name, share = e[o + 7], stands = e[o + 8], v = e[o + 9], code = e[o + 10], gives = e[o + 11];
  if (!t && code < 4) return;
  const last = log[0], text = `${k ? k.name + (k.parts.length > 1 ? `, ${part}` : '') : `A piece of ${mat.toLowerCase()}`}: ${CODE[code]}`;
  const b: Blow = { text, share: Math.min(1, share / stands), over: code >= 3, at: performance.now(), sub: `${joule(share)} at ${(v * 3.6).toFixed(0)} km/h. ${stands >= 1e8 ? 'Never breaks' : `${code === 3 ? 'Comes off' : 'Breaks'} at ${joule(stands)}`}${gives > 0.5 && gives < 1e8 ? `, marked at ${joule(gives)}` : ''}.` };
  // (many blows a second: a line for each thing, the worst it took)
  const same = log.find((l) => l.at > b.at - 900 && l.text.split(':')[0] === text.split(':')[0]);
  if (same) { if (b.share > same.share || (b.over && !same.over)) Object.assign(same, b); return; }
  // (a knock that did nothing is told only while nothing more is)
  if (!b.over && last && b.at - last.at < (b.share < 0.02 ? 4000 : 1200)) return;
  log.unshift(b); if (log.length > 5) log.pop();
}
function showLog(): void {
  if (!ui) return;
  hud.innerHTML = log.map((b, i) => `<p class="${i ? 'old' : ''}"><b>${b.text}</b><span class="bar${b.over ? ' over' : ''}" style="display:block"><i style="width:${Math.max(1.5, b.share * 100).toFixed(1)}%"></i></span><small>${b.sub}</small></p>`).join('');
}

// ------------------------------------------------------------------ the yard's fixed things
const water = { mesh: null as THREE.Mesh | null };
function yard(): void {
  const mat = matterMaterial(), glass = matterMaterial(true);
  const add = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, id: string, ground: boolean): void => {
    const n = book.matN(id), m = lists.mats[n], clear = m.look === 5, o = new THREE.Mesh(fixedBox(x0, y0, z0, x1, y1, z1, n, m.hue, m.look, ground), clear ? glass : mat);
    o.receiveShadow = true; o.castShadow = !ground && !clear; scene.add(o);
  };
  for (const [id, w, s, e, n] of GROUND) { add(w, -0.3, -n, e, 0, -s, id, true); void call('floor', book.matN(id), w, -n, e, -s, 0); }
  const [w, s, e, n, h] = TANK, t = 0.06;
  for (const [x0, z0, x1, z1] of [[w - t, -n - t, e + t, -n], [w - t, -s, e + t, -s + t], [w - t, -n, w, -s], [e, -n, e + t, -s]]) { add(x0, 0, z0, x1, h + 0.15, z1, 'tempered', false); void call('wall', book.matN('tempered'), (x0 + x1) / 2, (h + 0.15) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (h + 0.15) / 2, (z1 - z0) / 2); }
  void call('tank', w, 0, -n, e, h, -s);
  const wm = new THREE.MeshStandardMaterial({ color: 0x4f8f93, roughness: 0.04, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false });
  wm.onBeforeCompile = (sh) => { sh.uniforms.uT = waterT; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWw = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uT; varying vec3 vWw;').replace('#include <normal_fragment_maps>', 'if (vWw.y > 0.49) { vec2 p = vWw.xz * 7.0; vec2 g = vec2(cos(p.x * 1.7 + p.y + uT * 1.6) + 0.6 * cos(p.x * 3.9 - p.y * 2.3 + uT * 2.7), cos(p.y * 1.9 - p.x * 0.8 + uT * 1.9) + 0.6 * sin(p.y * 4.1 + p.x * 1.9 - uT * 2.3)) * 0.035; normal = normalize((viewMatrix * vec4(g.x, 1.0, g.y, 0.0)).xyz); }'); };
  water.mesh = new THREE.Mesh(new THREE.BoxGeometry(e - w - 0.004, 1, n - s - 0.004), wm);
  water.mesh.scale.y = h - 0.02; water.mesh.position.set((w + e) / 2, h / 2 + 0.01, -(n + s) / 2); // (clear of the ground, or the two flicker) water.mesh.renderOrder = 2;
  scene.add(water.mesh);
}
const waterT = { value: 0 };

// ------------------------------------------------------------------ picking and doing
let picked = '', part = '', card: Card | null = null, mat = 'sandcrete', matCard: Awaited<ReturnType<MatterBook['material']>> | null = null, openTab = 'one';
const box = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(2, 2, 2)), new THREE.LineBasicMaterial({ color: 0xffb35c, depthTest: false, transparent: true, opacity: 0.9 }));
box.visible = false; box.renderOrder = 10; box.matrixAutoUpdate = false; scene.add(box);
const slotOf = new Map<number, number>();
interface Hit { slot: number; serial: number; root: number; nth: number; at: THREE.Vector3; n: THREE.Vector3; mat: number }
const RAY = new THREE.Raycaster();
function rayAt(e: { clientX: number; clientY: number }): THREE.Ray { const r = canvas.getBoundingClientRect(); RAY.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera); return RAY.ray.clone(); }
async function cast(r: THREE.Ray): Promise<Hit | null> {
  const o = r.origin, d = r.direction, a = await call('pick', o.x, o.y, o.z, d.x, d.y, d.z) as Float32Array;
  return a.length ? { slot: a[0], serial: a[1], root: a[2], nth: a[3], at: r.at(a[4], new THREE.Vector3()), n: new THREE.Vector3(a[5], a[6], a[7]), mat: a[8] } : null;
}
let version = 0;
const hearers = new Set<() => void>(), told = (): void => { version++; for (const f of hearers) f(); };
async function know(): Promise<void> {
  const t = book.get(picked);
  card = t ? await book.card(picked, part) : null;
  matCard = await book.material(mat);
  told();
}
/** whether a part of it was picked, not only the thing: a vehicle is sent at that part, else at the middle */
let aimed = false;
function pick(id: string, p = ''): void {
  picked = id; aimed = !!p; const t = book.get(id); part = t ? p || book.kindOf(t.kind)!.parts[0].name : '';
  if (t) mat = book.materialOf(t, part);
  void know();
}
/** struck by one of the weights, or by a thing of the yard's own: `at` a place on it, `n` the way its face looks */
async function strike(at: THREE.Vector3, n: THREE.Vector3, w = state.with, kmh = state.kmh): Promise<number> {
  const ram = lists.rams.find((r) => r.id === w), kind = ram?.n ?? book.kindOf(w)?.n;
  if (kind === undefined) throw new Error(`Nothing called "${w}" to strike with: see describe()`);
  const v = kmh / 3.6, to = new THREE.Vector3(camera.position.x - at.x, 0, camera.position.z - at.z).normalize();
  let from: THREE.Vector3, vel: THREE.Vector3;
  if (ram?.wheels) {
    // (square on to the face it is sent at, from the side it is looked at)
    const d = Math.hypot(n.x, n.z) > 0.5 ? new THREE.Vector3(n.x, 0, n.z).normalize() : to;
    if (d.dot(to) < 0) d.negate();
    from = at.clone().addScaledVector(d, 5.5 + Math.min(4, v * 0.12)).setY(ram.up); vel = d.multiplyScalar(-v);
  } else if (ram?.id === 'container') { from = at.clone().add(new THREE.Vector3(0, state.dropH + 0.2, 0)); vel = new THREE.Vector3(); }
  else {
    const far = Math.min(6, camera.position.distanceTo(at) * 0.8);
    from = at.clone().addScaledVector(to, far).setY(Math.max(0.5, ram?.up ?? 1.2));
    const d = at.clone().sub(from), flat = Math.hypot(d.x, d.z), sec = flat / Math.max(1, v);
    vel = new THREE.Vector3(d.x / sec, d.y / sec + 4.905 * sec, d.z / sec);
  }
  const s = await call('throw', kind, from.x, from.y, from.z, vel.x, vel.y, vel.z, 0, ram ? 14 : 0) as number;
  if (s < 0) { say('No room for more: put things back first.'); return -1; }
  return s;
}
const nOf = (id: string): number => { const t = book.get(id); if (!t) throw new Error(`Nothing called ${id}`); return t.n; };
const does = {
  /** with: one of describe().hit_with, or a kind */
  async hit(id: string, o: { with?: string; kmh?: number; part?: string } = {}): Promise<boolean> {
    const t = book.get(id); nOf(id);
    const k = book.kindOf(t!.kind)!, p = k.parts.find((x) => x.name === o.part) ?? k.parts[0], a = (t!.turn_deg * Math.PI) / 180, w = o.with ?? state.with, ram = lists.rams.find((r) => r.id === w);
    const c = new THREE.Vector3(...p.at).applyAxisAngle(new THREE.Vector3(0, 1, 0), a).add(new THREE.Vector3(t!.at_m[0], t!.at_m[2], -t!.at_m[1])), n = new THREE.Vector3(0, 0, Math.sign(camera.position.z - c.z) || 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), a);
    // (a vehicle is as wide as most things: sent at one, not at a part of it, it meets it in the middle)
    if (ram?.wheels && !o.part) { let a0 = Infinity, a1 = -Infinity; for (const x of k.parts) { a0 = Math.min(a0, x.at[0] - (x.half[0] || 0)); a1 = Math.max(a1, x.at[0] + (x.half[0] || 0)); } c.add(new THREE.Vector3((a0 + a1) / 2 - p.at[0], 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), a)); }
    const m = Math.min(p.half[2] || 0.1, 1.5); c.addScaledVector(n, m);
    return await strike(c, n, w, o.kmh ?? ram?.kmh ?? 40) >= 0;
  },
  async drop(id: string, metres = state.dropH): Promise<boolean> { const ok = await call('lift', nOf(id), metres) as boolean; if (!ok) say('That is fixed: it cannot be picked up. Hit it instead.'); return ok; },
  /** one of a kind let go over the tank */
  async sink(kind: string): Promise<boolean> { const k = book.kindOf(kind); if (!k) throw new Error(`No kind "${kind}": see kinds()`); const [w, s, e, n, h] = TANK; return await call('throw', k.n, (w + e) / 2 + (Math.random() - 0.5) * 3, h + 1, -(s + n) / 2 + (Math.random() - 0.5) * 2, 0, 0, 0, 0, 0) as number >= 0; },
  throwAt: (at: [number, number, number], w?: string, kmh?: number) => strike(new THREE.Vector3(at[0], at[2], -at[1]), new THREE.Vector3(0, 1, 0), w, kmh),
  rain(v: number, felt = state.felt): void { state.rain = v; state.felt = felt; matterUniforms.uRain.value = v; void call('rain', v, felt); sunAndSky(); told(); },
  /** as when the player has gone a street away: what was broken or moved comes back, the bits are gone */
  async leave(): Promise<number> { const n = await call('away', 4000, 4000, 60) as number; await call('sweep'); say(n ? `You left and came back: ${n} ${n === 1 ? 'thing is' : 'things are'} as they were.` : 'Nothing had been broken or moved.'); void know(); return n; },
  /** everything as it was placed */
  async back(): Promise<void> { await call('sweep'); for (const t of book.things) void call('restore', t.n); void know(); },
};

// ------------------------------------------------------------------ the mouse and the keys
let down: { x: number; y: number; moved: boolean } | null = null, drag: { plane: THREE.Plane } | null = null;
const keys = new Set<string>(), walk = { yaw: 0, pitch: 0, gone: 0 };
canvas.addEventListener('pointerdown', (e) => {
  canvas.focus();
  if (e.button !== 0) return;
  down = { x: e.clientX, y: e.clientY, moved: false };
  if (state.tool === 'drag') {
    orbit.enabled = false; canvas.setPointerCapture(e.pointerId);
    const r = rayAt(e);
    void cast(r).then(async (h) => {
      if (!h || h.slot < 0 || !down) { orbit.enabled = true; return; }
      const n = camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize();
      if (await call('grab', h.slot, h.at.x, h.at.y, h.at.z, state.force)) drag = { plane: new THREE.Plane().setFromNormalAndCoplanarPoint(n, h.at) };
      else { say('That is fixed to the ground: nobody pulls it off by hand.'); orbit.enabled = true; }
      if (h.root >= 0) { const t = book.byN(h.root); if (t) pick(t.id, book.kindOf(t.kind)!.parts[h.nth]?.name); }
    });
  }
});
canvas.addEventListener('pointermove', (e) => {
  if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4) down.moved = true;
  if (drag && rayAt(e).intersectPlane(drag.plane, W)) void call('drag', W.x, Math.max(0.05, W.y), W.z);
  if (state.tool === 'walk' && down) { walk.yaw -= e.movementX * 0.0035; walk.pitch = Math.max(-1.3, Math.min(1.2, walk.pitch - e.movementY * 0.0035)); }
});
const up = (e: PointerEvent): void => {
  const d = down; down = null;
  if (drag) { drag = null; void call('let_go'); }
  if (state.tool !== 'walk') orbit.enabled = true;
  if (!d || d.moved || e.button !== 0 || e.type === 'pointercancel') return;
  const r = rayAt(e);
  void cast(r).then((h) => {
    if (!h) { if (state.tool === 'pick') pick(''); return; }
    const t = h.root >= 0 ? book.byN(h.root) : undefined, name = t && book.kindOf(t.kind)!.parts[h.nth]?.name;
    if (state.tool === 'hit') { if (t) pick(t.id, name); void strike(h.at, h.n); return; }
    if (state.tool === 'drop') { if (!t) { say('Click a thing: it is picked up and let go.'); return; } pick(t.id, name); void does.drop(t.id); return; }
    if (state.tool === 'sink') { if (t) { pick(t.id, name); state.sinkKind = t.kind; void does.sink(t.kind); told(); } return; }
    if (state.tool === 'pick') { if (t) pick(t.id, name); else { picked = ''; card = null; mat = lists.mats[h.mat].id; void know(); say(`The ground here is ${lists.mats[h.mat].name.toLowerCase()}.`, 3); } }
  });
};
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
const typing = (e: KeyboardEvent): boolean => e.target instanceof HTMLElement && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName);
addEventListener('keydown', (e) => {
  if (typing(e)) return;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (!(e.shiftKey ? book.redo() : book.undo())) say('Nothing to undo.', 2); void know(); return; }
  if (e.metaKey || e.ctrlKey) return;
  if (state.tool === 'walk') { keys.add(e.code); if (e.code === 'Escape') tool('pick'); return; }
  const t = ({ 1: 'pick', 2: 'hit', 3: 'drop', 4: 'drag', 5: 'sink', 6: 'walk' } as Record<string, Tool>)[e.key];
  if (t) tool(t);
  if (e.key === 'Escape') pick('');
  if ((e.key === 'Delete' || e.key === 'Backspace') && picked) { book.remove(picked); pick(''); }
  if (e.key.toLowerCase() === 'r') void does.back();
});
addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
const SAYS: Record<Tool, string> = { pick: '', hit: 'Click what to hit, and where.', drop: 'Click a thing: it goes up and is let go.', drag: 'Hold a thing and pull it.', sink: 'Click a thing: one like it goes into the tank.', walk: 'W A S D to walk, Shift to run, drag to look, Esc to stop. Listen to the ground.' };
function tool(t: Tool): void {
  if (state.tool === 'walk' && t !== 'walk') { orbit.enabled = true; const d = camera.getWorldDirection(V); orbit.target.copy(camera.position).addScaledVector(d, 4); if (orbit.target.y < 0.1) orbit.target.y = 0.1; }
  if (t === 'walk' && state.tool !== 'walk') { orbit.enabled = false; const d = camera.getWorldDirection(V); walk.yaw = Math.atan2(-d.x, -d.z); walk.pitch = -0.12; if (camera.position.length() > 45) camera.position.set(24, 1.65, 12); }
  state.tool = t; noteEl.textContent = SAYS[t]; sayUntil = 0; canvas.style.cursor = t === 'pick' ? '' : t === 'drag' ? 'grab' : 'crosshair';
  told();
}
function stroll(dt: number): void {
  const f = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0), s = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0), run = keys.has('ShiftLeft') || keys.has('ShiftRight');
  const l = Math.hypot(f, s), v = l ? ((run ? 3.6 : 1.45) * dt) / l : 0, c = Math.cos(walk.yaw), n = Math.sin(walk.yaw);
  camera.position.x += (-n * f + c * s) * v; camera.position.z += (-c * f - n * s) * v;
  walk.gone += v * l;
  const step = run ? 1.05 : 0.72;
  if (walk.gone > step) { walk.gone -= step; void call('foot', camera.position.x, 0, camera.position.z, run); }
  camera.position.y = 1.65 + 0.022 * Math.sin((walk.gone / step) * Math.PI * 2);
  camera.quaternion.setFromEuler(new THREE.Euler(walk.pitch, walk.yaw, 0, 'YXZ'));
}

// ------------------------------------------------------------------ views
type Vec = [number, number, number];
const VIEWS: Record<string, [Vec, Vec, number?]> = {
  Yard: [[-3, -24, 9], [-1, 4, 0.4]], Shops: [[-11, 7.4, 2.4], [-11, 17, 1.2]], Glass: [[-1.6, 11.6, 1.7], [-1.6, 17, 1.35]], 'Wall and gate': [[7.6, 9.6, 2.2], [7.4, 17, 1.0]], Household: [[-5.6, -0.6, 1.7], [-5, 4, 0.7]],
  Soft: [[5.6, -1.2, 2.3], [5.2, 4.2, 0.7]], 'On the road': [[-3, -39, 4.2], [-3, -28, 0.8]], 'On the ground': [[-10, -13, 2.0], [-9.4, -8, 0.1]], Goods: [[-2.2, -10.3, 0.9], [-1.9, -8, 0.12]], Samples: [[10, -18.2, 3.8], [10.2, -10.4, 0.3]], Tank: [[-27.5, -8.5, 2.5], [-27.5, 1.5, 0.9]], Grounds: [[14.5, -20, 7], [27, 2, 0]], Above: [[0, 0.98, 58], [0, 1, 0]],
};
function look(c: Vec, t: Vec, fov = 45): void { if (state.tool === 'walk') tool('pick'); camera.position.set(c[0], c[2], -c[1]); orbit.target.set(t[0], t[2], -t[1]); camera.fov = fov; camera.updateProjectionMatrix(); orbit.update(); }
function frameOn(id: string): void { const t = book.get(id); if (!t) return; const k = book.kindOf(t.kind)!, r = Math.max(...k.parts.map((p) => Math.hypot(...p.at.map((a, i) => Math.abs(a) + p.half[i])))); look([t.at_m[0] + r * 0.5, t.at_m[1] - Math.max(1, r * 2.3), t.at_m[2] + Math.max(0.5, r * 0.9)], [t.at_m[0], t.at_m[1], t.at_m[2] + r * 0.4]); }

// ------------------------------------------------------------------ the panel
const opt = (value: string, label: string): { value: string; label: string } => ({ value, label }), cap = (s: string): string => s[0].toUpperCase() + s.slice(1);
const round = (x: number): string => (x >= 100 ? Math.round(x).toLocaleString() : x >= 10 ? x.toFixed(1) : x.toFixed(2));
const byCar = (k: number): string => (k > 400 ? 'no car' : k < 1.5 ? 'a car that touches it' : `a saloon at ${Math.round(k)} km/h`), byDrop = (m: number): string => (m > 60 ? 'no drop' : m < 0.095 ? `${Math.round(m * 100)} cm` : `${m.toFixed(1)} m`);
const matsBy = (): { value: string; label: string }[] => lists.mats.slice(1).filter((m) => m.group !== 'Liquids').map((m) => opt(m.id, m.name));
const TOUGH = [0.4, 1, 3, 1e9], TOUGH_W = ['Weak', 'Normal', 'Tough', 'Never breaks'];
/** one field as the panel has it; `v` its value now, `from` where that is from, `put` what sets it */
function control(k: Key, v: Value, from: number, put: (f: Fields) => void, level: Level): Items {
  const f = field(k), mine = level === 'this' ? from === 0 : level === 'kind' ? from === 1 : from === 3, label = mine ? `${f.label} •` : f.label, hint = `${f.what} Now from ${FROM[from]}.`;
  if (k === 'material') return [select(label, String(v), matsBy(), (x) => put({ material: x }), { hint })];
  if (k === 'sound') return [select(label, String(v), lists.sets.map((s) => opt(s.id, s.name)), (x) => put({ sound: x }), { hint })];
  if (k === 'tough') { const n = TOUGH.reduce((a, t, i) => (Math.abs(Math.log(t / (v as number || 1))) < Math.abs(Math.log(TOUGH[a] / (v as number || 1))) ? i : a), 0); return [select(label, String(n), [...TOUGH_W.map((w, i) => opt(String(i), w))], (x) => put({ tough: TOUGH[+x] }), { hint }), state.more && v as number < 1e8 && slider('Times as strong', v as number, [0.05, 10, 0.05], (x) => put({ tough: x }), { hint })]; }
  if (f.of) return [select(label, String(v), f.of.map((o, i) => opt(o, f.words?.[i] ?? o)), (x) => put({ [k]: x }), { hint })];
  if (typeof v === 'boolean') return [toggle(label, v, (x) => put({ [k]: x }), { hint })];
  const x = v as number;
  if (x > 1e8) return [row(label, 'never')];
  // (weights and blows run from a gram to tonnes: the slider's own range follows the value)
  const top = f.log || f.unit === 'J' ? Math.max(f.log ? 0.5 : 20, +(x * 4).toPrecision(1)) : f.range![1];
  return [slider(label, x, [f.range![0], top, f.log || f.unit === 'J' ? Math.max(0.001, +(top / 400).toPrecision(1)) : f.range![2]], (y) => put({ [k]: y }), { suffix: f.unit, hint, scrub: f.log || f.unit === 'J' })];
}
const GROUPS: Record<string, string> = { made: 'What it is made of', breaks: 'What breaks it', held: 'What holds it', grip: 'Grip and bounce', sound: 'What it sounds like' };
const listen = (set: string, pitch: number, loud: number): Items => [buttons(...([['Tap', 0.22, false], ['Knock', 0.5, false], ['Hard', 0.9, true]] as const).map(([n, l, h]) => button(n, () => { if (!bus) say(mixer ? 'Sound is off: turn it on under Yard.' : 'This preset or address has no sound.'); hear(lists.sets.findIndex((s) => s.id === set), l * loud, h, pitch, camera.position.x, camera.position.y, camera.position.z - 1); }))),
  !!lists.sets.find((s) => s.id === set)?.needs && note(`Still to record: ${lists.sets.find((s) => s.id === set)!.needs}. Until then it borrows the nearest of the game's recordings.`, { inline: true })];
const change = (fn: () => { ok: boolean; note?: string }): void => { try { const w = fn(); if (!w.ok) say(w.note ?? 'Not done.'); } catch (e) { say(e instanceof Error ? e.message : String(e), 6); } void know(); };
function one(): Items {
  const t = book.get(picked), c = card;
  if (!t || !c || c.thing !== picked) return [note('Nothing picked. Click a thing in the yard.', { inline: true })];
  const k = book.kindOf(t.kind)!, many = book.things.filter((x) => x.kind === t.kind).length, m = lists.mats.find((x) => x.id === c.material)!, lv = state.level;
  const put = (f: Fields): void => change(() => (lv === 'material' && Object.keys(f).some((x) => field(x as Key).own) ? { ok: false, note: `${field(Object.keys(f)[0] as Key).label} belongs to this thing, not to its material: change it for this one or its kind.` } : book.set(picked, part, f, lv)));
  const changed = KEYS.filter((x) => (lv === 'this' ? c.from[x] === 0 : lv === 'kind' ? c.from[x] === 1 : c.from[x] === 3));
  const g = (id: string): Items => KEYS.filter((x) => field(x).group === id && (state.more || !field(x).advanced)).flatMap((x) => (x === 'held_j' && c.values.held !== 'until_hit' ? [] : x === 'kg' ? control(x, c.weighs_kg, c.from.kg, put, lv) : control(x, c.values[x], c.from[x], put, lv)));
  const breaks = c.broken_by_j < 1e8;
  return [
    group(k.name, [
      note(k.say + '.', { inline: true }),
      k.parts.length > 1 && select('Part', part, k.parts.map((p) => opt(p.name, `${cap(p.name)}`)), (v) => pick(picked, v)),
      select('A change is for', lv, [opt('this', 'This one'), opt('kind', `Every ${k.name.toLowerCase()} (${many})`), opt('material', `Everything of ${m.name.toLowerCase()} (${book.usedBy(m.id).length})`)], (v) => { state.level = v as Level; told(); }),
      !c.still_there && note('This part is broken or gone. It comes back when you put things back.', { inline: true, tone: 'warn' }),
      buttons(button('Drop it', () => void does.drop(picked)), button('Hit it', () => void does.hit(picked, { part: aimed ? part : undefined, with: state.with, kmh: state.kmh })), button('Look at it', () => frameOn(picked)), changed.length > 0 && button('Undo its changes', () => change(() => book.revert(picked, part, lv)), { title: `Back to what it was without: ${changed.map((x) => field(x).label.toLowerCase()).join(', ')}` })),
    ], { tone: 'selection', key: 'one' }),
    section(GROUPS.made, [...g('made'), row('In water', c.floats ? 'floats' : 'sinks')], { open: true }),
    section(GROUPS.breaks, [
      row(c.values.way === 'dents' ? 'Dented by' : 'Marked by', c.marked_by_j > 1e8 ? 'nothing' : byCar(c.marked_by_car_kmh), { key: 'm1' }), row('Broken by', breaks ? byCar(c.broken_by_car_kmh) : 'nothing', { key: 'm2' }),
      c.values.held === 'loose' && row('Breaks when dropped from', breaks ? byDrop(c.broken_when_dropped_m) : 'no height', { key: 'm3' }),
      state.more && row('In joules', `${joule(c.marked_by_j)}, ${joule(c.broken_by_j)}`), ...g('breaks')], { open: true }),
    section(GROUPS.held, [c.values.held !== 'fixed' && c.knocked_off_by_j > 0 && c.knocked_off_by_j < 1e8 && row('Knocked off by', byCar(c.knocked_off_by_car_kmh), { key: 'h1' }), ...g('held')], { open: true }),
    section(GROUPS.grip, g('grip'), { open: false }),
    section(GROUPS.sound, [...g('sound'), ...listen(String(c.values.sound), c.values.pitch as number, c.values.loud as number)], { open: false }),
    check('Every number (joules, density, hardness)', state.more, (v) => { state.more = v; told(); }),
  ];
}
function Mats(): ReactNode {
  const groups = [...new Set(lists.mats.slice(1).map((m) => m.group))];
  return <div className="ph-mats">{groups.map((g) => <div key={g}><h5>{g}</h5>{lists.mats.slice(1).filter((m) => m.group === g).map((m) => <button key={m.id} type="button" className={m.id === mat ? 'on' : ''} onClick={() => { mat = m.id; void know(); }}>
    <i style={{ background: `#${m.hue.toString(16).padStart(6, '0')}` }} /><span>{m.name}{book.matSet[m.id] ? ' •' : ''}</span><span>{book.usedBy(m.id).length || ''}</span></button>)}</div>)}</div>;
}
function mats(): Items {
  const m = lists.mats.find((x) => x.id === mat)!, c = matCard;
  if (!c) return [];
  const put = (f: Fields): void => change(() => book.setMaterial(mat, f)), used = book.usedBy(mat).length;
  const g = (id: string): Items => KEYS.filter((k) => k in c.values && field(k).group === id && (state.more || !field(k).advanced)).flatMap((k) => control(k, c.values[k]!, c.from[k]!, put, 'material'));
  return [
    group(m.name, [
      row('Made of it here', `${used} ${used === 1 ? 'thing' : 'things'}`), !!m.parent && row('Family', lists.mats.find((x) => x.id === m.parent)!.name),
      ...['made', 'breaks', 'grip', 'sound'].map((id) => section(GROUPS[id], [...g(id), ...(id === 'sound' ? listen(String(c.values.sound), c.values.pitch as number, c.values.loud as number) : [])], { open: id !== 'sound', key: `mat-${id}` })),
      check('Every number', state.more, (v) => { state.more = v; told(); }),
      !!book.matSet[mat] && buttons(button('Undo its changes', () => change(() => book.revertMaterial(mat)))),
    ], { tone: 'selection', key: 'mat' }),
    custom('mats', () => <Mats />),
  ];
}
const needs = (): string[] => lists.sets.filter((s) => s.needs).map((s) => `${s.name}: ${s.needs}`);
let addKind = 'bottle';
function yardTab(): Items {
  return [
    group('Weather and time', [
      slider('Rain', state.rain, [0, 1, 0.05], (v) => does.rain(v), { hint: 'The ground wets: grip goes from each material\'s dry number toward its wet one.' }),
      slider('How much wet is felt', state.felt, [0, 1, 0.05], (v) => does.rain(state.rain, v), { hint: 'Your answer was gently, with a slider: 0 rain changes nothing, 1 it is as slippery as measured.' }),
      slider('Speed of time', state.slow, [0.05, 1, 0.05], (v) => { state.slow = v; told(); }, { hint: 'Slow it down to see how something breaks.' }),
    ]),
    group('Broken things', [note('They come back once you are a street away.', { inline: true }), buttons(button('Leave and come back', () => void does.leave()), button('Put everything back (R)', () => void does.back()))]),
    group('Add', [select('What', addKind, lists.kinds.map((k) => opt(k.id, k.name)), (v) => { addKind = v; told(); }), button('Put it where the camera looks', () => { const w = book.place({ kind: addKind, at_m: [+orbit.target.x.toFixed(2), +(-orbit.target.z).toFixed(2), 0] }); if (w.ok) pick(w.ids[0]); else say(w.note!); }), !!picked && button('Take away what is picked (Delete)', () => { book.remove(picked); pick(''); })], { tone: 'create' }),
    group('View', [custom('views', () => <div className="li-views">{Object.keys(VIEWS).map((v) => <button key={v} type="button" className="btn" onClick={() => look(...VIEWS[v])}>{v}</button>)}</div>)]),
    group('Quality', [
      select('Preset', q.preset, ['low', 'medium', 'high', 'ultra'].map((v) => opt(v, cap(v))), (v) => { const p = new URLSearchParams(location.search); p.set('q', v); location.search = p.toString(); }),
      row('Loose pieces at once', String(caps[0])), row('Pieces when it breaks', `up to ${caps[1]}`), row('Hits heard at once', String(caps[2])), row('Cloth and foam that truly bend', caps[4] ? `${caps[4]} at once` : 'none: drawn still'),
      custom('now', () => <Now />),
    ]),
    group('Sound', [mixer ? toggle('Sound', soundOn(), (v) => { setSoundOn(v); told(); }) : note('No sound on this address.', { inline: true }), section('Recordings still needed', needs().map((n, i) => note(n, { inline: true, key: `n${i}` })), { open: false })]),
    group('Keep', [note('Kept in this browser as you change it.', { inline: true }), buttons(button('Copy as JSON', () => { void navigator.clipboard.writeText(JSON.stringify(book.save(), null, 1)); say('Copied.', 2); }), button('Paste JSON', () => { void navigator.clipboard.readText().then((s) => { book.load(JSON.parse(s) as SavedMatter); pick(''); say('Loaded.', 2); }).catch((e: unknown) => say(`Not loaded: ${e instanceof Error ? e.message : String(e)}`, 6)); }), button('Start again', () => { book.load(start(lists)); pick(''); }))]),
  ];
}
function Now(): ReactNode {
  const [, set] = useState(0);
  useEffect(() => { const t = setInterval(() => set((x) => x + 1), 500); return () => clearInterval(t); }, []);
  const c = frame?.count;
  return <div>{([['Things and pieces now', c ? `${c[0]}, ${c[1]} of them broken off` : ''], ['Moving', c ? String(c[6]) : ''], ['The physics, a frame', `${meter.ms.toFixed(2)} ms, in its own thread`]] as const).map(([a, b]) => <div className="kv" key={a}><span>{a}</span><b>{b}</b></div>)}</div>;
}
const CALLS = ['describe', 'kinds', 'materials', 'list', 'get', 'place', 'move', 'remove', 'set', 'setMaterial', 'revert', 'revertMaterial', 'card', 'material', 'usedBy', 'save', 'undo', 'redo', 'hit', 'drop', 'sink', 'rain', 'leave', 'back'];
function Agent(): ReactNode {
  const [src, setSrc] = useState('card("block_wall-5", "middle, low")'), [out, setOut] = useState('');
  const run = async (): Promise<void> => {
    try {
      const m = /^\s*(?:book\.)?([a-zA-Z]+)\(([\s\S]*)\)\s*;?\s*$/.exec(src);
      if (!m || !CALLS.includes(m[1])) throw new Error(`One call a time: ${CALLS.join(', ')}`);
      // (what is typed here runs in this dev page alone, as typed in its console)
      const args = new Function(`return [${m[2]}]`)() as unknown[], on = (m[1] in does ? does : book) as unknown as Record<string, (...a: unknown[]) => unknown>;
      setOut(JSON.stringify(await on[m[1]](...args), (_, v: unknown) => (v === Infinity ? 'never' : v), 1) ?? 'done');
      void know();
    } catch (e) { setOut(e instanceof Error ? e.message : String(e)); }
  };
  return <div className="li-agent"><textarea aria-label="A call" rows={4} value={src} spellCheck={false} onChange={(e) => setSrc(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void run(); }} /><button type="button" className="btn" onClick={() => void run()}>Run it</button>{out && <pre>{out}</pre>}</div>;
}
const TOOLS: [Tool, string, typeof Hammer][] = [['pick', 'Pick', MousePointer2], ['hit', 'Hit', Hammer], ['drop', 'Drop', MoveDown], ['drag', 'Drag', Grab], ['sink', 'Sink', Droplets], ['walk', 'Walk', Footprints]];
function items(): Items {
  const ram = lists.rams.find((r) => r.id === state.with), T = state.tool;
  return [
    group('Do something to it', [
      custom('tools', () => <div className="ph-tools" role="group" aria-label="Tools">{TOOLS.map(([t, n, I], i) => <button key={t} type="button" className="btn" aria-pressed={T === t} title={`${n} (${i + 1})`} onClick={() => tool(t)}><I size={14} />{n}</button>)}</div>),
      T === 'hit' && select('With', state.with, [...lists.rams.map((r) => opt(r.id, r.name)), ...lists.kinds.filter((k) => ['bottle', 'tyre', 'coconut', 'yam', 'tomatoes', 'brick', 'pot', 'chair', 'water_bottle', 'drum'].includes(k.id)).map((k) => opt(k.id, `${k.name}, thrown`))], (v) => { state.with = v; const r = lists.rams.find((x) => x.id === v); state.kmh = r ? r.kmh : 40; told(); }),
      T === 'hit' && ram?.id !== 'container' && slider('How fast', state.kmh, [2, ram?.wheels ? 140 : 120, 1], (v) => { state.kmh = v; told(); }, { suffix: 'km/h' }),
      T === 'hit' && !!ram && row('Weighs', `${ram.kg.toLocaleString()} kg`),
      (T === 'drop' || (T === 'hit' && ram?.id === 'container')) && slider('From how high', state.dropH, [0.05, 12, 0.05], (v) => { state.dropH = v; told(); }, { suffix: 'm' }),
      T === 'drag' && select('Pulled by', String(state.force), [opt('500', 'One person'), opt('1500', 'Three people'), opt('8000', 'A car with a rope')], (v) => { state.force = +v; told(); }),
      T === 'sink' && button(`Another ${book.kindOf(state.sinkKind)?.name.toLowerCase() ?? ''} into the tank`, () => void does.sink(state.sinkKind)),
    ], { tone: 'create', key: 'do' }),
    tabs('materials-playground', [tab('one', 'Physics', one()), tab('mats', 'Materials', mats()), tab('yard', 'Yard', yardTab()), tab('agent', 'Agent', [note('What an agent calls, and what it hears back. The panel uses the same functions.', { inline: true }), custom('agent', () => <Agent />)])]),
  ];
}
void openTab;
function Side(): ReactNode {
  useSyncExternalStore((f) => { hearers.add(f); return () => hearers.delete(f); }, () => version);
  return <aside className="clay pg-panel veh-float" aria-label="Materials">
    <div className="veh-float-head pg-head"><a className="pg-home" href="/playground.html"><ArrowLeft size={13} /> All pages</a><span className="pg-title"><Boxes size={14} /> Materials</span></div>
    <div className="veh-float-body"><Panel body items={items()} /></div>
  </aside>;
}

// ------------------------------------------------------------------ the frame
const meter = { ms: 0, take: [] as number[], keep: false };
function take(f: Frame): void {
  // (the buffers of the frame before go back to be filled)
  if (frame) spare.push({ poses: frame.poses, soft: frame.soft });
  frame = f; waiting = false;
  meter.ms += (f.ms - meter.ms) * 0.08;
  const t0 = performance.now();
  drawn.take(f, clock);
  if (meter.keep) meter.take.push(performance.now() - t0);
  let any = false;
  for (let o = 0; o < f.ev.length; o += EV_REC) {
    const e = f.ev;
    if (e[o] === EV.sound) hear(e[o + 4], e[o + 5], e[o + 6] > 0, e[o + 7], e[o + 1], e[o + 2], e[o + 3]);
    else if (e[o] === EV.splash) hear(lists.sets.findIndex((s) => s.id === 'water'), e[o + 4], e[o + 4] > 0.5, 1.2 - 0.4 * e[o + 5], e[o + 1], e[o + 2], e[o + 3]);
    else if (e[o] === EV.fate || e[o] === EV.knock) { blow(e, o); any ||= e[o] === EV.fate; }
  }
  if (f.ev.length) showLog();
  if (any && picked) void know();
  onFrame?.();
}
/** the box round the picked part, where it is now */
function outline(): void {
  const t = book?.get(picked), k = t && book.kindOf(t.kind), p = k?.parts.find((x) => x.name === part);
  box.visible = false;
  if (!t || !p || !frame || !ui) return;
  let s = slotOf.get(t.n) ?? -1;
  // (its slot asked for again when it is another's by now)
  if (s < 0 || !frame.poses[s * POSE + 7]) s = -1;
  if (s < 0) return;
  const o = s * POSE, P = frame.poses;
  box.matrix.compose(V.set(P[o], P[o + 1], P[o + 2]), new THREE.Quaternion(P[o + 3], P[o + 4], P[o + 5], P[o + 6]), new THREE.Vector3(1, 1, 1))
    .multiply(new THREE.Matrix4().compose(new THREE.Vector3(...p.at), new THREE.Quaternion(...p.q), new THREE.Vector3(...p.half.map((h) => h + 0.012) as Vec)));
  box.visible = true;
}
let slotAsk = 0;
function draw(): void {
  if (picked && card?.still_there && performance.now() - slotAsk > 250) { slotAsk = performance.now(); const t = book.get(picked); if (t) void call('slot', t.n).then((s) => { slotOf.set(t.n, s as number); }); }
  if (picked && !card?.still_there) box.visible = false; else outline();
  // (the sun's shadow falls where one looks)
  const at = state.tool === 'walk' ? camera.position : orbit.target;
  sun.target.position.set(Math.round(at.x), 0, Math.round(at.z)); sun.position.copy(sun.target.position).addScaledVector(SUN, 45);
  sky.position.copy(camera.position); waterT.value = clock;
  camera.updateMatrixWorld();
  renderer.render(scene, camera);
}
function size(): void {
  if (!ui) { canvas.style.right = '0'; canvas.style.width = '100%'; }
  const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener('resize', () => { size(); draw(); });
let lastT = 0;
function loop(t: number): void {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (t - lastT) / 1000 || 0.016) * state.slow;
  lastT = t; clock += dt;
  if (state.tool === 'walk') stroll(dt / state.slow); else orbit.update();
  tick(dt); draw();
  if (sayUntil && t > sayUntil) { sayUntil = 0; noteEl.textContent = SAYS[state.tool]; }
}
/** time goes by without the screen: `s` seconds, one step of the page a sixtieth */
async function run(s: number, dt = 1 / 60): Promise<void> { for (let i = Math.round(s / dt); i > 0; i--) { clock += dt; await new Promise<void>((d) => { onFrame = d; tick(dt); }); } onFrame = null; }
/** the engine's own ms a frame and the page's GPU and CPU ms, `set` first doing what is to be measured */
async function cost(o: { secs?: number; frames?: number; dt?: number } = {}): Promise<Record<string, number>> {
  const step: number[] = [], take2: number[] = [], dt = o.dt ?? 1 / 60;
  for (let i = Math.round((o.secs ?? 3) / dt); i > 0; i--) { clock += dt; await new Promise<void>((d) => { onFrame = d; tick(dt); }); step.push(frame!.ms); }
  onFrame = null;
  const gl = renderer.getContext(), px = new Uint8Array(4), n = o.frames ?? 60;
  const sync = (): void => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  for (let r = 0; r < 7; r++) { draw(); sync(); const t = performance.now(); for (let i = 0; i < n; i++) draw(); sync(); take2.push((performance.now() - t) / n); }
  const s = step.sort((a, b) => a - b), at = (k: number): number => +s[Math.min(s.length - 1, Math.floor(s.length * k))].toFixed(3);
  return { step_p50: at(0.5), step_p99: at(0.99), step_worst: at(1), draw_ms: +take2.sort((a, b) => a - b)[3].toFixed(3), calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, things: frame!.count[0], pieces: frame!.count[1], awake: frame!.count[6] };
}

let gotReady!: () => void;
const listed = new Promise<void>((d) => { gotReady = d; });
worker.onmessage = (e: MessageEvent<FromYard>) => {
  const m = e.data;
  if (m.t === 'ready') { lists = m.lists; setGrain(m.grain); gotReady(); return; }
  if (m.t === 'reply') { const w = waits.get(m.n); waits.delete(m.n); if (m.bad) w?.fail(new Error(m.bad)); else w?.done(m.r); return; }
  take(m);
};
async function main(): Promise<void> {
  size();
  send({ t: 'init', caps });
  await listed;
  let keep = 0;
  book = new MatterBook(lists, call, () => { clearTimeout(keep); keep = window.setTimeout(() => { try { localStorage.setItem(KEPT, JSON.stringify(book.save())); } catch { /* private window */ } }, 400); told(); });
  drawn = new MatterDraw(scene, lists);
  drawn.wants = (n) => { const id = lists.rams.find((r) => r.n === n)?.id ?? lists.kinds.find((k) => k.n === n)?.id; if (id) void carFor(id, n, call).then((m) => { if (m) drawn.models.set(n, m); }); };
  sunAndSky(); yard();
  void call('rain', 0, state.felt);
  const kept = params.has('fresh') ? null : localStorage.getItem(KEPT);
  try { book.load(kept ? JSON.parse(kept) as SavedMatter : start(lists), true); } catch (e) { console.error(e); book.load(start(lists), true); say('What this browser kept could not be read: started again.'); }
  look(...(VIEWS[params.get('view') ?? ''] ?? VIEWS.Yard));
  await know();
  if (ui) createRoot(document.getElementById('pg-panel')!).render(<Side />);
  await run(0.5);
  // (settling into place is not news)
  log.length = 0; showLog();
  if (!held) requestAnimationFrame(loop);
}
const ready = main();
ready.catch((e: unknown) => { console.error(e); say(e instanceof Error ? e.message : String(e), 60); });
Object.assign(window, { __matter: { ready, get book() { return book; }, get lists() { return lists; }, get frame() { return frame; }, get card() { return card; }, ...does, strike, pick, tool, state, look, view: (n: string) => look(...VIEWS[n]), views: Object.keys(VIEWS), frameOn, run, draw, cost, log, meter, get drawn() { return drawn; }, call, hear: (set: number, loud: number, hard: boolean, pitch: number) => hear(set, loud, hard, pitch, camera.position.x, camera.position.y, camera.position.z - 1), renderer, scene, camera, orbit, FIELDS } });
