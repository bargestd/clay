// The people drinking at the beach bars on a page of their own (playground/hold.html, dev only; Kobina, 22 Dec 2026: "You can
// make a play ground to test things in isolation first"): the game's own people (src/npc/materials.ts), the bars' drinking
// motions, the hands closed round a glass and a bottle (src/npc/fingers.ts) and the drinks in them (src/render/heldDrinks.ts),
// on bare ground under a sun. Nothing of the city, no simulation: their records are written here.
//   ?who=man-2,woman   which bodies (all ten without it); &clip=drink|drinkF|both, or any of the pack's own (walkPhone, phone,
//   walkLoad, idle: what their hands do); &pick=0..15 what they hold (one each otherwise)
//   &t=1.4   the motion's second (without it, it plays); &q=low|medium|high|ultra; &level=0..3 the people's mesh
//   &cam=x,y,z&to=x,y,z&fov=   metres, they stand along x and face +z; drag and wheel otherwise
// window.__hold: { ready, look(cam, to, fov), at(t), pick(k), draw() }
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { getQuality } from '../core/quality';
import { fetchOutfit, humanGeometry, loadHumans, loadPeople } from '../npc/assets';
import { H } from '../npc/layout';
import type { StreetLife } from '../npc/life';
import { peopleMaterial, type LifeUniforms } from '../npc/materials';
import { HeldDrinks } from '../render/heldDrinks';
import type { SharedUniforms } from '../render/materials';
import { Trade } from '../render/trade';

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
let time = num('t', -1), names: string[] = [];
const u: LifeUniforms = { uSun: { value: sun.position.clone().normalize() }, uLife: { value: null }, uAlpha: { value: 1 }, uLifeTime: { value: 0 } };
const PICK = Array.from({ length: 16 }, () => -1);
// (a look number for each thing to hold, fingers.ts heldPick: of the face's and the hair colour's bits alone, nothing on their heads)
for (let n = 0; n < 1 << 11 && PICK.includes(-1); n++) { const look = ((n >> 5) << 22 | (n & 31)) >>> 0; let x = look; x ^= x >>> 9; const k = Math.imul(x, 2654435769) >>> 28; if (PICK[k] < 0) PICK[k] = look; }

const ready = (async () => {
  const [ppl, hum] = await Promise.all([loadPeople(NPC, 0, 0, q.lifeDetail, q.lifeArt, false, q.faceShapes, q.lifeFingers, 2), loadHumans(NPC, 0, q.lifeDetail, q.humanClose > 0, q.humanFaces > 0, q.humanCloth)]);
  names = ((await (await fetch(`${NPC}people.json`)).json()) as { clips: { name: string }[] }).clips.map((c) => c.name);
  const bodies = Object.keys(hum.meta.bodies), who = (params.get('who')?.split(',') ?? bodies), clip = params.get('clip') ?? 'both', own = params.get('pick');
  const wear: Record<string, RegExp> = { default: /beach-shirt\.men-shorts-beach$|unisex-tee|unisex-hoodie\.unisex-jeans$/ };
  const people = who.flatMap((b) => (clip === 'both' ? ['drink', 'drinkF'] : [clip]).map((c) => ({ body: b, clip: c })));
  const cards = new Float32Array(256 * 4 * 4), F = ppl.look.frames, look0 = ppl.look, level = num('level', q.lifeDetail >= 2 ? (q.humanClose > 0 ? 3 : 0) : 1);
  const PER = 6, at0 = 512, tex = new THREE.DataTexture(cards, 256, 4, THREE.RGBAFormat, THREE.FloatType);
  const mat = peopleMaterial(u, shared, ppl.anim, level, false, { ...look0, dm: hum.dm }), group = new THREE.Group();
  const gap = num('gap', 0.85), files = new Map<string, Promise<Awaited<ReturnType<typeof fetchOutfit>>>>();
  await Promise.all(people.map(async (p, i) => {
    const o = hum.meta.outfits.find((x) => x.body === p.body && wear.default.test(x.file)) ?? hum.meta.outfits.find((x) => x.body === p.body)!;
    if (!files.has(o.file)) files.set(o.file, fetchOutfit(NPC, o, q.lifeDetail >= 2, q.humanClose > 0));
    const f = await files.get(o.file)!, buf = level === 3 ? f.close! : level === 0 ? f.near! : f.rest;
    const { geom } = humanGeometry(buf, level === 3 ? { ...o.lods[3], uv: true } as never : o.lods[level]), mesh = new THREE.Mesh(geom, mat);
    geom.setAttribute('aStart', new THREE.InstancedBufferAttribute(new Float32Array([at0 + i * PER]), 1, false, 1e9));
    geom.instanceCount = 1;
    mesh.frustumCulled = false; mesh.receiveShadow = true;
    group.add(mesh);
    const row = clipRow(ppl, p.clip), x = (i - (people.length - 1) / 2) * gap, pick = own === null ? i % 16 : Number(own), k = (at0 + i * PER) * 4;
    const base = hum.meta.bodies[p.body].skel * F, hue = [0xe8b32a, 0x2c7a6b, 0xc84a3a, 0xe9e4d8, 0x5a4a8a, 0x3a6ea8][i % 6];
    cards.set([x, o.lift ?? 0, 0, 0, x, o.lift ?? 0, 0, 0, row[0] + base, row[1], 1, 0, base, PICK[pick], 1, -100, hue, 0x3b4a66, hue, 0x222222, 0x6b4630, 0, 0x2a2420, 0], k);
  }));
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
  document.getElementById('at')!.textContent = people.map((p) => `${p.body} ${p.clip}`).join(' · ');
  look(list('cam') ?? [0, 1.45, 4.5 + people.length * gap * 0.62], list('to') ?? [0, 1.2, 0], num('fov', 30));
  const frame = () => { trade.update(camera.position, 12); renderer.render(scene, camera); };
  draw = () => { u.uLifeTime.value = time < 0 ? performance.now() / 1000 : time; frame(); };
  // (some hundred frames: the programs' warm-up and the pictures on their way)
  for (let i = 0; i < 40; i++) { draw(); await new Promise((r) => { setTimeout(r, 15); }); }
})();
/** a clip's first row and length, by name */
function clipRow(ppl: Awaited<ReturnType<typeof loadPeople>>, name: string): [number, number] {
  const own = names.indexOf(name);
  if (own >= 0) return [ppl.clips[own * 3], ppl.clips[own * 3 + 1]];
  const k = (ppl.look.holds?.grips ?? []).find(([, g]) => (name === 'drink' ? g === 6 : g === 14));
  const row = k?.[0] ?? 0, c = Array.from({ length: ppl.clips.length / 3 }, (_, i) => i).find((i) => ppl.clips[i * 3] === row);
  return [row, c === undefined ? 1 : ppl.clips[c * 3 + 1]];
}
ready.catch((e: Error) => { document.getElementById('at')!.textContent = e.message; console.error(e); });
renderer.setAnimationLoop(() => { orbit.update(); draw(); });
Object.assign(window, { __hold: { ready, look: (c: number[], t: number[], f?: number) => { look(c, t, f); draw(); }, at: (t: number) => { time = t; draw(); }, draw: () => draw(), info: renderer.info } });
