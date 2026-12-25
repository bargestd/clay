// The street's motions on a page of their own (playground/hold.html, from the hub, dev only; Kobina, 22 Dec 2026: "You can
// make a play ground to test things in isolation first"): the game's own people (src/npc/materials.ts) in any clip of the
// street's and the bars' (clips.bin), seated ones on a stool as high as asked with any legs that go with the clip, the hands
// closed round a glass, a bottle or a phone (src/npc/fingers.ts) and the drinks in them (src/render/heldDrinks.ts), on bare
// ground under a sun. Nothing of the city, no simulation: their records are written here.
//   ?who=man-2,woman   which bodies (all ten without it); &wear=skirt|dress|shorts.. what they wear, by the outfit's name
//   &clip=both (the two drinking) or any of the street's (sitTable, walkPhone, gndCross ..); &legs=over the legs' pose;
//   &seat=0.43 (m); &pick=0..15 what they hold (one each otherwise)
//   &t=1.4   the motion's second (without it, it plays); &q=low|medium|high|ultra; &level=0..3 the people's mesh
//   &cam=x,y,z&to=x,y,z&fov=   metres, they stand along x and face +z; drag and wheel otherwise
// window.__hold: { ready, look(cam, to, fov), at(t), set({ clip, legs, seat }), draw() }
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { getQuality } from '../core/quality';
import { fetchOutfit, humanGeometry, loadHumans, loadPeople } from '../npc/assets';
import { H } from '../npc/layout';
import type { StreetLife } from '../npc/life';
import { peopleMaterial, type LifeUniforms } from '../npc/materials';
import { CLIP } from '../npc/clips';
import { CLIP_GROUPS, LEG_TITLES, clipTitle } from '../npc/clipNames';
import { HeldDrinks } from '../render/heldDrinks';
import type { SharedUniforms } from '../render/materials';
import { Trade } from '../render/trade';
import initClips, { seat_at } from '../wasm/clips/accra_clips.js';

const params = new URLSearchParams(location.search), num = (k: string, d: number) => Number(params.get(k) ?? d);
const list = (k: string) => params.get(k)?.split(',').map(Number);
if (!params.has('q')) params.set('q', 'high');
const q = getQuality(params), NPC = '/data/v1/npc/';
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(num('dpr', Math.min(devicePixelRatio, 2)));
renderer.capabilities.maxTextures = renderer.getContext().getParameter(renderer.getContext().MAX_COMBINED_TEXTURE_IMAGE_UNITS) as number;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.62;
document.body.append(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, 0.02, 400), orbit = new OrbitControls(camera, renderer.domElement);
scene.background = new THREE.Color(0x9fb9cc);
const [az, el] = (list('sun') ?? [30, 48]).map((d) => (d * Math.PI) / 180), sun = new THREE.DirectionalLight(0xfff1dd, 4.6);
sun.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(40);
sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.normalBias = 0.01;
Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 90 });
scene.add(sun, sun.target, new THREE.HemisphereLight(0xbcd4ee, 0x8a7358, 1.1));
{
  const sky = new THREE.Scene(), dome = new THREE.SphereGeometry(10, 24, 16), c: number[] = [], p = dome.getAttribute('position'), k = new THREE.Color();
  const top = new THREE.Color(0x4f83b8), low = new THREE.Color(0xcfd9dc), dirt = new THREE.Color(0x8a7657);
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 10; k.copy(y < 0 ? dirt : low).lerp(y < 0 ? dirt : top, Math.max(0, y) ** 0.6); c.push(k.r, k.g, k.b); }
  dome.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  sky.add(new THREE.Mesh(dome, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(sky).texture;
}
const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xb39f80, roughness: 1 }));
floor.receiveShadow = true;
scene.add(floor);
const shared: SharedUniforms = { uNight: { value: 0 }, uNightTex: { value: new THREE.DataArrayTexture(new Uint8Array([0, 0, 0, 255, 0, 0, 0, 255]), 1, 1, 2) },
  uGroundRect: { value: new THREE.Vector4(-1250, 1250, 1 / 2500, 1 / 2500) }, uNightWin: { value: new THREE.Vector4(1, 1, 0, 0) }, uNightSize: { value: 1 },
  uHaze: { value: 40000 }, uFadeR: { value: 4000 }, uWet: { value: 0 }, uGrass: { value: new THREE.Vector4(0, 0.4, 0, 0) } };
(shared.uNightTex.value as THREE.DataArrayTexture).needsUpdate = true;

const look = (cam: number[], to: number[], fov = 30): void => { camera.position.fromArray(cam); camera.fov = fov; camera.updateProjectionMatrix(); orbit.target.fromArray(to); orbit.update(); };
const size = (): void => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
addEventListener('resize', size);
size();

let draw = (): void => {};
const until = async (ok: () => boolean): Promise<void> => { while (!ok()) await new Promise((r) => { setTimeout(r, 30); }); };
let time = num('t', -1), names: string[] = [], set: (o: { clip?: string; legs?: string; seat?: number }) => void = () => {};
const u: LifeUniforms = { uSun: { value: sun.position.clone().normalize() }, uLife: { value: null }, uAlpha: { value: 1 }, uLifeTime: { value: 0 } };
const PICK = Array.from({ length: 16 }, () => -1);
// (a look number for each thing to hold, fingers.ts heldPick: of the face's and the hair colour's bits alone, nothing on their heads)
for (let n = 0; n < 1 << 11 && PICK.includes(-1); n++) { const look = ((n >> 5) << 22 | (n & 31)) >>> 0; let x = look; x ^= x >>> 9; const k = Math.imul(x, 2654435769) >>> 28; if (PICK[k] < 0) PICK[k] = look; }

const ready = (async () => {
  const [ppl, hum] = await Promise.all([loadPeople(NPC, 0, 0, q.lifeDetail, q.lifeArt, false, q.faceShapes, q.lifeFingers, 2), loadHumans(NPC, 0, q.lifeDetail, q.humanClose > 0, q.humanFaces > 0, q.humanCloth)]);
  names = ppl.motions.meta.clips.map((c) => c.name);
  await initClips();
  const bodies = Object.keys(hum.meta.bodies), who = params.get('who')?.split(',') ?? bodies, own = params.get('pick'), M = ppl.motions, legNames = M.meta.legs ?? [];
  const now = { clip: params.get('clip') ?? 'sitTable', legs: params.get('legs') ?? '', seat: num('seat', 0.43) };
  const wear = params.has('wear') ? new RegExp(params.get('wear')!) : /beach-shirt\.men-shorts-beach$|unisex-tee|unisex-hoodie\.unisex-jeans$/;
  const people = who.flatMap((b) => (now.clip === 'both' ? ['drink', 'drinkF'] : ['']).map((c) => ({ body: b, clip: c })));
  const cards = new Float32Array(256 * 4 * 4), F = ppl.look.frames, look0 = ppl.look, level = num('level', q.lifeDetail >= 2 ? (q.humanClose > 0 ? 3 : 0) : 1);
  const PER = 6, at0 = 512, tex = new THREE.DataTexture(cards, 256, 4, THREE.RGBAFormat, THREE.FloatType);
  const mat = peopleMaterial(u, shared, ppl.anim, level, false, { ...look0, dm: hum.dm }), group = new THREE.Group();
  const gap = num('gap', 0.85), files = new Map<string, Promise<Awaited<ReturnType<typeof fetchOutfit>>>>();
  const outfit = people.map((p) => hum.meta.outfits.find((x) => x.body === p.body && wear.test(x.file)) ?? hum.meta.outfits.find((x) => x.body === p.body)!);
  await Promise.all(people.map(async (_, i) => {
    const o = outfit[i];
    if (!files.has(o.file)) files.set(o.file, fetchOutfit(NPC, o, q.lifeDetail >= 2, q.humanClose > 0));
    const f = await files.get(o.file)!, buf = level === 3 ? f.close! : level === 0 ? f.near! : f.rest;
    const { geom } = humanGeometry(buf, level === 3 ? { ...o.lods[3], uv: true } as never : o.lods[level]), mesh = new THREE.Mesh(geom, mat);
    geom.setAttribute('aStart', new THREE.InstancedBufferAttribute(new Float32Array([at0 + i * PER]), 1, false, 1e9));
    geom.instanceCount = 1;
    mesh.frustumCulled = false; mesh.receiveShadow = true;
    group.add(mesh);
  }));
  const stools = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.17, 0.17, 1, 24).translate(0, -0.5, 0), new THREE.MeshStandardMaterial({ color: 0x8a6a48, roughness: 0.8 }), people.length);
  stools.receiveShadow = true; group.add(stools);
  set = (o) => {
    Object.assign(now, o);
    const m = new THREE.Matrix4();
    people.forEach((p, i) => {
      const c = Math.max(0, names.indexOf(p.clip || now.clip)), [row, len, , rows, flags, legs] = M.table.subarray(c * 6, c * 6 + 6), sk = hum.meta.bodies[p.body].skel, base = sk * F;
      const x = (i - (people.length - 1) / 2) * gap, pick = own === null ? i % 16 : Number(own), lift = outfit[i].lift ?? 0, hue = [0xe8b32a, 0x2c7a6b, 0xc84a3a, 0xe9e4d8, 0x5a4a8a, 0x3a6ea8][i % 6];
      let at = 0, y = lift, high = 0;
      if (flags & CLIP.seated) {
        // (as sit.rs sets one down: the legs' row over the clip's, the hips as low as the seat has them)
        const fit = legNames.map((_, k) => k).filter((k) => legs / 2 ** k & 1), pose = fit.includes(legNames.indexOf(now.legs)) ? legNames.indexOf(now.legs) : fit[0];
        const ground = legNames[pose].startsWith('gnd'), [n, hip] = seat_at(M.seats, pose, now.seat - (ground ? 0 : lift));
        at = n; high = ground ? 0 : now.seat; y = hip - M.seats[1 + legNames.length * 4 + sk] + (ground ? 0 : lift);
      }
      cards.set([x, y, 0, 0, x, y, 0, 0, row + base + 65536 * at, rows, flags & CLIP.loop ? rows / len : (rows - 1) / Math.max(1, len - 1), 0, base, PICK[pick], 1, -100, hue, 0x3b4a66, hue, 0x222222, 0x6b4630,
        /skirt|dress/.test(outfit[i].file) ? 1 << 22 : 0, 0x2a2420, 0], (at0 + i * PER) * 4);
      stools.setMatrixAt(i, m.makeScale(1, Math.max(high, 1e-4), 1).setPosition(x, high, 0));
    });
    stools.instanceMatrix.needsUpdate = true; tex.needsUpdate = true;
  };
  set({});
  // (all of them in the finest list of what is held)
  people.forEach((_, i) => { cards[(at0 - 64) * 4 + i] = at0 + i * PER; });
  tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.needsUpdate = true;
  u.uLife.value = tex;
  scene.add(group);
  const trade = new Trade(scene, shared, 300, q.tradeNear, (_, out) => { out.fill(0); }, q.tradeClose);
  await trade.load(renderer);
  await until(() => !!trade.stuff && !!trade.drinks);
  const watchers: ((f: Float32Array) => void)[] = [], h = ppl.look.holds;
  const life = { drinkers: h && { u, anim: ppl.anim, frames: F, animW: ppl.look.animW ?? 0, group, holds: h.tex, grips: h.grips }, watch: (f: (s: Float32Array) => void) => watchers.push(f) } as unknown as StreetLife;
  const held = HeldDrinks.create(trade, life, q.drinksReal > 0), head = new Float32Array(1024);
  if (!held) throw new Error('no drink is drawn on this preset');
  head[H.held + 2 * num('mesh', 0)] = at0 - 64; head[H.held + 2 * num('mesh', 0) + 1] = people.length;
  for (const w of watchers) w(head);
  panel(now, M.table, legNames, `${who.length > 3 ? `${who.length} bodies` : who.join(', ')}`);
  look(list('cam') ?? [0, 1.45, 4.5 + people.length * gap * 0.62], list('to') ?? [0, 1.2, 0], num('fov', 30));
  const frame = () => { trade.update(camera.position, 12); renderer.render(scene, camera); };
  draw = () => { u.uLifeTime.value = time < 0 ? performance.now() / 1000 : time; frame(); };
  // (some hundred frames: the programs' warm-up and the pictures on their way)
  for (let i = 0; i < 40; i++) { draw(); await new Promise((r) => { setTimeout(r, 15); }); }
})();
/** the page's own controls: the clip, and where it is a seated one the legs and the seat */
function panel(now: { clip: string; legs: string; seat: number }, table: Float32Array, legNames: string[], who: string): void {
  const at = document.getElementById('at')!, el = <K extends keyof HTMLElementTagNameMap>(tag: K, o: Record<string, string>, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); Object.assign(e, o); e.append(...kids); return e; };
  const back = el('a', { href: '/playground.html', textContent: 'All pages' }), pick = el('select', { id: 'clip' }), legs = el('select', { id: 'legs' }), high = el('input', { id: 'seat', type: 'range', min: '34', max: '80', step: '1' });
  const cm = el('span', {}), play = el('button', { id: 'play', textContent: time < 0 ? 'Pause' : 'Play' }), seated = el('div', {}, el('label', {}, 'Legs ', legs), el('label', {}, 'Seat ', high, cm));
  if (now.clip === 'both') pick.append(el('option', { value: 'both', textContent: 'Drinking, both' }));
  for (const [title, list] of [...CLIP_GROUPS, ['Standing', names.filter((n) => !CLIP_GROUPS.some(([, l]) => l.includes(n)))] as [string, string[]]]) {
    const here = list.filter((n) => names.includes(n));
    if (here.length) pick.append(el('optgroup', { label: title }, ...here.map((n) => el('option', { value: n, textContent: clipTitle(n) }))));
  }
  const sync = (): void => {
    const c = names.indexOf(now.clip), fit = c < 0 ? [] : legNames.filter((_, k) => table[c * 6 + 5] / 2 ** k & 1);
    pick.value = now.clip;
    seated.hidden = !fit.length;
    if (fit.length && !fit.includes(now.legs)) now.legs = fit[0];
    legs.replaceChildren(...fit.map((n) => el('option', { value: n, textContent: LEG_TITLES[n] ?? n })));
    legs.value = now.legs; high.value = String(Math.round(now.seat * 100)); cm.textContent = ` ${high.value} cm`;
    high.disabled = fit[0]?.startsWith('gnd') ?? false;
  };
  const put = (o: { clip?: string; legs?: string; seat?: number }): void => { set(o); sync(); };
  pick.onchange = () => put({ clip: pick.value });
  legs.onchange = () => put({ legs: legs.value });
  high.oninput = () => put({ seat: Number(high.value) / 100 });
  play.onclick = () => { time = time < 0 ? performance.now() / 1000 : -1; play.textContent = time < 0 ? 'Pause' : 'Play'; };
  at.replaceChildren(back, el('b', {}, who), el('label', {}, 'Motion ', pick), seated, play);
  sync();
}
ready.catch((e: Error) => { document.getElementById('at')!.textContent = e.message; console.error(e); });
renderer.setAnimationLoop(() => { orbit.update(); draw(); });
Object.assign(window, { __hold: { ready, look: (c: number[], t: number[], f?: number) => { look(c, t, f); draw(); }, at: (t: number) => { time = t; draw(); }, set: (o: { clip?: string; legs?: string; seat?: number }) => { set(o); draw(); }, draw: () => draw(), info: renderer.info } });
