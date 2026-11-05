// Street lights and traffic lights placed in the editor (world.json `poles`; Kobina, 21 Oct 2026: "they must be
// placeable too and customisable in the properties dock when selected. when a traffic light is placed, it joins the
// signal system and vehicles must obey"). The game reads the same list, so they stand in the shipped city too.
//
// A street light is one of the street furniture's lamps (src/render/props.ts takes them as a chunk of their own; on High
// and Ultra src/render/streetLights.ts draws them). A traffic light joins a signal site (src/traffic/signals.ts):
//   - the one it stands at, the city's or another placed light's (within the site's radius and JOIN m), whose
//     timing it shows; vehicles already stop there;
//   - else a site made for it: the simulation says what junction is near and what enters it (simSignals.probe,
//     wasm/accra-sim/src/placed.rs), its approaches are staged by axis and timed as the pipeline times its sites
//     (roads.py signal_sites), and the simulation is given their stop lines, so vehicles stop and people wait there;
//     with no road near, it stops both ways along the road (a crossing, with the pedestrians' stage);
//   - without street life (nothing to stop), a site of its own heads' approaches, so they still change; made again
//     from the lane graph when the simulation comes.
// Each of its heads (a mast's sets, a post's heads) shows the approach whose traffic comes towards it.
// Cost: work on an edit (a probe message, a few tens of numbers); nothing a frame.
import { hash32 } from '../core/hash';
import type { PolePlace } from '../data/worldEdits';
import { PROP, type Props } from '../render/props';
import { LAMP_ANGLED, LAMP_SOLAR, LAMP_WHITE } from '../render/streetLights';
import { PROBE_STRIDE, simSignals } from './simSignals';
import type { SignalApproach, SignalSite, Signals } from './signals';

/** the props' chunk key the placed street lights go under */
const LAMP_KEY = -1;
/** a light within a site's radius and this many metres joins it */
const JOIN = 20;
/** how far from a light the junction it makes signals of may be */
const REACH = 40;
/** a corner post's heads' facings, from the first (its own), in degrees clockwise: the cross road's far side next */
export const CORNER_FACES = [0, 90, 180, 270];
/** green seconds of an approach by its lanes (roads.py signal_sites times by road class: 24 to 45) */
const greenFor = (lanes: number) => (lanes >= 3 ? 38 : lanes === 2 ? 30 : 24);

/** the angle between two headings, degrees (0 .. 180) */
const turn = (a: number, b: number) => Math.abs((((a - b) % 360) + 540) % 360 - 180);

export class PlacedPoles {
  private list: readonly PolePlace[] = [];
  /** the site each light's heads went to */
  private held = new Map<string, number>();
  /** sites made for placed lights: their stop lines in the simulation, and whether made without it */
  private readonly own = new Map<number, { des: Uint32Array; alone: boolean }>();
  private signals: Signals | null = null;
  private queue: Promise<void> = Promise.resolve();

  constructor(private readonly props: Props, private readonly ground: (x: number, y: number) => number) {
    // the lane graph in: the sites made without it are made again from it
    simSignals.onAttach(() => {
      for (const [si, o] of this.own) if (o.alone) this.drop(si);
      void this.set(this.list);
    });
  }

  /** the signal controllers, once signals.json is in */
  setSignals(s: Signals): void {
    this.signals = s;
    // (the city's own timing to the simulation, before any light placed here joins the sites)
    simSignals.city(s.timingTable(), s.amber, s.allRed);
    void this.set(this.list);
  }

  /** the placed lights, as world.json has them now (each change, in order) */
  set(list: readonly PolePlace[]): Promise<void> {
    this.list = list;
    this.lamps(list);
    return (this.queue = this.queue.then(() => this.apply(this.list)).catch((e: unknown) => console.error('placed signals', e)));
  }

  /** the ground under the lamps changed (a road chunk's ground laid flat under its roads): stood on it again */
  reground(): void { this.lamps(this.list); }

  private lamps(list: readonly PolePlace[]): void {
    const l = list.filter((p) => p.kind === 'lamp' && !p.hidden);
    const a = new Float32Array(l.length * 6);
    l.forEach((p, k) => {
      const two = p.heads === 2, angled = p.style === 'angled';
      a.set([two ? PROP.streetlightDouble : p.solar ? PROP.streetlightSolar : PROP.streetlight, p.x, p.y, this.ground(p.x, p.y), (p.hd * Math.PI) / 180,
        (angled ? LAMP_ANGLED : 0) | ((p.colour ?? (angled ? 'white' : 'orange')) === 'white' ? LAMP_WHITE : 0) | (p.solar ? LAMP_SOLAR : 0)], k * 6);
    });
    this.props.set(LAMP_KEY, a.length ? a : null);
  }

  private async apply(list: readonly PolePlace[]): Promise<void> {
    const sig = this.signals;
    if (!sig || list !== this.list) return;
    for (const s of sig.sites) if (s.heads.some((h) => h.placed)) s.heads = s.heads.filter((h) => !h.placed);
    const held = new Map<string, number>();
    let pole = 1;
    for (const p of list) {
      if (p.kind !== 'signal' || p.hidden) continue;
      let si = this.held.get(p.id);
      const s = si === undefined ? null : sig.sites[si];
      if (!s || s.dead || s.off || Math.hypot(s.x - p.x, s.y - p.y) > s.r + JOIN) si = this.near(p.x, p.y) ?? await this.make(p);
      if (si === undefined) continue;
      held.set(p.id, si);
      this.heads(si, p, pole++);
    }
    this.held = held;
    const used = new Set(held.values());
    for (const si of [...this.own.keys()]) if (!used.has(si)) this.drop(si);
    sig.touch();
  }

  /** the live site a light at (x, y) joins, if any */
  private near(x: number, y: number): number | undefined {
    let best: number | undefined, bd = Infinity;
    this.signals!.sites.forEach((s, si) => {
      const d = Math.hypot(s.x - x, s.y - y);
      if (!s.dead && !s.off && d <= s.r + JOIN && d < bd) { bd = d; best = si; }
    });
    return best;
  }

  /** a site for a light where there is none */
  private async make(p: PolePlace): Promise<number | undefined> {
    const sig = this.signals!;
    const out = await simSignals.probe(p.x, p.y, REACH);
    const apps: SignalApproach[] = [];
    let des = new Uint32Array(0), stops = new Float32Array(0), cx = p.x, cy = p.y;
    if (out && out.length > 3) {
      const n = (out.length - 3) / PROBE_STRIDE;
      cx = out[1]; cy = out[2];
      des = new Uint32Array(n); stops = new Float32Array(n);
      for (let k = 0; k < n; k++) {
        const o = 3 + k * PROBE_STRIDE;
        des[k] = out[o]; stops[k] = out[o + 1];
        apps.push({ x: out[o + 2], y: out[o + 3], hd: out[o + 4], w: out[o + 5], lanes: out[o + 6], stage: 0, way: 0, cls: 0 });
      }
    } else {
      // no lane graph: an approach for each way its heads face, its stop line 2 m out in front of the light
      for (const f of facings(p)) {
        const h = (f * Math.PI) / 180;
        if (apps.some((a) => turn(a.hd, f + 180) < 30)) continue;
        apps.push({ x: p.x + Math.sin(h) * 2, y: p.y + Math.cos(h) * 2, hd: (f + 180) % 360, w: 7, lanes: 2, stage: 0, way: 0, cls: 0 });
      }
    }
    if (!apps.length) return undefined;
    // (a light placed while the answer was on its way may have made this junction's site)
    const there = this.near(cx, cy);
    if (there !== undefined) return there;
    // stages: approaches along one axis run together; a single axis stops for the pedestrians too
    const axes: number[] = [], green: number[] = [];
    for (const a of apps) {
      let k = axes.findIndex((ang) => Math.min(Math.abs((a.hd % 180) - ang), 180 - Math.abs((a.hd % 180) - ang)) < 38);
      if (k < 0) { k = axes.length; axes.push(a.hd % 180); green.push(0); }
      a.stage = k;
      green[k] = Math.max(green[k], greenFor(a.lanes));
    }
    const ped = green.length === 1;
    if (ped) green.push(14);
    const r = Math.max(4, ...apps.map((a) => Math.hypot(a.x - cx, a.y - cy) + 1));
    const cycle = green.reduce((t, g) => t + g + sig.amber + sig.allRed, 0);
    const id = hash32((Math.imul(Math.round(cx), 73856093) ^ Math.imul(Math.round(cy), 19349663)) >>> 0);
    const site: SignalSite = { id: -1 - (id & 0x3fffffff), x: cx, y: cy, r, offset: id % Math.max(1, Math.round(cycle)), stages: green, ped,
      approaches: apps, heads: [], placed: true };
    const si = sig.addSite(site);
    if (des.length) {
      const c = sig.cycle[si], timing = new Float32Array(apps.length * 3);
      apps.forEach((a, k) => timing.set([c, (((sig.greenStart(si, a.stage) - site.offset) % c) + c) % c, green[a.stage]], k * 3));
      simSignals.set(des, stops, timing);
    }
    this.own.set(si, { des, alone: !out });
    return si;
  }

  /** a light's heads on its site: each shows the approach whose traffic comes towards it, then the nearest */
  private heads(si: number, p: PolePlace, pole: number): void {
    const s = this.signals!.sites[si];
    const pick = (f: number) => {
      let best = 0, bs = Infinity;
      s.approaches.forEach((a, ai) => {
        const sc = turn(a.hd, f + 180) + Math.hypot(a.x - p.x, a.y - p.y) * 0.25;
        if (sc < bs) { bs = sc; best = ai; }
      });
      return best;
    };
    if (!s.approaches.length) return;
    if (p.signal !== 'corner') {
      s.heads.push({ x: p.x, y: p.y, hd: p.hd, a: pick(p.hd), mast: 1, sw: 0, sets: Math.max(2, Math.min(4, p.sets ?? 3)), placed: p.id });
      return;
    }
    for (const f of facings(p)) s.heads.push({ x: p.x, y: p.y, hd: f, a: pick(f), mast: 0, sw: 0, pole, placed: p.id });
  }

  /** what a placed traffic light joined, in words (its Properties) */
  describe(id: string): string {
    const sig = this.signals, si = this.held.get(id);
    if (!sig) return 'The signals have not loaded yet.';
    if (si === undefined) return 'Not on the signals yet.';
    const s = sig.sites[si], own = this.own.get(si), n = s.approaches.length, st = s.stages.length - (s.ped ? 1 : 0);
    const what = `${n} approach${n === 1 ? '' : 'es'} in ${st} stage${st === 1 ? '' : 's'}${s.ped ? ' and a stage for people crossing' : ''}`;
    if (!own) return `Joins the city's signals here (${what}). Each head shows the approach coming towards it.`;
    if (own.alone) return `Signals of its own (${what}); with street life off nothing stops for them yet.`;
    return `Signals this ${s.ped ? 'crossing' : 'junction'} (${what}): vehicles stop at its stop lines and people wait for it.`;
  }

  /** a site made for placed lights, taken away with its stop lines */
  private drop(si: number): void {
    const o = this.own.get(si);
    if (!o) return;
    simSignals.clear(o.des);
    this.signals?.removeSite(si);
    this.own.delete(si);
    for (const [id, k] of this.held) if (k === si) this.held.delete(id);
  }
}

/** the ways a light's heads face (degrees clockwise from north) */
export function facings(p: PolePlace): number[] {
  if (p.signal !== 'corner') return [p.hd];
  const n = Math.max(1, Math.min(4, p.sets ?? 2));
  return Array.from({ length: n }, (_, k) => (((p.hd + (p.faces?.[k] ?? CORNER_FACES[k])) % 360) + 360) % 360);
}
