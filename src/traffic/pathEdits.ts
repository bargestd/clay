// The street paths as edited in the world editor (src/editor/modules/streetPaths.tsx; Kobina, 9 Dec 2026): what is kept
// in world.json `paths`, and its form for the simulation (wasm/accra-sim/src/edits.rs, keep the records in step). The
// city's lane graph (pipeline traffic.py -> traffic.bin) is never written: these are laid over it each time the street
// life starts and whenever one changes.
//
// A section of the city's is found by its key (where its two ends and its middle point were), a junction and a walking
// spot by where they were, so an edit still finds its place after the pipeline makes the lane graph again.

/** a section's key: its first end, its last end and its middle point (m, east and north), as the simulation reports it */
export type PathKey = [number, number, number, number, number, number];

/** a road section changed (anything left out is as the city has it) */
export interface PathEdgeEdit {
  k: PathKey;
  /** runs the other way from the city's (its first end is the key's last) */
  rev?: boolean;
  /** lanes along its way and back (0 back: one way) */
  lf?: number; lb?: number;
  /** its standing where roads meet (traffic.py's classes: 0 motorway .. 11 residential, 12 living street, 13 service) */
  cls?: number;
  /** half its carriageway's width (m) */
  hw?: number;
  /** its sidewalks' widths left and right of its way (m, 0: none) */
  swl?: number; swr?: number;
  /** nobody walks its left or right side */
  noWalkL?: boolean; noWalkR?: boolean;
  /** taken out: nobody drives or walks it */
  off?: boolean;
  /** where its stop lines are, metres along each way (only where it has lights) */
  stop0?: number; stop1?: number;
  /** its marked crossings, metres along it (all of them, when set) */
  cross?: number[];
  /** its line between its ends (all of it, when set) */
  mid?: [number, number][];
  /** where people walk on each side, left and right of its way: the nearest and farthest they keep from its centre line
   *  (m; null: as the simulation finds it) */
  wb?: [[number, number] | null, [number, number] | null];
  /** where nobody crosses it: 1 at its first end's junction, 2 at its last's, 4 anywhere along it (the few who do) */
  nocross?: number;
}

/** a lane's own line (where vehicles in it drive): its section, its way (0 along the section as it runs now, 1 back),
 *  the lane (0 the innermost), and the points its middle runs through (m, east and north), in its way */
export interface PathLaneEdit { k: PathKey; d: number; lane: number; pts: [number, number][] }

/** a turn through a junction vehicles may not take: from a section's way into another's */
export interface PathTurnEdit { a: PathKey; ad: number; b: PathKey; bd: number }

/** a junction moved: where it was, and where it is */
export interface PathNodeEdit { k: [number, number]; x: number; y: number }

/** a section drawn in the editor: for vehicles, or for people only (no lanes) */
export interface PathAdded {
  id: string;
  /** a project's own road (the Cars pack): what it is called, and whether it is hidden (nothing drives it then) */
  name?: string; hidden?: boolean;
  lf: number; lb: number; cls: number; hw: number;
  swl: number; swr: number;
  noWalkL?: boolean; noWalkR?: boolean;
  cross?: number[];
  wb?: [[number, number] | null, [number, number] | null];
  nocross?: number;
  /** how a project's own road is seen (src/roads/own/road.ts says what each is until it is set): what it is made of and how it has aged
   *  (src/roads/look.ts), its kerbs and footways (src/roads/sides.ts), its lines, its corners' radius (m). Nothing of it in the simulation */
  look?: Record<string, unknown>; sides?: { l: unknown; r: unknown }; lines?: { centre?: 'dashed' | 'solid' | 'double' | 'none'; edges?: boolean }; corner?: number;
  /** its points from end to end (m, east and north): an end near a junction joins it, near a road's middle splits it */
  pts: [number, number][];
}

/** a walking spot away from the roads (a market, a yard): moved, added (no k) or taken out */
export interface PathSpot {
  k?: [number, number];
  x: number; y: number;
  /** 0 grass, 1 beach, 2 market or bus station, 3 a school's, a church's or a car park's yard, 4 a home's yard (none: as
   *  it is; a new one's: a market's) */
  kind?: number;
  gone?: boolean;
}

/** a link people walk between two walking spots (where they are now), added or taken out */
export interface PathLink { a: [number, number]; b: [number, number]; gone?: boolean }

export interface PathEdits {
  edges?: PathEdgeEdit[];
  nodes?: PathNodeEdit[];
  added?: PathAdded[];
  spots?: PathSpot[];
  links?: PathLink[];
  lanes?: PathLaneEdit[];
  turns?: PathTurnEdit[];
}

export const OP = { node: 1, edge: 2, add: 3, spot: 4, link: 5, lane: 6, turn: 7 } as const;

/** a section's walking bands and where nobody crosses, as a record has them */
const bandsOf = (wb: PathEdgeEdit['wb'], nocross: number | undefined): number[] =>
  [wb?.[0]?.[0] ?? NaN, wb?.[0]?.[1] ?? NaN, wb?.[1]?.[0] ?? NaN, wb?.[1]?.[1] ?? NaN, nocross ?? NaN];

const opt = (v: number | undefined): number => (v === undefined ? NaN : v);
const flag = (v: boolean | undefined): number => (v === undefined ? NaN : v ? 1 : 0);

/** The edits as the simulation reads them: city sections first, then the drawn ones, junctions, spots and links (the
 *  order edits.rs lays them in anyway). `order` gets, per record, what it is: [kind, index in its list]. */
export function encodePaths(p: PathEdits | undefined, order?: [keyof PathEdits, number][]): Float32Array {
  const out: number[] = [];
  if (!p) return new Float32Array(0);
  (p.edges ?? []).forEach((e, i) => {
    order?.push(['edges', i]);
    out.push(OP.edge, ...e.k, e.rev ? 1 : 0, opt(e.lf), opt(e.lb), opt(e.cls), opt(e.hw), opt(e.swl), opt(e.swr),
      flag(e.noWalkL), flag(e.noWalkR), e.off ? 1 : 0, opt(e.stop0), opt(e.stop1), ...bandsOf(e.wb, e.nocross));
    if (e.cross) out.push(e.cross.length, ...e.cross); else out.push(NaN);
    if (e.mid) { out.push(e.mid.length); for (const [x, y] of e.mid) out.push(x, y); } else out.push(NaN);
  });
  (p.added ?? []).forEach((a, i) => {
    if (a.pts.length < 2) return;
    order?.push(['added', i]);
    out.push(OP.add, a.lf, a.lb, a.cls, a.hw, a.swl, a.swr, a.noWalkL ? 1 : 0, a.noWalkR ? 1 : 0, ...bandsOf(a.wb, a.nocross));
    out.push(a.cross?.length ?? 0, ...(a.cross ?? []));
    out.push(a.pts.length);
    for (const [x, y] of a.pts) out.push(x, y);
  });
  (p.nodes ?? []).forEach((n, i) => {
    order?.push(['nodes', i]);
    out.push(OP.node, n.k[0], n.k[1], n.x, n.y);
  });
  (p.spots ?? []).forEach((s, i) => {
    order?.push(['spots', i]);
    out.push(OP.spot, s.k ? s.k[0] : NaN, s.k ? s.k[1] : NaN, s.x, s.y, opt(s.kind), s.gone ? 1 : 0);
  });
  (p.links ?? []).forEach((l, i) => {
    order?.push(['links', i]);
    out.push(OP.link, l.a[0], l.a[1], l.b[0], l.b[1], l.gone ? 1 : 0);
  });
  (p.lanes ?? []).forEach((l, i) => {
    order?.push(['lanes', i]);
    out.push(OP.lane, ...l.k, l.d, l.lane, l.pts.length);
    for (const [x, y] of l.pts) out.push(x, y);
  });
  (p.turns ?? []).forEach((t, i) => {
    order?.push(['turns', i]);
    out.push(OP.turn, ...t.a, t.ad, ...t.b, t.bd, 1);
  });
  return Float32Array.from(out);
}

export const isEmptyPaths = (p: PathEdits | undefined): boolean =>
  !p || !(p.edges?.length || p.nodes?.length || p.added?.length || p.spots?.length || p.links?.length || p.lanes?.length || p.turns?.length);

// ---- the lane graph near a point as the simulation reports it (lib.rs paths_near, edits.rs paths_near)

export interface NearSection {
  /** the section's index in the simulation now (changes when edits are applied), its ends' junctions */
  e: number; a: number; b: number;
  flags: number; cls: number; lf: number; lb: number; hw: number; sh: number; swl: number; swr: number; nowalk: number;
  /** its lights at the end of each way (-1: none) and their stop lines (m along that way) */
  sig: [number, number]; stop: [number, number];
  key: PathKey;
  /** -1 the city's, k: the k-th drawn one, -2 a piece of one split by a drawn one */
  origin: number;
  len: number;
  cross: number[];
  /** its points: x, y, height (NaN: on the ground) */
  pts: Float32Array;
  /** its lights now, along and back: -1 none, 0 red, 1 amber, 2 green */
  light: [number, number];
}
export interface NearSpot { k: number; x: number; y: number; kind: number; links: number[] }
/** a node of the sections near: where it is, its key, how many roads meet there, its radius (walkers turn its corners
 *  that far out: wasm/accra-sim ped.rs corner) */
export interface NearNode { n: number; x: number; y: number; kx: number; ky: number; degree: number; rad: number }
/** a lane as vehicles drive it (wasm/accra-sim pathgeom.rs): its section and way, the lane, whether its line is
 *  edited, the nodes it is edited by and its line (x y z each; z NaN: on the ground; -1000 and a little: that much over
 *  the ground, as every height of these layers), in its way */
export interface NearLane { e: number; d: number; lane: number; edited: boolean; nodes: Float32Array; line: Float32Array }
/** a turn through junction `n`: from lane `lane` of section `e`'s way `d` into lane `lane2` of `e2`'s way `d2`, its
 *  curve; `off`: vehicles may not take it */
export interface NearTurn { n: number; e: number; d: number; lane: number; e2: number; d2: number; lane2: number; off: boolean; line: Float32Array }
/** one side's walking band (0 left, 1 right): the nearest and farthest walkers keep from the centre line, edited or
 *  not, its edges' nodes (nearest's, farthest's) and lines */
export interface NearWalk { e: number; side: number; lo: number; hi: number; edited: boolean; nodes: [Float32Array, Float32Array]; lines: [Float32Array, Float32Array] }
/** where people cross: 0 at a junction's corner (which: the section's end there), 1 a marked crossing (which: its
 *  index), 2 where a few cross anywhere (which: metres along); off: nobody crosses there; from one side to the other */
export interface NearCross { kind: number; e: number; which: number; off: boolean; a: [number, number, number]; b: [number, number, number] }
export interface NearPaths { sections: NearSection[]; spots: NearSpot[]; nodes: NearNode[]; lanes: NearLane[]; turns: NearTurn[]; walks: NearWalk[]; crossings: NearCross[] }

/** the layers the simulation is asked for (pathgeom.rs G_*) */
export const G = { lanes: 1, turns: 2, walks: 4, cross: 8, any: 16 } as const;

/** the flag bits of a section (wasm/accra-sim graph.rs) the editor reads */
export const F_ONEWAY = 1;

/** An answer read as it is asked for (the page reads none of it unless a panel, a pick or a row wants it: the lines
 *  themselves are made in the worker, wasm/accra-sim pathlines.rs): its sections, spots and junctions on the first look
 *  at any of them, its layers on the first look at those. Their points are views on the answer, not copies. */
export function decodeNear(d: Float32Array): NearPaths {
  let head: ReturnType<typeof readHead> | null = null, lay: ReturnType<typeof readLayers> | null = null;
  const H = () => (head ??= readHead(d));
  const L = () => (lay ??= readLayers(d, H().at));
  return {
    get sections() { return H().sections; }, get spots() { return H().spots; }, get nodes() { return H().nodes; },
    get lanes() { return L().lanes; }, get turns() { return L().turns; }, get walks() { return L().walks; }, get crossings() { return L().crossings; },
  };
}

function readHead(d: Float32Array): { sections: NearSection[]; spots: NearSpot[]; nodes: NearNode[]; at: number } {
  const sections: NearSection[] = [], spots: NearSpot[] = [], nodes: NearNode[] = [];
  if (!d.length) return { sections, spots, nodes, at: 0 };
  let o = 0;
  const n = d[o++];
  for (let i = 0; i < n; i++) {
    const nc = d[o + 24], np = d[o + 25 + nc];
    sections.push({
      e: d[o], a: d[o + 1], b: d[o + 2], flags: d[o + 3], cls: d[o + 4], lf: d[o + 5], lb: d[o + 6], hw: d[o + 7], sh: d[o + 8],
      swl: d[o + 9], swr: d[o + 10], nowalk: d[o + 11], sig: [d[o + 12], d[o + 14]], stop: [d[o + 13], d[o + 15]],
      key: [d[o + 16], d[o + 17], d[o + 18], d[o + 19], d[o + 20], d[o + 21]], origin: d[o + 22], len: d[o + 23],
      cross: Array.from(d.subarray(o + 25, o + 25 + nc)), pts: d.subarray(o + 26 + nc, o + 26 + nc + 3 * np), light: [-1, -1],
    });
    o += 26 + nc + 3 * np;
  }
  const ns = d[o++];
  for (let i = 0; i < ns; i++) {
    const nl = d[o + 4];
    spots.push({ k: d[o], x: d[o + 1], y: d[o + 2], kind: d[o + 3], links: Array.from(d.subarray(o + 5, o + 5 + nl)) });
    o += 5 + nl;
  }
  const nn = d[o++];
  for (let i = 0; i < nn; i++) {
    nodes.push({ n: d[o], x: d[o + 1], y: d[o + 2], kx: d[o + 3], ky: d[o + 4], degree: d[o + 5], rad: d[o + 6] });
    o += 7;
  }
  // (the lights' state, appended by lib.rs)
  const nl = d[o++];
  for (let i = 0; i < nl / 2 && i < sections.length; i++) sections[i].light = [d[o + 2 * i], d[o + 2 * i + 1]];
  o += nl;
  return { sections, spots, nodes, at: o };
}

function readLayers(d: Float32Array, at: number): { lanes: NearLane[]; turns: NearTurn[]; walks: NearWalk[]; crossings: NearCross[] } {
  const lanes: NearLane[] = [], turns: NearTurn[] = [], walks: NearWalk[] = [], crossings: NearCross[] = [];
  let o = at;
  if (o >= d.length) return { lanes, turns, walks, crossings };
  // (the drawn layers: pathgeom.rs)
  const pts = (n: number): Float32Array => { const a = d.subarray(o, o + 3 * n); o += 3 * n; return a; };
  for (let i = 0, n = d[o++]; i < n; i++) {
    const e = d[o], dd = d[o + 1], lane = d[o + 2], edited = d[o + 3] > 0.5;
    o += 4;
    const nodes = pts(d[o++]);
    const line = pts(d[o++]);
    lanes.push({ e, d: dd, lane, edited, nodes, line });
  }
  for (let i = 0, n = d[o++]; i < n; i++) {
    const t = { n: d[o], e: d[o + 1], d: d[o + 2], lane: d[o + 3], e2: d[o + 4], d2: d[o + 5], lane2: d[o + 6], off: d[o + 7] > 0.5 };
    o += 8;
    turns.push({ ...t, line: pts(d[o++]) });
  }
  for (let i = 0, n = d[o++]; i < n; i++) {
    const w = { e: d[o], side: d[o + 1], lo: d[o + 2], hi: d[o + 3], edited: d[o + 4] > 0.5 };
    o += 5;
    const nn = d[o++], n0 = pts(nn), n1 = pts(nn), np = d[o++], l0 = pts(np), l1 = pts(np);
    walks.push({ ...w, nodes: [n0, n1], lines: [l0, l1] });
  }
  for (let i = 0, n = d[o++]; i < n; i++) {
    crossings.push({ kind: d[o], e: d[o + 1], which: d[o + 2], off: d[o + 3] > 0.5, a: [d[o + 4], d[o + 5], d[o + 6]], b: [d[o + 7], d[o + 8], d[o + 9]] });
    o += 10;
  }
  return { lanes, turns, walks, crossings };
}
