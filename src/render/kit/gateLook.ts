// What a compound gate looks like, as one number (Kobina, 6 Nov 2026, fifteen Street View pictures of Accra's gates:
// "the house gates we have are limited and miss the flavours of gates that are actually popular in ghana. the container
// style corrugation, the bevel plates, the double and single gable tops, arch tops, the single gate option (stand alone
// or inset), also gate width settings, and color ways. sliding or hinge options etc."). Shared by the walls job (which
// picks a city gate's look and cuts its opening), the models (src/render/kit/gates.ts), the renderer
// (src/render/gates.ts) and the editor's Properties (src/editor/panels/gate.tsx). No three.js here: the workers read it.
//
// A look packs into 15 bits (a gate record's float holds it exactly):
//   body 4 bits    what fills the leaves (GATE_BODIES)
//   top 3          the leaves' top edge (GATE_TOPS)
//   crest 3        what stands on that edge (GATE_CRESTS)
//   single 1       one leaf across the opening instead of a pair
//   door 3         a door for people: none, in a leaf, or beside the gate in its own opening (GATE_DOORS)
//   slide 1        sliding on a track instead of hung on hinges

/** what fills the leaves; the first nine from his pictures, the last five the gates the city had before */
export const GATE_BODIES = [
  'Bevel plates',              // 0  raised square plates in a grid, ribbed strips between groups (pictures 1, 2, 6)
  'Container, X plates',       // 1  container corrugation between bands of pyramid plates (3, 5)
  'Container, hip plates',     // 2  the same with long hipped plates (13)
  'Container, diamonds',       // 3  corrugation between plain bands with diamonds in the trim colour (15)
  'Fine ribs and bolster',     // 4  fine ribbing, a rolled bolster rail, big plates below, sloped plates above (14)
  'Straps and rings',          // 5  flat bars on sheet, a band of rings, plates below, scrolls (10, 11)
  'Louvres and motifs',        // 6  louvred bands, a diamond-mesh middle with rings, bars and plaques in the trim (4)
  'Timber and scrolls',        // 7  timber boards in a steel frame, scroll windows in the trim colour (9)
  'Curved sheet',              // 8  sheet with curved bars under a wave, long pull handles in the trim (12)
  'Sheet panels',              // 9  (the old ones) framed sheet, a mid rail, beading round each panel
  'Bars over sheet',           // 10 sheet up to a mid rail, square bars above with spear points
  'Spear bars',                // 11 open bars from the bottom rail up through the top, spear points
  'Ribbed sheet',              // 12 a frame clad in box-profile sheet
  'Grille',                    // 13 Ghana's burglar-proof lattice of flats
] as const;
export const GATE_TOPS = ['Flat', 'Gable', 'Double gable', 'Arch', 'Double arch', 'Wave'] as const;
export const GATE_CRESTS = ['None', 'Rods', 'Spears', 'Crosses', 'Spikes', 'Curls'] as const;
export const GATE_DOORS = ['None', 'In the left leaf', 'In the right leaf', 'Beside, on the left', 'Beside, on the right'] as const;
/** bodies whose own bars carry their points (no crest needed over them), and those mostly air */
export const BODY_POINTED = new Set([10, 11]);
export const BODY_OPEN = new Set([10, 11, 13]);

export interface GateLook { body: number; top: number; crest: number; single: boolean; door: number; slide: boolean }

export function packLook(l: GateLook): number {
  return (l.body & 15) | ((l.top & 7) << 4) | ((l.crest & 7) << 7) | ((l.single ? 1 : 0) << 10) | ((l.door & 7) << 11) | ((l.slide ? 1 : 0) << 14);
}
export function unpackLook(v: number): GateLook {
  const n = v | 0;
  return { body: Math.min(n & 15, GATE_BODIES.length - 1), top: Math.min((n >> 4) & 7, GATE_TOPS.length - 1), crest: Math.min((n >> 7) & 7, GATE_CRESTS.length - 1),
    single: ((n >> 10) & 1) === 1, door: Math.min((n >> 11) & 7, GATE_DOORS.length - 1), slide: ((n >> 14) & 1) === 1 };
}

/** the old styles (world.json edits saved before 6 Nov 2026 carry `style`), as looks */
const OLD: GateLook[] = [
  { body: 9, top: 0, crest: 0, single: false, door: 0, slide: false },
  { body: 10, top: 0, crest: 0, single: false, door: 0, slide: false },
  { body: 11, top: 0, crest: 0, single: false, door: 0, slide: false },
  { body: 12, top: 0, crest: 0, single: false, door: 0, slide: false },
  { body: 9, top: 0, crest: 0, single: false, door: 2, slide: false },
  { body: 13, top: 0, crest: 0, single: false, door: 0, slide: false },
  { body: 10, top: 3, crest: 0, single: false, door: 0, slide: false },
  { body: 10, top: 0, crest: 0, single: true, door: 0, slide: true },
];
export const lookOfStyle = (style: number): number => packLook(OLD[Math.max(0, Math.min(OLD.length - 1, style | 0))]);

// ------------------------------------------------------------------ sizes the walls job, the models and the renderer share
/** a pier's width (the walls job builds them, src/gen/walls.ts), how far its cap's top stands over the gate's height,
 *  how far its middle stands in from the opening's end */
export const PIER_W = 0.4, PIER_TOP = 0.32, PIER_IN = 0.06;
/** a door beside the gate: its leaf's width, and how much longer the opening is for it and its third pier (m) */
export const BESIDE_W = 1.0, BESIDE_EXTRA = BESIDE_W + 0.4;
/** the leaves' span between the piers' faces, for an opening `w` wide (the pack's gap: pier middles PIER_IN in) */
export const leafSpan = (w: number): number => Math.max(0.6, w - 2 * (PIER_IN + PIER_W / 2));
/** the side a door beside the gate is on, along the model's +x: left as seen from the street is +x (the model's street
 *  face is towards -Z), so 'Beside, on the left' is 1 and 'on the right' -1; 0 none */
export const besideSide = (door: number): number => (door === 3 ? 1 : door === 4 ? -1 : 0);
/** how far the opening's middle moves along the gate (+x) for its door beside, and its half-length (m) */
export function openingOf(w: number, door: number): { shift: number; half: number } {
  const s = besideSide(door);
  return { shift: (s * BESIDE_EXTRA) / 2, half: w / 2 + (s ? BESIDE_EXTRA / 2 : 0) };
}
/** the piers' middles along the gate (+x from its middle): two, or three with a door beside */
export function pierXs(w: number, door: number): number[] {
  const o = w / 2 - PIER_IN, s = besideSide(door);
  return s ? [-o, o, s * (o + BESIDE_EXTRA)] : [-o, o];
}
/** the rise of a shaped top over the leaves' height at the piers (m), for leaves `span` wide */
export const topRise = (top: number, span: number): number => (top === 0 ? 0 : Math.min(0.5, Math.max(0.16, (top === 2 || top === 4 ? 0.07 : 0.09) * span)));

// ------------------------------------------------------------------ colourways
/** paint and trim (sRGB hex), named for the Properties' list; most from his pictures */
export const GATE_COLOURWAYS: readonly { name: string; paint: number; trim: number }[] = [
  { name: 'Chocolate', paint: 0x4a3027, trim: 0x4a3027 },               // 1, 2
  { name: 'Dark brown', paint: 0x3a2a1e, trim: 0x3a2a1e },              // 6
  { name: 'Maroon brown', paint: 0x5c2f2a, trim: 0x5c2f2a },            // 14
  { name: 'Red oxide', paint: 0xb0553a, trim: 0xb0553a },               // 10
  { name: 'Maroon and gold', paint: 0x5a2218, trim: 0xc89a48 },         // 11
  { name: 'Terracotta and white', paint: 0xc8763c, trim: 0xf2f0ea },    // 3
  { name: 'Cream', paint: 0xe2d2a8, trim: 0xe2d2a8 },                   // 5
  { name: 'Silver', paint: 0xbfc2c0, trim: 0xbfc2c0 },                  // 13
  { name: 'Slate and steel', paint: 0x56657a, trim: 0xc8ccd0 },         // 4
  { name: 'Grey and gold', paint: 0x9a9fa6, trim: 0xc2a050 },           // 12
  { name: 'Brown and white', paint: 0x6e3226, trim: 0xf4f2ee },         // 15
  { name: 'Black and white', paint: 0x141416, trim: 0xf0eee8 },         // 9
  { name: 'Black', paint: 0x141416, trim: 0x141416 },
  { name: 'Green', paint: 0x1e3424, trim: 0x1e3424 },
  { name: 'Navy', paint: 0x1a284a, trim: 0x1a284a },
  { name: 'Grey', paint: 0x6e7276, trim: 0x6e7276 },
];
const CW = Object.fromEntries(GATE_COLOURWAYS.map((c, i) => [c.name, i]));
/** a placed gate's look and paint when it has none of its own: bevel plates, flat top, spears, chocolate (1 and 2) */
export const PLACED_LOOK = packLook({ body: 0, top: 0, crest: 2, single: false, door: 0, slide: false }), PLACED_PAINT = GATE_COLOURWAYS[0].paint;
/** a placed gate's look: its own, or its old style's (saved before 6 Nov 2026), or the placed default */
export const placedLook = (g: { look?: number; style?: number }): number => g.look ?? (g.style !== undefined ? lookOfStyle(g.style) : PLACED_LOOK);

// ------------------------------------------------------------------ the city's gates
/**
 * The designs the city's gates are drawn from (a look's parts, how often, which colourways), each one of his pictures
 * or the gates the city had. Top, crest and door are chosen among the design's own (the first the most often); a door
 * beside the gate only where the wall goes on far enough (the walls job checks), sliding only 3 m wide or more.
 */
interface CityDesign { body: number; w: number; tops: number[]; crests: number[]; doors: number[]; slide?: number; colours: string[] }
const CITY: CityDesign[] = [
  { body: 0, w: 22, tops: [0, 1, 2], crests: [2, 1, 2], doors: [1, 2, 0, 4, 3], colours: ['Chocolate', 'Chocolate', 'Dark brown', 'Maroon brown', 'Black'] },
  { body: 1, w: 12, tops: [0, 0, 1], crests: [4, 4, 0], doors: [2, 1, 0, 3], colours: ['Terracotta and white', 'Cream', 'Chocolate', 'Silver', 'Brown and white'] },
  { body: 2, w: 10, tops: [0, 0, 2], crests: [4, 0], doors: [1, 0, 2], colours: ['Silver', 'Silver', 'Cream', 'Grey', 'Chocolate'] },
  { body: 3, w: 6, tops: [0], crests: [5, 4], doors: [0, 2], colours: ['Brown and white', 'Black and white', 'Maroon brown'] },
  { body: 4, w: 9, tops: [1, 1, 0], crests: [2, 2, 1], doors: [2, 0], colours: ['Maroon brown', 'Chocolate', 'Dark brown'] },
  { body: 5, w: 10, tops: [4, 3, 0], crests: [3, 2], doors: [2, 1], colours: ['Red oxide', 'Maroon and gold', 'Red oxide', 'Black'] },
  { body: 6, w: 3, tops: [0], crests: [0], doors: [3, 4, 0], slide: 0.7, colours: ['Slate and steel', 'Grey', 'Black and white'] },
  { body: 7, w: 2, tops: [0], crests: [5, 0], doors: [0], slide: 0.8, colours: ['Black and white'] },
  { body: 8, w: 2, tops: [5], crests: [0], doors: [0, 2], colours: ['Grey and gold', 'Silver'] },
  { body: 9, w: 8, tops: [0, 1], crests: [0, 2, 4], doors: [0, 2], colours: ['Black', 'Green', 'Navy', 'Maroon brown', 'Grey'] },
  { body: 10, w: 7, tops: [0, 3], crests: [0], doors: [0], slide: 0.1, colours: ['Black', 'Navy', 'Green', 'Maroon brown'] },
  { body: 11, w: 4, tops: [0], crests: [0], doors: [0], colours: ['Black', 'Green', 'Grey'] },
  { body: 12, w: 3, tops: [0], crests: [4, 0], doors: [0, 2], colours: ['Maroon brown', 'Silver', 'Black'] },
  { body: 13, w: 2, tops: [0], crests: [0], doors: [0], colours: ['Silver', 'Black'] },
];
const CITY_TOTAL = CITY.reduce((s, d) => s + d.w, 0);

/** 32 bits of a hash, the next 8 */
const take = (h: number, k: number) => (h >>> (k * 8)) & 255;

/**
 * A city gate's look and colours from a hash of it (32 bits) and its opening's width (m). `besideFits`: whether its wall
 * goes on far enough for a door beside it (asked only when the choice falls on one).
 */
export function cityLook(hash: number, w: number, besideFits: (side: number) => boolean): { look: number; paint: number; trim: number } {
  const h2 = Math.imul(hash ^ 0x9e3779b9, 0x85ebca6b) >>> 0;
  let r = (take(hash, 0) / 256) * CITY_TOTAL, d = CITY[0];
  for (const c of CITY) { if (r < c.w) { d = c; break; } r -= c.w; }
  const pick = <T>(a: T[], b: number) => a[Math.min(a.length - 1, Math.floor((b / 256) ** 1.4 * a.length))];
  let door = w < 1.8 ? 0 : pick(d.doors, take(hash, 1));
  if (besideSide(door) && !besideFits(besideSide(door))) door = d.doors.includes(2) ? 2 : 0;
  const slide = !!d.slide && w >= 3 && take(h2, 0) / 256 < d.slide;
  if (slide && door > 0 && door < 3) door = 0;
  const single = w < 1.8 || slide;
  if (single && door > 0 && door < 3) door = 0;
  const top = w < 1.8 ? 0 : pick(d.tops, take(hash, 2));
  const crest = pick(d.crests, take(hash, 3));
  const cw = GATE_COLOURWAYS[CW[d.colours[Math.min(d.colours.length - 1, Math.floor((take(h2, 1) / 256) ** 1.3 * d.colours.length))]] ?? 0];
  return { look: packLook({ body: d.body, top, crest, single, door, slide }), paint: cw.paint, trim: cw.trim };
}

/** a short name for a look (the editor's rows) */
export function lookName(v: number): string {
  const l = unpackLook(v);
  return `${GATE_BODIES[l.body]}${l.slide ? ', sliding' : ''}`;
}
