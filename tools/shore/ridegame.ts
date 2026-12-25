// The craft that are ridden, looked at in the full game at Labadi: the page's side of tools/shore/ridegame.mjs. Pictures go to docs/screens/look/ride
// (git-ignored) by the look server. Not part of the game.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { BT, CHR_OFF, CHR_REC, S as SNAP, V, VEH_OFF, VEH_REC } from '../../src/game/shared';
import { busViews, ENG_CAP, ENG_REC, HDR, SHOT_REC, SHOT_RING } from '../../src/sound/bus';
const A = () => (window as any).__accra;
const frame = (): Promise<void> => new Promise((r) => requestAnimationFrame(() => r()));
export const wait = async (sec: number): Promise<void> => { const t = performance.now(); while (performance.now() - t < sec * 1000) await frame(); };
/** the beach by the water's edge (local x, y) and the way out to sea (degrees) */
export const SHORE = [8988, -5309] as const, OUT = 168;
export const CRAFT = { ski: [4, 46, 4.2], paddle: [5, 40, 5.5], canoe: [0, 60, 12], large: [6, 70, 14], largest: [7, 90, 17], boat: [8, 90, 12], quad: [-1, -5, 4] } as const;
export type Id = keyof typeof CRAFT;

/** what the player rides as the newest snapshot has it (three.js world; heading in degrees; mode: src/game/shared.ts S.mode) */
let slot = -1;
export function now(any = false): { x: number; y: number; z: number; heading: number; kmh: number; mode: number } | null {
  const c: Float32Array | undefined = A().game?.snapshot;
  if (!c) return null;
  for (let i = 0; i < c[SNAP.nVeh]; i++) {
    const o = VEH_OFF + i * VEH_REC;
    // (`any`: the one ridden last too, whoever is off her)
    if (!(c[o + V.flags] & 4) && !(any && c[o + V.slot] === slot)) continue;
    slot = c[o + V.slot];
    const [qx, qy, qz, qw] = [c[o + 3], c[o + 4], c[o + 5], c[o + 6]], fx = 1 - 2 * (qy * qy + qz * qz), fz = 2 * (qx * qz - qw * qy);
    return { x: c[o] + c[SNAP.ox], y: c[o + 1], z: c[o + 2] - c[SNAP.oy], heading: (Math.atan2(fx, -fz) * 180) / Math.PI, kmh: Math.abs(c[o + V.speed]) * 3.6, mode: c[SNAP.mode] };
  }
  return null;
}
/** the city in round Labadi, and the game going */
export async function ready(): Promise<void> {
  const a = A();
  await a.ready;
  a.look(SHORE[0], SHORE[1], 6, OUT, -8);
  await a.idle(90000);
  if (!a.game.running) a.game.start();
  for (let k = 0; k < 600 && a.game.snapshot?.[SNAP.mode] === undefined; k++) await wait(0.1);
  await wait(2);
}
/** one put on the water with the player at its helm, `a` m along the beach, heading `turn` degrees from seaward */
export async function bring(id: Id, o: { turn?: number; out?: number; design?: number } = {}): Promise<boolean> {
  const [kind, far] = CRAFT[id], out = o.out ?? far, t = (OUT * Math.PI) / 180, x = SHORE[0] + Math.sin(t) * out, y = SHORE[1] + Math.cos(t) * out;
  const g = A().game;
  g.setView('game');
  if (kind < 0) g.pg.scene('drive', { x, z: -y, heading: OUT + 76, model: 'quad-bike' });
  else g.putCraft(kind, o.design ?? 0, x, -6, -y, ((OUT + (o.turn ?? 70)) * Math.PI) / 180, true);
  for (let k = 0; k < 200; k++) { await wait(0.1); const n = now(); if (n && Math.hypot(n.x - x, n.z + y) < 25 && n.mode === (kind < 0 ? 3 : 5)) return true; }
  return false;
}
/** keys as the game's input hears them */
export function key(code: string, on: boolean): void { const k = A().game.input.keys as Set<string>; if (on) k.add(code); else k.delete(code); }
/** the frame as it stands, by the game's own eye */
export async function snap(name: string): Promise<void> {
  const body: string = await new Promise((r) => requestAnimationFrame(() => r((document.getElementById('c') as HTMLCanvasElement).toDataURL('image/jpeg', 0.9))));
  await fetch(`/__shot/ride/${name}.jpg`, { method: 'POST', body });
}
/** a shot from `d` m off, `round` degrees from the bow (its right first), `up` m over it, the eye going with it */
export async function shot(name: string, d: number, round: number, up: number, aim = 0.6): Promise<void> {
  const a = A(), free = a.game.o.free[0];
  a.game.setView('editor');
  const put = (): void => {
    const n = now(true);
    if (!n) return;
    const t = ((n.heading + round) * Math.PI) / 180;
    free.set({ x: n.x + Math.sin(t) * d, y: n.y + up, z: n.z - Math.cos(t) * d, yaw: -(t + Math.PI), pitch: Math.atan2(aim - up, d) });
  };
  for (let k = 0; k < 14; k++) { put(); await frame(); }
  await snap(name);
}
const ROUND: readonly [string, number, number, number][] = [['bow', 25, 1, 1], ['right', 90, 1, 0.8], ['stern', 200, 1.1, 1.1], ['left', 270, 1, 0.8], ['over', 150, 0.8, 2.6]];
/** still and under way, by the game's eye and from all round; turning; what became of it */
export async function look(pre: string, id: Id, views: readonly string[] = ROUND.map((r) => r[0]), out = 0): Promise<unknown[]> {
  const size = CRAFT[id][2], log: unknown[] = [], g = A().game;
  log.push([id, await bring(id, out && id !== 'quad' ? { out } : {})]);
  await wait(3);
  await snap(`${pre}${id}_0game`);
  for (const [n, r, k, up] of ROUND) if (views.includes(n)) await shot(`${pre}${id}_1${n}`, size * k, r, up * size * 0.32 + 0.5);
  g.setView('game');
  key('KeyW', true);
  await wait(6);
  log.push(now());
  await snap(`${pre}${id}_2game`);
  for (const [n, r, k, up] of ROUND) if (views.includes(n)) await shot(`${pre}${id}_3${n}`, size * k * 1.15, r, up * size * 0.32 + 0.5);
  await shot(`${pre}${id}_4far`, size * 5, 160, size * 1.2);
  await shot(`${pre}${id}_4top`, size * 0.5, 180, size * 5);
  g.setView('game');
  key('KeyD', true);
  await wait(2);
  await snap(`${pre}${id}_5game`);
  await shot(`${pre}${id}_5stern`, size * 1.2, 190, size * 0.4 + 0.5);
  // (the hands on bars that are turned, close to, from ahead on either side and over their shoulder)
  if (id === 'ski' || id === 'quad') for (const [n, r, d, up] of [['a', 320, 1.9, 1.5], ['b', 40, 1.9, 1.5], ['c', 205, 1.5, 2.1]] as const) await shot(`${pre}${id}_6hands${n}`, d, r, up, 0.9);
  log.push(now());
  key('KeyD', false); key('KeyW', false);
  g.setView('game');
  return log;
}

const pad4 = (v: number): number => Math.round(v * 100) / 100;
/** where the player's own body is (three.js world), by the newest snapshot */
function me(): [number, number, number] | null {
  const c: Float32Array = A().game.snapshot;
  for (let n = 0; n < c[SNAP.nChr]; n++) { const o = CHR_OFF + n * CHR_REC; if (c[o + 8] === c[SNAP.player]) return [c[o] + c[SNAP.ox], c[o + 1], c[o + 2] - c[SNAP.oy]]; }
  return null;
}
/** a shot of the player close to: `d` m off, `round` degrees from the craft's bow (its right first), the eye `up` m over their feet, looking at `aim` m over them */
export async function near1(name: string, d: number, round: number, up: number, aim: number, held?: number): Promise<void> {
  const g = A().game, free = g.o.free[0];
  g.setView('editor');
  const put = (): void => {
    const n = now(), m = me();
    if (!m) return;
    const t = (((held ?? n?.heading ?? 0) + round) * Math.PI) / 180;
    free.set({ x: m[0] + Math.sin(t) * d, y: m[1] + up, z: m[2] - Math.cos(t) * d, yaw: -(t + Math.PI), pitch: Math.atan2(aim - up, d) });
  };
  for (let k = 0; k < 6; k++) { put(); await frame(); }
  await snap(name);
}
/** hands, back and what they hold, close to: still, then under way straight and with the helm over either way */
export async function hands(pre: string, id: Id): Promise<unknown[]> {
  const log: unknown[] = [id, await bring(id)], name = `${pre}hands_${id}_`;
  await wait(3);
  // (right and left of them, from ahead, from behind, from over them)
  const all = [['r', 100, 1.9, 1.5, 0.9], ['rb', 145, 1.9, 1.6, 0.9], ['l', 265, 1.9, 1.5, 0.9], ['b', 180, 1.7, 1.5, 0.9], ['o', 160, 0.9, 2.9, 0.8], ['f', 20, 1.9, 1.6, 0.9]] as const;
  for (const [n, r, d, up, aim] of all) await near1(`${name}0${n}`, d, r, up, aim);
  key('KeyW', true);
  await wait(5);
  if (id === 'paddle') {
    // (a whole stroke on either side: the face and the upper hand, turn about from ahead and from the side)
    for (let i = 0; i < 12; i++) { await near1(`${name}1${String(i).padStart(2, '0')}`, 1.7, i % 2 ? 60 : 330, 1.5, 1.0); await wait(0.22); }
  } else for (const k of ['', 'KeyD', 'KeyA']) {
    if (k) { key(k, true); await wait(1.4); }
    for (const [n, r, d, up, aim] of all) if (n !== 'f' && n !== 'b') await near1(`${name}${k ? k.slice(3) : 'W'}${n}`, d, r, up, aim);
    if (k) key(k, false);
  }
  key('KeyW', false);
  log.push(now());
  A().game.setView('game');
  return log;
}
/** what she throws up, a string of pictures half a second apart: is any of it in the air by itself, over her inside or on her stern */
export async function wash(pre: string, id: Id): Promise<unknown[]> {
  const size = CRAFT[id][2], log: unknown[] = [id, await bring(id, { turn: 0 })], name = `${pre}wash_${id}_`;
  await wait(2);
  key('KeyW', true);
  await wait(3);
  for (let i = 0; i < 16; i++) {
    const [r, k, up] = ([[150, 0.75, 2.4], [95, 1.1, 0.7], [205, 0.7, 1.0], [30, 1.0, 0.8]] as const)[i % 4];
    await shot(`${name}${String(i).padStart(2, '0')}`, size * k, r, up * size * 0.32 + 0.5);
    if (i === 7) key('KeyD', true);
    if (i === 11) key('KeyD', false);
    await wait(0.25);
  }
  log.push(now());
  key('KeyW', false);
  A().game.setView('game');
  return log;
}
/** straight at the beach with the key held (`go`: let go so many metres off), up the sand and there, from her side; then what lies there from all round */
export async function sand(pre: string, id: Id, go = -1e9): Promise<unknown[]> {
  const size = CRAFT[id][2], log: unknown[] = [id, await bring(id, { turn: 180 })], name = `${pre}sand_${id}${go > -1e9 ? go : ''}_`, t0 = performance.now();
  await wait(1.5);
  key('KeyW', true);
  let i = 0, slow = 0, gone = false;
  // (a picture a second from five metres of water in, until she has stood for two)
  while (performance.now() - t0 < 45000 && slow < 3 && i < 14) {
    await wait(0.6);
    const n = now(true); if (!n) break;
    if (!now() && !gone) { gone = true; log.push('the rider is off her'); for (let k = 0; k < 4; k++) { await near1(`${name}off${k}`, 5, 100, 1.8, 0.6); await wait(0.5); } }
    const off = (n.x - SHORE[0]) * Math.sin((OUT * Math.PI) / 180) - (n.z + SHORE[1]) * Math.cos((OUT * Math.PI) / 180);
    log.push([pad4(off), pad4(n.y), pad4(n.kmh), n.mode]);
    if (off < go) key('KeyW', false);
    if (off > 28) continue;
    slow = n.kmh < 1.5 ? slow + 1 : 0;
    await shot(`${name}${String(i++).padStart(2, '0')}`, size * 1.25, i % 2 ? 100 : 60, size * 0.16 + 0.9);
  }
  key('KeyW', false);
  await wait(1.5);
  for (const [n, r, k, up] of ROUND) await shot(`${name}z${n}`, size * k, r, up * size * 0.32 + 0.5);
  log.push(await thrown(pre + (go > -1e9 ? `${go}_` : ''), id, false));
  A().game.setView('game');
  return log;
}
const tapF = async (): Promise<void> => {
  // (F is the game's only while its own eye looks)
  A().game.setView('game');
  await wait(0.2);
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF', key: 'f' })); await wait(0.1); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyF', key: 'f' }));
};
/** on land: off her by F, on again by F, then knocked off her where they sit, till they stand again (`fresh`: put there first; else she lies there with them in her or beside her) */
export async function thrown(pre: string, id: Id, fresh = true): Promise<unknown[]> {
  const log: unknown[] = [id, fresh ? await bring(id) : now()?.mode ?? 'off her'], name = `${pre}thrown_${id}_`, d = 4.2;
  await wait(fresh ? 3 : 0.5);
  const mode = (): number => A().game.snapshot[SNAP.mode];
  if (now()) {
    const h = now(true)?.heading ?? 0;
    await tapF(); await wait(0.6);
    for (const [n, r, up, aim] of [['r', 90, 1.6, 0.7], ['l', 270, 1.6, 0.7], ['o', 180, 3.6, 0.5]] as const) await near1(`${name}f${n}`, n === 'o' ? 2.4 : d, r, up, aim, h);
    log.push(['F, off', mode()]);
  }
  await tapF();
  for (let k = 0; k < 80 && !now(); k++) await wait(0.1);
  await wait(1.2);
  log.push(['F, on', mode()]);
  if (!now()) return log;
  const h = now(true)?.heading ?? 0;
  await near1(`${name}k0`, d, 100, 1.7, 0.7, h);
  // (a push along her, as when she stops dead)
  A().game.pg.scene('shove', { who: -3, impulse: 90, x: now()!.x, z: now()!.z, heading: h });
  const from = performance.now();
  for (const [i, at] of [0.15, 0.4, 0.7, 1.0, 1.6, 2.6, 4.2, 6.0].entries()) {
    while (performance.now() - from < at * 1000) await frame();
    await near1(`${name}k${i + 1}`, d, i % 2 ? 190 : 100, 1.8, 0.5, h);
    log.push(mode());
  }
  A().game.setView('game');
  return log;
}
/** off her by F on the water, in the water beside her, and on again: a picture each third of a second */
export async function onoff(pre: string, id: Id): Promise<unknown[]> {
  const log: unknown[] = [id, await bring(id)], name = `${pre}onoff_${id}_`, F = async (): Promise<void> => {
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF', key: 'f' })); await wait(0.1); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyF', key: 'f' }));
  };
  await wait(3);
  const h = now()?.heading ?? 0, d = id === 'ski' ? 3.4 : 4.6;
  for (const go of ['a', 'b']) {
    // (F is the game's only while its own eye looks; back on her they swim to her first)
    A().game.setView('game');
    await wait(0.2);
    await F();
    const from = performance.now();
    for (let i = 0; i < (go === 'a' ? 12 : 20); i++) {
      while (performance.now() - from < (0.15 + i * 0.42) * 1000) await frame();
      await near1(`${name}${go}${String(i).padStart(2, '0')}`, d, i % 3 === 2 ? 200 : 100, 1.6, 0.7, h);
      log.push(A().game.snapshot[SNAP.mode]);
    }
    await wait(1.5);
  }
  A().game.setView('game');
  return log;
}

/** the player on foot `back` m up the beach from the water's edge, facing the sea */
export async function stand(back: number, along = 0): Promise<void> {
  const g = A().game, t = (OUT * Math.PI) / 180, x = SHORE[0] - Math.sin(t) * back + Math.cos(t) * along, y = SHORE[1] - Math.cos(t) * back - Math.sin(t) * along;
  g.setView('game');
  g.pg.scene('player', { x, z: -y, heading: OUT });
  await wait(2);
}
/** the vehicles the game has: which model, how far from the player's eye */
export function near(): unknown[] {
  const c: Float32Array = A().game.snapshot, e = A().game.o.camera.position, out: unknown[] = [];
  for (let i = 0; i < c[SNAP.nVeh]; i++) { const o = VEH_OFF + i * VEH_REC; out.push([c[o + V.model], c[o + V.role], pad4(Math.hypot(c[o] + c[SNAP.ox] - e.x, c[o + 2] - c[SNAP.oy] - e.z))]); }
  return out;
}
/** a gamepad of our own: the right trigger drives the ski, the left stick turns it */
export async function pad(): Promise<unknown[]> {
  const ok = await bring('ski'), pad = { axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }, log: unknown[] = [ok];
  const had = navigator.getGamepads.bind(navigator);
  A().game.input.pads = true;
  (navigator as any).getGamepads = () => [pad];
  pad.buttons[7] = { pressed: true, value: 1 };
  await wait(5); log.push(now());
  pad.axes[0] = 0.8;
  await wait(2); log.push(now());
  (navigator as any).getGamepads = had;
  return log;
}

/** the placed ones as the game is told of them: [number, kind, design, x, y, z, heading, water] */
function placed(): number[][] { const r: Float64Array = A().game.o.craft.records(); return Array.from({ length: r.length / 8 }, (_, i) => Array.from(r.subarray(i * 8, i * 8 + 8))); }
let mine: number[] = [], many = 0;
/** what the page is told of the placed ones: taken, left */
const seen: unknown[] = [];
let hooked = false;
function hook(): void {
  if (hooked) return;
  hooked = true;
  const c = A().game.o.craft, take = c.take.bind(c), leave = c.leave.bind(c);
  c.take = (n: number, slot: number) => { seen.push(['taken', n, slot]); take(n, slot); };
  c.leave = (n: number, ...a: number[]) => { seen.push(['left', n, ...a.map(pad4)]); leave(n, ...a); };
}
/** one put down on the beach as the editor would, in this page's memory only (the world's edits are Kobina's: nothing is written): `up` m from the
 *  water's edge up the sand, her bow to the sea */
export async function putDown(asset: string, up: number, along = 0): Promise<void> {
  const a = await A().assets(), t = (OUT * Math.PI) / 180;
  const x = SHORE[0] - Math.sin(t) * up + Math.cos(t) * along, y = SHORE[1] - Math.cos(t) * up - Math.sin(t) * along;
  // (heading h: ahead is x sin h, north cos h; her model's bow is at -x, turned by `turn`: craftLink.ts records)
  await a.set([...a.placed, { id: `test-${asset}`, asset, x, y, dz: 0, turn: Math.atan2(-Math.cos(t), -Math.sin(t)), scale: [1, 1, 1] }]);
  await wait(1);
}
/** the player beside the nearest craft that lies on the beach at Labadi, by its middle */
export async function besidePlaced(): Promise<unknown> {
  hook(); seen.length = 0;
  const all = placed(), d = (r: number[]): number => Math.hypot(r[3] - SHORE[0], r[5] + SHORE[1]);
  many = all.length;
  mine = [...all].sort((a, b) => d(a) - d(b))[0];
  if (!mine) return `none of ${many}`;
  const g = A().game, h = mine[6], off = 2.6;
  g.setView('game');
  g.pg.scene('player', { x: mine[3] + Math.cos(h) * off, z: mine[5] + Math.sin(h) * off, heading: (h * 180) / Math.PI });
  await A().idle(30000); await wait(3);
  return { many, kind: mine[1], design: mine[2], d: pad4(d(mine)) };
}
/** getting into the one put down, filmed: the player by her bow, F pressed as a player would, over her side close to and then from further off */
export async function boardPlaced(pre: string, long: number, many = 16): Promise<unknown> {
  const a = A(), g = a.game, free = g.o.free[0], h = mine[6], side = 1.7, d = long * 0.62;
  const at = (ahead: number, right: number): [number, number] => [mine[3] + Math.sin(h) * ahead + Math.cos(h) * right, mine[5] - Math.cos(h) * ahead + Math.sin(h) * right];
  const [px, pz] = at(long * 0.36, side), [ex, ez] = at(-long * 0.05, d), [cx, cz] = at(Math.min(long * 0.27, long * 0.5 - 1), 5.2);
  g.pg.scene('player', { x: px, z: pz, heading: (h * 180) / Math.PI - 90 });
  await wait(1.5);
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF', key: 'f' })); await wait(0.1); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyF', key: 'f' }));
  const from = performance.now(), log: unknown[] = [];
  g.setView('editor');
  for (let i = 0; i < many; i++) {
    // (over her side close to, two pictures a second; then all of her)
    const near = i < 10, at = near ? cx : ex, az = near ? cz : ez;
    while (performance.now() - from < (near ? 0.2 + i * 0.4 : 5 + (i - 10) * 1.4) * 1000) {
      free.set({ x: at, y: mine[4] + (near ? 1.9 : 3.4), z: az, yaw: -(h + Math.PI / 2 + Math.PI), pitch: near ? -0.06 : Math.atan2(-2.2, d) });
      await frame();
    }
    await snap(`${pre}${String(i).padStart(2, '0')}`);
    log.push(g.snapshot[SNAP.mode] ?? null);
  }
  g.setView('game');
  return log;
}
/** the walk along the one put down, from her bow to her motor, the eye going with them: from her side and from over her, turn about */
export async function walkPlaced(pre: string, long: number, many = 20): Promise<unknown> {
  const g = A().game, free = g.o.free[0], h = mine[6];
  const at = (ahead: number, right: number): [number, number] => [mine[3] + Math.sin(h) * ahead + Math.cos(h) * right, mine[5] - Math.cos(h) * ahead + Math.sin(h) * right];
  const [px, pz] = at(long * 0.36, 1.7), log: unknown[] = [];
  g.pg.scene('player', { x: px, z: pz, heading: (h * 180) / Math.PI - 90 });
  await wait(1.5);
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF', key: 'f' })); await wait(0.1); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyF', key: 'f' }));
  const from = performance.now();
  g.setView('editor');
  for (let i = 0; i < many; i++) {
    const over = i % 4 === 3, side = 2.9, up = over ? 2.6 : 0.5, back = over ? 1.6 : 0.4;
    const put = (): void => {
const c: Float32Array = g.snapshot;
      let me = [mine[3], mine[4], mine[5]];
      for (let n = 0; n < c[SNAP.nChr]; n++) { const o = CHR_OFF + n * CHR_REC; if (c[o + 8] === c[SNAP.player]) me = [c[o] + c[SNAP.ox], c[o + 1], c[o + 2] - c[SNAP.oy]]; }
      // (aside of them to her right, a little behind as they go to her stern)
      const r = over ? 1.0 : side;
      free.set({ x: me[0] + Math.cos(h) * r + Math.sin(h) * back, y: me[1] + 0.9 + up, z: me[2] + Math.sin(h) * r - Math.cos(h) * back, yaw: Math.atan2(Math.cos(h) * r + Math.sin(h) * back, Math.sin(h) * r - Math.cos(h) * back), pitch: -Math.atan2(up + 0.5, Math.hypot(r, back)) });
    };
    while (performance.now() - from < (2.6 + i * 0.4) * 1000) { put(); await frame(); }
    put(); await frame(); put();
    await snap(`${pre}${String(i).padStart(2, '0')}`);
    log.push(g.snapshot[SNAP.mode] ?? null);
  }
  g.setView('game');
  return log;
}
export function takenPlaced(): unknown { const all = placed(); return { many: all.length, still: all.some((r) => r[0] === mine[0]), now: now() }; }
/** the player put far away: what they took lies where they left it */
export async function leftPlaced(): Promise<unknown> {
  const n = now(), g = A().game;
  key('KeyW', false);
  g.pg.scene('player', { x: SHORE[0] + 260, z: -SHORE[1] - 60, heading: OUT });
  let r: number[] | undefined, sec = 0;
  for (; sec < 25 && !r; sec++) { await wait(1); r = placed().find((q) => q[0] === mine[0]); }
  const e = g.o.camera.position;
  return { many: placed().length, sec, left: n && [pad4(n.x), pad4(n.z)], lies: r && r.slice(3).map(pad4), eye: n && pad4(Math.hypot(e.x - n.x, e.z - n.z)), events: seen };
}

// ---- by ear (tools/soundcheck.mjs has the tap)
let heard: Float32Array[] = [], on = false;
export async function tap(): Promise<void> {
  const m = A().mixer, ctx: AudioContext = m.ctx;
  const src = `class Tap extends AudioWorkletProcessor { process(i) { if (i[0] && i[0][0]) this.port.postMessage(i[0][0].slice()); return true; } } registerProcessor('ride-tap', Tap);`;
  await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
  const t = new AudioWorkletNode(ctx, 'ride-tap', { numberOfOutputs: 0 });
  m.node.connect(t);
  t.port.onmessage = (e) => { if (on) heard.push(e.data); };
}
/** what is heard for `sec` s: loudness (dB), its strongest note under 400 Hz, engines and shots sounding, the hardest slap (g) */
async function listen(sec: number, name: string): Promise<{ say: unknown; pcm: Float32Array }> {
  const m = A().mixer, wr = (): number => new Int32Array(m.sab, 0, 8)[2], w0 = wr();
  heard = []; on = true;
  let slam = 0, shots = 0, slaps = 0, was = 0;
  const v = busViews(m.sab), bad: unknown[] = [], sent: unknown[] = [];
  const rings = [['game', HDR.shots, v.ring], ['street', HDR.streetShots, v.streetRing]] as const, read: number[] = rings.map(([, at]) => v.hdr[at]);
  for (const t = performance.now(); performance.now() - t < sec * 1000;) {
    await frame(); m.poll();
    // (what is sent: every shot's kind, how hard and how far; and any record with a number in it that is none)
    rings.forEach(([whose, at, ring], q) => {
      for (; read[q] < v.hdr[at]; read[q]++) {
        const r = Array.from(ring.subarray((read[q] % SHOT_RING) * SHOT_REC, ((read[q] % SHOT_RING) + 1) * SHOT_REC));
        if (sent.length < 24) sent.push([whose, r[0], pad4(r[1]), pad4(r[2])]);
        if (!r.every(Number.isFinite)) bad.push([whose, 'shot', r.map(String)]);
      }
    });
    if (bad.length < 4) for (let k = 0; k < ENG_CAP; k++) { const r = Array.from(v.eng.subarray(k * ENG_REC, (k + 1) * ENG_REC)); if (!r.every(Number.isFinite)) bad.push(['engine', k, r.map(String)]); } shots = Math.max(shots, m.shots);
    const c: Float32Array = A().game.snapshot;
    for (let i = 0; i < c[SNAP.nVeh]; i++) { const o = VEH_OFF + i * VEH_REC; if (c[o + V.flags] & 4 && c[o + V.role] === 10) { const s = c[o + BT.slam]; slam = Math.max(slam, s); if (s > 1.6 && s > was + 0.6) slaps++; was = s; } }
  }
  on = false;
  const n = heard.reduce((a, b) => a + b.length, 0), pcm = new Float32Array(n);
  let k = 0, ss = 0;
  for (const b of heard) { pcm.set(b, k); k += b.length; }
  for (const v of pcm) ss += v * v;
  // (a plain transform at every 2 Hz from 20 to 400 over a second in the middle)
  const rate = A().mixer.ctx.sampleRate, len = Math.min(rate, n), from = (n - len) >> 1;
  let top = 0, note = 0;
  for (let f = 20; f < 400; f += 2) { let re = 0, im = 0; for (let i = 0; i < len; i += 8) { const a = (6.28318530718 * f * i) / rate; re += pcm[from + i] * Math.cos(a); im += pcm[from + i] * Math.sin(a); } const p = re * re + im * im; if (p > top) { top = p; note = f; } }
  return { say: { name, bad, sent, dB: pad4(10 * Math.log10(ss / Math.max(n, 1) + 1e-12)), note, engines: m.engines, shots, written: wr() - w0, slam: pad4(slam), slaps, kmh: pad4(now()?.kmh ?? 0) }, pcm };
}
export async function ear(id: Id): Promise<{ said: unknown[]; b64: string; rate: number }> {
  const said: unknown[] = [await bring(id)], all: Float32Array[] = [];
  const take = async (sec: number, name: string): Promise<void> => { const r = await listen(sec, name); said.push(r.say); all.push(r.pcm); };
  await wait(3);
  await take(3, 'rest');
  key('KeyW', true); await take(3, 'away'); await take(6, 'full');
  key('KeyW', false); await take(4, 'let go');
  const n = all.reduce((a, b) => a + b.length, 0), pcm = new Int16Array(n);
  let k = 0;
  for (const b of all) for (const v of b) pcm[k++] = Math.max(-1, Math.min(1, v)) * 32767;
  const bytes = new Uint8Array(pcm.buffer);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { said, b64: btoa(s), rate: A().mixer.ctx.sampleRate };
}

/** a craft left alone with the player at its helm, `out` m off the beach, called there twice: ten times a second how high it lies, how upright, its bow's lift, the mode; and the open sea's waves (metres) */
export async function rest(id: Id, out: number, secs = 12, go = false): Promise<unknown[]> {
  const a = A(), log: unknown[] = [], h = new Float64Array(71);
  const sea = a.gpuSea ?? a.water?.sea ?? null;
  sea?.ocean?.tellWaves(h, 0);
  if (sea) log.push(['waves', Array.from({ length: h[0] }, (_, k) => [Math.round(1 / h[23 + k * 6 + 2]), Math.round(h[23 + k * 6 + 3] * 100) / 100])]);
  for (let n = 0; n < 2; n++) {
    const ok = await bring(id, { out }), rows: string[] = [];
    if (go) key('KeyW', true);
    const t0 = (OUT * Math.PI) / 180;
    let [lx, lz] = [SHORE[0] + Math.sin(t0) * out, -(SHORE[1] + Math.cos(t0) * out)];
    for (let t = 0; t < secs * 10; t++) {
      const c: Float32Array = a.game.snapshot;
      let row = `${c[SNAP.mode]}`;
      let best = 1e9, [mx, mz] = [lx, lz];
      for (let i = 0; i < c[SNAP.nVeh]; i++) {
        const o = VEH_OFF + i * VEH_REC, [qx, , qz, qw, qy] = [c[o + 3], 0, c[o + 5], c[o + 6], c[o + 4]];
        const x = c[o] + c[SNAP.ox], z = c[o + 2] - c[SNAP.oy], far = Math.hypot(x - lx, z - lz);
        if (far > best || far > 40) continue;
        [best, mx, mz] = [far, x, z];
        row = `${c[SNAP.mode]} y${c[o + 1].toFixed(1)} up${(1 - 2 * (qx * qx + qz * qz)).toFixed(2)} bow${(2 * (qx * qy + qw * qz)).toFixed(2)}`;
      }
      [lx, lz] = [mx, mz];
      rows.push(row);
      await wait(0.1);
    }
    key('KeyW', false);
    log.push([ok, rows.filter((_, k) => k % 2 === 0)]);
  }
  return log;
}

/** how long a craft called is not there to see, each kind for the first time (s from the call, a pose of the physics in it) */
export async function first(out = 60): Promise<unknown[]> {
  const log: unknown[] = [], t0 = (OUT * Math.PI) / 180, x = SHORE[0] + Math.sin(t0) * out, y = SHORE[1] + Math.cos(t0) * out, g = A().game;
  type Berth = { slot: number; kind: number; design: number; group: { visible: boolean } | null } | null;
  for (const [kind, design] of [[4, 0], [5, 0], [0, 0], [8, 0], [4, 0], [4, 1]] as const) {
    const t = performance.now(), drawn = (): Berth[] => (g.draw?.craft?.drawn as { berths: Berth[] } | null | undefined)?.berths ?? [];
    g.putCraft(kind, design, x, -6, -y, 1, true);
    await wait(0.05);
    while (!drawn().some((b) => b?.kind === kind && b.design === design && b.group?.visible) && performance.now() - t < 20000) await wait(0.02);
    log.push([`${kind}#${design}`, Math.round(performance.now() - t) / 1000]);
    await wait(2);
  }
  return log;
}
