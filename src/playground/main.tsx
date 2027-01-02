// A physics playground's page, one subject each (src/playground/subjects.ts; Kobina, 27 Oct 2026: "I want to test
// things in isolation ... add different pages"): /playground/<subject>.html on the dev servers, its subject named by
// the page's <body data-subject>. No city: the test ground with only the parts the subject needs (arena.ts: grass, a
// road, the kerb course and the ramps where they matter), the game itself on it (src/game/game.ts: its physics worker,
// its graphs, its drawing of people and vehicles with street life's models and materials, loaded without the street's
// simulation), the player put where the subject starts (at the wheel on the driving page), a camera of the page's own
// (drag to turn, right-drag to move, wheel to zoom) or the game's following the player, and the subject's panel down
// the right side (Panel.tsx). The hub, /playground.html, lists the pages.
//
// Dev only: the shipped build has one page, index.html (vite.config.ts builds that alone).
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createRoot } from 'react-dom/client';
import { FreeCamera } from '../camera/freecam';
import { MouseNav } from '../camera/mouseNav';
import { shaking } from '../camera/shake';
import { NEW_TRIGGER } from '../game/kit/areas';
import { getQuality } from '../core/quality';
import { DATA_ROOT } from '../data/manifest';
import { GameMode } from '../game/game';
import { Held } from '../game/held';
import { FIRES } from '../game/blaze';
import { BTN, CHR_CAP, CHR_OFF, CHR_REC, HAND, HEALTH_OFF, HEALTH_REC, S, VEH_CAP } from '../game/shared';
import { StreetLife } from '../npc/life';
import type { SharedUniforms } from '../render/materials';
import type { Picker } from '../render/picker';
import type { TerrainSampler } from '../gen/terrainSampler';
import type { TerrainData } from '../gen/terrainSampler';
import type { GenPool } from '../workers/pool';
import { ArenaPool, LADDERS, arenaFrame, arenaHeight, arenaManifest, arenaMeshes, arenaWhere } from './arena';
import { PlaygroundPanel, type PgView } from './Panel';
import { Props } from './props';
import { subjectById } from './subjects';
import '@sculptor/styles.css';
// (the editor's own controls' rules: switches, group titles; its layout's are under #ui, which this page has not)
import '../editor/editor.css';

const subject = subjectById(document.body.dataset.subject);
const parts = subject.arena;
const canvas = document.getElementById('pg-view') as HTMLCanvasElement;
const note = document.getElementById('pg-note') as HTMLElement;
const say = (s: string) => { note.textContent = s; note.style.display = s ? '' : 'none'; };

// (a stencil, as the game's: the flattened shadows keep a pixel from being darkened twice by it)
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9cc3e6);
scene.fog = new THREE.Fog(0x9cc3e6, 300, 1200);
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 3000);
camera.position.set(-6, 7, 22);
// the sun, from the south-east and high, its shadows round the camera's target; and the sky's light
const sun = new THREE.DirectionalLight(0xfff1dc, 2.6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 300 });
const hemi = new THREE.HemisphereLight(0xcfe3ff, 0x5a6a3a, 1.1);
scene.add(sun, sun.target, hemi);
const sunDir = new THREE.Vector3(0.45, 0.8, 0.4).normalize();
scene.add(arenaMeshes(parts));

const orbit = new OrbitControls(camera, canvas);
orbit.target.set(0, 1, 0);
orbit.maxPolarAngle = Math.PI * 0.495;
orbit.update();

// street life's models and materials for the game's people and vehicles (no simulation: kitOnly)
const q = getQuality();
const shared: SharedUniforms = { uNight: { value: 0 }, uNightTex: { value: null }, uGroundRect: { value: new THREE.Vector4(-1250, 1250, 1 / 2500, 1 / 2500) },
  uNightWin: { value: new THREE.Vector4(1, 1, 0, 0) }, uNightSize: { value: 1 }, uHaze: { value: 40000 }, uFadeR: { value: 4000 }, uWet: { value: 0 },
  uGrass: { value: new THREE.Vector4(0, 0.4, 0, 0) } };
// (the terrain is the street's simulation's only: not started here)
const life = new StreetLife({ scene, renderer, camera, q, shared, dataRoot: DATA_ROOT, terrain: null as unknown as TerrainData, layer: 0,
  sun: () => sunDir, sceneTarget: () => null, kitOnly: true });

// (photo mode's camera: made when it is first asked for)
let fly: [FreeCamera, MouseNav] | null = null;
const flying = (): [FreeCamera, MouseNav] => fly ??= (() => { const at = { heightAt: (x: number, y: number) => arenaHeight(x, y, parts) } as unknown as TerrainSampler, c = new FreeCamera(camera, at, [-1250, -1250, 1250, 1250]), n = new MouseNav(c, canvas, { pick: () => null } as unknown as Picker, at); c.enabled = n.enabled = false; return [c, n]; })();
const game = new GameMode({ scene, camera, canvas, pool: new ArenaPool(parts) as unknown as GenPool, frame: arenaFrame, manifest: arenaManifest, dev: false,
  free: [orbit], onFree: () => {
    // (the page's camera again: looking where the game's did, at what was ahead of it)
    const d = new THREE.Vector3();
    camera.getWorldDirection(d);
    orbit.target.copy(camera.position).addScaledVector(d, 8);
    orbit.update();
  },
  life: () => life, night: () => false, layer: 0, debris: () => null, signals: () => null, ground: (x, y) => arenaHeight(x, y, parts),
  // (the pages about the main character draw the player as him, sweat and all, at the preset's level, at least his
  // light one; the others keep the street's man)
  player: subject.hero ? Math.max(1, q.playerModel) : 0, sweat: subject.hero ? q.heroSweat : 0, cloth: subject.hero ? q.heroCloth : 0, tiring: subject.hero === true && !subject.fresh, mocap: parts.course === true || subject.id === 'hands',
  held: new Held({ scene, renderer, camera, shared, marks: q.heldMarks }),
  photo: () => { const [cam, nav] = flying(); return { canvas, camera, cam, nav, reach: q.photoReach, name: 'Playground', free: (on) => { game.apart = on; cam.enabled = nav.enabled = on; }, sharp: () => { /* (always drawn so) */ } }; },
  traffic: false, rage: q.gameRage > 0, tyres: { marks: q.tyreMarks || 2048, smoke: q.tyreSmoke || 96, grass: false }, shards: q.gameShards || 512, blood: q.gameBlood || 16, shadows: q.gameShadows,
  fire: { caps: FIRES[q.gameFire || 3]!, air: { renderer, sun: () => sun, hemi: () => hemi, fog: () => null, haze: shared.uHaze } } });

// (the moves page's old people: their sticks and frames)
const props = parts.course ? new Props(scene) : null;

// what shakes the picture, on every page with the game's camera (src/camera/shake.ts)
void shaking.start(q.cameraShake);
/** the camera page's two areas: one that pulls the camera back over the ramps, one that stands it beside the road */
export const CAMERA_AREAS = [
  { id: 'far', name: 'Far back', ring: box(15, -30, 70, 12), who: NEW_TRIGGER.who, low: -2, high: 20, camera: { back: 2, up: 2, wide: 12, ease: 1 } },
  { id: 'fixed', name: 'Fixed camera', ring: box(-110, -12, -70, 12), who: NEW_TRIGGER.who, low: -2, high: 20, camera: { stand: [-90, 14, 5] as [number, number, number], shake: 0.35, ease: 0.5 } },
];
function box(w: number, s: number, e: number, n: number): [number, number][] { return [[w, s], [e, s], [e, n], [w, n]]; }

const view: PgView = {
  lookFrom(x, y, z, heading, pitch) {
    const h = (heading * Math.PI) / 180, p = (pitch * Math.PI) / 180;
    camera.position.set(x, y, z);
    orbit.target.set(x + Math.sin(h) * Math.cos(p) * 10, y + Math.sin(p) * 10, z - Math.cos(h) * Math.cos(p) * 10);
    orbit.update();
  },
  follow(on) {
    game.setView(on ? 'game' : 'editor');
    if (on) game.input.lock();
  },
  following: () => game.view === 'game',
  hands: { take: (item, mode, side) => game.handsTake(item, mode, side), hold: (bits) => game.handsHold(bits), press: (bits) => game.handsPress(bits),
    // (guarding, a jump is a dodge the way one goes: src/game/input.ts)
    dodge: (key) => {
      game.handsHold(HAND.guard);
      setTimeout(() => { if (key) game.input.keys.add(key); game.input.pressed |= BTN.jump; }, 350);
      setTimeout(() => { if (key) game.input.keys.delete(key); game.handsHold(0); }, 700);
    } },
  where: (x, z) => arenaWhere(x, z, parts),
  condition(slot) {
    const c = game.snapshot, o = HEALTH_OFF + slot * HEALTH_REC;
    return c && slot >= 0 && slot < VEH_CAP ? c.subarray(o, o + HEALTH_REC) : null;
  },
  facing() {
    const c = game.snapshot;
    if (!c) return null;
    for (let i = 0; i < Math.min(CHR_CAP, c[S.nChr]); i++) {
      const o = CHR_OFF + i * CHR_REC;
      // (three.js: he faces (sin, cos) of his turn along x and z; north is -z)
      if (c[o + 8] === c[S.player]) return (((180 - (c[o + 3] * 180) / Math.PI) % 360) + 360) % 360;
    }
    return null;
  },
  onPlayer(round, dist, height) {
    // (the player's record in the newest snapshot: their feet and the way they face, three.js axes)
    const c = game.snapshot;
    if (!c) return;
    for (let i = 0; i < Math.min(CHR_CAP, c[S.nChr]); i++) {
      const o = CHR_OFF + i * CHR_REC;
      if (c[o + 8] !== c[S.player]) continue;
      const x = c[o] + c[S.ox], y = c[o + 1], z = c[o + 2] - c[S.oy], a = c[o + 3] + (round * Math.PI) / 180;
      const dx = Math.sin(a), dz = Math.cos(a);
      this.follow(false);
      camera.position.set(x + dx * dist, y + height + dist * 0.12, z + dz * dist);
      orbit.target.set(x, y + height, z);
      orbit.update();
      return;
    }
  },
};

function resize(): void {
  const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

say('Loading the people and the vehicles...');
// the panel, once the game is running (it talks to the game worker)
const panel = document.getElementById('pg-panel')!;
// (the page's camera on what the subject looks at: 18 m back and 3.2 m up, 10 degrees down, so its middle is there)
{
  const { x, z, heading } = subject.look, h = (heading * Math.PI) / 180;
  view.lookFrom(x - Math.sin(h) * 18, 3.2, z + Math.cos(h) * 18, heading, -10);
}
life.start().then(() => {
  game.start();
  // (the page's own camera to begin with: the panel's scenes stand where it looks)
  game.setView('editor');
  createRoot(panel).render(<PlaygroundPanel pg={game.pg} view={view} subject={subject} />);
  say('');
  // the player where the subject starts, once the game is running (its start graph puts them where the camera is)
  const { x, z, heading, car, follow } = subject.start;
  const begin = () => {
    if (!game.snapshot || game.snapshot[3] < 1) { setTimeout(begin, 200); return; }
    game.pg.scene(car ? 'drive' : 'player', { x, z, heading, model: 'sedan' });
    // (the course's ladders: what the physics climbs)
    if (parts.course) for (const l of LADDERS) game.pg.scene('ladder', { ...l });
    if (subject.id === 'camera') game.kit.setAreas(CAMERA_AREAS, (ax, ay) => arenaHeight(ax, ay, parts));
    if (follow) view.follow(true);
  };
  begin();
  // (for the checks: tools/pgcheck.mjs)
  // (`frame`: one frame drawn now, for a check that shoots a page the browser is not drawing: a hidden pane)
  (window as unknown as { __pg: unknown }).__pg = { game, view, camera, subject, renderer, scene, orbit, life, frame, sunDir, shaking };
}).catch((e: unknown) => say(`The models did not load: ${e instanceof Error ? e.message : String(e)}`));

// ---- the frame
let last = performance.now();
function frame(): void {
  const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (game.apart) { orbit.enabled = false; fly![0].update(dt); } else if (game.view !== 'game') orbit.update();
  game.update(dt);
  if (game.follows) shaking.frame(camera, game.pg.paused ? 0 : dt);
  if (props && game.snapshot) props.update(game.snapshot, game.pg.status);
  // (the models' sun and clock, which street life's own loop would set)
  const k = life.kit;
  if (k) { k.u.uSun.value.copy(sunDir); k.u.uLifeTime.value += dt; }
  // (the sun's shadows round where the camera looks)
  const at = game.view === 'game' ? camera.position : orbit.target;
  sun.target.position.set(at.x, 0, at.z);
  sun.position.copy(sun.target.position).addScaledVector(sunDir, 120);
  renderer.render(scene, camera);
  game.kit.drawn(dt);
}
renderer.setAnimationLoop(frame);
