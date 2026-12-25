// The drinks on a page of their own (playground/drinks.html, dev only; docs/worklog/drinks-session.md): the game's own bottle
// renderer (src/render/tradeBottles.ts) on a beach bar's counter and shelf, with an open sky, sea and palms to bend and
// reflect. Drag turns, the wheel goes as close as 3 cm. Nothing of the city loads, and it only draws when something changed.
//   ?drink=hb-bitters &set=one|row|shelf|stand &light=noon|shade|evening &fill=0..1 &cold=0..1 &open=1
//   &cam=x,y,z &to=x,y,z &fov=40 &plain=1 (the simple form, as on Low with &q=low)
//   &row=a,b,c: these in the row, not the drink's own neighbours · &mesh=0..5: on that one of the game's meshes, where it takes the
//   leanest that does for how near the nearest of them is · &wire=1: the mesh's edges over it, its triangles counted in the panel
//   set=stand: what the stands and bars keep their drinks in (tools/trade/drinks), drawn by the game's own src/render/trade.ts
//   at the preset &q=low|medium|high|ultra: &kinds=drinks-tub-beer,drinks-crate-lager along the counter (&on=sand: on the
//   sand; &on=shelf: on the back shelf; &on=hung: under the roof over the counter), &chill=0..3, &map=place to reflect the place itself, not the city's map of the sky
// window.__drinks: { ready, look(cam, to, fov), set({drink, set, light, fill, cold, open, turn}), draw(), names, info } for shots
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { FXAAPass } from 'three/examples/jsm/postprocessing/FXAAPass.js';
import { getQuality } from '../core/quality';
import type { SharedUniforms } from '../render/materials';
import { Trade } from '../render/trade';
import { Behind, BOTTLE_REC, BottleSet, bottleMaterial, bottleMesh, bottleTables, bottleTime, footMaterial, footPlainMaterial, footSet, handleGeometry, plainMaterial, lightAround, DRINKS, MESHES, drinkRow, type BottleMaps } from '../render/tradeBottles';
import tableInfo from '../render/tradeBottles.json';
import KINDS from '../render/tradeKinds.json';
import kernel from '../wasm/trade/accra_trade.js';
import { viewCull } from '../render/viewCull';
import { COUNTER, DrinksSet, type Light } from './drinksSet';

const params = new URLSearchParams(location.search), num = (k: string, d: number) => Number(params.get(k) ?? d);
const list = (k: string) => params.get(k)?.split(',').map(Number);
type Where = 'one' | 'row' | 'shelf' | 'hand' | 'stand' | 'cells';
type On = 'counter' | 'sand' | 'shelf' | 'hung';
const state = { drink: params.get('drink') ?? 'hb-bitters', set: (params.get('set') ?? 'one') as Where, light: (params.get('light') ?? 'noon') as Light, fill: num('fill', 1), cold: num('cold', 0), open: params.get('open') === '1', turn: num('turn', 0),
  kinds: params.get('kinds') ?? 'drinks-crate-lager,drinks-tub-beer', on: (params.get('on') ?? 'counter') as On, chill: num('chill', 2), seed: num('seed', 101), gap: num('gap', 0.12), map: params.get('map') ?? 'sky', cells: null as Cells | null,
  /** what stands in the row, where that is not the drink's own neighbours */
  away: +(params.get('away') ?? 0), row: params.get('row') ?? '', mesh: params.get('mesh') ?? 'game', wire: params.get('wire') === '1' };
type State = typeof state;

// (as the game does: High and Ultra through its buffers, Low and Medium straight onto the screen, where what is let by is mixed in the
//  screen's own values)
const q = getQuality(params), direct = !q.light;
const renderer = new THREE.WebGLRenderer({ antialias: direct && q.antialias, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(num('dpr', Math.min(devicePixelRatio, 2)));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.append(renderer.domElement);
const place = new DrinksSet(), camera = new THREE.PerspectiveCamera(40, 1, 0.012, 1500);
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(place.scene, camera)); composer.addPass(new OutputPass()); composer.addPass(new FXAAPass());
const orbit = new OrbitControls(camera, renderer.domElement);
orbit.minDistance = 0.03; orbit.maxDistance = 12; orbit.zoomSpeed = 0.6;

// ---------------------------------------------------------------- the labels as they were drawn (the game reads them packed)
async function sheets(kind: string): Promise<THREE.DataArrayTexture> {
  const n = tableInfo.layers, t = new THREE.DataArrayTexture(null, 2048, 2048, n);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.generateMipmaps = true;
  if (kind === 'albedo') t.colorSpace = THREE.SRGBColorSpace;
  t.source.dataReady = false;          // (room for them only: each sheet is put in as it comes)
  t.needsUpdate = true;
  for (let i = 0; i < n; i++) {
    const b = await createImageBitmap(await (await fetch(`/pipeline/cache/trade/bottles/layer${i}_${kind}.png?${Date.now()}`)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const s = new THREE.Texture(b); s.flipY = false;
    if (kind === 'albedo') s.colorSpace = THREE.SRGBColorSpace;
    renderer.copyTextureToTexture(s, t, null, new THREE.Vector3(0, 0, i));
    b.close();
  }
  return t;
}

async function wetPicture(): Promise<THREE.Texture> {
  const t = new THREE.Texture(await createImageBitmap(await (await fetch(`/pipeline/cache/trade/bottles/wet.png?${Date.now()}`)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }));
  t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

// (?bug=end|path: how each ray ended, how far it ran in glass (red) and drink (green))
const BUG: Record<string, string> = {
  end: 'outgoingLight = clear_ < 0.5 ? vec3(0.0) : bEnd == 0 ? vec3(0.0, 0.3, 0.0) : bEnd == 1 ? vec3(0.5) : bEnd == 2 ? vec3(0.5, 0.2, 0.0) : bEnd == 3 ? vec3(0.4, 0.0, 0.4) : bEnd == 4 ? vec3(1.0) : vec3(1.0, 0.0, 0.0);',
  path: 'outgoingLight = vec3(bGlassLen * 20.0, bWetLen * 8.0, 0.0);',
  glint: 'outgoingLight = bGlint * 0.1 * clear_;', second: 'outgoingLight = bSecond;', dir: 'outgoingLight = (bW(bD) * 0.5 + 0.5) * clear_;', normal: 'outgoingLight = nl * 0.5 + 0.5;',
  part: 'outgoingLight = part == 0 ? vec3(0.4, 0.0, 0.0) : part == 1 ? vec3(0.0, 0.4, 0.0) : part == 2 ? vec3(0.0, 0.0, 0.8) : vec3(0.7);',
  world: 'outgoingLight = bW(nl) * 0.5 + 0.5;', polar: 'outgoingLight = max(outgoingLight - 0.75 * (1.0 - metalnessFactor) * totalSpecular, vec3(0.0));', soft: 'outgoingLight = 0.9 * bSoft(bW(nl));', stay: 'outgoingLight = vec3(clear_, clear_ * bLeft, 1.0 - bGone(clamp(-dot(nl, bV), 0.0, 1.0)));', lit: 'outgoingLight = 0.9 * (reflectedLight.indirectDiffuse + reflectedLight.directDiffuse) / max(alb, vec3(0.02));',
};
let near: BottleSet, grips: BottleSet, feet: BottleSet;
/** the meshes they can be drawn on (src/render/tradeBottles.ts); the one they are on; its edges, drawn over them; from how far off
 *  each does for each drink, its cap on, its cap off */
let shapes: THREE.InstancedBufferGeometry[] = [], wires: THREE.Mesh | null = null, needs: Float32Array = new Float32Array(0);
const E = new THREE.Vector3();
/** the leanest mesh that does for all of them from here, as the game picks it for each (wasm/accra-trade drinks.rs) */
function forHere(): number {
  const M = MESHES.length;
  let k = M - 1;
  for (const p of spots) {
    const row = drinkRow(p.id), h = DRINKS[row].h, 
      y = camera.position.y - p.y, far = E.set(p.x, p.y + Math.min(Math.max(y, 0), h), p.z).distanceTo(camera.position),
      d = far / (1 + 1.2 * Math.max((y - h) / far - 0.35, 0) + (state.set === 'hand' ? 2.5 * Math.max(-y / far, 0) : 0)), at = row * (1 + 3 * M) + 1,
      own = at + (state.open ? M : 0), round = THREE.MathUtils.smoothstep((y - h) / far, 0.85, 1);
    while (k > 0 && (needs[own + k] > d || needs[at + 2 * M + k] * round > far)) k--;
  }
  return k;
}
function onMesh(): void {
  const g = shapes[state.mesh === 'game' ? forHere() : +state.mesh] ?? shapes[0], was = near.mesh.geometry;
  if (g !== was) { for (const n of ['aAt', 'aTurn', 'aHow', 'aLit']) g.setAttribute(n, was.getAttribute(n)); g.instanceCount = was.instanceCount; near.mesh.geometry = g; }
  if (wires) { wires.geometry = g; wires.visible = state.wire && near.mesh.visible; }
}
/** triangles one of them is drawn with */
const each = () => near.mesh.geometry.getIndex()!.count / 3;
const behind = new Behind(num('back', 2));
const quat = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
const spots: { x: number; y: number; z: number; id: string; yaw: number }[] = [];

/** what stands in a row together (the first that has the drink) */
const ROWS = [
  'hb-bitters hb-silver hb-gin hb-whisky hb-tonic hb-schnapps hb-cream hb-ginger hb-flask',
  'hb-bitters-375 hb-bitters-mini hb-silver-200 hb-gin-pet hb-lime hb-cocoa',
  'chale-lager osu-stout labadi-gold harmattan-cider kola-glass citro-glass lemon-glass malt-glass',
  'kola-can malt-can lager-can energy-can',
  'water-500 water-1500 citro-500 kola-500 sika-330 brukina yoghurt',
  'sobolo pineapple ginger tigernut asaana lamugin palm-wine akpeteshie',
  'tot tumbler beer-glass mug wine-glass highball cup-sobolo cup-juice cup-lager',
  'sunrise mint-cooler lagoon sobolo-cooler rocks colada',
  'ketchup mayo shito hot-sauce veg-oil veg-oil-500 palm-oil palm-oil-500',
  'tank-sobolo tank-pine tank-ginger tank-tiger', 'tank-orange tank-asaana tank-punch tank-lamugin',
].map((r) => r.split(' '));
const rowOf = (id: string) => ROWS.find((r) => r.includes(id)) ?? [id];

/** the bottles of a printed picture's cells (tools/trade/shops/real.py photographs them): each one's place (m) before a wall and on
 *  boards of one colour, up where nothing of the beach is before or behind them, with neither sun nor tone curve */
interface Cells { at: [id: string, x: number, y: number, z: number, yaw: number][]; wall: string; board: string; boards: number[]; w: number; h: number; back: number; light: number; }
const ALOFT = 40;
let backing: THREE.Group | null = null;
function cellsOut(): void {
  const c = state.cells;
  if (!c) return;
  backing?.removeFromParent(); backing = new THREE.Group();
  const slab = (w: number, h: number, d: number, y: number, z: number, colour: string) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: colour, roughness: 0.9 })); m.position.set(0, y, z); backing!.add(m);
  };
  slab(c.w + 0.4, c.h + 0.4, 0.02, c.h / 2, c.back + 0.01, c.wall);
  for (const y of c.boards) slab(c.w, 0.022, c.back, y - 0.011, c.back / 2, c.board);
  backing.position.y = ALOFT; place.scene.add(backing);
  for (const [id, x, y, z, yaw] of c.at) spots.push({ id, x, y: y + ALOFT, z, yaw });
}

/** what stands where in each of the sets */
function layOut(): void {
  spots.length = 0;
  const like = state.row ? state.row.split(',') : rowOf(state.drink);
  if (state.set === 'one') spots.push({ x: 0, y: COUNTER, z: 0, id: state.drink, yaw: Math.PI + state.turn });
  else if (state.set === 'hand') spots.push({ x: 0, y: 1.32, z: -0.55, id: state.drink, yaw: Math.PI + state.turn });
  else if (state.set === 'row') {
    let w = 0;
    for (const id of like) w += DRINKS[drinkRow(id)].w + 0.035;
    let x = -w / 2;
    for (const id of like) { const d = DRINKS[drinkRow(id)]; spots.push({ x: x + d.w / 2, y: COUNTER, z: -state.away, id, yaw: Math.PI + state.turn }); x += d.w + 0.035; }
  } else if (state.set === 'stand') { standOut(); }
  else if (state.set === 'cells') cellsOut();
  else {
    // the back bar, its labels to the counter
    const rows = [like, ROWS[2], ROWS[4]];
    [1.38, 0.98, 1.75].forEach((y, r) => {
      let x = -1.36, i = 0;
      while (x < 1.40) { const id = rows[r][Math.floor(i / 3) % rows[r].length], d = DRINKS[drinkRow(id)]; if (!d.open) { spots.push({ x: x + d.w / 2, y, z: 1.36, id, yaw: Math.sin(i * 7.3) * 0.12 }); spots.push({ x: x + d.w / 2 + 0.01, y, z: 1.46, id, yaw: Math.sin(i * 3.1) * 0.2 }); } x += d.w + 0.008; i++; if (x > -0.06 && x < 0.03) x = 0.03; }
    });
  }
  let o = 0;
  const rec = near.rec, room = rec.length / BOTTLE_REC;
  spots.slice(0, room).forEach((p, i) => {
    quat.setFromAxisAngle(UP, p.yaw);
    rec.set([p.x, p.y, p.z, drinkRow(p.id), quat.x, quat.y, quat.z, quat.w, state.fill, state.cold, (i * 0.618 + 0.13) % 1, (state.open || p.id.startsWith('tank-') ? 1 : 0) + (state.set === 'hand' ? 4 : 0)], o);
    o += BOTTLE_REC;
  });
  near.show(Math.min(spots.length, room));
  feet.rec.set(rec); feet.show(Math.min(spots.length, room));
  // (the mugs' handles: the same instances over again)
  let n = 0;
  spots.slice(0, room).forEach((p, i) => { if (DRINKS[drinkRow(p.id)].handle && n < grips.room) grips.rec.set(rec.subarray(i * BOTTLE_REC, (i + 1) * BOTTLE_REC), n++ * BOTTLE_REC); });
  grips.show(n);
}

// ---------------------------------------------------------------- the stands' own, by the game's renderer
let trade: Trade | null = null;
const shared: SharedUniforms = { uNight: { value: 0 }, uNightTex: { value: new THREE.DataArrayTexture(new Uint8Array([0, 0, 0, 255, 0, 0, 0, 255]), 1, 1, 2) },
  uGroundRect: { value: new THREE.Vector4(-1250, 1250, 1 / 2500, 1 / 2500) }, uNightWin: { value: new THREE.Vector4(1, 1, 0, 0) }, uNightSize: { value: 1 },
  uHaze: { value: 40000 }, uFadeR: { value: 4000 }, uWet: { value: 0 }, uGrass: { value: new THREE.Vector4(0, 0.4, 0, 0) } };
(shared.uNightTex.value as THREE.DataArrayTexture).needsUpdate = true;
/** the kinds side by side, their fronts to the camera: on the counter, the sand before it, or a back shelf */
function standOut(): void {
  if (!trade) return;
  const recs: number[] = [], all = KINDS.kinds as { id: string; box?: number[] }[], ids = state.kinds.split(',');
  const wide = ids.map((id) => all.find((k) => k.id === id)?.box?.[3] ?? 0.5), whole = wide.reduce((a, w) => a + w + state.gap, -state.gap);
  const [h, z, head] = state.on === 'sand' ? [0, -2.3, Math.PI] : state.on === 'shelf' ? [1.38, 1.42, 0] : state.on === 'hung' ? [2.02, 0, Math.PI] : [COUNTER, 0, Math.PI];
  let x = -whole / 2;
  ids.forEach((id, i) => {
    const k = all.findIndex((r) => r.id === id);
    if (k < 0) { console.error('no kind', id); return; }
    recs.push(k, x + wide[i] / 2, -z, h, head, state.seed + i * 37, 0, 0, 0, 1, state.fill, 0.2, 1 + (state.chill + 1) * 4, 0);
    x += wide[i] + state.gap;
  });
  trade.setPlaced(new Float32Array(recs));
}

let dirty = 3;
function draw(): void {
  onMesh();
  if (trade) {
    trade.setShown(state.set === 'stand');
    if (state.set === 'stand') {
      camera.updateMatrixWorld();
      for (let i = 0; i < 3; i++) trade.update(camera.position, 12);        // (the ground is asked for first, then the lists)
      trade.group.traverse((o) => { const m = o as THREE.InstancedMesh; if (m.isInstancedMesh) { m.receiveShadow = true; m.castShadow = m.name === 'props' || m.name === 'trade_far'; } });
    }
  }
  const alone = state.set === 'stand' && state.map === 'sky';
  if (trade?.drinks) trade.drinks.skyAlone = alone;
  lightAround(place.sunDir, place.sun.color, place.sun.visible ? place.sun.intensity : 0, alone);
  if (direct) renderer.render(place.scene, camera); else composer.render();
  count.textContent = state.set === 'stand' ? '' : String(each());
}
function size(): void {
  renderer.setSize(innerWidth, innerHeight); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); dirty = 3;
}
addEventListener('resize', size);
orbit.addEventListener('change', () => { dirty = Math.max(dirty, 1); });

function look(cam: number[], to: number[], fov = 40): void {
  camera.position.fromArray(cam); camera.fov = fov; camera.updateProjectionMatrix(); orbit.target.fromArray(to); orbit.update(); dirty = 3;
}
/** where to stand for each set */
function stand(): void {
  const d = DRINKS[drinkRow(state.drink)], h = d.h;
  if (state.set === 'one') look([0.10, COUNTER + h * 0.80, h * 1.75], [0, COUNTER + h * 0.50, 0]);
  else if (state.set === 'stand') { if (state.on === 'sand') look([0.3, 1.1, -0.9], [0, 0.2, -2.3], 45); else if (state.on === 'shelf') look([0, 1.6, 0.3], [0, 1.5, 1.4], 48); else look([0.2, COUNTER + 0.45, 1.0], [0, COUNTER + 0.13, 0], 45); }
  else if (state.set === 'hand') look([0, 1.32 + h * 0.65, -0.55 + h * 1.6], [0, 1.32 + h * 0.5, -0.55]);
  else if (state.set === 'row') look([0.12, COUNTER + 0.26, 0.92], [0, COUNTER + 0.11, 0]);
  else look([0.35, 1.52, 0.35], [0.12, 1.42, 1.4], 48);
}
function apply(o: Partial<State>): void {
  const was = { ...state };
  Object.assign(state, o);
  layOut();
  const bare = state.set === 'cells';
  if (backing) backing.visible = bare;
  place.sun.visible = !bare; renderer.toneMapping = bare ? THREE.LinearToneMapping : THREE.ACESFilmicToneMapping;
  // (under the roof the eye opens up, as the game's does)
  const exposure = bare ? state.cells?.light ?? 1 : { noon: 0.76, shade: 0.95, evening: 1.15 }[state.light] * ((state.set === 'shelf' || state.set === 'stand' && state.on === 'shelf') && state.light !== 'evening' ? 2.6 : 1);
  if (renderer.toneMappingExposure !== exposure || was.light !== state.light || !place.scene.environment || was.set !== state.set || was.on !== state.on || was.map !== state.map || bare) {
    renderer.toneMappingExposure = exposure;
    // (a printed picture's bottles have their own wall round them, not the beach bar)
    const at = bare ? new THREE.Vector3(0, ALOFT + (state.cells?.h ?? 2.4) / 2, -0.2) : state.set === 'stand' ? new THREE.Vector3(0, state.on === 'sand' ? 0.3 : 1.2, state.on === 'sand' ? -2.3 : state.on === 'shelf' ? 1.0 : 0) : state.set === 'shelf' ? new THREE.Vector3(0, 1.5, 1.15) : state.set === 'hand' ? new THREE.Vector3(0, 1.45, -0.55) : new THREE.Vector3(0, COUNTER + 0.14, 0);
    place.setLight(renderer, state.light, at, [near.mesh, feet.mesh, grips.mesh, ...(trade ? [trade.group] : [])], state.set === 'stand' && state.map === 'sky' ? new THREE.Vector3(0, 70, -40) : at);
  }
  dirty = 3;
}

// ---------------------------------------------------------------- the panel
function panel(): void {
  const p = document.getElementById('panel')!;
  p.querySelector('h1')!.addEventListener('click', () => p.classList.toggle('shut'));
  const row = (name: string, el: HTMLElement, out?: HTMLElement) => { const l = document.createElement('label'), s = document.createElement('span'); s.textContent = name; l.append(s, el); if (out) l.append(out); p.append(l); };
  const pick = (name: string, key: 'drink' | 'set' | 'light', of: string[]) => {
    const s = document.createElement('select');
    for (const v of of) s.add(new Option(v, v, false, v === state[key]));
    s.onchange = () => { apply({ [key]: s.value } as Partial<State>); if (key !== 'light') stand(); s.blur(); };
    row(name, s);
  };
  const slide = (name: string, key: 'fill' | 'cold' | 'turn', lo: number, hi: number) => {
    const s = document.createElement('input'), o = document.createElement('output');
    Object.assign(s, { type: 'range', min: String(lo), max: String(hi), step: '0.01', value: String(state[key]) }); o.textContent = state[key].toFixed(2);
    s.oninput = () => { o.textContent = (+s.value).toFixed(2); apply({ [key]: +s.value }); };
    row(name, s, o);
  };
  pick('Drink', 'drink', DRINKS.map((d) => d.id)); pick('Set', 'set', ['one', 'row', 'shelf', 'hand', 'stand']); pick('Light', 'light', ['noon', 'shade', 'evening']);
  slide('Fill', 'fill', 0, 1.1); slide('Cold', 'cold', 0, 1); slide('Turn', 'turn', -3.14, 3.14);
  const tick = (name: string, key: 'open' | 'wire', out?: HTMLElement) => { const c = document.createElement('input'); c.type = 'checkbox'; c.checked = state[key]; c.onchange = () => apply({ [key]: c.checked } as Partial<State>); row(name, c, out); };
  tick('Cap off', 'open');
  // (what it is drawn on; how many triangles that is)
  const s = document.createElement('select');
  for (const [k, name] of [['game', 'as the game picks it'], ...MESHES.map((m, i) => [String(i), `${i ? 'further off ' + i : 'closest'}: ${2 * ((m[0] - 1) * (m[1] - 1) + (m[2] - 1) * (m[3] - 1))}`])]) s.add(new Option(name, k, false, k === state.mesh));
  s.onchange = () => { apply({ mesh: s.value }); s.blur(); };
  row('Mesh', s);
  tick('Wires', 'wire', count);
}

const plain = params.get('plain') === '1', count = document.createElement('output');
const ready = (async () => {
  const [buf, ink, print, wet] = await Promise.all([fetch(`/public/textures/trade_bottles.bin?${Date.now()}`).then((r) => r.arrayBuffer()), sheets('albedo'), sheets('print'), wetPicture(), place.ready, kernel()]);
  const table = bottleTables(buf), maps: BottleMaps = { ...table, ink, print, wet };
  needs = table.needs;
  shapes = MESHES.map((_, k) => bottleMesh(k));
  // (?plain=1: as they are drawn further off, and at arm's length on Low and Medium; with &q=low as it is there)
  near = new BottleSet(shapes[0], 260, plain ? plainMaterial(maps, true, undefined, BUG[params.get('bug') ?? ''] ?? '') : bottleMaterial(maps, behind, BUG[params.get('bug') ?? ''] ?? ''));
  feet = footSet(260, plain ? footPlainMaterial(maps) : footMaterial(maps, place.sunDir));
  near.mesh.renderOrder = 5; feet.mesh.renderOrder = 4;
  grips = new BottleSet(handleGeometry(24, 6), 60, near.mesh.material);
  grips.mesh.renderOrder = 5.1;
  if (!plain) near.mesh.onBeforeRender = grips.mesh.onBeforeRender = (r, _, cam) => { if (cam === camera) behind.once(r, cam); };
  place.scene.add(feet.mesh, near.mesh, grips.mesh);
  const wire = bottleMaterial(maps, behind, 'outgoingLight = vec3(1.6, 1.25, 0.35);');
  wire.wireframe = true;
  wires = new THREE.Mesh(near.mesh.geometry, wire); wires.renderOrder = 5.05; wires.frustumCulled = false; wires.matrixAutoUpdate = false; wires.visible = false; wires.onBeforeRender = near.mesh.onBeforeRender;
  near.mesh.material.polygonOffset = true; near.mesh.material.polygonOffsetFactor = near.mesh.material.polygonOffsetUnits = 1;
  place.scene.add(wires);
  viewCull.setMargin(0);
  if (q.trade > 0) {
    trade = new Trade(place.scene, shared, q.trade, q.tradeNear, (_, out) => { out.fill(0); }, q.tradeClose, q.tradeNearCap);
    await trade.load(renderer);
  }
  size(); panel(); apply({});
  if (list('cam')) look(list('cam')!, list('to') ?? [0, COUNTER + 0.12, 0], num('fov', 40)); else stand();
  draw(); draw();
  // (bubbles only rise while the page is looked at)
  let odd = false;
  renderer.setAnimationLoop((t) => {
    orbit.update(); odd = !odd;
    if (state.set === 'stand' && trade && (trade.drinks?.shown[0] ?? 0) > 0 && document.hasFocus() && odd) dirty = Math.max(dirty, 1);
    if (odd && document.hasFocus() && spots.some((p) => { const d = DRINKS[drinkRow(p.id)]; return d.fizz > 0 && (d.open || state.open); })) { bottleTime.value = t / 1000 % 600; dirty = Math.max(dirty, 1); }
    if (dirty > 0) { dirty--; draw(); }
  });
})();
ready.catch((e: unknown) => console.error(e));
Object.assign(window, { __drinks: { ready, each, look, set: (o: Partial<State>) => { apply(o); }, stand, draw, state, names: DRINKS.map((d) => d.id), info: renderer.info, camera, renderer, get trade() { return trade; } } });
