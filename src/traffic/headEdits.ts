// The city's traffic lights as the editor changed them (world.json `heads`; Kobina, 24 Oct 2026: "some traffic lights
// aren't well placed ... I should be able to delete any instance"): a signal site's heads from signals.json moved,
// turned or taken out, by "site id:head index" (the head's index among the site's heads in signals.json). The heads a
// placed light added (src/traffic/placedPoles.ts) are left as they are, after the city's.
// A junction whose city heads are all taken out (Kobina deleting its lights: it should have none) signals nothing more:
// its stop lines in the simulation are turned off (the junction and what enters it found as for a placed light:
// simSignals.probe), so vehicles and people cross it as an unsignalled junction, and a light placed there later makes a
// site of its own. A head brought back turns them on again.
// Cost: work on an edit (the sites with edits, a probe message for a junction turned off or on); nothing a frame.
import type { FurnEdit } from '../data/worldEdits';
import { PROBE_STRIDE, simSignals } from './simSignals';
import type { SignalHead, Signals } from './signals';

/** a site's heads as the poles that carry them, as src/traffic/signalPoles.ts stands them: a mast each, and posts (heads
 *  with one pole number, or the city's within 2.5 m of each other, four at most); indices into `heads` */
export function poleGroups(heads: readonly SignalHead[]): { mast: boolean; heads: number[] }[] {
  const out: { mast: boolean; heads: number[] }[] = [], posts: { key?: number; x: number; y: number; heads: number[] }[] = [];
  heads.forEach((h, k) => {
    if (h.mast) { out.push({ mast: true, heads: [k] }); return; }
    let p = h.pole !== undefined ? posts.find((c) => c.key === h.pole)
      : posts.find((c) => c.key === undefined && c.heads.length < 4 && Math.hypot(c.x - h.x, c.y - h.y) < 2.5);
    if (!p) {
      p = { key: h.pole, x: h.x, y: h.y, heads: [] };
      posts.push(p);
      out.push({ mast: false, heads: p.heads });
    }
    p.heads.push(k);
  });
  return out;
}

export class HeadEdits {
  /** each city site's heads as signals.json has them (kept the first time edits are applied), by site index */
  private readonly orig = new Map<number, SignalHead[]>();
  /** sites turned off, and the directed edges whose stop lines were turned off with them (null: asked, no answer yet) */
  private readonly offSites = new Map<number, Uint32Array | null>();
  private edits: Record<string, FurnEdit> = {};

  constructor(private readonly signals: Signals) {
    // (the lane graph in: the junctions turned off before it came are turned off in it)
    simSignals.onAttach(() => { for (const si of this.offSites.keys()) this.switchSim(si, true); });
  }

  /** a city site's heads as signals.json has them */
  original(si: number): readonly SignalHead[] {
    const s = this.signals.sites[si];
    return this.orig.get(si) ?? (s && !s.placed ? s.heads.filter((h) => !h.placed) : []);
  }

  /** the edit of a city head ("site id:head index") */
  edit(siteId: number, k: number): FurnEdit | undefined { return this.edits[`${siteId}:${k}`]; }

  /** the edits as world.json has them now (each change) */
  apply(edits: Record<string, FurnEdit>): void {
    this.edits = edits;
    const sig = this.signals, touched = new Set<number>();
    for (const key of Object.keys(edits)) { const id = Number(key.slice(0, key.indexOf(':'))); touched.add(id); }
    sig.sites.forEach((s, si) => {
      if (s.placed || s.dead) return;
      if (!this.orig.has(si)) {
        if (!touched.has(s.id)) return;
        this.orig.set(si, s.heads.filter((h) => !h.placed));
      }
      const o = this.orig.get(si)!, city: SignalHead[] = [];
      o.forEach((h, k) => {
        const e = edits[`${s.id}:${k}`];
        if (e?.hidden) return;
        city.push(e && (e.x !== undefined || e.hd !== undefined) ? { ...h, x: e.x ?? h.x, y: e.y ?? h.y, hd: e.hd ?? h.hd } : h);
      });
      s.heads = [...city, ...s.heads.filter((h) => h.placed)];
      const off = o.length > 0 && city.length === 0;
      if (off !== !!s.off) {
        s.off = off || undefined;
        if (off) this.offSites.set(si, null);
        this.switchSim(si, off);
      }
    });
    sig.touch();
  }

  /** a site's stop lines in the simulation turned off or on: the junction there found as a placed light's is */
  private switchSim(si: number, off: boolean): void {
    const s = this.signals.sites[si];
    if (!simSignals.ready) return;
    const des = this.offSites.get(si);
    if (!off) {
      if (des) simSignals.off(des, false);
      this.offSites.delete(si);
      return;
    }
    void simSignals.probe(s.x, s.y, Math.max(20, s.r + 10)).then((out) => {
      if (!out || out.length <= 3 || !this.offSites.has(si) || !s.off) return;
      const n = (out.length - 3) / PROBE_STRIDE, d = new Uint32Array(n);
      for (let k = 0; k < n; k++) d[k] = out[3 + k * PROBE_STRIDE];
      this.offSites.set(si, d);
      simSignals.off(d, true);
    });
  }

  /** whether a city site signals nothing now (its heads all taken out) */
  isOff(si: number): boolean { return !!this.signals.sites[si]?.off; }
}
