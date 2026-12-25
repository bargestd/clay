// The person in the water on the shore's page (playground/shore.html; wasm/accra-phys character/swim.rs, dive.rs, edge.rs): a button puts the player
// where a thing can be tried and, where it is one press, presses it; the game's own keys take it from there. Nothing here is the game's: a plain
// block stands in for a jetty or a bridge's edge, put into the physics as its tests put a wall, and a boulder for a rock.
import * as THREE from 'three';
import { button, buttons, group, note, row, select, toggle, type Items } from '../editor/ui/panel/items';
import { S } from '../game/shared';
import { IN_WATER } from '../game/water';
import type { SPt } from '../shore/settings';
import type { ShoreLife } from './shoreLife';

export interface SwimCtx {
  scene: THREE.Scene;
  at(a: number, i: number): SPt; ground(x: number, y: number): number;
  life(): ShoreLife | null; loadLife(): Promise<void>;
  /** the game's eye, and the page's keys left to it; whether that is so; back to flying */
  seat(): void; seated(): boolean; free(): void; changed(keep?: boolean): void;
}
/** what is pressed for how long, one after the other: [the keys, s], or till the block's edge is a stride off */
type Press = readonly [readonly string[], number | 'edge'];
/** (`craft`: one of these lies there (wasm/accra-sea craft_table.rs), broadside to who swims to her, a jet ski stern to them, `off` metres ahead of them) */
interface Act { id: string; name: string; out: number; turn: number; high: number; press: readonly Press[]; keys: string; craft?: number; off?: number }
/** a thing to try: where along the beach and how far out (m), which way from seaward (degrees), how high over the water the block's top is, and what is pressed */
const ACTS = [
  { id: 'wade', name: 'Wade out', out: 1, turn: 0, high: 0, press: [[['KeyW'], 9]], keys: 'W on out: slower as it deepens; a breaker taken from behind knocks you over, faced it does not' },
  { id: 'tread', name: 'Tread water', out: 46, turn: 180, high: 0, press: [], keys: 'Let go of everything: the head stays above, over every wave' },
  { id: 'float', name: 'Float on the back', out: 46, turn: 180, high: 0, press: [], keys: 'Left alone for 14 seconds they lie back; any key turns them over again' },
  { id: 'calm', name: 'Swim calmly', out: 46, turn: 90, high: 0, press: [[['KeyW'], 3]], keys: 'W A S D; Ctrl or ⌘ slower' },
  { id: 'fast', name: 'Swim fast', out: 46, turn: 90, high: 0, press: [[['ShiftLeft', 'KeyW'], 3]], keys: 'Shift with W: the crawl, which tires' },
  { id: 'under', name: 'Go under', out: 60, turn: 90, high: 0, press: [[['KeyZ'], 1.2], [['KeyW'], 2]], keys: 'Z under; W the way you look; Space up. Out of breath you come up by yourself' },
  { id: 'stand', name: 'Stand on the bed', out: 46, turn: 180, high: 0, press: [[['KeyZ'], 5]], keys: 'Z held to the bed, then let go' },
  { id: 'dive', name: 'Dive off a jetty', out: 60, turn: 0, high: 1.2, press: [[['Space'], 0.1]], keys: 'Space at the edge: head first where it is deep enough, a jump where it is not' },
  { id: 'run', name: 'Running dive', out: 60, turn: 0, high: 1.2, press: [[['ShiftLeft', 'KeyW'], 'edge'], [['ShiftLeft', 'KeyW', 'Space'], 0.1]], keys: 'Shift and W, then Space before the edge' },
  { id: 'high', name: 'Dive from 6 m', out: 90, turn: 0, high: 6, press: [[['Space'], 0.1]], keys: 'As from a bridge; over 13 m it is feet first' },
  { id: 'fall', name: 'Fall in', out: 60, turn: 0, high: 2.2, press: [[['KeyW'], 1.1]], keys: 'Over the edge without a jump: feet first, under, and up again' },
  { id: 'limp', name: 'Someone knocked in', out: 46, turn: 90, high: 0, press: [], keys: 'They float, face up, and swim when they come round; nobody walks on the bed' },
  { id: 'canoe', name: 'Into a canoe', out: 60, turn: 180, high: 0, press: [[['KeyF'], 0.1]], keys: 'F: they swim to her side, hands on the rail as it rises and falls, over it, and in (or W at her side, and Space)', craft: 5, off: 2.4 },
  { id: 'boat', name: 'Into the fishing boat', out: 80, turn: 180, high: 0, press: [[['KeyF'], 0.1]], keys: 'F, or Space at her side', craft: 8, off: 4.2 },
  { id: 'ski', name: 'Onto a jet ski', out: 60, turn: 180, high: 0, press: [[['KeyF'], 0.1]], keys: 'F, or Space beside her: round to her stern first', craft: 4, off: 3.4 },
  { id: 'car', name: 'Drive into the sea', out: -16, turn: 0, high: 0, press: [[['KeyW'], 7]], keys: 'She floats a while, fills, and goes down by the nose; F gets you out of her, and you swim' },
  { id: 'climb', name: 'Climb out', out: 60, turn: 0, high: 0.6, press: [[['KeyW'], 'edge'], [['KeyW'], 0.6], [['KeyW', 'Space'], 0.1]], keys: 'Swim to an edge and press Space: hands on it, over it' },
  { id: 'rock', name: 'Climb onto a rock', out: 60, turn: 180, high: 0, press: [[['KeyW'], 3.4], [['KeyW', 'Space'], 0.1]], keys: 'Swim at it: hands and feet find its slope, and they stand where it is flat enough' },
] as const satisfies readonly Act[];
export type SwimAct = (typeof ACTS)[number]['id'];
/** the lagoon behind the beach: its deepest place (2.9 m), and how high it stands (m; public/data/v1/water.json, 0.3 m under its shore's level as all the
 *  city's waters are drawn) */
const LAGOON = [9030, -5173, 3.96] as const;
/** the boulder: half as wide, how high over the water, how uneven (m) */
const ROCK = { half: 1.7, high: 0.65, lump: 0.1 };
/** half the block's size across, and along (m); how thick it is */
const ACROSS = 1.6, ALONG = 5, THICK = 0.5;

export function shoreSwim(c: SwimCtx) {
  let coming: SwimAct | null = null, on: SwimAct | null = null, by = true, lost = false, turn = 0, told = '', lagoon = false, edge: SPt = [0, 0];
  const seaward = (): number => { const a = c.at(0, 0), b = c.at(0, -10); return (Math.atan2(b[0] - a[0], b[1] - a[1]) * 180) / Math.PI; };
  const wait = (s: number): Promise<void> => new Promise((r) => setTimeout(r, s * 1000));
  const near = async (l: ShoreLife, p: SPt): Promise<boolean> => { for (let k = 0; k < 100; k++) { const h = l.player(); if (h && Math.hypot(h[0] - p[0], h[1] - p[1]) < 6) return true; await wait(0.05); } return false; };
  const key = (code: string, down: boolean): void => { dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, bubbles: true })); };
  /** the keys as a hand would press them; a press asked for since ends the one before */
  const press = async (l: readonly Press[]): Promise<void> => {
    const mine = ++turn, held = new Set<string>();
    for (const [codes, s] of l) {
      for (const k of held) if (!codes.includes(k)) { key(k, false); held.delete(k); }
      for (const k of codes) if (!held.has(k)) { key(k, true); held.add(k); }
      if (s === 'edge') {
        const way = (seaward() * Math.PI) / 180, off = (): number => { const h = c.life()?.player(); return h ? (edge[0] - h[0]) * Math.sin(way) + (edge[1] - h[1]) * Math.cos(way) : 0; };
        for (let n = 0; n < 500 && Math.abs(off()) > 1.5 && mine === turn; n++) await wait(0.01);
      } else await wait(s);
      if (mine !== turn) break;
    }
    for (const k of held) key(k, false);
  };
  /** a boulder there, solid and drawn (wasm/accra-phys water/boulder.rs), in place of the last */
  let stone: THREE.Mesh | null = null;
  const boulder = async (l: ShoreLife, p: SPt, level: number): Promise<void> => {
    const pg = l.game.pg, was = pg.last;
    pg.scene('boulder', { x: p[0], y: level, z: -p[1], ...ROCK });
    for (let n = 0; n < 100 && (pg.last === was || !pg.last?.mesh); n++) await wait(0.02);
    const v = pg.last?.mesh;
    if (!v) return;
    stone ??= new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: 0x6f665b, roughness: 0.95 }));
    stone.geometry.dispose();
    const six = new THREE.InterleavedBuffer(v, 6);
    stone.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.InterleavedBufferAttribute(six, 3, 0)).setAttribute('normal', new THREE.InterleavedBufferAttribute(six, 3, 3));
    stone.position.set(p[0], level - 1, -p[1]);
    c.scene.add(stone);
  };
  /** the block as plain concrete: the game draws its tests' boxes in the colours of their sides (src/game/game.ts drawBoxes) */
  const concrete = new THREE.MeshStandardMaterial({ color: 0x9c978c, roughness: 0.92 });
  const dress = (): void => { for (const o of c.scene.children) if (o.name === 'game-debug' && o instanceof THREE.InstancedMesh) o.material = concrete; };
  /** `a` metres along the beach, so two of them do not stand in each other */
  const put = (l: ShoreLife, x: Act, a: number): SPt => {
    // (in the lagoon: the same, about its own middle, its top over the lagoon's own level)
    const zero = c.at(a, -x.out), at = (u: number, v: number): SPt => { const p = c.at(u, v); return lagoon ? [LAGOON[0] + p[0] - zero[0], LAGOON[1] + p[1] - zero[1]] : p; }, level = lagoon ? LAGOON[2] : 0;
    const head = seaward() + x.turn, p = at(a, -x.out);
    if (x.id === 'car') { l.game.pg.scene('drive', { x: p[0], z: -p[1], heading: head, model: 'sedan', kmh: 30 }); return p; }
    if (x.id === 'limp') { const q = at(a + 2.6, -x.out); l.game.pg.scene('someone', { x: q[0], z: -q[1], y: level + 0.4, heading: head, out: true }); }
    if (!x.high) { l.put('player', p[0], p[1], head); return p; }
    // (the block runs back to the beach from its edge; its top `high` over the sea's mean level)
    const mid = at(a, -x.out + ALONG);
    l.game.pg.scene('block', { x: mid[0], y: level + x.high - THICK / 2, z: -mid[1], hx: ALONG, hy: THICK / 2, hz: ACROSS, heading: seaward() });
    const from = x.id === 'climb' ? at(a, -x.out - 4.5) : at(a, -x.out + (x.id === 'run' ? 8.5 : 0.75));
    edge = at(a, -x.out);
    if (x.id === 'climb') l.put('player', from[0], from[1], head + 180);
    else l.game.pg.scene('player', { x: from[0], z: -from[1], y: level + x.high + 0.02, heading: head });
    return from;
  };
  const go = async (id: SwimAct, o: { a?: number; out?: number; seat?: boolean; press?: boolean } = {}): Promise<boolean> => {
    if (coming) return false;
    coming = id; lost = false; turn++;
    c.changed(false);
    try {
      if (!c.life()) await c.loadLife();
      const l = c.life();
      await l?.ready;
      if (!l) return false;
      // (what the act before left lying there, away: a block, a craft, a person)
      l.game.pg.scene('clear'); stone?.removeFromParent();
      const x = ACTS.find((k) => k.id === id)! as Act, k = ACTS.findIndex((q) => q.id === id);
      if (!(await near(l, put(l, o.out === undefined ? x : { ...x, out: o.out }, o.a ?? -30 - k * 6)))) return false;
      // (put on the bed where it is deep: up to the surface first)
      for (let n = 0; n < 60 && !x.high; n++) { const h = l.player(); if (!h || (n > 10 && !how().wet) || (n > 10 && how().wet && how().breath > 0.998)) break; await wait(0.05); }
      // (a craft drifts from the first: laid ahead of them only when they are up)
      const h = l.player();
      if (x.craft !== undefined && h) {
        const way = ((seaward() + x.turn) * Math.PI) / 180, off = x.off ?? 3;
        l.game.putCraft(x.craft, 0, h[0] + Math.sin(way) * off, (lagoon ? LAGOON[2] : 0) - 6, -(h[1] + Math.cos(way) * off), way + (x.id === 'ski' ? 0 : Math.PI / 2), false);
      }
      if (x.id === 'rock' && h) { const way = ((seaward() + x.turn) * Math.PI) / 180; await boulder(l, [h[0] + Math.sin(way) * 4.6, h[1] + Math.cos(way) * 4.6], lagoon ? LAGOON[2] : 0); }
      on = id;
      dress();
      if (o.seat !== false) c.seat();
      if (o.press !== false && by && x.press.length) { await wait(0.9); void press(x.press); }
      return true;
    } catch (e) { lost = true; throw e; } finally { coming = null; c.changed(false); }
  };
  /** (a check) balls round you at the level the physics has: where the two waters agree, the drawn one cuts each in half */
  const ROUND = Array.from({ length: 36 }, (_, i): SPt => { const d = 0.8 + 0.9 * Math.floor(i / 9), t = (i / 9 + Math.floor(i / 9) * 0.06) * Math.PI * 2; return [Math.sin(t) * d, Math.cos(t) * d]; });
  const BALL = 0.08;
  let balls: THREE.InstancedMesh | null = null, level = false, placed: (() => void) | null = null;
  const lay = async (): Promise<void> => {
    balls ??= new THREE.InstancedMesh(new THREE.SphereGeometry(BALL, 16, 12), new THREE.MeshStandardMaterial({ color: 0xffd400, emissive: 0x554400, roughness: 0.6 }), ROUND.length);
    balls.frustumCulled = false;
    balls.updateMatrixWorld = function (this: THREE.InstancedMesh, force?: boolean) { placed?.(); THREE.InstancedMesh.prototype.updateMatrixWorld.call(this, force); };
    c.scene.add(balls);
    const m = new THREE.Matrix4(), at = new Array<number>(ROUND.length * 2), said: { at: Float64Array; v: Float32Array }[] = [];
    // (the physics is ahead of what is drawn by some hundredths of a second, some centimetres of a wave: each is laid as it was at the moment drawn)
    placed = (): void => {
      const t = c.life()?.game.drawnAt ?? 0, k = said.findIndex((s) => s.v[0] >= t);
      if (k < 1 || !balls) return;
      const [a, b] = [said[k - 1], said[k]], f = (t - a.v[0]) / Math.max(1e-6, b.v[0] - a.v[0]), mix = (x: number, y: number): number => x + (y - x) * f;
      for (let i = 0; i < ROUND.length; i++) { const y = mix(a.v[1 + i * 8], b.v[1 + i * 8]); balls.setMatrixAt(i, m.makeTranslation(mix(a.at[i * 2], b.at[i * 2]), y === y ? y : -1000, mix(a.at[i * 2 + 1], b.at[i * 2 + 1]))); }
      balls.instanceMatrix.needsUpdate = true;
    };
    while (level) {
      const l = c.life(), h = l?.player();
      if (l && h) {
        ROUND.forEach((p, i) => { at[i * 2] = h[0] + p[0]; at[i * 2 + 1] = -(h[1] + p[1]); });
        said.push({ at: Float64Array.from(at), v: await l.game.waterAt(at) });
        if (said.length > 40) said.shift();
      }
      await wait(0.008);
    }
    balls.removeFromParent(); placed = null;
  };
  const showLevel = (v: boolean): void => { const was = level; level = v; if (v && !was) void lay(); c.changed(false); };
  /** in the water or not, and the breath left, from the newest snapshot */
  function how(): { wet: boolean; breath: number } { const s = c.life()?.game.snapshot; return { wet: !!s && s[S.mode] === IN_WATER, breath: s ? s[S.breath] : 1 }; }
  // (the read-out, twice a second while he is in it)
  setInterval(() => { if (!on || document.hidden || !c.seated()) return; const h = how(), t = `${h.wet} ${h.breath.toFixed(1)}`; if (t !== told) { told = t; c.changed(false); } }, 500);
  return {
    all: ACTS, go, showLevel, get lagoon() { return lagoon; }, set lagoon(v: boolean) { lagoon = v; }, press, how, seaward,
    items: (): Items => {
      const x = ACTS.find((k) => k.id === on), h = how();
      return [group('Swim', [
        row('You', coming ? 'You are coming: about ten seconds the first time' : lost ? 'You could not be brought in: load the page again' : c.seated() && x ? x.keys : 'Flying'),
        c.seated() && on !== null && row('Breath', h.wet ? `${Math.round(h.breath * 100)}%` : 'Out of the water'),
        buttons(...ACTS.map((k) => button(k.name, () => { void go(k.id); }, { active: on === k.id && c.seated(), title: k.keys })), c.seated() && button('Back to flying', () => c.free())),
        select('Where', lagoon ? 'lagoon' : 'sea', [{ value: 'sea', label: 'The sea' }, { value: 'lagoon', label: 'The lagoon behind the beach' }], (v) => { lagoon = v === 'lagoon'; c.changed(false); }),
        toggle('Do it for me', by, (v) => { by = v; c.changed(false); }, { hint: 'The keys pressed once for each, so it is seen without knowing them' }),
        toggle('Balls at the physics\' water', level, showLevel, { hint: 'A check: the drawn surface should cut each ball in half' }),
        note('W A S D to swim the way you look, Shift the crawl, Ctrl or ⌘ slowly, Z under, Space up, or out onto an edge in front of you.', { inline: true }),
      ], { key: 'shore-swim' })];
    },
  };
}
export type ShoreSwim = ReturnType<typeof shoreSwim>;
