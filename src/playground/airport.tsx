// Chale City International Airport from the inside, on a page of its own (playground/airport.html, dev only; docs/research/airport). Kobina, 31 Dec 2026: "let's build the Kotoka
// international airport interior"; a playground first (CLAUDE.md). The check-in hall is src/airport/hall.ts, its light baked (tools/airport/bake.mjs). Nothing of the city.
//   ?q=<preset>&qset=...  as in the game   &ui=0  the view alone   &view=<name>  one of VIEWS   &hold=1  draws only when asked (__airport.draw(n))   &hour=20
// Click the view, then W A S D or the arrows walk, the mouse looks, Shift runs, F works the lifts, Esc lets go. One building: every part is walked to from every other.
// window.__airport: { hall, draw(n), view(name), views, stand(x, y, faces, pitch, up, fov), set({hour}), scene(), takeShine(side), info(), cost(n) }
import { useSyncExternalStore, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowLeft, Plane as Icon } from 'lucide-react';
import * as THREE from 'three';
import '../editor/ui/carsLibrary.css';
import './playground.css';
import '@sculptor/styles.css';
import '../editor/editor.css';
import { getQuality } from '../core/quality';
import { Panel } from '../editor/ui/panel/Panel';
import { AirportEdit } from './airportEdit';
import { button, buttons, group, note, slider, toggle, type Items } from '../editor/ui/panel/items';
import { LocalLights } from '../render/lights';
import { KINDS, LightBook, type LightDoc } from '../render/lights/doc';
import { DAY_GRADE, Post } from '../render/lighting/post';
import { setFade } from '../render/fade';
import { Hall } from '../airport/hall';
import { PARTS, VOLUMES } from '../airport/hallShader';
import { Lifts } from '../airport/lifts';
import { Home } from '../mall/home';
import { plants } from '../airport/plants';
import { Branches, type At } from '../mall/branch';
import { SHOPS } from '../mall';
import { copiesReady, fillCopies } from '../core/scene/copies';
import { viewCull } from '../render/viewCull';
import { apron_seen, gate_door, masts, place_at, seen, stand_of } from '../wasm/airport/accra_airport.js';
import type { Plane } from '../airport/plane';
import type { Jumbo } from '../airport/jumbo';
import { truck } from '../airport/truck';
import { Depart } from '../airport/depart';
import { MIRROR } from '../airport/floorMirror';
import { PICTURE, plan, TIME } from '../core/frame/plan';

const params = new URLSearchParams(location.search); if (!params.has('q')) params.set('q', 'high');
const q = getQuality(params); if (q.bounce) q.bounce = 2; // (one baked volume whatever the preset)
const ui = params.get('ui') !== '0', canvas = document.getElementById('pg-view') as HTMLCanvasElement, noteEl = document.getElementById('pg-note')!;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: q.antialias && !q.light, preserveDrawingBuffer: true, powerPreference: 'high-performance', stencil: true });
renderer.capabilities.maxTextures = renderer.getContext().getParameter(renderer.getContext().MAX_COMBINED_TEXTURE_IMAGE_UNITS) as number;
renderer.setPixelRatio(Number(params.get('dpr')) || Math.min(devicePixelRatio, q.pixelRatioCap)); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.info.autoReset = false;
const lights = LocalLights.install(renderer, q, true, true, true), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(66, 1, 0.08, 400), sky = new THREE.Color(), hemi = new THREE.HemisphereLight(0xffffff, 0xa89880, 1);
scene.background = sky; scene.add(hemi); lights?.attach(scene); setFade(q.fade, q.splatFar);
const post = q.light ? new Post(renderer, scene, camera, { ao: q.ao, aoSamples: q.aoSamples, bloom: q.bloom, aa: q.aa }) : null; if (post?.ao) Object.assign(post.ao.configuration, { aoRadius: 0.9, intensity: 2.2 });
const NAMES = Object.keys(PARTS), halls = await Promise.all(NAMES.map((n) => Hall.make(renderer, n, q.airport, q.mallShine, q.airportMirror, q.texAniso, q.airportCams, q.adPictures)));
// (one building: the check-in hall's core has all the floors, what stands on them and the lifts; each part draws its own)
const core = halls[0].core; for (const h of halls) { if (h !== halls[0]) core.join(h.core); scene.add(h.group); }
const cabin = await Home.load(renderer, q.mallFit, halls[0].lamps, halls[0].shine, q.mallShine).catch((e: unknown) => { console.warn('the lifts\' cabin', e); return null; });
const lifts = new Lifts(core, halls[0].solid, cabin && { geometry: cabin.near.get('lift')!, material: cabin.material }); scene.add(lifts.group);
// (its shops are branches of Chale City Mall's, fitted and stocked by the mall's own crate; the hall's core says where: gallery.rs `shop`)
const branches = q.mallShops ? await (() => { const at: At[] = []; halls.forEach((h, part) => { const v = h.core.shops(); for (let i = 0; i < v.length; i += 9) { const [x, y, z, a, b, w, deep, tall, shop] = v.subarray(i, i + 9), p = (u: number, t: number): number[] => [x + a * u - b * t, y + b * u + a * t]; at.push({ ring: [...p(-w / 2, -deep), ...p(w / 2, -deep), ...p(w / 2, 0), ...p(-w / 2, 0)], z, tall, shop, part }); } }); return Branches.make(renderer, at, cabin, q.mallShops, q.mallGoods, q.mallDrinks, q.mallRacks, q.mallPanes, halls[0].lamps); })() : null;
if (branches) { scene.add(branches.group); core.stands(branches.core.branch_walls()); }
// (the lounge's sofas and low tables: the mall's models, where the core says)
const refill: (() => void)[] = []; if (branches) for (const h of halls) for (const [part, id, colour] of [['sofa', 'pack-sofa', 0x22605e], ['low table', 'pack-lounge', 0], ['office chair', 'chair-task', 0]] as const) { let m: THREE.InstancedMesh | null = null; const again = (): void => { const at = h.core.places_of(part); if (m) { m.removeFromParent(); m.dispose(); m = null; } if (at.length) h.group.add(m = branches.pieces(id, at, colour)); }; again(); refill.push(again); }
for (const h of halls) { const g = await plants(renderer, h.core, q.mallGreen); h.group.add(g); if (g.again) refill.push(g.again); } // (the mall's hedges, the city's plants)
let place = NAMES.includes(params.get('place') ?? '') ? params.get('place')! : 'hall', hall = halls[NAMES.indexOf(place)];

const state = { hour: Number(params.get('hour')) || 11, exposure: 0.29, x: 17, y: 44, z: 0, up: 0, yaw: 180, pitch: 0 }, night = (): boolean => state.hour >= 18.5 || state.hour < 6;
function sky1(): void {
  const d = !night(), low = d ? Math.min(1, Math.max(0.25, Math.sin(((state.hour - 6) / 12.5) * Math.PI) * 1.25)) : 0;
  sky.setHex(d ? 0xbdd0e0 : 0x070a12); hemi.intensity = d ? (q.lights ? 30 : 15) * low : q.lights ? 0.15 : 9; hemi.groundColor.setHex(q.lights ? 0xb4b2ae : 0xd8d2c8); hemi.color.setHex(d ? (low < 0.7 ? 0xffe6cc : 0xf2f6ff) : q.lights ? 0x32425f : 0xfff0dc); scene.backgroundIntensity = d ? 26 * low : 1; for (const h of halls) h.sky.color.setRGB(0.95, 0.98, 1).multiplyScalar(d ? 13 * low : 0.05);
  if (post) { post.setGrade({ ...DAY_GRADE, exposure: state.exposure }); post.setNight(false); } else renderer.toneMappingExposure = state.exposure;
}
// ------------------------------------------------------------------ the lamps: they never change, so all of their light is in the baked volume and none is live
const book = new LightBook({ surface: () => null, measure: () => ({ lux: 0, from: [] }), changed: () => {}, ground: () => null });
// two of our airliners on the stands before the gates, fetched only for that part (src/airport/plane.ts, as on their own page)
const planes: (Plane | Jumbo)[] = [], others: THREE.Object3D[] = [];
{ const { Plane, PlaneKit } = await import('../airport/plane'), kit = await PlaneKit.load(renderer, q.texAniso); for (const [id, gate] of [['harmattan', 2], ['royal', 4]] as const) { const p = new Plane(kit, id, q.plane, q.texAniso, (([x, y]) => ({ east: x + 1.55, north: y + 4.7, up: -7.5, faces: 0 }))(gate_door(gate))); p.door(true); p.docked = true; planes.push(p); scene.add(...p.parts); }
  // (and two away from the bridges: the one of Tamale on its own stairs, the jumbo with the truck at its door; busway.rs says where)
  const { Jumbo, JumboKit } = await import('../airport/jumbo'), [[ax, ay], [bx, by], [tx, ty]] = [0, 1, 2].map((k) => stand_of(k)), away = new Plane(kit, 'trotro', q.plane, q.texAniso, { east: ax, north: ay, up: -7.5, faces: 0 }), big = new Jumbo(await JumboKit.load(renderer, q.texAniso, kit), 'royal', q.plane, q.texAniso, { east: bx, north: by, up: -7.5, faces: 0 });
  away.door(true); planes.push(away, big); scene.add(...away.parts, ...big.parts); const t = await truck(renderer, q.texAniso, { east: tx, north: ty, up: -7.5 }); if (t) { others.push(t); scene.add(t); } }
{ const KIND: Partial<LightDoc>[] = [{ lumens: 4600, kelvin: 5200, reach_m: 16, beam_full_deg: 45, beam_gone_deg: 84 }, { lumens: 800, kelvin: 5600, reach_m: 7, beam_full_deg: 55, beam_gone_deg: 86 }, { lumens: 1000, kelvin: 5000, reach_m: 8, beam_full_deg: 50, beam_gone_deg: 86 }, { lumens: 500, kelvin: 5200, reach_m: 5, beam_full_deg: 55, beam_gone_deg: 86 }, { lumens: 2200, kelvin: 4300, reach_m: 7, beam_full_deg: 40, beam_gone_deg: 82 }];
  const w = book.place([...halls.flatMap((h) => h.lampPlaces()), ...(branches?.lampPlaces() ?? []).map((at) => ({ at, kind: 4 }))].map(({ at, kind }, i): Partial<LightDoc> => ({ id: `lamp-${i}`, name: ['Hall lamp', 'Desk light', 'Ceiling light', 'Booth light', 'Shop light'][kind], at_m: at, type: 'spot', lit: 'always', stop: 'none', shadow: false, glow: false, body: false, down_deg: 90, bulb_radius_m: 0.12, ...KIND[kind] }))); if (w.refused.length) console.error('lamps', w.refused.slice(0, 5)); }
if (q.bounce && lights?.rooms) { const b = (await Promise.all(VOLUMES.map(({ file }) => fetch(`/data/v1/airport/${file}light.bin`).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null)))).filter((b): b is ArrayBuffer => !!b && new TextDecoder().decode(new Uint8Array(b, 0, 4)) === 'BLV1'); if (b.length) await lights.rooms.setBaked(b, lights.units); if (b.length < VOLUMES.length) console.warn('no baked light: node tools/airport/bake.mjs'); }
// the floods of the apron: the game's pitch mast, taller. Alive, since they burn by night only
/** `heads`: how far each head of a mast looks down */
function flooded(heads: number[], patch: Partial<LightDoc> = {}): ReturnType<LightBook['defs']> {
  const stands = new LightBook({ surface: () => null, measure: () => ({ lux: 0, from: [] }), changed: () => {}, ground: () => null }), m = masts();
  const w = stands.place(Array.from({ length: m.length / 3 }, (_, i) => heads.map((down_deg, k): Partial<LightDoc> => ({ ...KINDS.pitch_mast.set, kind: 'pitch_mast', id: `mast-${i}-${k}`, name: `Apron mast ${i + 1}`, at_m: [m[i * 3], m[i * 3 + 1], -7.5 + 18 + k * 1.2], bearing_deg: m[i * 3 + 2], down_deg, mount_m: 18 + k * 1.2, lit: 'night', reach_m: k ? 80 : 60, ...patch }))).flat()); if (w.refused.length) console.error('masts', w.refused[0]); return stands.defs();
}
// Ultra two heads, one for the stand before it and one for those farther out; High one between; Medium one of a short reach (two cost it 2 to 3 ms a picture); Low has no lamps (tools/airport/hallmasts.mjs)
const floods = q.lights > 96 ? flooded([34, 16]) : q.lights > 32 ? flooded([26], { reach_m: 70 }) : flooded([32], { reach_m: 45 }); lights?.setPlaced('placed', floods);
/** the parts an eye sees, the others not drawn */
const PV = new THREE.Matrix4();
let open = 7; const AT = new THREE.Vector3(); viewCull.setMargin(q.viewCull || 8); await copiesReady;
/** `as`: the parts already found (the floor's mirror looks from under the floor: what it shows is what the eye itself sees, not the storey below) */
const HIDE = [branches?.group, ...planes.flatMap((p) => p.parts), ...others, lifts.group].filter((o) => !!o); let shut = 0;
const force = { apron: false, still: false }; // (tools/airport/hallapron.mjs: drawn whatever the core says)
function show(c: THREE.PerspectiveCamera, as = -1): void { c.updateMatrixWorld(); viewCull.update(c, null); fillCopies(c.getWorldPosition(AT)); const p = c.getWorldPosition(new THREE.Vector3()), on = shut ? 1 << NAMES.indexOf(place) : as >= 0 ? as : seen(p.x, -p.z, p.y, PV.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse).elements as unknown as Float32Array); open = on; for (const o of HIDE) o!.visible = !shut; const e = as >= 0 ? camera.position : p, air = (on >> 2 & 1) === 1 && !shut, apron = (o: THREE.Object3D, half: number, long: number): boolean => air && (force.apron || apron_seen(e.x, -e.z, e.y, o.position.x - half, -o.position.z - long, o.position.x + half, -o.position.z)); for (const h of halls) h.roofed(!shut); halls.forEach((h, k) => { h.group.visible = (on >> k & 1) === 1; }); for (const p of planes) { const is = apron(p.group, p === planes[3] ? 33 : 13, p === planes[3] ? 72 : 38); for (const o of p.parts) o.visible = is; } for (const o of others) o.visible = apron(o, 12, 12); }
/** the part one has walked into */
function where(): void { const k = place_at(state.x, state.y, state.z + 0.5); if (NAMES[k] === place) return; place = NAMES[k]; hall = halls[k]; told(); }

// ------------------------------------------------------------------ walking
const EYE = 1.64, keys = new Set<string>(), CODES: Record<string, [number, number]> = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] }; let run = false;
addEventListener('keydown', (e) => { run = e.shiftKey; if (!CODES[e.code] || (e.target as HTMLElement).closest('input,select')) return; keys.add(e.code); e.preventDefault(); });
addEventListener('keydown', (e) => { if (e.code === 'KeyF' && !e.repeat && !depart?.aboard && !(e.target as HTMLElement).closest('input,select')) press(); });
addEventListener('keyup', (e) => { run = e.shiftKey; keys.delete(e.code); }); addEventListener('blur', () => { keys.clear(); });
canvas.addEventListener('click', () => { if (edit?.on || depart?.aboard) return; if (document.pointerLockElement === canvas) { press(); return; } void Promise.resolve(canvas.requestPointerLock()).catch(() => {}); });
document.addEventListener('mousemove', (e) => { if (document.pointerLockElement !== canvas || depart?.aboard) return; state.yaw = (state.yaw + e.movementX * 0.12 + 360) % 360; state.pitch = Math.max(-85, Math.min(85, state.pitch - e.movementY * 0.12)); });
const D = Math.PI / 180;
/** the lift's button looked at, or the one a hand would find by itself, pressed */
function press(): boolean { const v = camera.getWorldDirection(new THREE.Vector3()), k = core.lift_aim(state.x, state.y, state.z, v.x, -v.z, v.y); if (k >= 0) core.lift_press(k); return k >= 0; }
let depart: Depart | null = null; // (the jets boarded and flown from here)
let eyeZ = 0, edit: AirportEdit | null = null;
function walk(dt: number): void {
  if (depart?.aboard) return; let a = 0, b = 0; for (const k of keys) { a += CODES[k][0]; b += CODES[k][1]; }
  if (a || b) { const s = ((run ? 5.2 : 1.6) * dt) / Math.hypot(a, b), y = state.yaw * D; state.up = 0; [state.x, state.y, state.z] = core.step(state.x, state.y, state.z, (Math.sin(y) * b + Math.cos(y) * a) * s, (Math.cos(y) * b - Math.sin(y) * a) * s, 0.28); }
  if (!state.up) { const [u, v] = core.carried(state.x, state.y, state.z); if (u || v) [state.x, state.y, state.z] = core.step(state.x, state.y, state.z, u * dt, v * dt, 0.28); }
  { const q = core.step(state.x, state.y, state.z, 0, 0, 0.28); state.z = q[2]; } // (a lift's floor, under one who stands)
  eyeZ += (state.z - eyeZ) * (Math.abs(state.z - eyeZ) > 1 ? 1 : 1 - Math.exp(-dt * 14)); camera.position.set(state.x, eyeZ + state.up + EYE, -state.y); camera.rotation.set(state.pitch * D, -state.yaw * D, 0, 'YXZ');
  if ((a || b) && depart?.enter()) depart.frame(0);
}
/** `faces`: degrees, 0 to the kerb, 90 along x, 180 to passport control; `up`: metres over a standing eye */
function stand(x: number, y: number, faces: number, pitch = 0, up = 0, fov = 66, z = 0): void { if (depart?.aboard) { void depart.drop().then(() => { stand(x, y, faces, pitch, up, fov, z); }); return; } Object.assign(state, { x, y, yaw: faces, pitch, up, z }); eyeZ = z; camera.fov = fov; camera.updateProjectionMatrix(); where(); told(); }
const G = 5.05, A = -7.5, C = -3, VIEWS: Record<string, Record<string, [number, number, number, number?, number?, number?, number?]>> = { hall: {
  'In from the kerb': [17, 44, 180, 3], 'To passport control': [0, 9, 180, 8, 0, 74], 'The hall from above': [-53, 3, 62, -14, 6.2, 74], 'Across the islands': [54, 2.5, 292, -12, 6, 74], 'Along the desks': [27.5, 6, 20, 2, 0, 66], 'At a desk': [28.0, 19.3, 80, -4, 0, 60], 'An island’s end': [22, 3.6, 40, 5, 0, 72], 'The booths': [-40, 14, 262, 4, 0, 70], 'The floor': [17.5, 4, 0, -24, 0, 66], 'The roof': [17.5, 16, 200, 38, 0, 80], 'The glass front': [-17, 31, 10, 4, 0, 72], 'The machines': [-17.5, 31.5, 8, -3, 0, 55], 'The whole hall': [55, 37, 246, -6, 5.5, 80],
  'The gallery': [30, -4.4, 270, -2, 0, 74, G], 'The gallery’s windows': [-14, -5.2, 300, -4, 0, 70, G], 'Down into the hall': [-30, -1.0, 25, -20, 0, 74, G], 'The food court': [-24, -3.4, 262, -6, 0, 74, G], 'A shop': [-13, -6.0, 180, -2, 0, 70, G], 'Stairs from below': [39.2, -4.6, 128, 12, 0, 78], 'Stairs from above': [52.6, -5.4, 240, -26, 0, 78, G], 'On the stairs': [46, -8.25, 270, -12, 0, 74, 2.6],
  'The kerb': [-20, 62, 78, 6, 0, 74], 'In through the glass': [8, 61, 200, 2, 0, 66], 'The camera room': [58.6, 17.4, 66, 2, 0, 74], 'The ropes': [17.5, 32, 215, -16, 1.6, 74],
  'Arrivals and lifts': [33, 46.9, 90, 2, 0, 76], 'The lifts': [43.6, 45.6, 228, 2, 0, 74], 'Up from arrivals': [40.5, 48.4, 88, 8, 0, 76, A], 'Half way up': [54, 42, 318, 2, 0, 80, -3.75], 'Lift to the gallery': [43.6, -1.9, 90, 4, 0, 74], 'The gallery’s lift': [43.6, -3.6, 72, 2, 0, 74, G], 'Toilets': [-44.3, 8, 180, 2, 0, 74], 'In the toilets': [-47.6, -4.6, 62, -6, 0, 80],
}, arrivals: {
  'Up to departures': [33, 46.6, 88, 4, 0, 76, A], 'Off the aircraft': [41.5, -44, 262, -12, 0, 76, C], 'Passport hall': [30, -48, 272, 2, 0, 74, A], 'The desks': [4, -44, 0, 0, 0, 74, A], 'Along the balcony': [30, -37.4, 270, -10, 0, 74, C], 'Baggage claim': [0, -18, 0, 2, 0, 76, A], 'A belt': [30.6, -5, 318, -16, 0, 66, A], 'The far wall': [28, 18, 72, 3, 0, 74, A], 'Customs': [0, 20, 0, 2, 0, 74, A], 'Out to the greeters': [0, 40, 0, 4, 0, 76, A], 'Under the deck': [40, 64, 238, 8, 0, 76, A], 'The kerb': [-40, 58, 105, 4, 0, 74, A], 'The whole claim': [52, 23, 236, -10, 1.6, 80, A],
  'The corridor': [80, -52.4, 272, 0, 0, 74, C], 'The corridor west': [-82, -51.8, 90, 0, 0, 74, C], 'Lift, below': [34.5, -49.5, 110, 4, 0, 74, A], 'Lift, above': [41.5, -49, 215, 0, 0, 74, C], 'Toilets, arrivals': [-47, -12, 270, 2, 0, 74, A], 'Lost and found': [-46, 18.6, 2, 0, 0, 74, A],
}, airside: {
  'Passport control': [0, -2.5, 180, 2, 0, 76], 'Security': [0, -17.5, 180, -2, 0, 76], 'A lane': [-9, -20, 172, -10, 0, 66], 'Duty free': [0, -36, 180, 0, 0, 76], 'The walk to the gates': [-30, -46, 272, 2, 0, 74], 'Along the shops': [34, -46.5, 82, 2, 0, 74], 'Gate C4': [-38, -45, 196, 2, 0, 72], 'The seats': [-66, -49.3, 250, -6, 0, 72], 'The glass': [-20, -47, 196, 2, 0, 74], 'The far gates': [100, -45.4, 84, 2, 0, 74], 'Gate C7': [176, -45, 160, 2, 0, 74], 'The lounge': [78, -44, 70, 0, 0, 74],
  'To the bus gates': [151, -45, 62, -8, 0, 78], 'Down to the buses': [162.4, -37.4, 262, -16, 0, 76], 'Bus lounge': [144, -40, 128, -2, 0, 78, A], 'Bus gate B3': [149, -46, 172, 2, 0, 74, A], 'Over the apron': [156, -60, 168, 2, 0, 70, A], 'Its stairs': [157.5, -113, 128, 4, 0, 66, A], 'In the cabin': [164, -117.6, 180, -4, 0, 72, -5.18], 'The jumbo': [-138, -66, 205, 6, 0, 74, A], 'The truck': [-171, -116, 130, 10, 0, 70, A], 'Up the truck': [-164.9, -130.2, 90, 14, 0, 72, A], 'The jumbo’s door': [-155.2, -130.2, 90, 2, 0, 72, -2.03], 'Clinic': [175.7, -37.0, 305, -8, 0, 84], 'Prayer room': [178.4, -36.6, 50, -14, 0, 84],
  'Down the link': [-38.4, -56, 180, -4, 0, 74, -0.2], 'The rotunda': [-37.5, -85, 150, -2, 0, 80, -2.5], 'Down the bridge': [-34.2, -89.2, 117, -6, 0, 74, -2.8], 'The aircraft’s door': [-14.2, -101.3, 92, 0, 0, 74, -5.2], 'Off the aircraft': [-12.6, -102, 285, 0, 0, 74, -5.2], 'Up from the aircraft': [-35.7, -84, 0, 0, 0, 74, -2.5],
} };
// ------------------------------------------------------------------ editing (made the first time it is asked for, or where changes are kept)
function editing(on: boolean): AirportEdit { edit ??= new AirportEdit({ halls, scene, camera, canvas, place: () => NAMES.indexOf(place), floor: (x, y, z) => core.floor_at(x, y, z), green: () => { for (const f of refill) f(); }, told, look: (dx, dy) => { state.yaw = (state.yaw - dx * 0.15 + 360) % 360; state.pitch = Math.max(-85, Math.min(85, state.pitch + dy * 0.15)); } }); edit.start(on); return edit; }
// ------------------------------------------------------------------ the panel
let version = 0; const hear = new Set<() => void>(); function told(): void { version++; for (const f of hear) f(); }
/** to a view, in whichever part it is */
const view = (n: string): void => { const v = VIEWS[place][n] ?? Object.values(VIEWS).find((r) => r[n])?.[n]; if (v) stand(...v); };
const items = (): Items => [
  group('Edit', [toggle('Edit what stands here', !!edit?.on, (v) => { editing(v); }), ...(edit?.on ? edit.items() : [])]),
  group('Where', [buttons(...Object.entries(PARTS).map(([k, p]) => button(k === place ? `${p.title} ·` : p.title, () => { keys.clear(); stand(...Object.values(VIEWS[k])[0]); })))]),
  group(PARTS[place].title, [
    ...Object.keys(VIEWS[place]).reduce<string[][]>((r, v, i) => { if (i % 2) r[r.length - 1].push(v); else r.push([v]); return r; }, []).map((r) => buttons(...r.map((v) => button(v, () => { view(v); })))),
    note('Click the view to walk: W A S D or the arrows, the mouse looks, Shift runs. F, or a click on a button, works the lifts. Esc lets go. Walk down a bridge at gates C4 or C6 into the jet: E takes a pilot’s seat, and you can fly it.', { inline: true }),
  ]),
  group('Light', [slider('Hour', state.hour, [0, 23.75, 0.25], (v) => { state.hour = v; sky1(); told(); }), slider('Exposure', state.exposure, [0.1, 1, 0.01], (v) => { state.exposure = v; sky1(); told(); })]),
];
function Side(): ReactNode {
  useSyncExternalStore((f) => { hear.add(f); return () => hear.delete(f); }, () => version);
  return <aside className="clay pg-panel veh-float" aria-label="Airport"><div className="veh-float-head pg-head"><a className="pg-home" href="/playground.html"><ArrowLeft size={13} /> All pages</a><span className="pg-title"><Icon size={14} /> Airport</span></div><div className="veh-float-body"><Panel body items={items()} /></div></aside>;
}
noteEl.style.display = 'none'; if (ui) createRoot(document.getElementById('pg-panel')!).render(<Side />); else { canvas.style.right = '0'; canvas.style.width = '100%'; }
// ------------------------------------------------------------------ the frame
/** the terminal from another eye than ours, into a smaller picture, with the lamps that light what THAT eye sees */
let elsewhere = false, painted = !branches;
/** in a room with its door shut: nothing farther than its own far corner is drawn, by the core's own view test */
function sighted(): void { shut = hall.core.shut_in(state.x, state.y, state.z + state.up + EYE); const far = shut || 400; if (Math.abs(camera.far - far) > (shut ? 0.25 : 0)) { camera.far = far; camera.updateProjectionMatrix(); } }
const nobody = new Float32Array(0);
function from(c: THREE.PerspectiveCamera, w: number, h: number, as = open): void { lights?.frame(c, true, 0, 3, w, h); show(c, as); renderer.render(scene, c); elsewhere = true; }
function draw(dt: number): void {
  if (depart?.aboard) { if (depart.frame(dt)) return; where(); }
  // (the shops' pictures: each painted alone, with nothing of the terminal about it)
  if (!painted && lights) { painted = true; branches!.paint(renderer, scene, (c) => { lights!.frame(c, true, 0, 3, 1024, 256); lights!.bind(true); }, () => lights!.bind(false), scene.children.filter((o) => o !== branches!.group && !(o as THREE.Light).isLight && !(o as THREE.Camera).isCamera)); size(); }
  let other = false; lifts.tick(dt, new Float32Array([state.x, state.y, state.z])); walk(dt); where(); sighted(); camera.updateMatrixWorld(); if (lights) { lights.hour = state.hour; lights.frame(camera, true, 0, 3); lights.bind(true); }
  renderer.info.reset(); plan.begin(camera.matrixWorld.elements, camera.projectionMatrix.elements, PICTURE | TIME); show(camera); branches?.frame(camera, open, dt, new Float32Array([state.x, state.y, state.z])); const on = halls.filter((h) => h.group.visible);
  if (halls[2].group.visible) for (const p of planes) { p.lamps = night() ? 2.5 : post ? 1 : 0.55; /* (the page's exposure stays the same at night: its lamps too; Low and Medium have no grade to bring the white down) */ p.update(camera, { sun: null, hemi, night: night(), fill: post ? 0.26 : 0.14 }); } for (const h of on) { h.boards.flights(state.hour); h.tick(dt, state.x, state.y, state.z); } if (hall === halls[0]) hall.cams?.frame(camera, dt, (c, w, h) => { const on = MIRROR.uFloorOn.value; MIRROR.uFloorOn.value = 0; show(c); branches?.frame(c, open, 0, nobody); from(c, w, h, open); other = true; MIRROR.uFloorOn.value = on; });
  if (other) { show(camera); branches?.frame(camera, open, 0, nobody); }
  hall.mirror?.frame(camera, core.floor_at(state.x, state.y, state.z), hall.moved, from); if (elsewhere) { elsewhere = false; lights?.frame(camera, true, 0, 3); show(camera); } if (post) post.render(dt); else renderer.render(scene, camera); lights?.bind(false);
}
function size(): void { const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight; renderer.setSize(w, h, false); post?.setSize(); depart?.size(); camera.aspect = w / h; camera.updateProjectionMatrix(); }
addEventListener('resize', size); size(); sky1(); { const v = VIEWS[place][params.get('view') ?? ''] ?? Object.values(VIEWS[place])[0]; stand(...v); }
Object.assign(window, { __airport: { get hall() { return hall; }, get place() { return place; }, get depart() { return depart; }, core, lifts, halls, branches, press, editing, force, masts: floods, flooded, lights, state, camera, renderer, get views() { return Object.keys(VIEWS[place]); }, stand, view, draw: (n = 1) => { for (let i = 0; i < n; i++) draw(force.still ? 0 : 1 / 60); }, set: (o: Partial<typeof state>) => { Object.assign(state, o); sky1(); told(); }, scene: () => { const q = halls.map((h, k) => h.scene(k || !branches ? [] : branches.solids())), one = (k: 'corners' | 'colours'): Float32Array => { const o = new Float32Array(q.reduce((n, s) => n + s[k].length, 0)); let i = 0; for (const s of q) { o.set(s[k], i); i += s[k].length; } return o; }; return { corners: one('corners'), colours: one('colours'), defs: book.defs(), volumes: VOLUMES }; },
  takeShine: (side: number) => hall.takeShine(side, (c, w, h) => { lights?.frame(c, true, 0, 3, w, h); lights?.bind(true); show(c); renderer.render(scene, c); lights?.bind(false); }), info: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, programs: renderer.info.programs?.length }),
  cost: (n = 60) => { const gl = renderer.getContext(), px = new Uint8Array(4), t = [] as number[]; for (let i = 0; i < n; i++) { const a = performance.now(); draw(1 / 60); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); t.push(performance.now() - a); } return t.sort((a, b) => a - b)[n >> 1]; } } });
if (ui && localStorage.getItem('clay-airport-edits')) editing(false);
// (the apron's floods burn outdoors too)
const lit = (c: THREE.Camera, on: boolean): void => { if (!lights) return; if (on) { const r = lights.rooms, was = r?.on ?? false; if (r) r.on = false; /* (what is baked for indoors, and for the page's own exposure, stays there) */ lights.hour = state.hour; lights.frame(c as THREE.PerspectiveCamera, true, 0, 3); if (r) r.on = was; } lights.bind(on); };
depart = await Depart.make({ light: lit, renderer, canvas, camera, scene, q, planes, others, state, hour: () => state.hour, told, back: () => { eyeZ = state.z; camera.fov = 66; camera.updateProjectionMatrix(); keys.clear(); where(); } }).catch((e: unknown) => { console.error('the jets cannot be boarded', e); return null; });
let last = performance.now(); if (params.get('hold') !== '1') renderer.setAnimationLoop(() => { const t = performance.now(); draw(Math.min(0.05, (t - last) / 1000)); last = t; });
