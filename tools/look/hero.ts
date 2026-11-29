// The look check's views of the main character on a playground page (.claude/skills/look-check; first used for his
// sweat, 18 Nov 2026): the page's own camera put round him (in front, behind, both sides, the four corners, close on
// the face, the chest, the back and under each arm, from above, from below, from across the road), each view drawn
// and posted to the look server (tools/vite.look.config.ts: POST /__shot/<folder>/<name>.jpg into docs/screens/look).
// Not part of the game: the page imports it from the pane.
//   const H = await import('/tools/look/hero.ts');
//   await H.level(0.6, 0.3);                 // his sweat and his top's wetness, held
//   await H.shoot('hero-sweat', 'w30', H.RING);   // every view, as w30_<view>.jpg
// In the city game's own page (tools/look/run.html?game=1&ui=0) the same views go through ring.ts, which waits for the
// city to stream in round each: `await L.shoot('hero-sweat-city', H.cityViews('day_wet50_'))` with the game's view set
// to the page's camera first (`__accra.game.setView('editor')`); `H.cityLevel(sweat, wet)` sets his levels there.
import * as THREE from 'three';

interface Pg {
  game: { snapshot: Float32Array | null; pg: { time(scale: number, paused: boolean): void; step(n: number): void; scene(name: string, args: Record<string, number | string | boolean>): void } };
  camera: THREE.PerspectiveCamera; renderer: THREE.WebGLRenderer; orbit: { target: THREE.Vector3; update(): void };
  view: { follow(on: boolean): void }; frame(): void;
}
const pg = (): Pg => (window as unknown as { __pg: Pg }).__pg;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** a view of him: from `round` degrees round him (0 in front, 90 his left, 180 behind), `dist` metres off, the camera
 *  `up` metres over the point it looks at, which is `height` up him */
export interface HeroView { id: string; round: number; dist: number; height: number; up: number }
const v = (id: string, round: number, dist: number, height: number, up = 0.2): HeroView => ({ id, round, dist, height, up });

export const RING: HeroView[] = [
  v('front', 0, 2.6, 1.2), v('back', 180, 2.6, 1.2), v('left', 90, 2.6, 1.2), v('right', -90, 2.6, 1.2),
  v('fl', 45, 2.4, 1.2), v('fr', -45, 2.4, 1.2), v('bl', 135, 2.4, 1.2), v('br', -135, 2.4, 1.2),
  v('face', 15, 0.75, 1.63, 0.03), v('face_side', 80, 0.75, 1.63, 0.03), v('chest', 0, 1.1, 1.3, 0.1), v('back_close', 180, 1.1, 1.3, 0.1),
  v('arm_l', 100, 0.9, 1.3, 0.05), v('arm_r', -100, 0.9, 1.3, 0.05), v('neck_back', 180, 0.7, 1.5, 0.25),
  v('above', 180, 1.2, 1.45, 1.6), v('above_front', 0, 1.2, 1.45, 1.6), v('below_front', 0, 1.3, 1.25, -1.0), v('below_back', 180, 1.3, 1.25, -1.0),
  v('game', 180, 4.5, 1.3, 0.9), v('far', 160, 14, 1.2, 1.5), v('far_front', 20, 14, 1.2, 1.5),
];

/** where he stands and the way he faces (three.js axes), from the newest snapshot */
function where(): { x: number; y: number; z: number; yaw: number } | null {
  const c = pg().game.snapshot;
  if (!c) return null;
  const CHR_OFF = 576, CHR_REC = 308;
  for (let i = 0; i < Math.min(8, c[16]); i++) {
    const o = CHR_OFF + i * CHR_REC;
    if (c[o + 8] === c[32]) return { x: c[o] + c[1], y: c[o + 1], z: c[o + 2] - c[2], yaw: c[o + 3] };
  }
  return null;
}

/** the page's camera on him */
export function look(w: HeroView): boolean {
  const at = where(), p = pg();
  if (!at) return false;
  const a = at.yaw + (w.round * Math.PI) / 180;
  p.view.follow(false);
  // (never under the ground)
  p.camera.position.set(at.x + Math.sin(a) * w.dist, Math.max(at.y + 0.08, at.y + w.height + w.up), at.z + Math.cos(a) * w.dist);
  p.orbit.target.set(at.x, at.y + w.height, at.z);
  p.orbit.update();
  return true;
}

/** his sweat and his top's wetness set (0 .. 1), fresh, and the physics held so they stay; a step carries them to
 *  the page */
export async function level(sweat: number, wet: number): Promise<void> {
  const g = pg().game;
  g.pg.time(1, true);
  g.pg.scene('stamina', { sweat, wet, energy: 1, tired: 0 });
  await wait(150);
  g.pg.step(1);
  await wait(300);
  pg().frame();
}

/** each view drawn and saved as docs/screens/look/<folder>/<tag>_<view>.jpg; the names saved */
export async function shoot(folder: string, tag: string, views: HeroView[] = RING, q = 0.92): Promise<string[]> {
  const p = pg(), done: string[] = [];
  for (const w of views) {
    if (!look(w)) break;
    p.frame();
    p.frame();
    const name = `${tag}_${w.id}`;
    const r = await fetch(`/__shot/${folder}/${name}.jpg`, { method: 'POST', body: p.renderer.domElement.toDataURL('image/jpeg', q) });
    if (r.ok) done.push(name);
  }
  return done;
}

// ---- in the city game's page

interface Accra { game?: { snapshot: Float32Array | null; pg: { scene(name: string, args: Record<string, number | string | boolean>): void; set(k: number, v: number): void; info: { defs: { key: string }[] } | null; ask(): void } }; groundAt?(x: number, y: number): number }
const accra = (): Accra => (window as unknown as { __accra: Accra }).__accra;

/** a ring.ts view (tools/look/ring.ts View: local metres, x east, y north, z up; heading and pitch in degrees) */
export interface CityView { id: string; x: number; y: number; z: number; hd: number; p: number; fov?: number }

/** the views of him as ring.ts views, from where he stands in the city game now; ids `<tag><view>`. The page's camera
 *  stays 1.7 m over the ground (src/camera/freecam.ts), so the low views look down a little */
export function cityViews(tag = '', views: HeroView[] = RING): CityView[] {
  const c = accra().game?.snapshot;
  if (!c) return [];
  const CHR_OFF = 576, CHR_REC = 308;
  for (let i = 0; i < Math.min(8, c[16]); i++) {
    const o = CHR_OFF + i * CHR_REC;
    if (c[o + 8] !== c[32]) continue;
    const X = c[o] + c[1], Y = c[o + 1], Z = c[o + 2] - c[2], yaw = c[o + 3];
    return views.map((w) => {
      const a = yaw + (w.round * Math.PI) / 180;
      // (three.js x, z to local east, north)
      const x = X + Math.sin(a) * w.dist, y = -(Z + Math.cos(a) * w.dist);
      const floor = (accra().groundAt?.(x, y) ?? Y) + 1.72;
      const z = Math.max(floor, Y + w.height + w.up);
      const dx = X - x, dy = -Z - y, dz = Y + w.height - z, d = Math.hypot(dx, dy);
      return { id: tag + w.id, x, y, z, hd: (Math.atan2(dx, dy) * 180) / Math.PI, p: (Math.atan2(dz, d) * 180) / Math.PI, fov: 40 };
    });
  }
  return [];
}

/** his sweat and his top's wetness set in the city game, and kept: everything of his tiring slowed to a quarter, so a
 *  ring of shots finds him as he was set (it dries in five minutes at the game's rate) */
export async function cityLevel(sweat: number, wet: number): Promise<void> {
  const g = accra().game;
  if (!g) return;
  if (!g.pg.info) { g.pg.ask(); await wait(800); }
  const k = g.pg.info?.defs.findIndex((d) => d.key === 'stam.rate') ?? -1;
  if (k >= 0) g.pg.set(k, 0.25);
  g.pg.scene('stamina', { sweat, wet, energy: 1, tired: 0 });
  await wait(400);
}
