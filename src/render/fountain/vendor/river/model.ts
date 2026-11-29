// Rivers as data: a centre path of nodes, each with its widths either side (the outer nodes), its depth, its level
// (following the ground or pinned) and whether the water falls there; and the river's own settings (how fast it
// flows, how smooth, how much foam, how clear, its banks and bed, its falls). Rocks are the world's: every river
// reacts to the ones in its water. Everything that is drawn is made from this by build.ts, in a worker, on each edit.

export interface RiverNode {
  /** the centre path (world metres, -z north) */
  x: number;
  z: number;
  /** the widths from the centre to the left and right banks (looking downstream) */
  wl: number;
  wr: number;
  /** where along the river those widths apply: how far downstream (+) or upstream (-) of the node its left and right
   *  bank handles stand (m along the centre path; absent, at the node). Between one handle and the next on a side the
   *  width eases from one to the other (spine.ts) */
  al?: number;
  ar?: number;
  /** how deep the channel is at the centre below the water */
  depth: number;
  /** the water's level here; absent, it follows the ground (and never runs uphill) */
  y?: number;
  /** a fall from this node: 'auto' where the ground drops away steeply, or forced on or off */
  fall?: 'auto' | 'on' | 'off';
  /** the flow here against the river's (1 as set) */
  speed?: number;
  /** ACCRA: a storm drain's sides, which its water mirrors (water.ts OPAQUE): on the left, where the water meets it (m
   *  from the centre), how high its rim stands over the water and how far out from the water's edge (m); the same on
   *  the right */
  walls?: [number, number, number, number, number, number];
  /** the edge a fall leaves from, for the fall nearest this node: how far downstream (+) or upstream (-) of the line
   *  square across the river where the build finds the fall the water goes over, at the left bank, the middle and the
   *  right bank (m; a curve through the three). Absent, it follows the cliff's edge */
  lip?: [number, number, number];
  /** what the bed is here (the river's own bed where absent); between two nodes one kind gives way to the next */
  bed?: BedKind;
  /** the outline of the river's end at this node (its first node: where it starts; its last: where it ends; no other
   *  node's): points across the end from its right bank (-1) to its left (1) (looking downstream; across as a share of
   *  that side's width), each how far out past the node it reaches (m: away from the river; less than 0, short of the
   *  node). The first and last are its corners, at the banks; any between shape it (smoothly through them: capOut).
   *  Absent: square across, at the node */
  cap?: [number, number][];
  /** ACCRA: the shore's length either side here (m: from the water's edge to the ground as it was; Kobina, 13 Nov 2026:
   *  "an outer node's shore length"). Absent, the river's (its taper). Eased along the river as the widths are */
  sl?: number;
  sr?: number;
}

/** a river turned to run the other way: its nodes in the opposite order, each one's left now its right (its widths
 *  and bank handles swapped, the handles' offsets along it turned round, as is a lip's shape). Its levels follow the
 *  ground from its new source; a river with falls is not to be turned (the water would climb them: the editor asks) */
export function reversed(r: River): River {
  return {
    ...r,
    nodes: r.nodes.map((n) => {
      const out: RiverNode = { ...n, wl: n.wr, wr: n.wl };
      delete out.al; delete out.ar;
      if (n.ar) out.al = -n.ar;
      if (n.al) out.ar = -n.al;
      if (n.lip) out.lip = [-n.lip[2], -n.lip[1], -n.lip[0]];
      // ACCRA: its shores swapped with its banks
      delete out.sl; delete out.sr;
      if (n.sr !== undefined) out.sl = n.sr;
      if (n.sl !== undefined) out.sr = n.sl;
      if (n.walls) out.walls = [n.walls[3], n.walls[4], n.walls[5], n.walls[0], n.walls[1], n.walls[2]]; // ACCRA: and a drain's sides
      // (an end's outline: its left now its right; still out away from the river)
      if (n.cap) out.cap = n.cap.map(([t, o]) => [-t, o] as [number, number]).reverse();
      return out;
    }).reverse(),
  };
}

/** what a river's bed is made of: gravel, sand, rounded pebbles, cobbles (fist- to head-sized stones), bare bedrock,
 *  mud, clay, or stones grown over with weed */
export type BedKind = 'gravel' | 'sand' | 'pebbles' | 'cobbles' | 'bedrock' | 'mud' | 'clay' | 'weed';
/** the kinds in the order the ground's shader knows them (a vertex carries a weight for each) */
export const BED_KINDS: BedKind[] = ['gravel', 'sand', 'pebbles', 'cobbles', 'bedrock', 'mud', 'clay', 'weed'];
/** each kind's colour seen from far off (its pattern's average: the ground's colour where the pattern has faded),
 *  and how much it stands up in lumps (m: the bed's own shape, before the river's relief setting) */
export const BEDS: Record<BedKind, { colour: [number, number, number]; relief: number }> = {
  gravel: { colour: [0.43, 0.39, 0.32], relief: 0.06 },
  sand: { colour: [0.52, 0.47, 0.37], relief: 0.035 },
  pebbles: { colour: [0.5, 0.45, 0.38], relief: 0.05 },
  cobbles: { colour: [0.38, 0.36, 0.32], relief: 0.1 },
  bedrock: { colour: [0.34, 0.33, 0.31], relief: 0.16 },
  mud: { colour: [0.22, 0.175, 0.125], relief: 0.025 },
  clay: { colour: [0.55, 0.47, 0.38], relief: 0.03 },
  weed: { colour: [0.24, 0.26, 0.14], relief: 0.09 },
};
/** the kinds as the panel lists them */
export const BED_LABELS: Record<string, BedKind> = {
  gravel: 'gravel', sand: 'sand', 'pebbles (rounded)': 'pebbles', 'cobbles (stones)': 'cobbles', bedrock: 'bedrock', 'mud (silt)': 'mud', clay: 'clay', 'weedy stones': 'weed',
};

export interface RiverSettings {
  /** flow speed (m/s) where the river is its usual width and level; faster where narrow or steep (0.02, all but still,
   *  to 5) */
  flow: number;
  /** 0 a churning surface, 1 glassy */
  smoothness: number;
  /** foam at the banks, round rocks, on rapids and below falls (0..2) */
  foam: number;
  /** how steep ground turns the water white (0 never, 1 as a mountain stream, 2 at the least slope) */
  rapids: number;
  /** clarity: how far you see into it (m to half the light) and its colour */
  clarity: number;
  tint: 'mint' | 'jade' | 'blue' | 'peat' | 'silt' | 'murky' | 'milky' | 'brackish';
  /** the banks: metres from the water's edge to the ground as it was; and the bed's shape, 0 a V, 1 flat-bottomed */
  taper: number;
  profile: number;
  /** its bed: what it is made of (each node may have its own), how long the change from one node's kind to the next
   *  takes (share of the way between them: 0.05 a line, 1 all the way), how large its stones and grains are (x) and
   *  how much it stands up in lumps (x) */
  bed: BedKind;
  bedFade: number;
  bedScale: number;
  bedRelief: number;
  /** its falls: how thick the sheet (m), how smooth (0 white water, 1 a glass sheet), how much mist and spray, and how
   *  ragged the lip (0 a cut edge, 1 rock) */
  fallThickness: number;
  fallSmoothness: number;
  fallMist: number;
  fallLip: number;
  /** its falls' sheet: how far down its glass base reaches under the white water (share of the drop: 0 its brink
   *  alone, sooner the rougher it is; 1 all the way to its foot), how much of it turns white (0 none: glass all the
   *  way; 1 as rough as it is; 2 more) and how opaque that white (x), how opaque the glass (x), and how streaked it is
   *  along the flow (x; a sheet of smoothness 1 drew its streaks white, as a comb) */
  fallGlass: number;
  fallWhite: number;
  fallWhiteOpacity: number;
  fallClear: number;
  fallStreaks: number;
  /** how far its falls throw out: x the speed the water leaves the lip at, and how much the river's own speed there
   *  sets that (1 all of it; 0 none, every fall leaving as a river running 1.5 m/s does) */
  fallThrow: number;
  fallThrowFlow: number;
  /** its surface: how long its ripples are (x the usual, 0.3..3) and how much they stand up (0 flat, 2 choppy) */
  rippleSize: number;
  ripples: number;
  /** its ripples layer by layer (x the usual, 0 none): the undulations a stride or two long that stand over the bed,
   *  the ripples a hand to a forearm long that ride the flow, the wavelets a finger long that the sun glints on; how
   *  patchy the ruffling is (0 even all over, 1 riffles with slicks of smooth water between them, 2 more so); and the
   *  rings that run out from where a fall lands */
  rippleSwell: number;
  rippleFlow: number;
  rippleFine: number;
  riffles: number;
  rippleRings: number;
  /** rough water: how high its surface heaves in lumps where the water is turbulent or fast (x; whitecaps on their
   *  crests). A calm reach has none whatever this is */
  roughWaves: number;
  /** the sun's glitter on the ripples: how much of it (0 none, 1 as the sun gives it, 3 dazzling) and how large the
   *  flashes of the far ripples are */
  glitter: number;
  sparkle: number;
  /** how milky the water is: what is suspended in it hides the bed and sends light back (0 glass-clear, 2 jade milk) */
  milk: number;
  /** how much the ripples bend what is under them (0 none, 3 a lot), and how much of the sky they reflect */
  refraction: number;
  reflection: number;
  /** how bright the web of light on its bed is (0 none, 3 bright) */
  caustics: number;
  /** leaves afloat on it (0 none, 2 many) */
  leaves: number;
  /** its foam: how large its bubbles are (x the usual), how long it lasts once made (x), and how much fine froth
   *  there is between the bubbles (0 bubbles alone, 2 thick) */
  foamSize: number;
  foamLife: number;
  foamFroth: number;
  /** where falls land in it (its plunge pools): how high the water is thrown (x), how sharply its crests fold (x),
   *  how hard the water is stirred (x), how much foam and air the falls beat into it (x), and how far the surface
   *  sinks where they land (x) */
  plungeHeight: number;
  plungeChop: number;
  plungeTurbulence: number;
  plungeFoam: number;
  plungeSink: number;
  /** a dirty river: trash afloat on it (trash.ts), in layers each built on the one before: 1 scattered evenly over all
   *  of it, 2 patches where there is more, 3 heaps drifting down whole, 4 heaps caught and staying put (on the rocks
   *  standing in it, along its banks where the water is slack, at its end). How many of them there are (0 a clean
   *  river; between two whole numbers the next coming in), each one's amount (x), and the pieces' size (x) */
  trash: number;
  trashScatter: number;
  trashPatches: number;
  trashHeaps: number;
  trashCaught: number;
  trashSize: number;
}

/** what Clay keeps on every entity (its `visible` and `locked`): whether it is in the scene at all (a hidden one is
 *  not built: no water, no channel cut, nothing to click; it is still saved) and whether the viewport may change it (a
 *  locked one is drawn and can be picked, but shows no handles). Absent: shown, and free */
export interface EntityFlags {
  visible?: boolean;
  locked?: boolean;
}
export const isShown = (e: EntityFlags): boolean => e.visible !== false;
export const isLocked = (e: EntityFlags): boolean => e.locked === true;

export interface River extends EntityFlags {
  id: string;
  name: string;
  nodes: RiverNode[];
  settings: RiverSettings;
}

/** a rock: where, its radius and how high its top stands over the ground */
export interface Rock extends EntityFlags {
  id: string;
  x: number;
  z: number;
  r: number;
  h: number;
}

export interface RiverWorld {
  rivers: River[];
  rocks: Rock[];
}

/** the world as it is built: what is hidden left out ("not in the scene", as Clay's eye means everywhere) */
export function inScene(w: RiverWorld): RiverWorld {
  return { rivers: w.rivers.filter(isShown), rocks: w.rocks.filter(isShown) };
}

export const DEFAULT_SETTINGS: RiverSettings = {
  flow: 1.2, smoothness: 0.55, foam: 1, rapids: 1, clarity: 2.2, tint: 'mint', taper: 3, profile: 0.55,
  bed: 'gravel', bedFade: 0.6, bedScale: 1, bedRelief: 1,
  fallThickness: 0.35, fallSmoothness: 0.25, fallMist: 1, fallLip: 0.8, fallGlass: 1, fallWhite: 1, fallWhiteOpacity: 1, fallClear: 1, fallStreaks: 1, fallThrow: 1, fallThrowFlow: 1,
  rippleSize: 1, ripples: 1, rippleSwell: 1, rippleFlow: 1, rippleFine: 1, riffles: 1, rippleRings: 1, roughWaves: 1, glitter: 1, sparkle: 1, milk: 0.3, refraction: 1, reflection: 1, caustics: 1, leaves: 0.5,
  foamSize: 1, foamLife: 1, foamFroth: 1, plungeHeight: 1, plungeChop: 1, plungeTurbulence: 1, plungeFoam: 1, plungeSink: 1,
  trash: 0, trashScatter: 1, trashPatches: 1, trashHeaps: 1, trashCaught: 1, trashSize: 1,
};

/** the surface settings: shader uniforms only, changed live without a rebuild (caustics are the ground's: rebuilt) */
export const SURFACE_KEYS = ['rippleSize', 'ripples', 'rippleSwell', 'rippleFlow', 'rippleFine', 'riffles', 'rippleRings', 'roughWaves', 'glitter', 'sparkle', 'milk', 'refraction', 'reflection', 'leaves', 'smoothness', 'clarity', 'tint',
  'foamSize', 'foamLife', 'foamFroth', 'plungeHeight', 'plungeChop', 'plungeTurbulence', 'plungeFoam', 'plungeSink'] as const;

type RGB = [number, number, number];
/** the colour of water by tint: how it takes light per metre (r, g, b), and what it scatters back; and as a fall: the
 *  colour its glass sheet gives what is seen through it, how much of the sheet is its own murk (0 clear glass, 1 all
 *  its scattered colour), and the colour of its white water and foam (a muddy river's froth is tan) */
export interface Tint { absorb: RGB; scatter: RGB; sheet: RGB; murk: number; foam: RGB }
const CLEAR_SHEET: RGB = [0.78, 0.92, 0.86];
export const TINTS: Record<RiverSettings['tint'], Tint> = {
  // (a clear stream over pale pebbles: red goes first, then a little blue; light scattered in it reads mint)
  mint: { absorb: [0.46, 0.055, 0.085], scatter: [0.05, 0.15, 0.12], sheet: CLEAR_SHEET, murk: 0, foam: [1, 1, 1] },
  jade: { absorb: [0.42, 0.075, 0.12], scatter: [0.035, 0.12, 0.085], sheet: CLEAR_SHEET, murk: 0, foam: [1, 1, 1] },
  blue: { absorb: [0.38, 0.06, 0.035], scatter: [0.03, 0.09, 0.13], sheet: CLEAR_SHEET, murk: 0, foam: [1, 1, 1] },
  // (tea-coloured from the bog: clear but brown, its foam cream)
  peat: { absorb: [0.35, 0.42, 0.7], scatter: [0.08, 0.05, 0.02], sheet: [0.86, 0.62, 0.36], murk: 0.1, foam: [1, 0.93, 0.8] },
  silt: { absorb: [0.55, 0.45, 0.42], scatter: [0.14, 0.12, 0.08], sheet: [0.84, 0.8, 0.68], murk: 0.3, foam: [0.97, 0.94, 0.87] },
  // (a river in spate or a lowland one, thick with mud: the bed gone within half a metre, the colour of milky coffee,
  // its froth tan)
  murky: { absorb: [3.2, 3.8, 4.6], scatter: [0.12, 0.085, 0.048], sheet: [0.6, 0.44, 0.27], murk: 0.75, foam: [0.88, 0.76, 0.58] },
  // (fine clay held in it: pale and opaque, the colour of tea with milk; it scatters back far more than it takes)
  milky: { absorb: [2.2, 2.5, 3.1], scatter: [0.4, 0.31, 0.21], sheet: [0.8, 0.68, 0.52], murk: 0.7, foam: [0.96, 0.91, 0.82] },
  // (where a river meets the sea: olive, clouded, a metre or two to see through)
  brackish: { absorb: [0.95, 0.5, 0.95], scatter: [0.075, 0.095, 0.05], sheet: [0.72, 0.8, 0.6], murk: 0.3, foam: [0.96, 0.96, 0.87] },
};
/** the tints as the panel lists them */
export const TINT_LABELS: Record<string, RiverSettings['tint']> = {
  mint: 'mint', jade: 'jade', blue: 'blue', 'peat (tea)': 'peat', silt: 'silt', 'murky brown': 'murky', 'milky brown': 'milky', brackish: 'brackish',
};

let seq = 0;
export const newId = (p: string) => `${p}${Date.now().toString(36)}${(seq++).toString(36)}`;

const node = (x: number, z: number, w: number, depth: number, extra: Partial<RiverNode> = {}): RiverNode => ({ x, z, wl: w, wr: w, depth, ...extra });

/** the world the page starts with: a river across a plateau that falls 15 m off its cliff into a plunge pool and runs
 *  on down the valley; a brook from the hills to the east that drops into it; rocks in both */
export function defaultWorld(): RiverWorld {
  return {
    rivers: [
      {
        id: 'r-main', name: 'River',
        nodes: [
          node(-6, -128, 4.2, 0.9), node(4, -96, 4.6, 1.0, { bed: 'pebbles' }), node(-3, -62, 5.2, 0.9, { bed: 'cobbles' }), node(2, -34, 5.4, 0.8),
          node(0, -17, 5.2, 0.7, { bed: 'bedrock' }), node(0, -9.2, 5.0, 0.45, { fall: 'on', bed: 'bedrock' }),
          node(0, -3.5, 8.6, 3.2, { bed: 'cobbles' }), node(-1, 3.5, 9.2, 2.6, { bed: 'cobbles' }), node(2, 12, 4.4, 1.1, { bed: 'pebbles' }), node(-2, 30, 3.8, 0.9),
          node(4, 52, 3.6, 0.9), node(-3, 78, 4.0, 1.0, { bed: 'sand' }), node(3, 108, 3.6, 0.8, { bed: 'sand' }), node(0, 140, 3.8, 0.8, { bed: 'mud' }),
        ],
        settings: { ...DEFAULT_SETTINGS },
      },
      {
        // across the plateau from the east and over the cliff into the river's plunge pool
        id: 'r-brook', name: 'Brook',
        nodes: [node(54, -48, 1.2, 0.4, { bed: 'weed' }), node(40, -35, 1.4, 0.45), node(27, -22, 1.6, 0.5), node(17.5, -13, 1.7, 0.5), node(12.2, -8.4, 1.7, 0.45), node(7.5, -3.6, 1.7, 0.45)],
        settings: { ...DEFAULT_SETTINGS, flow: 1.4, smoothness: 0.4, rapids: 1.4, fallThickness: 0.12, fallSmoothness: 0.2, fallMist: 0.7, bed: 'pebbles' },
      },
      {
        // from the hills to the east: off the far end of the cliff, then down the valley to join the river
        id: 'r-creek', name: 'Creek',
        nodes: [node(92, 38, 1.4, 0.4, { bed: 'clay' }), node(70, 44, 1.6, 0.45), node(48, 36, 1.9, 0.5), node(28, 30, 2.1, 0.5), node(9, 27, 2.0, 0.45), node(2, 26, 2.0, 0.45)],
        settings: { ...DEFAULT_SETTINGS, flow: 1.6, smoothness: 0.4, rapids: 1.4, fallThickness: 0.12, fallSmoothness: 0.15, bed: 'sand' },
      },
    ],
    rocks: [
      // in the river on the plateau: a few standing out of it, some just under
      { id: 'k1', x: 1.5, z: -48, r: 0.9, h: 1.6 }, { id: 'k2', x: -2.8, z: -40, r: 0.7, h: 1.2 }, { id: 'k3', x: 2.6, z: -26, r: 0.6, h: 1.1 },
      { id: 'k4', x: -1.2, z: -72, r: 1.1, h: 1.9 }, { id: 'k5', x: 3.0, z: -84, r: 0.6, h: 0.8 }, { id: 'k6', x: -3.4, z: -21, r: 0.5, h: 0.9 },
      // at the pool and down the valley
      { id: 'k7', x: 6.5, z: 2, r: 1.2, h: 2.2 }, { id: 'k8', x: -1.5, z: 19, r: 0.8, h: 1.4 }, { id: 'k9', x: 2.2, z: 24, r: 0.55, h: 1.0 },
      { id: 'k10', x: -3.6, z: 40, r: 0.9, h: 1.5 }, { id: 'k11', x: 2.4, z: 47, r: 0.6, h: 1.1 }, { id: 'k12', x: 0.4, z: 64, r: 0.75, h: 1.3 },
      { id: 'k13', x: 5.0, z: 92, r: 0.7, h: 1.2 }, { id: 'k14', x: -1.0, z: 98, r: 0.5, h: 0.9 },
      // in the brook
      { id: 'k15', x: 58, z: 41, r: 0.45, h: 0.8 }, { id: 'k16', x: 38, z: 33, r: 0.5, h: 0.9 }, { id: 'k17', x: 76, z: 43, r: 0.4, h: 0.7 },
      { id: 'k18', x: 33, z: -28, r: 0.45, h: 0.8 }, { id: 'k19', x: 21, z: -17, r: 0.4, h: 0.7 },
    ],
  };
}
