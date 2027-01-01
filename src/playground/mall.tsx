// Chale City Mall on a page of its own (playground/mall.html, dev only; docs/research/accra-mall). Kobina, 27 Dec 2026: "build the accra mall interior",
// "start building"; a playground first (CLAUDE.md). The mall is src/mall, the light the game's own (src/render/lights). Nothing of the city.
//   ?q=<preset>&qset=...  as in the game   &ui=0  the view alone   &view=<name>  one of VIEWS   &hold=1  draws only when asked (__mall.draw(n))
//   &shop=<unit or part of a name>  just inside that shop
// Click the view, then W A S D or the arrows walk, the mouse looks, Shift runs, Esc lets go. G finds a shop to go to, [ and ] the one before and after.
// "From above" orbits with the ceilings off. A reload puts one back where they stood.
// window.__mall: { ready, mall, draw(n), view(name), stand(x, y, faces), where(), set({hour, sky}), cost(o), info }
import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowLeft, Check, Play, ShoppingBag, Square, X } from 'lucide-react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import '../editor/ui/carsLibrary.css';
import './playground.css';
import '@sculptor/styles.css';
import '../editor/editor.css';
import { getQuality } from '../core/quality';
import { Panel } from '../editor/ui/panel/Panel';
import { button, buttons, custom, group, note, row, slider, toggle, type Items } from '../editor/ui/panel/items';
import { LocalLights } from '../render/lights';
import { LightBook, type LightDoc } from '../render/lights/doc';
import { DAY_GRADE, Post } from '../render/lighting/post';
import { Mall, SHOPS } from '../mall';
import plan from '../mall/plan.json';
import { NAME } from '../mall/signs';
import { takeShine } from '../mall/shine';
import { MallSound } from '../mall/sound';
import { SOUND_LIST, type Heard } from '../mall/soundList';
import { busy } from '../mall/alive';
import { Loose } from '../mall/loose';
import { kindOf } from '../mall/fitout';
import { loadScans, noScans } from '../surface/ledge';
import { setFade, setFadeReach } from '../render/fade';
import { BusWriter, SH, type SoundMsg } from '../sound/bus';
import { SoundMixer } from '../sound/mixer';
import { onSoundOn, setSoundOn, soundOn } from '../sound/master';
import { Mall as Core } from '../wasm/mall/accra_mall.js';

const params = new URLSearchParams(location.search);
if (!params.has('q')) params.set('q', 'high');
const q = getQuality(params);
// (the baked light is one volume whatever the preset: Medium reads it too, in place of its one colour a room)
if (q.bounce) q.bounce = 2;
const ui = params.get('ui') !== '0', canvas = document.getElementById('pg-view') as HTMLCanvasElement, noteEl = document.getElementById('pg-note')!;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: q.antialias && !q.light, preserveDrawingBuffer: true, powerPreference: 'high-performance', stencil: true });
renderer.capabilities.maxTextures = renderer.getContext().getParameter(renderer.getContext().MAX_COMBINED_TEXTURE_IMAGE_UNITS) as number;
renderer.setPixelRatio(Number(params.get('dpr')) || Math.min(devicePixelRatio, q.pixelRatioCap));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.info.autoReset = false;
const lights = LocalLights.install(renderer, q, true, true, true);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(68, 1, 0.08, 600), orbit = new OrbitControls(camera, canvas);
const sky = new THREE.Color(), hemi = new THREE.HemisphereLight(0xffffff, 0xa89880, 1);
scene.background = sky;
scene.add(hemi);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(700, 700).rotateX(-Math.PI / 2).translate(0, -2.6, 0), new THREE.MeshStandardMaterial({ color: 0x6d6a64, roughness: 1 }));
scene.add(ground);
lights?.attach(scene);
const post = q.light ? new Post(renderer, scene, camera, { ao: q.ao, aoSamples: q.aoSamples, bloom: q.bloom, aa: q.aa }) : null;
// (indoors the soft shading reaches as far as a shelf is deep: at the streets' 3 m, a wall a metre off came out in clouds)
if (post?.ao) Object.assign(post.ao.configuration, { aoRadius: 0.6, intensity: 2 });
// (the stacked stone's arrays, and how far detail holds: the city sets both itself)
const stone = noScans(); stone.want = () => loadScans(stone, renderer, q.thatch); setFade(q.fade, q.splatFar); setFadeReach('thatchRelief', Math.max(q.thatchFar, 1));
const mall = await Mall.make(renderer, q.mallShops, q.mallGoods, q.mallDrinks, q.mallShine, q.mallFilm, params.get('racks') === '0' ? [4, 0] : q.mallRacks, q.mallFit, null, { scans: q.thatch > 0 ? stone : null, size: q.thatch, steps: q.thatchRelief, tiles: q.mallRelief }, q.mallGreen, q.mallPanes);
scene.add(mall.group);
// (the food court's jets, by the city's own fountains: lit by the page's sky alone)
const dome = new THREE.Scene(), water = q.fountains && post && mall.fitout ? await import('../render/fountain').then(async (f) => { dome.background = sky; const w = f.Fountains.create({ renderer, camera, scene, sky: dome, composer: post.composer, preset: q.preset, on: q.fountains, life: { range: 0, cap: 0, fishCap: 0, pictures: 256 }, trash: { amount: 0, lod: 4, jump: 0.5 }, drains: { far: 0, trash: 0, steps: 0, hz: 0 } }); w?.bring('mall', (await import('../mall/jets')).jets(mall.core)); return w; }) : null;
const wet = { sunDir: new THREE.Vector3(0.3, 0.9, 0.2).normalize(), sunCol: new THREE.Color(0), skyCol: new THREE.Color(), groundCol: new THREE.Color(), night: 0, wind: new THREE.Vector2(0.4, 0.2) };

// ------------------------------------------------------------------ what moves, and what is heard
const loose = q.matter && mall.fitout ? new Loose(mall.core, mall.fitout, mall.wasm, q.matter) : null;
if (loose) { scene.add(loose.group); loose.onReady = () => { if (params.has('cold')) return; void renderer.compileAsync(loose.group, camera, scene).then(() => { loose.warm(); }); }; }
// (the engine's knocks and breaks go through the game's own mixer; the mall's own sounds have a context of theirs, made at the first press)
const quiet = !q.sounds && !q.sfxVoices, mixer = quiet ? null : new SoundMixer(0, 0, q.sfxVoices);
let bus: BusWriter | null = null, seed = 1, sound: MallSound | null = null, ear: AudioContext | null = null;
mixer?.attach({ sound: (m: SoundMsg) => { bus = m.sab ? new BusWriter(m.sab, true) : null; } }, true);
const from = new THREE.Vector3();
if (loose) loose.onSound = (set, loud, hard, pitch, x, y, z) => {
  if (set < 1 || sound?.knock(set, loud, hard, x, -z, y) || !bus) return;
  const d = Math.max(0.6, from.set(x, y, z).applyMatrix4(camera.matrixWorldInverse).length()); seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  bus.shot(SH.matter + set, loud, d * 0.45, Math.max(-1, Math.min(1, from.x / d)), seed >>> 8, 0, pitch + (hard ? 10 : 0));
};
function listen(): void {
  if (quiet || !q.mallSounds || !soundOn()) return;
  if (!ear) { ear = new AudioContext({ latencyHint: 'interactive' }); sound = new MallSound(ear, ear.destination, mall.core, mall.wasm, q.mallSounds, Uint8Array.from(SHOPS, (s) => kindOf(s)?.[0] ?? 0)); }
  if (ear.state === 'suspended') void ear.resume();
}
addEventListener('pointerdown', listen, { passive: true }); addEventListener('keydown', listen, { passive: true });
onSoundOn((on) => { if (on) listen(); else { sound?.hush(); void ear?.suspend(); } });

let moving = true;
const state = { loud: 0.8, hour: 12, exposure: 0.27, above: false, x: 4, y: 79, z: 0, yaw: 140, pitch: 0 };
const night = (): boolean => state.hour >= 18.5 || state.hour < 6;
function sky1(): void {
  const d = night() ? 0 : 1;
  sky.setHex(d ? 0x9dbbd6 : 0x070a12); hemi.intensity = d ? (q.lights ? 30 : 15) : q.lights ? 0.15 : 9; hemi.groundColor.setHex(q.lights ? 0xa89880 : 0xd8d2c8); scene.backgroundIntensity = d ? 8 : 1; hemi.color.setHex(d ? 0xf2f6ff : q.lights ? 0x32425f : 0xfff0dc);
  if (post) { post.setGrade({ ...DAY_GRADE, exposure: state.exposure * (state.above ? 2.2 : 1) }); post.setNight(false); } else renderer.toneMappingExposure = state.exposure;
}
// ------------------------------------------------------------------ the lamps
// (they never change or move: all of their light, straight and bounced, is in the baked volume, and none is live. Live, they were 6 to 13 ms of a High frame)
const book = new LightBook({ surface: () => null, measure: () => ({ lux: 0, from: [] }), changed: () => {}, ground: () => null });
{
  const w = book.place(mall.lampPlaces().map(({ at, shop, kind }, i): Partial<LightDoc> => ({ id: `lamp-${i}`, name: shop < -3 ? ['Gallery', 'Cinema lobby', 'Cinema hall', 'Hall ceiling', 'Drum', 'House light'][-4 - shop] : shop === -3 ? 'Court' : shop < 0 ? 'Walkway' : SHOPS[shop].name, at_m: at, type: 'spot', lit: 'always', stop: 'none', shadow: false, glow: false, body: false, down_deg: 90, bulb_radius_m: 0.12,
    ...(shop < -3 ? [{ lumens: 1500, kelvin: 4000, reach_m: 7, beam_full_deg: 40, beam_gone_deg: 80 }, { lumens: 1200, kelvin: 2900, reach_m: 6, beam_full_deg: 50, beam_gone_deg: 86 }, { lumens: 1100, kelvin: 2700, reach_m: 9, beam_full_deg: 60, beam_gone_deg: 88, down_deg: -70 }, { lumens: 2100, kelvin: 4400, reach_m: 9, beam_full_deg: 40, beam_gone_deg: 82 }, { lumens: 3000, kelvin: 4000, reach_m: 12, beam_full_deg: 50, beam_gone_deg: 86 }, { lumens: 1500, kelvin: 2700, reach_m: 10, beam_full_deg: 40, beam_gone_deg: 80 }][-4 - shop] : shop === -3 ? { lumens: 700, kelvin: 2900, reach_m: 6, beam_full_deg: 55, beam_gone_deg: 88 } : shop === -2 ? { lumens: 8500, kelvin: 4600, reach_m: 14, beam_full_deg: 30, beam_gone_deg: 70 } : shop < 0 ? { lumens: 1900, kelvin: 4800, reach_m: 8, beam_full_deg: 35, beam_gone_deg: 78 } : kind === 1 ? { lumens: 520, kelvin: 2900, reach_m: 5, beam_full_deg: 60, beam_gone_deg: 88, down_deg: -90 } : kind === 2 ? { lumens: 330, kelvin: 4000, reach_m: 4, beam_full_deg: 50, beam_gone_deg: 86 } : kind === 0 ? { lumens: 1150, kelvin: 3800, reach_m: 7, beam_full_deg: 40, beam_gone_deg: 82 } : plan.units[shop].area > 800 ? { lumens: 3300, kelvin: 4700, reach_m: 14, beam_full_deg: 50, beam_gone_deg: 86 } : { lumens: /phone|computer/.test(SHOPS[shop].trade) ? 1250 : 2200, kelvin: 4300, reach_m: 7, beam_full_deg: 40, beam_gone_deg: 82 }) })));
  if (w.refused.length) console.error('lamps', w.refused.slice(0, 5));
}
// (upstairs first: where the hall is in both, it is upstairs' finer one)
const baked = q.bounce && lights?.rooms ? (await Promise.all(['light-up', 'light'].map((n) => fetch(`/data/v1/mall/${n}.bin`).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null)))).filter((b): b is ArrayBuffer => !!b && new TextDecoder().decode(new Uint8Array(b, 0, 4)) === 'BLV1') : [];
if (baked.length) await lights!.rooms!.setBaked(baked, lights!.units);
// ------------------------------------------------------------------ walking
const keys = new Set<string>(), CODES: Record<string, [number, number]> = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
addEventListener('keydown', (e) => { if (!CODES[e.code] || state.above || (e.target as HTMLElement).closest('input,select')) return; keys.add(e.code); e.preventDefault(); });
addEventListener('keyup', (e) => { keys.delete(e.code); });
addEventListener('blur', () => { keys.clear(); });
let run = false, shop = -1;
// E, or a click with the view held: the door in front, opened or shut by hand
let seated = false;
/** the lift's button one looks at (`any`: or the one that a hand would find by itself), pressed */
function liftButton(any: boolean): boolean { const v = camera.getWorldDirection(new THREE.Vector3()), p = camera.position; let i = mall.core.lift_aim(p.x, -p.z, p.y, v.x, -v.z, v.y); if (i < 0 && any) i = mall.core.lift_near(state.x, state.y, state.z); if (i >= 0) mall.core.lift_press(i); return i >= 0; }
function hand(): void { if (seated) { seated = false; return; } const a = (state.yaw * Math.PI) / 180, [i] = mall.core.door_near(state.x, state.y, state.z, Math.sin(a), Math.cos(a)); if (i >= 0) { mall.core.use_door(i, state.x, state.y); return; }
  // (the lift: the button looked at, else the one to call it or to go to the other floor; a cinema's seat is sat in)
  if (liftButton(true)) return;
  const s = mall.core.seat_near(state.x, state.y, state.z); if (s.length) { const v = mall.core.screen(mall.core.part_at(state.x, state.y, state.z) - 4); seated = true; Object.assign(state, { x: s[0], y: s[1], z: s[2], yaw: (Math.atan2(-v[3], v[5]) * 180) / Math.PI, pitch: 0 }); } }
addEventListener('keydown', (e) => { if (e.code === 'KeyE' && !e.repeat && !state.above && !(e.target as HTMLElement).closest('input,select')) hand(); });
addEventListener('keydown', (e) => { run = e.shiftKey; }); addEventListener('keyup', (e) => { run = e.shiftKey; });
// (with the view held: the left button takes a thing up for as long as it is down, the right one throws it)
addEventListener('mousedown', (e) => { if (document.pointerLockElement === canvas && e.button === 0 && !state.above && liftButton(false)) return; if (!loose || document.pointerLockElement !== canvas) return; if (e.button === 0) void loose.hold(camera).then((on) => { if (on && !pressed) loose.letGo(camera); }); else if (e.button === 2) loose.letGo(camera, 8); pressed = e.button === 0 || pressed; });
addEventListener('mouseup', (e) => { if (e.button !== 0) return; pressed = false; loose?.letGo(camera); });
canvas.addEventListener('contextmenu', (e) => { e.preventDefault(); });
let pressed = false;
canvas.addEventListener('click', () => { if (!state.above) void Promise.resolve(canvas.requestPointerLock()).catch(() => {}); });
document.addEventListener('mousemove', (e) => { if (document.pointerLockElement !== canvas) return; state.yaw = (state.yaw + e.movementX * 0.12 + 360) % 360; state.pitch = Math.max(-80, Math.min(80, state.pitch - e.movementY * 0.12)); });
const EYE = 1.62, SAT = 1.16;
function stand(x: number, y: number, faces: number, pitch = 0, level = 0): void { seated = false; const [a, b, z, s] = mall.core.step(x, y, level, 0, 0, 0.3); Object.assign(state, { x: a, y: b, z, yaw: faces, pitch, above: false }); shop = s; above(false); told(); }
function above(on: boolean): void { state.above = on; sky1(); orbit.enabled = on; mall.shell.material = on ? cut : solid; if (on) { document.exitPointerLock?.(); camera.fov = 45; camera.position.set(20, 170, 120); orbit.target.set(-10, 0, 0); orbit.update(); } else camera.fov = 68; camera.updateProjectionMatrix(); }
const solid = mall.shell.material as THREE.MeshStandardMaterial, cut = solid.clone();
// (from above the ceilings are left out: only what faces up, or stands)
cut.onBeforeCompile = (s, r) => { solid.onBeforeCompile(s, r); s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (normalize(mWn).y < -0.5) discard;'); };
cut.customProgramCacheKey = () => 'mall-cut';
const who = new Float32Array(3);
let lifted = 0;
function walk(dt: number): void {
  who[0] = state.x; who[1] = state.y; who[2] = state.z; mall.fronts.move(dt, who);
  // (the lift's floor carries who stands on it)
  const floor = mall.core.lift_floor(state.x, state.y, state.z); lifted += floor - state.z; state.z = floor;
  let f = 0, r = 0;
  for (const k of keys) { r += CODES[k][0]; f += CODES[k][1]; }
  if ((f || r) && seated) seated = false;
  if (f || r) {
    const a = (state.yaw * Math.PI) / 180, v = ((run ? 5.5 : 1.9) * dt) / Math.hypot(f, r), [x, y, z, s] = mall.core.step(state.x, state.y, state.z, (Math.sin(a) * f + Math.cos(a) * r) * v, (Math.cos(a) * f - Math.sin(a) * r) * v, 0.3);
    state.x = x; state.y = y; state.z = z;
    if (s !== shop) { shop = s; told(); }
  }
  const a = (state.yaw * Math.PI) / 180, p = (state.pitch * Math.PI) / 180;
  // (the eye glides over the steps the feet take)
  const eye = state.z + (seated ? SAT : EYE); lifted = Math.abs(eye - lifted) > 1.2 ? eye : lifted + (eye - lifted) * Math.min(1, dt * 11);
  camera.position.set(state.x, lifted, -state.y);
  camera.lookAt(state.x + Math.sin(a) * Math.cos(p), lifted + Math.sin(p), -(state.y + Math.cos(a) * Math.cos(p)));
}
const up = (t: number, v: number, turn: number, pitch = 0, z = 4.7): [number, number, number, number, number] => [(t - v) * Math.SQRT1_2, (t + v) * Math.SQRT1_2, (turn + 360) % 360, pitch, z];
const VIEWS: Record<string, [number, number, number, number?, number?]> = {
  // (upstairs in the cinema block's own axes: accra-mall cinema.rs)
  'Gallery wall': up(-5.4, -12.2, 250), 'Lobby west': up(-13, -31.6, 240), 'At the counter': up(-20.6, -24.6, 340), 'Under the gallery': up(-7.5, -8, 120, 0, 0), 'Stair from its side': up(2, -8.4, 150, 4, 0), 'Lift below': up(-6.6, -9.4, 80, 0, 0), 'Top of the stair': up(-6.6, -14.8, 45, -16),
  'Stair': up(12, -11, 200, 6, 0), 'Gallery': up(-7, -9, 110), 'Cinema front': up(1, -22.7, 135), 'Cinema lobby': up(9, -30.4, 225), 'Snack counter': up(-17, -32, 325), 'Hall 3': up(-9.4, -35.4, 118, 4), 'Hall 3 from the back': up(-7, -51.2, 312, -8, 8.5), 'Burgers upstairs': up(8.6, -23.6, 98), 'Down from the gallery': up(14, -23.0, 300, -14),
  'Kiosk 1': [38.3, 29.1, 306, -4], 'Kiosk 2': [24.8, -4.9, 263, -4], 'Kiosk 3': [31.5, -0.7, 263, -4], 'Kiosk 4': [13.5, 4.1, 83, -4], 'Kiosk 5': [-28.6, -37.0, 319, -4], 'Kiosk 6': [27.7, 45.4, 306, -4],
  'Main door': [3, 81, 145], 'North arm': [22, 54, 148], 'East corridor': [39, 26, 150], 'Hall': [25, -9, 285], 'Hall, from the west': [2, -14, 60], 'South arm': [-12, -37.5, 282], 'West door': [-66, -27, 100], 'Court': [-30, 26, 120], 'Behind the shops': [20, 88, 145], 'By the supermarket': [-40, -40, 160], 'Court tables': [-14, 14, 330],
};
// ------------------------------------------------------------------ the panel
let version = 0;
const hear = new Set<() => void>();
function told(): void { version++; for (const f of hear) f(); }
/** just inside a shop's door, looking down the room (accra-mall `arrive`) */
function goTo(i: number): void { const a = mall.core.arrive(i); if (a.length) stand(a[0], a[1], a[3], 0, a[2]); else console.error('no room to stand in', SHOPS[i].name); last1 = i; }
let last1 = -1;
// (outside its door, facing it: what the pictures of the fronts are taken from; the supermarkets' corridors are narrow)
const front = (i: number): void => { const d = mall.core.door_of(i), o = plan.units[i].area > 800 ? 1.9 : 3.2; if (SHOPS[i].id === 'FF') { stand(...VIEWS['Cinema front']); return; } stand(d[0] + d[2] * o, d[1] + d[3] * o, (Math.atan2(-d[2], -d[3]) * 180) / Math.PI, 0, mall.core.unit_level(i)); };
/** what the page can go to: every shop, then the places between them */
interface Spot { name: string; say: string; go(): void; shop?: number }
const PLAIN = /^(Hall, from|Hall 3 from|Down from|Gallery wall|Lobby west|At the|Under|Stair from|Top)/;
const SPOTS: Spot[] = [...SHOPS.map((s, i): Spot => ({ name: s.name, say: `${s.trade}, ${s.id}`, shop: i, go: () => { goTo(i); } })), ...Object.entries(VIEWS).filter(([n]) => !PLAIN.test(n)).map(([n, v]): Spot => ({ name: n, say: 'Place', go: () => { stand(...v); } }))];
const bare = (t: string): string => t.normalize('NFD').replace(/[^a-z0-9/ ]/gi, '').toLowerCase();
/** the spots a few letters call for: those whose name starts so first, then a word of it, then what it sells or its number */
function sought(ask: string): Spot[] {
  const a = bare(ask).trim(); if (!a) return SPOTS;
  const rank = (s: Spot): number => { const n = bare(s.name); return n.startsWith(a) ? 0 : n.includes(` ${a}`) ? 1 : n.includes(a) ? 2 : bare(s.say).includes(a) ? 3 : 9; };
  return SPOTS.map((s) => [rank(s), s] as const).filter(([k]) => k < 9).sort((x, y) => x[0] - y[0]).map(([, s]) => s);
}
/** the list to pick from: typing narrows it, the arrows and Enter pick */
function Finder(): ReactNode {
  const [ask, setAsk] = useState(''), [at, setAt] = useState(0), list = sought(ask);
  const go = (s: Spot | undefined): void => { if (!s) return; s.go(); (document.activeElement as HTMLElement | null)?.blur(); canvas.focus(); };
  return <div className="mall-find">
    <input id="mall-find" type="search" placeholder="Find a shop or a place (G)" aria-label="Find a shop or a place" spellCheck={false} value={ask} onFocus={(e) => { e.target.select(); }} onChange={(e) => { setAsk(e.target.value); setAt(0); }}
      onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') go(list[at]); else if (e.key === 'ArrowDown') { setAt(Math.min(list.length - 1, at + 1)); e.preventDefault(); } else if (e.key === 'ArrowUp') { setAt(Math.max(0, at - 1)); e.preventDefault(); } else if (e.key === 'Escape') { setAsk(''); (e.target as HTMLElement).blur(); canvas.focus(); } }} />
    <div className="mall-list" role="listbox" aria-label="Shops and places">{list.map((s, i) => <button key={s.name + s.say} type="button" role="option" aria-selected={s.shop !== undefined && s.shop === shop} className={`${ask && i === at ? 'at' : ''}${s.shop !== undefined && s.shop === shop ? ' on' : ''}`}
      ref={ask && i === at ? (e) => { e?.scrollIntoView({ block: 'nearest' }); } : undefined} onClick={() => { go(s); }}><b>{s.name}</b><span>{s.say}</span></button>)}{list.length ? null : <p>Nothing by that name</p>}</div>
  </div>;
}
/** what is played from the list, and which take of each comes next */
const heard = { on: '', take: new Map<string, number>() }, MARKS = 'mall.sound.marks';
let marks: Record<string, 'good' | 'bad'> = {}; try { marks = JSON.parse(localStorage.getItem(MARKS) ?? '{}') as typeof marks; } catch { /* none yet */ }
function hush(): void { sound?.quiet(); if (sound) sound.still = false; heard.on = ''; told(); }
/** a press: a step's set is walked, eight steps at a walker's pace; the others play their next take. Pressed again while it plays, it stops */
function hearOne(h: Heard): void {
  if (heard.on === h.set) { hush(); return; }
  if (!soundOn()) setSoundOn(true); listen(); if (!sound?.ready) { heard.on = h.set; told(); const t = setInterval(() => { if (sound?.ready) { clearInterval(t); if (heard.on === h.set) { heard.on = ''; hearOne(h); } } }, 100); setTimeout(() => { clearInterval(t); }, 20000); return; }
  const n = sound.sets.get(h.set)?.length ?? 0, at = heard.take.get(h.set) ?? 0; if (!n) return; heard.on = h.set; sound.still = true;
  if (h.under === undefined) { heard.take.set(h.set, at + 1); sound.play(h.set, at, hush); told(); return; }
  let i = 0; const step = (): void => { if (heard.on !== h.set) return; if (i === 8) { hush(); return; } sound!.play(h.set, i++); setTimeout(step, 480 + Math.random() * 30); }; step(); told();
}
function mark(set: string, m: 'good' | 'bad'): void { if (marks[set] === m) delete marks[set]; else marks[set] = m; localStorage.setItem(MARKS, JSON.stringify(marks)); told(); }
/** every sound of the mall, to play one by one, say which is right and wrong, and pick what is walked on */
function Sounds(): ReactNode {
  const [copied, setCopied] = useState(false), all = SOUND_LIST.flatMap(([, l]) => l), said = Object.keys(marks).length;
  const copy = (): void => { const of = (m: string): string => all.filter((h) => marks[h.set] === m).map((h) => h.name).join('; ') || 'none'; void navigator.clipboard?.writeText(`Mall sounds. Wrong: ${of('bad')}. Right: ${of('good')}. Walking on: ${(sound?.steps ?? []).map((s) => all.find((h) => h.set === s)?.name).join('; ')}.`).then(() => { setCopied(true); setTimeout(() => { setCopied(false); }, 1600); }); };
  return <div className="mall-sounds">
    {SOUND_LIST.map(([title, l]) => <section key={title} aria-label={title}><h4>{title}</h4>{l.map((h) => { const on = heard.on === h.set, n = sound?.sets.get(h.set)?.length ?? 0, used = h.under !== undefined && (sound?.steps[h.under] ?? `step_${['tile', 'wood', 'carpet'][h.under]}`) === h.set; return <div key={h.set} className={on ? 'on' : ''}>
      <button type="button" className="play" aria-label={`${on ? 'Stop' : 'Play'} ${h.name}`} onClick={() => { hearOne(h); }}>{on ? <Square size={11} fill="currentColor" /> : <Play size={12} fill="currentColor" />}<b>{h.name}</b><span>{n > 1 && h.under === undefined ? `${((heard.take.get(h.set) ?? 0) % n) + 1} of ${n}` : h.say}</span></button>
      {h.under !== undefined && h.under < 2 ? <button type="button" className="use" aria-pressed={used} title="Walk with these steps" onClick={() => { listen(); if (sound) sound.steps[h.under!] = h.set; told(); }}>{used ? 'In use' : 'Use'}</button> : null}
      <button type="button" className="good" aria-pressed={marks[h.set] === 'good'} aria-label={`${h.name} is right`} title="Right" onClick={() => { mark(h.set, 'good'); }}><Check size={13} /></button>
      <button type="button" className="bad" aria-pressed={marks[h.set] === 'bad'} aria-label={`${h.name} is wrong`} title="Wrong" onClick={() => { mark(h.set, 'bad'); }}><X size={13} /></button></div>; })}</section>)}
    <p>{said ? <button type="button" className="copy" onClick={copy}>{copied ? 'Copied' : `Copy my ${said} mark${said > 1 ? 's' : ''}`}</button> : null}<a href="/playground/sounds.html">The city's own sounds</a></p>
  </div>;
}
/** the shop before or after the one last gone to, in the order of their numbers */
function beside(by: number): void { const from = shop >= 0 ? shop : last1; goTo((Math.max(from, by > 0 ? -1 : 0) + by + SHOPS.length) % SHOPS.length); }
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).closest('input,select,textarea')) return;
  if (e.code === 'KeyG') { const f = document.getElementById('mall-find') as HTMLInputElement | null; if (!f) return; document.exitPointerLock?.(); keys.clear(); f.focus(); e.preventDefault(); }
  else if (e.code === 'BracketLeft' || e.code === 'BracketRight') { beside(e.code === 'BracketRight' ? 1 : -1); e.preventDefault(); }
});
const items = (): Items => [
  group(NAME, [
    custom('find', () => <Finder />),
    buttons(button('Shop before', () => { beside(-1); }, { title: 'The [ key' }), button('Next shop', () => { beside(1); }, { title: 'The ] key' })),
    row('You are in', shop < 0 ? 'the walkways' : SHOPS[shop].name),
    ...(shop < 0 ? [] : [note(SHOPS[shop].slogan, { inline: true })]),
    button(state.above ? 'Walk' : 'From above', () => { if (state.above) stand(state.x, state.y, state.yaw); else { above(true); told(); } }, { active: state.above }),
    note('Click the view to walk: W A S D or the arrows, the mouse looks, Shift runs, E opens or shuts a door (or walk into it), G finds a shop, Esc lets go.', { inline: true }),
  ]),
  ...(loose ? [group('Things that move', [
    note('Chairs, trolleys, baskets, shoes, pans and plates. Walk into them. With the view held, the left button takes one up while it is down, the right one throws it.', { inline: true }),
    button('Put everything back', () => { loose.tidy(state.x, state.y); told(); }),
  ])] : []),
  ...(quiet ? [] : [group('Sound', [
    toggle('Sound', soundOn(), (v) => { setSoundOn(v); told(); }),
    slider('The mall', state.loud, [0, 1, 0.05], (v) => { state.loud = v; told(); }),
    ...(q.mallSounds ? [custom('sounds', () => <Sounds />)] : []),
    ...(sound && !sound.ready ? [note('Loading the recordings.', { inline: true })] : []),
  ])]),
  group('Light', [
    slider('Hour', state.hour, [0, 23.75, 0.25], (v) => { state.hour = v; sky1(); told(); }),
    slider('Exposure', state.exposure, [0.3, 2, 0.05], (v) => { state.exposure = v; sky1(); told(); }),
  ]),
];
function Side(): ReactNode {
  useSyncExternalStore((f) => { hear.add(f); return () => hear.delete(f); }, () => version);
  return <aside className="clay pg-panel veh-float" aria-label="Mall">
    <div className="veh-float-head pg-head"><a className="pg-home" href="/playground.html"><ArrowLeft size={13} /> All pages</a><span className="pg-title"><ShoppingBag size={14} /> Mall</span></div>
    <div className="veh-float-body"><Panel body items={items()} /></div>
  </aside>;
}
if (ui) createRoot(document.getElementById('pg-panel')!).render(<Side />); else { noteEl.style.display = 'none'; canvas.style.right = '0'; canvas.style.width = '100%'; }
// ------------------------------------------------------------------ the frame
let painted = !mall.fitout, plain = false, free = false;
function draw(dt: number): void {
  // (the lamps are all in the baked volume, there from the start: nothing to wait for)
  if (!painted) { painted = true; mall.fitout!.paint(renderer, scene, (c) => { lights?.frame(c, true, 0, 3); lights?.bind(true); }, () => lights?.bind(false), [mall.glass]); size(); }
  if (free) { /* a check has put the camera where it wants it */ } else if (state.above) orbit.update(); else walk(dt);
  camera.updateMatrixWorld();
  if (!state.above && moving) { loose?.step(dt, state.x, state.y, state.z, camera); if (sound && ear?.state === 'running') sound.frame(dt, state.x, state.y, state.z, state.yaw, busy(state.hour), state.loud); }
  mall.fitout?.frame(camera); mall.fronts.frame(camera); mall.cinema.frame(camera);
  if (lights) { lights.hour = state.hour; lights.frame(camera, true, 0, 3); lights.drawShadows(scene, camera); lights.bind(true); }
  if (water) { wet.night = night() ? 1 : 0; wet.skyCol.copy(hemi.color).multiplyScalar(hemi.intensity * 0.42); wet.groundCol.copy(hemi.groundColor).multiplyScalar(hemi.intensity * 0.3); water.update(dt, wet); }
  renderer.info.reset();
  if (post && !plain) post.render(dt); else renderer.render(scene, camera);
  lights?.bind(false);
}
function size(): void { const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight; renderer.setSize(w, h, false); post?.setSize(); camera.aspect = w / h; camera.updateProjectionMatrix(); }
addEventListener('resize', size);
size(); sky1();
{
  // (where one stood before a reload, unless the address says where)
  const KEPT = 'mall.stood', asked = params.get('shop'), to = asked === null ? undefined : SPOTS.find((s) => s.shop !== undefined && SHOPS[s.shop].id === asked) ?? sought(asked)[0];
  type Stood = [number, number, number, number, number]; let kept = null as Stood | null; try { if (ui) kept = JSON.parse(sessionStorage.getItem(KEPT) ?? 'null') as Stood | null; } catch { /* nothing kept */ }
  if (to) to.go(); else if (kept && !params.has('view')) stand(...kept); else stand(...(VIEWS[params.get('view') ?? 'Main door'] ?? VIEWS['Main door']));
  if (ui) addEventListener('pagehide', () => { sessionStorage.setItem(KEPT, JSON.stringify([state.x, state.y, state.yaw, state.pitch, state.z])); });
}
Object.assign(window, { __mall: { loose, sound: () => sound, scene: () => ({ ...mall.scene(), defs: book.defs() }), ready: Promise.resolve(), mall, lights, book, state, shops: SHOPS, views: Object.keys(VIEWS), camera, post, shot: () => { free = true; try { draw(0); } finally { free = false; } }, info: () => ({ bottles: mall.drinks?.laid, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, lights: lights?.stats(), programs: renderer.info.programs?.length }),
  racks: { keys: () => Array.from(Core.rack_keys()), take: async (keys: number[]) => { const f = mall.fitout!, { take } = (await import('../../tools/mall/racks.page')) as typeof import('../../tools/mall/racks.page'); return take(renderer, mall.core, mall.goods!.rows, f.rowsNear, f.firstRow, keys); } },
  fronts: () => { if (!painted) draw(0); return mall.fitout?.panes ?? null; }, renderer,
  hand, takeShine: (side: number) => { if (!painted) draw(0); const g = mall.fitout; const n = mall.core.shine_places().length / 3; return takeShine(renderer, mall.shine, n, side, (c, w, h) => { g?.frame(c); mall.fronts.frame(c); mall.cinema.all = true; mall.cinema.frame(c); lights?.frame(c, true, 0, 3, w, h); lights?.bind(true); renderer.render(scene, c); lights?.bind(false); }); }, draw: (n = 1) => { for (let i = 0; i < n; i++) draw(1 / 60); }, view: (n: string) => { stand(...VIEWS[n]); }, stand, above: (on = true) => { above(on); }, variants: { walls: (on: boolean) => mall.fitout?.askWalls(on), loose: (on: boolean) => { moving = on; if (loose) loose.group.visible = on; }, order: (on: boolean) => { mall.fitout?.frontFirst(on); }, goods: (on: boolean) => { if (mall.fitout) mall.fitout.group.visible = on; }, bounce: (on: boolean) => { if (lights?.rooms) lights.rooms.on = on; }, lamps: (on: boolean) => { if (lights) lights.on = on; }, mall: (on: boolean) => { mall.group.visible = on; }, post: (on: boolean) => { plain = !on; }, glass: (on: boolean) => { mall.glass.visible = on; } }, shop: front, enter: goTo, find: (t: string) => sought(t).map((s) => s.name), level: (l: 0 | 1 | 2 | null) => { mall.fitout?.force(l); }, set: (o: Partial<typeof state>) => { Object.assign(state, o); sky1(); } } });
let last = performance.now();
if (params.get('hold') !== '1') renderer.setAnimationLoop(() => { const t = performance.now(); draw(Math.min(0.05, (t - last) / 1000)); last = t; });
