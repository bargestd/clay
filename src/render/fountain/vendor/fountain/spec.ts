// What a fountain is made of: a basin (round or long), tier bowls on a pedestal, nozzles, and a program that drives the
// nozzles' pumps and lights over a loop. Positions are local to the fountain (metres, y up, the plaza at y = 0).

export type NozzleKind = 'laminar' | 'foam' | 'spray' | 'bell' | 'curtain' | 'weir';
export const KIND_ID: Record<NozzleKind, number> = { laminar: 0, foam: 1, spray: 2, bell: 3, curtain: 4, weir: 5 };
/** kinds drawn as a column (a tube along the stream) and kinds drawn as a sheet */
export const COLUMN_KINDS: NozzleKind[] = ['laminar', 'foam', 'spray'];
export const SHEET_KINDS: NozzleKind[] = ['bell', 'curtain', 'weir'];

export interface Nozzle {
  kind: NozzleKind;
  /** where the water leaves it (local m) */
  pos: [number, number, number];
  /** tilt from vertical (deg) and the way it leans (deg, 0 = +x, 90 = +z); a weir's lip faces the way of `azimuth` */
  tilt?: number;
  azimuth?: number;
  /** the stream's apex above the nozzle at full flow (m). A curtain's: how fast the water leaves the rim (m/s) */
  height: number;
  /** the bore's radius (m); a bell's disc; a curtain's rim; half a weir's lip */
  radius: number;
  /** the program channel driving its pump, and how many seconds it lags behind the channel */
  channel: number;
  phase?: number;
  /** 0 a glass rod (laminar), 1 white water full of air (a geyser) */
  aeration?: number;
  /** how wide its drops are thrown when the stream breaks up (radians) */
  spread?: number;
  /** the part of the way to the apex (or to the landing for an arc) that stays a column before it breaks into drops */
  breakup?: number;
  /** a bell's sheet leaves at this angle above horizontal (deg) */
  sheetAngle?: number;
  /** a weir's lip: 0 a machined edge (a straight glass sheet), 1 rock (it juts and dips, and carries more water in
   *  places) */
  rough?: number;
  /** a weir's lip need not be straight: how far it lies out along its face (m) as a parabola across it, k1 x + k2 x^2
   *  (x from -1 at its left end, as it faces, to 1 at its right): at an angle, or bowed */
  lipShape?: [number, number];
  /** its uplight at night (linear rgb 0..1) and how strong */
  light?: [number, number, number];
  lightPower?: number;
  /** its share of the fountain's drops and mist against the others (default: from its flow) */
  drops?: number;
  mist?: number;
  /** the part of its drops that splash back up where it lands */
  splash?: number;
  /** drop size against the usual */
  dropScale?: number;
  /** its mist's size and how fast it rises against the usual (a big fall's cloud) */
  mistScale?: number;
  /** a sheet's thickness (m): over 0.05 it is drawn as two layers, the second that far behind the first */
  thickness?: number;
  /** a weir's sheet of white water: how far down its glass base reaches under the white (share of the drop; 0 its
   *  brink alone, as broken as it is aerated; 1 to its foot), how much of it turns white (0 none, 1 as aerated, 2
   *  more) and how opaque that white, how opaque its glass (x), how streaked along the flow (x) */
  glassReach?: number;
  /** its water's colour (a river's tint): what its glass gives what is seen through it (rgb; default a clear stream's),
   *  how much of the glass is the water's own murk instead (0 clear, 1 all of it) and the murk's colour (what it
   *  scatters back), and the colour of its white water (default white) */
  sheetTint?: [number, number, number];
  murk?: number;
  murkColour?: [number, number, number];
  foamTint?: [number, number, number];
  whiteness?: number;
  whiteOpacity?: number;
  glassOpacity?: number;
  streaks?: number;
}

export interface Basin {
  shape: 'round' | 'rect';
  /** round: the water's radius; rect: half its length (x) and width (z) */
  radius?: number;
  halfX?: number;
  halfZ?: number;
  /** the coping's top over the plaza, its width, the water's level and the floor's */
  rimHeight: number;
  rimWidth: number;
  waterY: number;
  floorY: number;
  /** 'stone' (coping, tiles), 'natural' (no stone: the ground round it makes its banks and bed), or 'none' (no water
   *  of its own either: it lands in a river's, which draws it) */
  style?: 'stone' | 'natural' | 'none';
  /** a long basin whose back (-z) side is a wall (`walls`): no coping or tiles there */
  wallBack?: boolean;
  /** the water's colour: how it takes the light per metre (rgb) and what it scatters back (a river's is greener) */
  water?: { absorb: [number, number, number]; scatter: [number, number, number] };
  /** ACCRA: how far below the plaza its outer wall reaches (m: a basin on a slope, standing on its highest ground) */
  plinth?: number;
  /** ACCRA: the stone's colour and the tiles' (linear rgb, x their textures; absent white) */
  stone?: [number, number, number];
  tiles?: [number, number, number];
}

/** a wall standing on the plaza (local metres; its front faces +z), stone, with water running down its face where
 *  `films` say (x ranges, from `filmTop` down) driven by a program channel */
export interface WallSpec {
  x: number;
  z: number;
  width: number;
  height: number;
  thickness: number;
  films?: [number, number][];
  filmTop?: number;
  filmChannel?: number;
  /** a steel lip across its face (a weir's), x range, height, how far it juts out */
  lip?: { x0: number; x1: number; y: number; out: number };
}

export interface Bowl {
  /** the water's radius in the bowl and its level (the rim is a few cm over it) */
  radius: number;
  y: number;
  /** how deep the dish is under the rim, and how thick its lip */
  depth: number;
}

/** a program channel: the pump's speed (0..1 of the nozzle's full) and the light (0..1) at a time in the loop, and
 *  how slowly the pump answers (s; solenoid leapers answer at once) */
export interface Channel {
  speed: (t: number) => number;
  light?: (t: number) => number;
  /** a hue to light it with (0..1), or none to keep each nozzle's own colour */
  hue?: (t: number) => number;
  lag?: number;
}

export interface Program {
  /** the loop's length (s), at most 64 */
  length: number;
  channels: Channel[];
}

export interface FountainSpec {
  name: string;
  /** where it stands on the plaza (x, z) */
  at: [number, number];
  /** ACCRA: which way it faces (radians, as three's rotation.y): its nozzles, basin, bowls and walls are turned about
   *  `at` by this. A turned fountain's pool is not simulated (the simulation's box is square to the world) */
  yaw?: number;
  /** ACCRA: the level of the ground it stands on (m; its plaza's 0): everything in it is that much higher */
  ground?: number;
  basin: Basin;
  /** tier bowls, the widest first (at most three); their pedestal's radius */
  bowls: Bowl[];
  pedestal?: number;
  nozzles: Nozzle[];
  program: Program;
  /** the plaza ring round it: radius and colour */
  ring?: { radius: number; colour: string };
  walls?: WallSpec[];
}
