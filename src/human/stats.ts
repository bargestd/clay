// Adam's lines for Clay's profilers (PROMPT §11.1: "add Adam's lines to the existing profilers
// (tools/npc/lifeprof.mjs, perf-measure) rather than building a new panel"): people by level, the bake queue, triangles
// by level, the skinning's share of the frame, texture bytes. Clay's profilers are Clay's (read only until Phase 12):
// the crowd's runtime fills a CrowdStats, the integration hands it to lifeprof as `life.human`, and these are the lines
// it prints; until then tools/human/crowd_bench.mjs prints them for Adam's own crowd.

export interface CrowdStats {
  preset: string;
  /** people drawn at each level (close: a unique bake each, within lifeClose) */
  people: { close: number; near: number; middle: number; far: number };
  /** the worker's bakes: waiting, done; the median bake (ms in the worker); the variants' load (ms, wall) */
  bake: { queued: number; done: number; p50Ms: number; loadMs: number };
  /** triangles drawn at each level, all people */
  triangles: { near: number; middle: number; far: number };
  /** draws (a variant a level in view) */
  draws: number;
  /** the skinning's share of the people's GPU time (0..1): the frame skinned against the rest pose */
  skinningShare: number;
  /** GPU bytes: the identity row's basis (at the preset's k) and rows, the clip texture */
  textureBytes: { identity: number; rows: number; clip: number };
}

const mb = (b: number) => `${(b / 1e6).toFixed(2)} MB`;
const k = (n: number) => (n >= 1e4 ? `${(n / 1e3).toFixed(0)}k` : n.toLocaleString('en'));

/** the profiler's lines, lifeprof's style: a label, then the figures */
export function crowdLines(s: CrowdStats): string[] {
  const p = s.people, t = s.triangles, b = s.textureBytes;
  return [
    `human people   close ${p.close} · near ${p.near} · middle ${p.middle} · far ${p.far}`,
    `human bakes    queued ${s.bake.queued} · done ${s.bake.done} · p50 ${s.bake.p50Ms.toFixed(1)} ms in the worker · load ${s.bake.loadMs.toFixed(0)} ms`,
    `human tris     near ${k(t.near)} · middle ${k(t.middle)} · far ${k(t.far)} · ${s.draws} draws`,
    `human skinning ${(s.skinningShare * 100).toFixed(0)}% of the people's GPU time`,
    `human textures identity ${mb(b.identity)} · rows ${mb(b.rows)} · clip ${mb(b.clip)}`,
  ];
}
