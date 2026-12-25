// Every craft of the water on the shore's page (playground/shore.html): the canoes from a paddler's dugout to the purse-seiners, the fishing
// boat, the jet skis, the paddles and the rod, laid out on the sand or moored off it, and the eye taken to each. They are the game's own
// (src/render/craft.ts, src/render/placedAssets.ts), drawn at their levels as in the game.
import * as THREE from 'three';
import type { AquaticRec, AssetPlace } from '../data/worldEdits';
import { button, buttons, group, note, select, slider, toggle, type Items } from '../editor/ui/panel/items';
import type { SharedUniforms } from '../render/materials';
import type { PlacedAssets } from '../render/placedAssets';
import { place } from '../render/placeWorker';
import { Rod, ROD_HELD } from '../render/rod';
import type { SPt } from '../shore/settings';

export interface CraftCtx {
  at(a: number, i: number): SPt; ground: (x: number, y: number) => number;
  look(x: number, y: number, agl: number, heading: number, pitch: number): void;
  /** what stands on this page beside the rest */
  stand(l: AssetPlace[]): void; changed(keep?: boolean): void;
  scene: THREE.Scene; shared: SharedUniforms; camera: THREE.PerspectiveCamera; canvas: HTMLCanvasElement; assets(): PlacedAssets | null;
}
/** what is laid out: its name, its model, how far along the beach from the first (m), how long it is (m) */
const ALL: readonly [string, string, number, number][] = [
  ['Dugout', 'accra/canoe-small#1', 0, 6.2], ['Dugout, bare', 'accra/canoe-small#0', 2.6, 6.2], ['Canoe, 14 m', 'accra/canoe#18', 7, 14], ['Large canoe', 'accra/canoe-large#0', 12, 17], ['Large canoe, yellow', 'accra/canoe-large#1', 17.5, 17],
  ['Purse-seine canoe', 'accra/canoe-largest#0', 23.5, 21], ['Purse-seine canoe, white', 'accra/canoe-largest#1', 30, 21], ['Fishing boat', 'accra/fishing-boat', 37, 8.5], ['Jet ski, white', 'accra/jetski#0', 42.5, 3.4], ['Jet ski, red', 'accra/jetski#1', 45.5, 3.4],
  ['Jet ski, yellow', 'accra/jetski#2', 48.5, 3.4], ['Paddles', 'accra/paddle#0', 51.5, 1.4], ['Steering oar', 'accra/oar', 53, 5.2], ['Fishing rod', 'accra/fishing-rod', 54.5, 2.7],
  ['Jet ski, the player\'s', 'accra/jetski#0~up', 57.5, 3.4]];
const ON_SAND: SPt = [-26, 24], AFLOAT: SPt = [-26, -52];

export function shoreCraft(c: CraftCtx) {
  let sand = false, water = false;
  /** one of them alone, in the middle of where they are laid out */
  let only: number | null = null;
  const MID = 28, along = (k: number): number => (only === null ? ALL[k][2] : MID);
  /** each with its bow to the sea, side by side */
  const row = (o: SPt, wet: boolean): AssetPlace[] => ALL.map((x, k) => ({ asset: x[1], long: x[3], k })).filter((x) => (!wet || x.long > 3) && (only === null || x.k === only)).map(({ asset, k }) => {
    const p = c.at(o[0] + along(k), o[1]);
    return { id: `craft-${wet ? 'w' : 's'}${k}`, asset, x: p[0], y: p[1], dz: asset === 'accra/fishing-rod' ? 0.2 : 0, turn: wet ? Math.PI / 2 + 0.26 : Math.PI / 2 + 0.26 + (asset === 'accra/fishing-rod' ? Math.PI : 0), scale: [1, 1, 1] };
  });
  /** a fishing beach as the editor lays one (src/gen/place/aquatic.ts): 150 m of the shore, 45 m of sand and 75 m of sea */
  const fleet = { on: false, beached: 24, afloat: 9, boats: 2, kind: 'mixed' as NonNullable<AquaticRec['fleet']>, seed: 7, list: [] as AssetPlace[] };
  const lay = (): void => { c.stand([...(sand ? row(ON_SAND, false) : []), ...(water ? row(AFLOAT, true) : []), ...(fleet.on ? fleet.list : [])]); c.changed(false); };
  const layFleet = async (on: boolean): Promise<void> => {
    fleet.on = on;
    if (on) {
      const ring = ([[-75, -75], [75, -75], [75, 45], [-75, 45]] as SPt[]).map((p) => c.at(...p));
      fleet.list = await place<AssetPlace[]>({ type: 'aquatic', rec: { id: 'page-fleet', name: '', ring, beached: fleet.beached, afloat: fleet.afloat, boats: fleet.boats, fleet: fleet.kind, smokers: 5, umbrellas: 3, seed: fleet.seed } });
    }
    lay();
  };
  /** the eye over the fishing beach: from up its sand, along it, from off it */
  const toFleet = (a = -8, i = 48, agl = 4, look: SPt = [10, 0]): void => { const p = c.at(a, i), q = c.at(...look); c.look(p[0], p[1], agl, (Math.atan2(q[0] - p[0], q[1] - p[1]) * 180) / Math.PI, -8); };
  /** the eye `d` lengths off the k-th, `round` degrees about it from its bow (its left first), `up` m over its foot */
  const to = (k: number, wet: boolean, round: number, d = 0.75, up = 1.7): void => {
    const long = ALL[k][3], a = along(k), o = wet ? AFLOAT : ON_SAND, p = c.at(o[0] + a, o[1]), sea = c.at(o[0] + a, o[1] - 1), bow = Math.atan2(sea[0] - p[0], sea[1] - p[1]);
    const r = Math.max(1.2, long * d), t = bow - (round * Math.PI) / 180, x = p[0] + Math.sin(t) * r, y = p[1] + Math.cos(t) * r;
    const foot = wet ? 0 : c.ground(p[0], p[1]), here = c.ground(x, y), mid = foot + (long > 3 ? 0.6 : 0.05);
    c.look(x, y, foot + up - here, ((t + Math.PI) * 180) / Math.PI, (Math.atan2(mid - foot - up, r) * 180) / Math.PI);
  };
  /** a rod held out over the water's edge, its line in the sea: what pulls at it (N), how fast it is wound (turns a second), how slack its line is (m) */
  const held = { on: false, pull: 14, wind: 0.6, slack: 0.3, turned: 0, rod: null as Rod | null };
  const HAND: SPt = [-14, 5], CAST: SPt = [-17, -13], at4 = new THREE.Matrix4(), end = new THREE.Vector3(), back = new THREE.Matrix4(), tug = new THREE.Vector3(), rise = new THREE.Matrix4().makeRotationZ(0.55);
  const three = (p: SPt, z: number): THREE.Vector3 => new THREE.Vector3(p[0], z, -p[1]);
  const step = (dt: number): void => {
    if (!held.on || !held.rod) return;
    const a = c.at(...HAND), b = c.at(...CAST), way = Math.atan2(b[1] - a[1], b[0] - a[0]);
    held.turned += dt * held.wind * Math.PI * 2;
    at4.makeRotationY(way).multiply(rise).setPosition(three(a, c.ground(a[0], a[1]) + 1.25));
    end.copy(three(b, 0.02));
    // (the pull lies along the line: as the rod lies)
    tug.copy(end).sub(three(a, 1.6)).transformDirection(back.copy(at4).invert()).multiplyScalar(held.pull);
    const [up, aside] = Rod.bend(tug.x, tug.y, tug.z);
    held.rod.set(at4, up, aside, held.turned, end, held.slack, c.camera.position, (2 * Math.tan((c.camera.fov * Math.PI) / 360)) / Math.max(1, c.canvas.height));
  };
  const hold = async (on: boolean): Promise<void> => {
    held.on = on;
    if (on && !held.rod) {
      lay();
      for (let i = 0; i < 200 && !c.assets(); i++) await new Promise((r) => setTimeout(r, 50));
      const t = await c.assets()?.template(ROD_HELD);
      if (t) held.rod = new Rod(t, c.shared, c.scene);
    }
    held.rod?.show(on);
    c.changed(false);
  };
  /** the eye by the rod's grip, by its tip, or off to its side */
  const toRod = (d = 3.4, round = 80, up = 1.5, fwd = 0.9): void => {
    const a = c.at(...HAND), b = c.at(...CAST), way = Math.atan2(b[0] - a[0], b[1] - a[1]), mx = a[0] + Math.sin(way) * fwd, my = a[1] + Math.cos(way) * fwd, foot = c.ground(a[0], a[1]) + 1.25 + fwd * 0.5;
    const t = way - (round * Math.PI) / 180, x = mx + Math.sin(t) * d, y = my + Math.cos(t) * d, z = foot + up - 1.4;
    c.look(x, y, z - c.ground(x, y), ((t + Math.PI) * 180) / Math.PI, (Math.atan2(foot - z, d) * 180) / Math.PI);
  };
  return {
    held, hold, toRod, step, fleet, layFleet, toFleet,
    all: ALL, lay(onSand: boolean, onWater: boolean, one: number | null = null) { sand = onSand; water = onWater; only = one; lay(); }, to,
    items: (): Items => [group('Craft', [
      toggle('All of them on the sand', sand, (v) => { sand = v; lay(); if (v) to(3, false, 60, 1.2, 4); }, { hint: 'From a paddler\'s dugout to a purse-seiner, the fishing boat, the jet skis, the paddles and the rod' }),
      toggle('All of them on the water', water, (v) => { water = v; lay(); if (v) to(3, true, 60, 1.2, 4); }),
      (sand || water) && toggle('One at a time', only !== null, (v) => { only = v ? 3 : null; lay(); to(3, !sand, 60, 1.1); }),
      (sand || water) && buttons(...ALL.map(([name, , , long], k) => (sand || long > 3) && button(name, () => { if (only !== null) { only = k; lay(); } to(k, !sand, 60); }, { active: only === k }))),
      toggle('A fishing beach', fleet.on, (v) => { void layFleet(v); if (v) toFleet(); }, { hint: 'As the editor\'s Fishing Beach lays one out: 24 canoes drawn up, 9 at anchor and 2 fishing boats' }),
      fleet.on && select('Which canoes', fleet.kind, [{ value: 'mixed', label: 'Every size' }, { value: 'big', label: 'Mostly big ones' }, { value: 'small', label: 'Mostly small ones' }], (v) => { fleet.kind = v as typeof fleet.kind; void layFleet(true); }),
      fleet.on && buttons(button('Lay out again', () => { fleet.seed++; void layFleet(true); }), button('Along it', () => toFleet(-60, 14, 3, [40, 2])), button('From above', () => toFleet(-40, 60, 34, [6, -8]))),
      toggle('The rod, held', held.on, (v) => { void hold(v); if (v) toRod(); }, { hint: 'It bends to what pulls at it, its reel turns, its line runs through the rings to the water' }),
      held.on && slider('Pull (N)', held.pull, [0, 60, 1], (v) => { held.pull = v; }),
      held.on && slider('Winding (turns a second)', held.wind, [-2, 4, 0.1], (v) => { held.wind = v; }),
      held.on && slider('Slack (m)', held.slack, [0, 4, 0.05], (v) => { held.slack = v; }),
      held.on && buttons(button('Side', () => toRod()), button('Reel', () => toRod(0.7, 70, 1.35, 0.05)), button('Tip', () => toRod(1.2, 80, 1.6, 1.8))),
      note('The canoes are the sizes counted on Ghana\'s beaches (docs/worklog/craft-models-session.md).', { inline: true }),
    ], { key: 'shore-craft' })],
  };
}
export type ShoreCraft = ReturnType<typeof shoreCraft>;
/** a look at a thing from every side: (degrees from its bow, lengths off, m up), for the shots */
export const ROUND: readonly [string, number, number, number][] = [['bow', 20, 0.8, 1.7], ['left', 90, 0.7, 1.7], ['stern', 200, 0.8, 1.7], ['right', 270, 0.7, 1.7], ['over', 130, 0.45, 4.2], ['near', 65, 0.3, 1.5]];
