// Traffic signals: one fixed-time controller per signalised junction (pipeline roads.py signal_sites ->
// public/data/v1/signals.json). This is the part of the traffic system that exists so far: it runs the lights, and it is
// what vehicles will ask before they cross a stop line.
//
// A site has approaches (a carriageway entering the junction: its stop line's middle, direction of travel, width and
// lanes) and stages (approaches along one axis run together). A stage shows green for its time, then amber, then every
// approach is red for the all-red before the next stage; a site with one axis (a pelican crossing) has a second stage in
// which everything stops. Sites run on one clock (`time`, seconds) with their own offsets, so they are out of step with
// each other but any two readers agree. Nothing here draws: src/traffic/signalHeads.ts shows the same timing on the
// heads, computed in the shader from the same numbers.
//
// For a vehicle:
//   const s = signals.ahead(x, y, headingDeg);          // the stop line it is driving at, if any within 80 m
//   if (s && s.aspect !== GREEN && s.dist < brakingDistance) stop at s.dist
// `ahead` matches by position and heading, so it needs no road-graph ids; `way` on an approach is the OSM way for
// systems that have them. It is a query for an event (a vehicle entering an approach, a click), not for every vehicle
// every frame: it searches a grid and returns an object.
//
// For a simulation of many vehicles (Rust in a worker, perf-rust-wasm): take `approachTable()` once, keep the stop
// lines on the lanes, and work each light out from three numbers and the clock, as the heads' shader does:
//   p = (time - greenStart) mod cycle;  green while p < green, amber while p < green + amber, red after.
//
// Sites can come and go while the game runs (Kobina, 21 Oct 2026: a traffic light placed in the editor joins the signal
// system): addSite() appends one, removeSite() empties one and keeps its index (so every other index holds), and the
// heads of a site may change (a placed light adds its own). Each change bumps `version`, which the heads' renderers
// watch (src/traffic/signalHeads.ts, signalPoles.ts); src/traffic/placedPoles.ts makes these changes.

export interface SignalApproach {
  /** the stop line's middle, local metres */
  x: number; y: number;
  /** direction of travel into the junction, degrees clockwise from north */
  hd: number;
  /** width of the carriageway the line spans (m) and its lanes */
  w: number; lanes: number;
  stage: number;
  /** OSM way and road class (pipeline roads.py CLS) */
  way: number; cls: number;
}
export interface SignalHead {
  x: number; y: number;
  /** the way the head faces, degrees clockwise from north (towards the traffic it controls) */
  hd: number;
  /** index of its approach */
  a: number;
  /** 1 = mast with an arm over the carriageway, 0 = post */
  mast: number;
  /** 1 = stands on a raised sidewalk */
  sw: number;
  /** a mast's heads over the carriageway, 2 to 4 (none: one a lane of its approach, as the pipeline placed it) */
  sets?: number;
  /** heads with the same number stand on one post (a placed corner light's); none: posts close together are merged */
  pole?: number;
  /** the placed light it belongs to (world.json `poles`), its own facing and style kept there */
  placed?: string;
}
export interface SignalSite {
  id: number;
  x: number; y: number;
  /** radius of the junction box (m): stop lines lie on it */
  r: number;
  /** seconds added to the clock at this site */
  offset: number;
  /** green time of each stage, seconds */
  stages: number[];
  /** a single axis: the last stage is the pedestrians' (no approach has it) */
  ped: boolean;
  approaches: SignalApproach[];
  heads: SignalHead[];
  /** set while the game runs (a placed light's junction), not from signals.json */
  placed?: boolean;
  /** taken away: no approaches, no heads (its index stays) */
  dead?: boolean;
  /** its traffic lights all taken out in the editor: it signals nothing (src/traffic/headEdits.ts) */
  off?: boolean;
}
export interface SignalData { v: number; amber: number; allRed: number; sites: SignalSite[] }

export const RED = 0, AMBER = 1, GREEN = 2;
export type Aspect = typeof RED | typeof AMBER | typeof GREEN;
export interface SignalState { aspect: Aspect; /** seconds until the aspect changes */ remaining: number }
export interface SignalAhead extends SignalState { site: number; approach: number; /** metres to the stop line */ dist: number }

const CELL = 200;

export class Signals {
  readonly sites: SignalSite[];
  readonly amber: number;
  readonly allRed: number;
  /** the signals' clock, seconds: advance it with tick() by the simulation's time step */
  time = 0;
  /** per site: cycle length, and when each stage's green begins within the cycle */
  readonly cycle: number[] = [];
  private readonly start: Float32Array[] = [];
  private readonly grid = new Map<number, [number, number][]>();      // cell -> (site, approach) by stop-line position
  /** bumped by every change to the sites or their heads */
  version = 0;

  constructor(data: SignalData) {
    this.sites = [];
    this.amber = data.amber;
    this.allRed = data.allRed;
    for (const s of data.sites) this.addSite(s);
    this.version = 0;
  }

  /** a site more (its index): its cycle and stages' starts worked out, its stop lines in the grid */
  addSite(s: SignalSite): number {
    const si = this.sites.length;
    this.sites.push(s);
    const st = new Float32Array(s.stages.length);
    let t = 0;
    s.stages.forEach((g, k) => { st[k] = t; t += g + this.amber + this.allRed; });
    this.cycle.push(t);
    this.start.push(st);
    s.approaches.forEach((a, ai) => {
      const key = this.key(a.x, a.y);
      let list = this.grid.get(key);
      if (!list) this.grid.set(key, list = []);
      list.push([si, ai]);
    });
    this.version++;
    return si;
  }

  /** a site taken away: its stop lines out of the grid, no approaches or heads; its index stays (dead) */
  removeSite(si: number): void {
    const s = this.sites[si];
    if (!s || s.dead) return;
    for (const a of s.approaches) {
      const key = this.key(a.x, a.y), list = this.grid.get(key);
      if (list) this.grid.set(key, list.filter(([k]) => k !== si));
    }
    s.approaches = [];
    s.heads = [];
    s.dead = true;
    this.version++;
  }

  /** heads changed at a site (a placed light's added or taken away) */
  touch(): void { this.version++; }

  private key(x: number, y: number): number { return (Math.floor(x / CELL) + 512) * 4096 + Math.floor(y / CELL) + 512; }

  tick(dt: number): void { this.time += dt; }

  /** when the green of `stage` begins within the site's cycle (seconds, before the site's offset) */
  greenStart(site: number, stage: number): number { return this.start[site][stage]; }

  /** fields per approach in approachTable() */
  static readonly APPROACH_STRIDE = 10;
  /**
   * Every approach as flat numbers, for a simulation to copy in one call: per approach x, y (the stop line's middle,
   * local m), the unit direction of travel (east, north), the width its line spans, lanes, then its timing on the
   * signals' clock: cycle, the time within the cycle at which its green begins (offset applied), the green's length,
   * and its site's index. `amber` and `allRed` are on the Signals.
   */
  approachTable(): Float32Array {
    let n = 0;
    for (const s of this.sites) n += s.approaches.length;
    const S = Signals.APPROACH_STRIDE, out = new Float32Array(n * S);
    let k = 0;
    this.sites.forEach((s, si) => {
      const c = this.cycle[si];
      for (const a of s.approaches) {
        const h = (a.hd * Math.PI) / 180;
        out.set([a.x, a.y, Math.sin(h), Math.cos(h), a.w, a.lanes, c, (((this.start[si][a.stage] - s.offset) % c) + c) % c, s.stages[a.stage], si], k * S);
        k++;
      }
    });
    return out;
  }

  /**
   * The city's approaches' timing (sites from signals.json, not those placed while the game runs), three numbers each
   * in signals.json's order: cycle, when in it the green begins (offset applied), the green's length; for the street
   * life's simulation, so its vehicles stop on the timings the lights show (src/traffic/simSignals.ts city).
   */
  timingTable(): Float32Array {
    const out: number[] = [];
    this.sites.forEach((s, si) => {
      if (s.placed) return;
      const c = this.cycle[si];
      for (const a of s.approaches) out.push(c, (((this.start[si][a.stage] - s.offset) % c) + c) % c, s.stages[a.stage]);
    });
    return Float32Array.from(out);
  }

  /** seconds since the green of `stage` began at `site` (0 .. cycle) */
  phase(site: number, stage: number, t = this.time): number {
    const c = this.cycle[site];
    return (((t + this.sites[site].offset - this.start[site][stage]) % c) + c) % c;
  }

  /** what an approach shows at time t, and for how much longer */
  state(site: number, approach: number, t = this.time): SignalState {
    const s = this.sites[site], k = s.approaches[approach].stage, g = s.stages[k];
    const p = this.phase(site, k, t);
    if (p < g) return { aspect: GREEN, remaining: g - p };
    if (p < g + this.amber) return { aspect: AMBER, remaining: g + this.amber - p };
    return { aspect: RED, remaining: this.cycle[site] - p };
  }

  aspect(site: number, approach: number, t = this.time): Aspect { return this.state(site, approach, t).aspect; }

  /** the stage showing green or amber at a site, or -1 during an all-red */
  stage(site: number, t = this.time): number {
    const s = this.sites[site];
    for (let k = 0; k < s.stages.length; k++) if (this.phase(site, k, t) < s.stages[k] + this.amber) return k;
    return -1;
  }

  /** approaches whose stop line's middle lies within r metres of (x, y), nearest first */
  near(x: number, y: number, r: number): { site: number; approach: number; dist: number }[] {
    const out: { site: number; approach: number; dist: number }[] = [];
    for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) {
      for (let j = Math.floor((y - r) / CELL); j <= Math.floor((y + r) / CELL); j++) {
        for (const [si, ai] of this.grid.get((i + 512) * 4096 + j + 512) ?? []) {
          const a = this.sites[si].approaches[ai], d = Math.hypot(a.x - x, a.y - y);
          if (d <= r) out.push({ site: si, approach: ai, dist: d });
        }
      }
    }
    return out.sort((p, q) => p.dist - q.dist);
  }

  /**
   * The signal a vehicle at (x, y) heading `hd` (degrees clockwise from north) is driving at: the nearest stop line
   * ahead within `reach` metres on its own carriageway (travelling the approach's way within 40 degrees, and inside the
   * line's span sideways), with what it shows. Null when there is none: drive on.
   */
  ahead(x: number, y: number, hd: number, reach = 80, t = this.time): SignalAhead | null {
    const h = (hd * Math.PI) / 180, fx = Math.sin(h), fy = Math.cos(h);
    let best: SignalAhead | null = null;
    for (const c of this.near(x, y, reach + 12)) {
      const a = this.sites[c.site].approaches[c.approach];
      const turn = Math.abs(((a.hd - hd + 540) % 360) - 180);
      if (turn > 40) continue;
      const ah = (a.hd * Math.PI) / 180, ax = Math.sin(ah), ay = Math.cos(ah);
      const dx = a.x - x, dy = a.y - y;
      const along = dx * ax + dy * ay, across = Math.abs(dx * ay - dy * ax);
      if (along < -1 || along > reach || across > a.w / 2 + 0.5 || dx * fx + dy * fy < -1) continue;
      if (!best || along < best.dist) best = { site: c.site, approach: c.approach, dist: Math.max(0, along), ...this.state(c.site, c.approach, t) };
    }
    return best;
  }
}
