// The passenger trains (Kobina, 30 Oct 2026): Pesa's Link, Ghana's unit 002, from Tema Harbour to Afienya on the
// standard-gauge line as it really runs, and a second unit from Accra Central to Tema on the old 1,067 mm line.
// Routes from the pipeline (pipeline/accra_pipeline/rail_routes.py -> public/data/v1/rail/routes.json: a sample every
// 4 m, the formation's height where the track is up on a bridge or bank, the stations), the model from Blender
// (blender/trains/pesa_link.py: two cars, their far versions, a bogie for each gauge), read by a generation worker as
// the landmarks are and drawn with their materials. Nothing is simulated: a train shuttles end to end on a timetable,
// stopping at each station, and where it is follows from the clock alone.
//
// Cost (Quality.trains, trainNear): loaded after the city is flyable, only with `trains` > 0. A frame: for each train a
// search of its timetable (a few dozen entries), five points along its route (array lookups, the terrain's height where
// the track lies on the ground) and five matrices; nothing allocated. Drawn: one instanced draw for each car model,
// glass and bogie with a train in range, at most eight, and the cars' shells (two draws) in the shadow cascades.
import * as THREE from 'three';
import type { LandmarkMesh, LandmarkPart } from '../gen/landmark';
import { fetchJson } from '../data/manifest';
import { memory } from '../stream/memory';
import type { GenPool } from '../workers/pool';
import type { HeroMaterials } from '../render/heroMaterial';
import { geometry } from '../render/landmarks';

interface RouteFile { version: number; step: number;
  routes: { id: string; name: string; gauge: number; n: number; x0: number; y0: number; dx: number[]; dy: number[]; up: [number, number[]][]; stations: [string, number][] }[] }

/** the rail's top over the formation or the ground the track lies on (src/gen/roads.ts sleepersAndRails) */
const RAIL_TOP = 0.51;
/** along the train from its joint (the middle bogie): the end bogies, the noses */
const BOGIE = 16.82, NOSE = 21.87;
const DWELL = 40, TURN = 150;        // s at a station, at either end before going back
const ACCEL = 0.7;                   // m/s2, starting and stopping

/** a route as samples along it */
class Route {
  readonly x: Float64Array; readonly y: Float64Array; readonly z: Float64Array;
  readonly length: number;
  constructor(readonly step: number, r: RouteFile['routes'][number], readonly gauge: number) {
    const n = r.n;
    this.x = new Float64Array(n); this.y = new Float64Array(n); this.z = new Float64Array(n).fill(NaN);
    let xd = Math.round(r.x0 * 10), yd = Math.round(r.y0 * 10);
    for (let i = 0; i < n; i++) {
      if (i > 0) { xd += r.dx[i - 1]; yd += r.dy[i - 1]; }
      this.x[i] = xd / 10; this.y[i] = yd / 10;
    }
    for (const [i0, cm] of r.up) for (let k = 0; k < cm.length; k++) this.z[i0 + k] = cm[k] / 100;
    this.length = (n - 1) * step;
  }

  /** the rail's top at `s` metres along, in three's axes, into `out` */
  at(s: number, ground: (x: number, y: number) => number, out: THREE.Vector3): THREE.Vector3 {
    const f = Math.min(Math.max(s / this.step, 0), this.x.length - 1.000001);
    const i = Math.floor(f), t = f - i;
    const x = this.x[i] + (this.x[i + 1] - this.x[i]) * t, y = this.y[i] + (this.y[i + 1] - this.y[i]) * t;
    const z0 = this.z[i], z1 = this.z[i + 1];
    // up on a bridge or a bank: the formation; on the ground: the terrain the track is draped on
    const h = z0 === z0 && z1 === z1 ? z0 + (z1 - z0) * t : ground(x, y);
    return out.set(x, h + RAIL_TOP, -y);
  }
}

/** a shuttle's timetable: legs of running and standing, out and back, as (start time, start s, end s, kind) */
interface Leg { t0: number; t1: number; s0: number; s1: number; run: boolean; vmax: number }
function timetable(stops: number[], vmax: number): { legs: Leg[]; period: number } {
  const legs: Leg[] = [];
  let t = 0;
  const go = (seq: number[]) => {
    for (let k = 0; k < seq.length; k++) {
      const dwell = k === 0 ? TURN : DWELL;
      legs.push({ t0: t, t1: t + dwell, s0: seq[k], s1: seq[k], run: false, vmax });
      t += dwell;
      if (k === seq.length - 1) break;
      const d = Math.abs(seq[k + 1] - seq[k]);
      // accelerate, run at vmax, brake (or a triangle where the stations are close)
      const T = d >= (vmax * vmax) / ACCEL ? d / vmax + vmax / ACCEL : 2 * Math.sqrt(d / ACCEL);
      legs.push({ t0: t, t1: t + T, s0: seq[k], s1: seq[k + 1], run: true, vmax });
      t += T;
    }
  };
  go(stops);
  go([...stops].reverse());
  return { legs, period: t };
}

/** where a running leg has got to after `dt` seconds */
function along(l: Leg, dt: number): number {
  const d = Math.abs(l.s1 - l.s0), sg = Math.sign(l.s1 - l.s0), T = l.t1 - l.t0;
  let x: number;
  const v = Math.min(l.vmax, Math.sqrt(d * ACCEL));
  const ta = v / ACCEL;
  if (dt < ta) x = 0.5 * ACCEL * dt * dt;
  else if (dt > T - ta) { const r = T - dt; x = d - 0.5 * ACCEL * r * r; }
  else x = 0.5 * ACCEL * ta * ta + v * (dt - ta);
  return l.s0 + sg * Math.min(d, Math.max(0, x));
}

interface Train { route: Route; legs: Leg[]; period: number; offset: number; s: number }

/** a model's parts as instanced meshes: opaque and glass, `cap` instances */
class Kind {
  readonly meshes: THREE.InstancedMesh[] = [];
  count = 0;
  private readonly sphere = new THREE.Sphere();
  constructor(scene: THREE.Scene, mats: HeroMaterials, model: LandmarkMesh, name: string, readonly cap: number) {
    for (const [part, glass] of [[model.opaque, false], [model.glass, true]] as [LandmarkPart | null, boolean][]) {
      if (!part) continue;
      const m = new THREE.InstancedMesh(geometry(part, glass, []), glass ? mats.landmarkGlass : mats.landmark, cap);
      // the cars' shells cast shadows (their names are casters'); their glass, on a closed shell, and the bogies, under
      // the cars, do not
      m.name = (glass ? 'trainglass_' : name.startsWith('train_bogie') ? 'trainbogie_' : 'landmark_') + name;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.count = 0;
      m.visible = false;
      m.boundingSphere = new THREE.Sphere();
      memory.add('trains', part.positions.byteLength + part.normals.byteLength + part.uvs.byteLength + part.colors.byteLength
        + part.extra.byteLength + (part.frame?.byteLength ?? 0) + cap * 64);
      scene.add(m);
      this.meshes.push(m);
    }
  }
  begin(): void { this.count = 0; this.sphere.makeEmpty(); }
  put(m: THREE.Matrix4, reach: number): void {
    if (this.count >= this.cap) return;
    for (const mesh of this.meshes) mesh.setMatrixAt(this.count, m);
    _p.setFromMatrixPosition(m);
    this.sphere.expandByPoint(_p);
    this.count++;
    this.reach = Math.max(this.reach, reach);
  }
  private reach = 0;
  end(): void {
    for (const mesh of this.meshes) {
      mesh.count = this.count;
      mesh.visible = this.count > 0;
      if (!this.count) continue;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.boundingSphere!.copy(this.sphere);
      mesh.boundingSphere!.radius += this.reach;
    }
    this.reach = 0;
  }
}

const _p = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _f = new THREE.Vector3(),
  _u = new THREE.Vector3(), _r = new THREE.Vector3(), _m = new THREE.Matrix4(), _up = new THREE.Vector3(0, 1, 0);

/** a frame at `pos` whose x points from `pos` towards `to` (level sideways), y up and z to the right */
function frame(pos: THREE.Vector3, to: THREE.Vector3, out: THREE.Matrix4): THREE.Matrix4 {
  _f.subVectors(to, pos).normalize();
  _r.crossVectors(_f, _up).normalize();
  _u.crossVectors(_r, _f);
  return out.makeBasis(_f, _u, _r).setPosition(pos);
}

export class Trains {
  private trains: Train[] = [];
  private kinds: Record<string, Kind> = {};
  private ready = false;
  /** the scene's clock at the last update (ms) */
  private now = 0;

  constructor(private readonly scene: THREE.Scene, private readonly mats: HeroMaterials, private readonly radius: number,
    private readonly near: number, private readonly ground: (x: number, y: number) => number) {}

  async load(pool: GenPool): Promise<void> {
    const file = await fetchJson<RouteFile>('rail/routes.json');
    const files = ['pesa-car-g', 'pesa-car-r', 'pesa-car-g-far', 'pesa-car-r-far', 'bogie-1435', 'bogie-1067'];
    const models = await Promise.all(files.map((f) => pool.model(`rail/${f}.glb`)));
    const routes = file.routes.map((r) => ({ r, route: new Route(file.step, r, r.gauge) }));
    // the routes' trains: 002 on Tema Harbour - Afienya (the line's speed, 100 km/h), the second on the old line, held
    // to 50 km/h; the joint is kept a train's half-length from the ends
    for (const { r, route } of routes) {
      const half = NOSE + 2;
      const stops = r.stations.map(([, s]) => Math.min(route.length - half, Math.max(half, s)))
        .filter((s, i, a) => i === 0 || s - a[i - 1] > 60);
      const { legs, period } = timetable(stops, r.gauge === 1435 ? 27.8 : 13.9);
      this.trains.push({ route, legs, period, offset: r.gauge === 1435 ? 0 : period * 0.35, s: stops[0] });
    }
    const cap = this.trains.length;
    files.forEach((f, i) => { this.kinds[f] = new Kind(this.scene, this.mats, models[i], `train_${f}`, f.startsWith('bogie') ? cap * 3 : cap); });
    this.ready = true;
  }

  /** where each train is at `now` (ms, the scene's clock), and their cars and bogies placed round the camera */
  update(now: number, camera: THREE.Vector3): void {
    if (!this.ready) return;
    this.now = now;
    for (const k in this.kinds) this.kinds[k].begin();
    const t = now / 1000;
    for (const tr of this.trains) {
      const tt = (t + tr.offset) % tr.period;
      // (a binary search over the legs)
      let lo = 0, hi = tr.legs.length - 1;
      while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (tr.legs[mid].t0 <= tt) lo = mid; else hi = mid - 1; }
      const l = tr.legs[lo];
      tr.s = l.run ? along(l, tt - l.t0) : l.s0;
      const route = tr.route;
      const joint = route.at(tr.s, this.ground, _a);
      const d = joint.distanceTo(camera);
      if (d > this.radius + NOSE) continue;
      const nearby = d < this.near + NOSE;
      // the cars: the green end towards the route's end, the red towards its start, each placed from the joint towards
      // its end bogie
      for (const [name, sign] of [['pesa-car-g', 1], ['pesa-car-r', -1]] as const) {
        route.at(tr.s + sign * BOGIE, this.ground, _b);
        this.kinds[nearby ? name : `${name}-far`].put(frame(joint, _b, _m), NOSE + 2);
        // (frame() leaves the joint as it was: _a is still the joint's point)
      }
      if (!nearby) continue;
      const bogie = this.kinds[route.gauge === 1435 ? 'bogie-1435' : 'bogie-1067'];
      for (const k of [-1, 0, 1]) {
        const s = tr.s + k * BOGIE;
        route.at(s, this.ground, _p);
        const px = _p.x, py = _p.y, pz = _p.z;
        route.at(s + 1.2, this.ground, _b);
        _p.set(px, py, pz);
        bogie.put(frame(_p, _b, _m), 3);
      }
    }
    for (const k in this.kinds) this.kinds[k].end();
  }

  /** where train `i` will be when the camera gets there (`wait`: seconds from now for a flight of `d` metres), the place
   *  its joint will be at and a heading to look at it from: 120 degrees round from its way of travel, so it runs towards
   *  the view. Null if there is no such train or they have not loaded */
  ahead(i: number, from: THREE.Vector3, wait: (d: number) => number): { x: number; y: number; heading: number } | null {
    const tr = this.trains[i];
    if (!this.ready || !tr) return null;
    const now = tr.route.at(tr.s, this.ground, new THREE.Vector3());
    const t = (this.now / 1000 + wait(now.distanceTo(from)) + tr.offset) % tr.period;
    let lo = 0, hi = tr.legs.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (tr.legs[mid].t0 <= t) lo = mid; else hi = mid - 1; }
    const l = tr.legs[lo];
    const s = l.run ? along(l, t - l.t0) : l.s0;
    // the way it goes: its leg's, or (standing) the way it will leave
    const dir = l.run ? Math.sign(l.s1 - l.s0) : Math.sign((tr.legs[(lo + 1) % tr.legs.length].s1 - s) || 1);
    const a = tr.route.at(s, this.ground, new THREE.Vector3()), b = tr.route.at(s + dir * 5, this.ground, new THREE.Vector3());
    const travel = (Math.atan2(b.x - a.x, -(b.z - a.z)) * 180) / Math.PI;
    return { x: a.x, y: -a.z, heading: travel + 120 };
  }

  /** the trains for the harness: route (its gauge), metres along it, its length, and the joint's place (x east, y north)
   *  and the heading of the track there (degrees clockwise from north, towards the route's end) */
  stats(): { route: string; s: number; length: number; x: number; y: number; heading: number }[] {
    return this.trains.map((t) => {
      const a = t.route.at(t.s, this.ground, new THREE.Vector3()), b = t.route.at(t.s + 5, this.ground, new THREE.Vector3());
      return { route: `${t.route.gauge}`, s: Math.round(t.s), length: Math.round(t.route.length), x: a.x, y: -a.z,
        heading: (Math.atan2(b.x - a.x, -(b.z - a.z)) * 180) / Math.PI };
    });
  }
}
