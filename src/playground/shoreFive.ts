// The five things to try on the shore's page (playground/shore.html, dev only; Kobina, 24 Dec 2026: "things in our plan I'm yet to see
// or experience fully ... for some of them there's not tool in the play ground to test them"): the rain and what it lands on, things
// dropped into the sea and lifted out, boats under way, sand and water together (the canoe's own group is shore.tsx's), and the
// page's time, which can be slowed and held. Each group has its buttons, its sliders and the places it shows best from; what a group
// needs is made the first time it is used. Nothing here is the game's: it only asks the systems the game has.
import * as THREE from 'three';
import type { Quality } from '../core/quality';
import type { AssetPlace } from '../data/worldEdits';
import { PORT } from '../render/gpuocean/port';
import { button, buttons, group, note, row, select, slider, toggle, type Items } from '../editor/ui/panel/items';
import type { TerrainSampler } from '../gen/terrainSampler';
import type { SharedUniforms } from '../render/materials';
import { placementMatrix } from '../render/assetGeo';
import { DRAWN_UP } from '../render/craft';
import { rainFrame, rainStage } from '../render/rainWet';
import type { Beach } from '../render/shore/beach';
import { HELD, LIFTS, type Plunged } from '../render/shore/plunge';
import type { RainOn } from '../render/shore/rainOn';
import { shoreNow } from '../shore/clock';
import type { BoatRuns } from '../render/water/boatRuns';
import type { Weather } from '../render/weather';
import { clockAt } from '../shore/client';
import type { SPt } from '../shore/settings';
import type { ShoreLife } from './shoreLife';
import type { RealSea } from './shoreSea';
import { SLAB, slabs, THINGS, Things, type Thing, type ThingId } from './shoreThings';

export interface FiveCtx {
  q: Quality; scene: THREE.Scene; renderer: THREE.WebGLRenderer; camera: THREE.PerspectiveCamera; canvas: HTMLCanvasElement; shared: SharedUniforms; ground: TerrainSampler; weather: Weather;
  /** the ground's own pictures, for the stone */
  rock: { albedo: THREE.Texture; normal: THREE.Texture };
  beach(): Beach | null; real: RealSea | null; life(): ShoreLife | null; loadLife(): Promise<void>;
  /** metres along the shore and inland of the water's edge, as x and y; and back */
  at(a: number, i: number): SPt; back(x: number, y: number): SPt;
  /** the eye put somewhere: x, y (north), over the ground, heading, pitch; or at a height over the sea */
  look(x: number, y: number, agl: number, heading: number, pitch: number): void; eye(x: number, y: number, z: number, heading: number, pitch: number): void; heading(): number;
  changed(keep?: boolean): void; under(e: MouseEvent, sea: boolean): SPt | null;
  /** boats and other models put on the beach beside the canoe */
  stand(l: AssetPlace[]): void;
  /** the canoe on the water, if she is there: her model and where she is drawn */
  her(): { asset: string; m: THREE.Matrix4 } | null;
}
type Follow = 'behind' | 'above' | 'side' | 'beach' | null;
/** the waves for looking close by, m */
const CALM = 0.1;
const stamp = (s: number) => (s < 90 ? `${Math.round(s)} s` : `${Math.floor(s / 60)} min${s % 60 >= 1 ? ` ${Math.round(s % 60)} s` : ''}`);

export function shoreFive(c: FiveCtx) {
  const { q, weather, camera, scene } = c, things = new Things(c.renderer, c.shared, c.rock);
  // ---- time, and how high the waves stand
  let rate = 1, held = false, waves = c.real?.waves() ?? 0;
  const seaTo = (m: number): void => { waves = m; c.real?.waves(m); c.changed(false); };
  /** the waves he had before the water was let lie down to look close at it: they come back when the eye leaves, unless he has set them himself */
  let had = NaN;
  const back = (): void => { if (Number.isNaN(had)) return; const h = had; had = NaN; seaTo(h); };
  const tick = (): void => { clockAt(held ? 0 : rate); c.changed(false); };
  const time = (): Items => [group('Time', [
    row('Now', held ? 'Held still' : rate === 1 ? 'As fast as it is' : `${rate === 0.5 ? 'Half' : rate === 0.25 ? 'A quarter' : 'A tenth'} as fast`),
    buttons(button(held ? 'Go on' : 'Pause', () => { held = !held; tick(); }, { title: 'The sea, the drops, the boats and the rain, held as they are; the eye still moves' }),
      ...([[1, 'Normal'], [0.5, 'Half'], [0.25, 'Quarter'], [0.1, 'A tenth']] as const).map(([k, l]) => button(l, () => { rate = k; held = false; tick(); }, { active: rate === k && !held }))),
    !!c.real && slider('Waves', waves, [0.05, 1.5, 0.05], (v) => { had = NaN; seaTo(v); }, { suffix: ' m', hint: 'How high they stand where they break. Low for looking close at a drop or a canoe; 0.8 m is an ordinary day here' }),
    !Number.isNaN(had) && note(`Let lie down while you look close at the water. They stand ${had.toFixed(2)} m again when you leave.`, { inline: true }),
  ], { key: 'five-time' })];

  // ---- 1. the rain
  let hard = 0.6, pace = 1, catching = false, catchers: THREE.Object3D[] = [], patchesOf: Promise<THREE.Mesh[]> | null = null;
  /** what the rain strikes and runs off near by: where it stands, what is under it, how wet it came out of the sea */
  const struck: { on: RainOn; m: () => THREE.Matrix4 | null; floor: () => number; soak: { value: THREE.Vector2 }; of: string }[] = [];
  const strike = async (of: string, pos: Float32Array, idx: Uint32Array, m: () => THREE.Matrix4 | null, floor: () => number, soak = { value: new THREE.Vector2() }): Promise<void> => {
    const P = c.beach()?.drops;
    if (!P || q.rainWet < 2) return;
    struck.push({ on: await P.rainOn(pos, idx), m, floor, soak, of });
  };
  const unstrike = (of: string): void => { for (let i = struck.length; i--;) if (struck[i].of === of) { c.beach()?.drops?.rainOff(struck[i].on); struck.splice(i, 1); } };
  /** one of the library's models as the rain meets it: all its parts in one */
  const whole = async (asset: string): Promise<{ pos: Float32Array; idx: Uint32Array; box: number[]; fit: number } | null> => {
    const t = await c.real?.assets?.template(asset);
    if (!t) return null;
    const p: number[] = [], x: number[] = [];
    for (const { geometry: g } of t.parts) { const a = g.getAttribute('position'), o = p.length / 3; for (let i = 0; i < a.count; i++) p.push(a.getX(i), a.getY(i), a.getZ(i)); if (g.index) for (const i of g.index.array) x.push(o + i); else for (let i = 0; i < a.count; i++) x.push(o + i); }
    return { pos: new Float32Array(p), idx: new Uint32Array(x), box: t.boxA, fit: t.fit };
  };
  const pour = (k: number): void => { weather.set({ rain: k, cover: k > 0 ? 0.75 + 0.25 * k : 0 }); if (k > 0) hard = k; c.changed(false); };
  /** things for it to land on, on the sand above the wash: a canoe and a jet ski pulled up, jerrycans, a car */
  const CATCH = { a: 16, i: 27 };
  const catchIt = async (on: boolean): Promise<void> => {
    catching = on;
    for (const o of catchers) o.removeFromParent();
    unstrike('catch');
    catchers = [];
    const put = (id: string, asset: string, a: number, i: number, turn: number): AssetPlace => { const p = c.at(CATCH.a + a, CATCH.i + i); return { id, asset, x: p[0], y: p[1], dz: 0, turn, scale: [1, 1, 1], buoyant: false }; };
    const beached = [put('catch-canoe', 'accra/canoe#19', 6, 2, 0.45), put('catch-ski', 'accra/jetski#1', -1.6, -0.5, 1.9)];
    c.stand(on ? beached : []);
    c.changed(false);
    if (!on) return;
    const [can, car, squares] = await Promise.all([things.get('jerrycan'), things.get('car'), (patchesOf ??= slabs(c.renderer, c.shared, c.rock))]);
    if (!catching) return;
    // (square metres of earth, concrete and road side by side, a hand proud of the sand and level)
    { const mid = c.at(CATCH.a - 1, CATCH.i + 9), d = c.at(CATCH.a, CATCH.i + 9), yaw = Math.atan2(d[1] - mid[1], d[0] - mid[0]); let top = -Infinity;
      for (let k = -4; k <= 4; k++) for (const i of [-1.4, 0, 1.4]) { const p = c.at(CATCH.a + k * 1.2, CATCH.i + 9 + i); top = Math.max(top, c.ground.heightAt(p[0], p[1])); }
      squares.forEach((o, k) => { const p = c.at(CATCH.a + (k - 1) * (SLAB + 0.15), CATCH.i + 9); o.position.set(p[0], top + 0.05, -p[1]); o.rotation.y = yaw; o.scale.y = 3; scene.add(o); o.updateMatrixWorld(); catchers.push(o); }); }
    for (const p of beached) {
      const t = await whole(p.asset.includes('canoe') ? `${p.asset}${DRAWN_UP}` : p.asset);
      if (t && catching) { const m = placementMatrix(p, t.box, t.fit, c.ground, new THREE.Matrix4()), g = c.ground.heightAt(p.x, p.y); void strike('catch', t.pos, t.idx, () => m, () => g); }
    }
    const lay = (t: Thing, a: number, i: number, yaw: number, tall: number, roll = 0) => { const p = c.at(CATCH.a + a, CATCH.i + i), soak = { value: new THREE.Vector2() }, o = t.make(soak), g = c.ground.heightAt(p[0], p[1]); o.position.set(p[0], g + tall, -p[1]); o.rotation.set(0, yaw, roll, 'YXZ'); scene.add(o); o.updateMatrixWorld(); catchers.push(o); void strike('catch', t.pos, t.idx, () => o.matrixWorld, () => g, soak); };
    lay(can, -0.2, -1.5, 0.4, 0.2); lay(can, 0.15, -1.75, 1.3, 0.2); lay(can, 0.55, -1.35, 2.2, 0.1, Math.PI / 2);
    lay(car, -6.5, 1.5, 0.35, THINGS.car.kind.tall - 0.02);
    c.changed(false);
  };
  const toward = (a: number, i: number, back: number, left: number, up: number, pitch: number) => {
    // (from the sea side of it, looking inland and along)
    const g = c.at(CATCH.a + a, CATCH.i + i), e = c.at(CATCH.a + a - left, CATCH.i + i - back);
    c.look(e[0], e[1], up, (Math.atan2(g[0] - e[0], g[1] - e[1]) * 180) / Math.PI, pitch);
  };
  const rain = (): Items => {
    const on = weather.state.rain > 0, w = weather.rained;
    return [group('1. Rain', [
      row('Now', on ? `Raining, for ${stamp(w)}` : w > 1 ? `Stopped; ${stamp(w)} of it still to dry` : 'Dry'), w > 1 && row('The ground', rainStage()),
      buttons(!on ? button('Start the rain', () => pour(hard)) : button('Stop it', () => pour(0)),
        button('Wet it in a minute', () => { pace = 15; pour(Math.max(hard, 0.6)); }, { title: 'Rain, with a quarter of an hour of it gone in a minute' }),
        w > 1 && button('Let it dry, fast', () => { pace = 60; pour(0); }, { title: 'The rain stopped, and an hour of drying gone in a minute' }),
        w > 1 && button('Dry at once', () => { weather.rained = 0; c.shared.uWet.value = 0; c.changed(false); })),
      slider('How hard', Math.round(hard * 100), [5, 100, 5], (v) => { hard = v / 100; if (weather.state.rain > 0) pour(hard); else c.changed(false); }, { suffix: '%', hint: '10% a drizzle, 50% rain, 100% a downpour of the rainy season' }),
      slider('How long it has rained', Math.round(w / 6) / 10, [0, 30, 0.5], (v) => { weather.rained = v * 60; c.changed(false); }, { suffix: ' min' }),
      select('Wetting and drying go', String(pace), [1, 5, 15, 60].map((v) => ({ value: String(v), label: v === 1 ? 'As fast as they do' : `${v} times as fast` })), (v) => { pace = Number(v); c.changed(false); }),
      toggle('Things for it to land on', catching, (v) => { void catchIt(v); }, { hint: 'A canoe, a jet ski, jerrycans and a car on the sand above the wash, and squares of earth, concrete and road' }),
      buttons(button('The sand', () => c.look(...c.at(4, 26), 1.5, 60, -38)), button('Close to the sand', () => c.look(...c.at(4, 26), 0.45, 60, -42)), button('The sea', () => { const p = c.at(0, 1); c.eye(p[0], p[1], 0.75, 175, -20); }),
        ...(catching ? [button('The canoe', () => toward(4.6, 1.2, 1.2, 0.4, 0.95, -12)), button('All of her', () => toward(6, 2, 3.4, 1.6, 1.5, -18)), button('The jet ski', () => toward(-1.6, -0.5, 1.7, 0.7, 1.35, -26)), button('The jerrycans', () => toward(0.15, -1.5, 1.05, 0.3, 0.75, -28)), button('The car', () => toward(-6.5, 1.5, 3.6, 1.4, 1.5, -14)), button('Earth, concrete, road', () => toward(0, 9, 3.7, 0.2, 1.7, -27))] : [])),
    ], { key: 'five-rain' })];
  };

  // ---- 2. things dropped in and lifted out
  const drop = { what: 'coconut' as ThingId, high: THINGS.coconut.high, click: true };
  const inSea: { id: number; what: ThingId; o: THREE.Object3D; soak: { value: THREE.Vector2 } }[] = [];
  let ids = 1;
  const drops = () => c.beach()?.drops ?? null;
  const sea = (x: number, y: number) => c.real?.level(x, -y) ?? 0;
  const letGo = async (x: number, y: number): Promise<void> => {
    const P = drops(), t = await things.get(drop.what);
    if (!P) return;
    await P.ready;
    const k = THINGS[t.id].kind, id = ids++, soak = { value: new THREE.Vector2() }, o = t.make(soak), yaw = (id * 2.399) % 6.283;
    // (a car nose down a little, a stone or a coconut any way)
    P.letGo(id, x, Math.max(sea(x, y), c.ground.heightAt(x, y)) + drop.high + k.tall, -y, yaw, 0, k);
    P.tips(id, t.tips);
    o.visible = false; scene.add(o);
    inSea.push({ id, what: t.id, o, soak });
    void strike(`sea${id}`, t.pos, t.idx, () => (o.visible ? o.matrixWorld : null), () => sea(o.position.x, -o.position.z), soak);
    if (inSea.length > 12) gone(inSea[0].id);
    c.changed(false);
  };
  const gone = (id: number): void => { const i = inSea.findIndex((t) => t.id === id); if (i < 0) return; drops()?.take(id); unstrike(`sea${id}`); inSea[i].o.removeFromParent(); inSea.splice(i, 1); };
  const turn = (id: number): void => { drops()?.turn(id); c.changed(false); };
  /** where the eye looks at the sea, 2 to 5 m off */
  const ahead = (d: number): SPt => { const a = (c.heading() * Math.PI) / 180; return [camera.position.x + Math.sin(a) * d, -camera.position.z + Math.cos(a) * d]; };
  /** by the water, `off` m from a place `out` metres off the beach where it is over a metre deep */
  /** where the eye was put by the water, and what it looks at there: a thing dropped falls there until the eye is moved */
  const over = { x: NaN, y: 0, z: 0, up: 0, at: [0, 0] as SPt };
  /** how far down the eye may look `up` m over the water: the sea is not drawn nearer than PORT (gpuocean's glass), and the picture's lower edge would show the bed bare */
  const lowest = (up: number): number => { const half = camera.fov / 2, s = (up * 0.9 * Math.cos((half * Math.PI) / 180)) / (PORT + 0.03); return s >= 1 ? -90 : half - (Math.asin(s) * 180) / Math.PI; };
  const by = (off: number, up: number, side = 0, pitch?: number): void => {
    // (looked at close by, the water is let lie down: a wave of an ordinary day goes over the eye)
    if (waves > CALM) { if (Number.isNaN(had)) had = waves; seaTo(CALM); }
    const k = drop.what === 'car' ? 5 : drop.what === 'sack' ? 2 : 1, out = drop.what === 'car' ? 34 : 20, p = c.at(0, -out), a = c.at(-off * k * Math.cos(side), -out + off * k * Math.sin(side));
    c.eye(a[0], a[1], sea(a[0], a[1]) + up * k, (Math.atan2(p[0] - a[0], p[1] - a[1]) * 180) / Math.PI, Math.max(lowest(up * k), pitch ?? (-Math.atan2(up * k, off * k) * 180) / Math.PI));
    over.up = up * k;
    over.x = camera.position.x; over.y = camera.position.y; over.z = camera.position.z; over.at = p;
  };
  const put = () => over.x === camera.position.x && over.z === camera.position.z;
  const last = () => inSea.at(-1);
  const dropping = (): Items => {
    const t = last(), P = drops(), s = t && P ? P.state(t.id) : -1;
    return [group('2. Drop and lift', [
      q.shoreDrops === 0 && note('Drops are off here.', { inline: true }),
      select('What', drop.what, (Object.keys(THINGS) as ThingId[]).map((value) => ({ value, label: THINGS[value].name })), (v) => { drop.what = v as ThingId; drop.high = THINGS[drop.what].high; void things.get(drop.what); c.changed(false); }),
      slider('From how high', drop.high, [0.2, 8, 0.1], (v) => { drop.high = v; c.changed(false); }, { suffix: ' m' }),
      buttons(button('Drop it', () => {
        // (where there is no water in front of you the eye goes to the water: facing inland it fell on the sand behind the picture, 24 Dec 2026)
        let p = put() ? over.at : camera.position.y > 40 ? null : ahead(Math.min(9, 1.5 + 6 * THINGS[drop.what].kind.r + camera.position.y));
        if (!p || sea(p[0], p[1]) - c.ground.heightAt(p[0], p[1]) < Math.max(0.3, 2.2 * THINGS[drop.what].kind.tall)) { by(4.5, 1.65); p = over.at; }
        void letGo(p[0], p[1]);
      }, { title: 'In front of you; with no water there, the eye goes to the water first' }),
        !!t && s >= 1 && button(s === HELD || s === LIFTS ? 'Let it go' : 'Lift it out', () => turn(t.id)), !!inSea.length && button('Take them away', () => { while (inSea.length) gone(inSea[0].id); P?.clear(); c.changed(false); })),
      toggle('A click on the water drops it', drop.click, (v) => { drop.click = v; c.changed(false); }, { hint: 'A click on something already in the water lifts it out; another lets it go' }),
      buttons(button('Close to the water', () => by(1.15, 0.5)), button('At the water', () => by(1.3, 0.16)), button('Against the light', () => by(1.3, 0.42, 1.9)), button('From above', () => by(0.4, 2.1)), button('A few steps off', () => by(4.5, 1.65))),
    ], { key: 'five-drop' })];
  };
  const ray = new THREE.Raycaster(), v3 = new THREE.Vector3();
  let step = 0;
  const each = (b: Plunged): void => {
    const t = inSea.find((x) => x.id === b.id);
    if (!t) return;
    t.o.visible = true; t.o.position.set(b.x, b.y, b.z); t.o.rotation.set(b.pitch, b.yaw, b.roll, 'YXZ'); t.o.updateMatrixWorld();
    // (how wet it is out of the sea: soaked where the water had it, dry again in a minute and a half)
    const s = t.soak.value;
    if (b.wet > 0.05 && b.state !== HELD) s.set(1, 0); else if (s.x > 0) { s.y += step; s.x = Math.max(0, 1 - s.y / 90); }
  };

  // ---- 4. boats under way
  const ship = { craft: 1 as 0 | 1, speed: 11, out: 45, follow: null as Follow, sent: false, fleet: false, d: 1 };
  let runs: BoatRuns | null = null, smooth = NaN;
  /** how often the eye has been sent somewhere: what had to wait for a boat or a canoe to come moves it only if nothing else was asked for since */
  let sends = 0;
  /** the eye is being carried along with the boat now: that is not a sending of it elsewhere */
  let riding = false;
  const along = async (k: Follow): Promise<boolean> => {
    const n = ++sends;
    if (!ship.sent) await send(ship.craft);
    if (n !== sends) return false;
    ship.follow = k; smooth = NaN;
    return true;
  };
  const send = async (craft: 0 | 1): Promise<void> => {
    if (!c.real) return;
    ship.craft = craft; ship.speed = craft ? 11 : 6;
    await past();
  };
  const past = async (): Promise<void> => {
    runs = (await c.real!.runs()) ?? null;
    if (!runs) return;
    const a0 = c.back(camera.position.x, -camera.position.z)[0], half = 130, s = ship.speed;
    await runs.pass(ship.craft, c.at(a0 - half, -ship.out), c.at(a0 + half, -ship.out), s, Math.max(2, (half - 34) / s));
    ship.sent = true; smooth = NaN;
    c.changed(false);
  };
  const boats = (): Items => [group('4. Boats under way', [
    q.wakes === 0 && note('Wakes are off here.', { inline: true }), !c.real && note('Only on the real sea.', { inline: true }),
    buttons(button('Send a jet ski past', () => { void send(1); }), button('Send a canoe past', () => { void send(0); }), ship.sent && button('Send it away', () => { ship.sent = false; ship.follow = null; void runs?.passed(); c.changed(false); })),
    slider('Speed', Math.round(ship.speed * 3.6), [6, 58, 1], (v) => { ship.speed = v / 3.6; if (ship.sent) void past(); else c.changed(false); }, { suffix: ' km/h' }),
    slider('How far out', ship.out, [14, 160, 2], (v) => { ship.out = v; if (ship.sent) void past(); else c.changed(false); }, { suffix: ' m', hint: 'From the water\'s edge; the waves break within some 40 m' }),
    toggle('The boats that go to and fro here', ship.fleet, (v) => { ship.fleet = v; void c.real?.fleet(v); c.changed(false); }, { hint: 'Two canoes and two jet skis along their own lines' }),
    ship.sent && row('The eye', ship.follow === 'beach' ? 'Goes along the beach behind it: drag or move to stay as you are' : ship.follow ? `Follows it from ${ship.follow === 'side' ? 'the side' : ship.follow}: drag or move to stay where you are` : 'Yours'),
    buttons(...([['behind', 'From behind'], ['above', 'From above'], ['side', 'From the side']] as const).map(([k, l]) => button(l, () => { void along(k).then((on) => { if (on) c.changed(false); }); })),
      button('From the beach', () => { void along('beach').then((on) => { if (on) c.changed(false); }); })),
  ], { key: 'five-boats' })];
  const ride = (dt: number): void => {
    if (!ship.follow || !ship.sent) return;
    const f = runs?.sentAt();
    if (!f?.length) return;
    // (the way she goes, by the run itself: her model's own axis is not the same for every painting)
    const x = f[0], z = f[1], to = Math.atan2(f[2], -f[3]);
    if (ship.follow === 'beach') {
      // (from high over the water's edge, well behind her, going along the beach as she goes: beside her both arms of what she leaves lie on one line)
      const b = c.back(x - f[2] * 62, -(z - f[3] * 62)), [bx, by] = c.at(b[0], -6), dx = x - f[2] * 30 - bx, dy = -(z - f[3] * 30) - by;
      c.eye(bx, by, 25, (Math.atan2(dx, dy) * 180) / Math.PI, (-Math.atan2(25, Math.hypot(dx, dy)) * 180) / Math.PI + 3);
      return;
    }
    if (Number.isNaN(smooth)) smooth = to;
    smooth += Math.atan2(Math.sin(to - smooth), Math.cos(to - smooth)) * Math.min(1, dt * 2.5);
    const s = Math.sin(smooth), n = Math.cos(smooth), k = ship.craft ? 1 : 1.9, deg = (smooth * 180) / Math.PI;
    if (ship.follow === 'behind') c.eye(x - s * 9 * k, -z - n * 9 * k, 3.1 * k, deg, -15);
    else if (ship.follow === 'above') c.eye(x - s * 9 * k, -z - n * 9 * k, 30 * k, deg, -84);
    else c.eye(x - n * 11 * k - s * 3 * k, -z + s * 11 * k - n * 3 * k, 1.9 * k, deg + 90, -8);
  };

  // ---- 5. sand and water
  let hands = false, coming: 'player' | 'drive' | null = null;
  const go = async (what: 'player' | 'drive'): Promise<void> => {
    if (coming) { coming = what; return; }
    // (the first time he, his clothes and the car are brought in, some ten seconds: said so, and the eye by the water where he will stand)
    coming = what; ship.follow = null; sends++;
    if (!c.life()?.player()) { const p = c.at(-14, 2.5); c.look(p[0], p[1], 1.7, 88, -12); }
    c.changed(false);
    try { if (!c.life()) await c.loadLife(); await c.life()?.ready; } catch (e) { coming = null; lost = true; c.changed(false); throw e; }
    const l = c.life(); what = coming;
    if (!l) { coming = null; c.changed(false); return; }
    l.show(false);
    // (in the wash itself: with these waves it turns round about -2, and stands shin deep at -7)
    const p = c.at(-10, what === 'drive' ? -3.5 : -5.5);
    l.put(what, p[0], p[1], what === 'drive' ? 82 : 88);
    // (the game's eye only once he stands there: it hung under the ground for the second before)
    for (let k = 0; k < 60; k++) { const h = l.player(); if (h && Math.hypot(h[0] - p[0], h[1] - p[1]) < 4) break; await new Promise((r) => setTimeout(r, 50)); }
    coming = null;
    l.game.setView('game');
    hands = true; ship.follow = null;
    c.changed(false);
  };
  let lost = false;
  /** the eye off whoever walks or drives, and off the boat it goes with, to where it is sent (with the boat still followed no view button moved it, 25 Dec 2026) */
  const free = (): void => {
    if (!riding) { sends++; if (ship.follow) { ship.follow = null; c.changed(false); } }
    if (!hands) return; hands = false; c.life()?.game.setView('editor'); c.changed(false);
  };
  /** the eye by whoever walks there: `off` m to the landward side, `up` over the sand */
  const byYou = (off: number, up: number, back: number): void => {
    const p = c.life()?.player();
    if (!p) return;
    const [a, i] = c.back(p[0], p[1]), e = c.at(a - back, i + off), t = Math.hypot(p[0] - e[0], p[1] - e[1]);
    c.eye(e[0], e[1], Math.max(c.ground.heightAt(e[0], e[1]), 0) + up, (Math.atan2(p[0] - e[0], p[1] - e[1]) * 180) / Math.PI, (-Math.atan2(up - 0.15, t) * 180) / Math.PI);
  };
  const together = (): Items => {
    const l = c.life();
    return [group('5. Sand and water', [
      row('You', coming ? (coming === 'drive' ? 'The car is coming: about ten seconds the first time' : 'He is coming: about ten seconds the first time') : lost ? 'He could not be brought in: load the page again' : hands ? 'W A S D to go, Shift to run, the mouse to look (Esc lets it go)' : 'Flying: drag to look, W A S D to move'),
      buttons(button('Walk through the wash', () => { void go('player'); }, { title: 'The game\'s own player, at the water\'s edge' }), button('Drive through it', () => { void go('drive'); }),
        hands && button('Back to flying', () => { hands = false; l?.game.setView('editor'); c.changed(false); }), button('Clear the prints', () => c.beach()?.prints?.clear())),
      (hands || l?.player()) && buttons(button('At your feet', () => byYou(1.1, 1.0, 0.7), { title: 'Close over the last steps, from beside them' }), button('Beside you, low', () => byYou(3.2, 0.7, 2.2)), button('Over you', () => byYou(1.5, 7, 0.5))),
      buttons(button('The wet edge', () => c.look(...c.at(0, 3.5), 1.6, 118, -26)), button('Where the wash turns', () => c.look(...c.at(0, 0.2), 0.9, 112, -27)), button('Through the shallows', () => { const p = c.at(0, -6); c.eye(p[0], p[1], 1.5, 200, -48); }), button('Along the beach', () => c.look(...c.at(-24, 13), 3.2, 85, -14)), button('From above', () => c.look(...c.at(0, 2), 22, 75, -80))),
      q.shorePrints === 0 && note('Prints are off here.', { inline: true }),
    ], { key: 'five-sand' })];
  };

  let told = 0, herOn = false;
  return {
    time, rain, dropping, boats, together,
    /** the game's eye is on whoever rides, walks or drives (shoreRide.ts) */
    seat(): void { sends++; ship.follow = null; hands = true; c.life()?.show(false); c.life()?.game.setView('game'); c.changed(false); },
    free, get sends() { return sends; }, get held() { return held; }, get hands() { return hands; }, get rain0() { return weather.state.rain; }, get rained() { return weather.rained; }, set rained(s: number) { weather.rained = s; }, pour, letGo, turn, gone, inSea, send, ship, catchIt, drop, by, things, set(k: number, stop = false) { rate = k; held = stop; tick(); }, pace(k: number) { pace = k; },
    /** the eye was moved by hand: it stays where it is */
    moved(): void { if (ship.follow) { ship.follow = null; c.changed(false); } },
    /** a click on the view: something in the water lifted or let go, or another dropped; whether it was for this */
    click(e: MouseEvent): boolean {
      if (!drop.click || q.shoreDrops === 0 || hands) return false;
      ray.setFromCamera(new THREE.Vector2((e.offsetX / c.canvas.clientWidth) * 2 - 1, 1 - (e.offsetY / c.canvas.clientHeight) * 2), camera);
      let best: number | null = null, near = 1e9;
      for (const t of inSea) { const k = THINGS[t.what].kind, d = ray.ray.distanceToPoint(t.o.position), f = v3.copy(t.o.position).distanceTo(camera.position); if (d < Math.max(k.r, k.tall) * 1.25 + f * 0.012 && f < near) { near = f; best = t.id; } }
      if (best !== null) { turn(best); return true; }
      const p = c.under(e, true);
      if (!p || sea(p[0], p[1]) - c.ground.heightAt(p[0], p[1]) < 0.08 || Math.hypot(p[0] - camera.position.x, p[1] + camera.position.z) > 60) return false;
      void letGo(p[0], p[1]);
      return true;
    },
    /** before the frame's passes: `dt` s of the page's time (0: held), `real` of the wall's */
    frame(dt: number, real: number): void {
      const was = weather.rained;
      weather.update(camera, dt, performance.now());
      weather.rained = Math.min(1800, Math.max(0, was + (weather.rained - was) * pace));
      rainFrame(weather.state.rain, weather.rained, shoreNow(), camera.position, dt);
      step = dt;
      const P = drops();
      P?.frame(dt, each);
      const her = c.her();
      if (her && !herOn && weather.state.rain > 0) { herOn = true; void whole(her.asset).then((t) => { if (t && herOn) void strike('her', t.pos, t.idx, () => c.her()?.m ?? null, () => { const h = c.her()?.m.elements; return h ? c.real?.level(h[12], h[14]) ?? 0 : 0; }); }); }
      else if (!her && herOn) { herOn = false; unstrike('her'); }
      let any = false;
      for (const s of struck) { const m = s.m(); if (m) any = s.on.update(m, s.floor(), shoreNow(), weather.state.rain, s.soak.value.x, camera.position) || any; else s.on.mesh.visible = false; }
      P?.rained(any);
      riding = true; ride(real); riding = false;
      // (the eye put down by the water stays over it until it is moved; then the waves he had come back)
      if (!put()) back(); else {
        // (over the highest of the water under the eye and just before it: what comes nearer than the sea is drawn leaves the bed bare)
        const l = Math.hypot(over.at[0] - over.x, over.at[1] + over.z) || 1, fx = (over.at[0] - over.x) / l, fy = (over.at[1] + over.z) / l;
        let top = -Infinity;
        for (let k = 0; k < 4; k++) top = Math.max(top, sea(over.x + fx * k * 0.35, -over.z + fy * k * 0.35));
        camera.position.y = Math.max(over.y, top + 0.96 * over.up);
      }
      if ((told += real) > 0.5) { told = 0; if (weather.rained > 0 || inSea.length) c.changed(false); }
    },
  };
}
export type ShoreFive = ReturnType<typeof shoreFive>;
