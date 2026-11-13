// Quality presets. Every feature has a field with a value for each of the four presets, and costs nothing when off.
// The same rules as Accra Flight's (CLAUDE.md there): 120 fps on 120 Hz screens and 60 on 60 Hz at every preset.
// Any field can be overridden from the URL for an A/B on one build: ?q=high&qset=drops:0,bloom:0
//
// What each costs is measured on the development machine (Apple M3 Pro, Chromium, 1080p) and written in
// docs/perf.md; the comments here say what each field scales with.

export type PresetName = 'low' | 'medium' | 'high' | 'ultra';

export interface Quality {
  preset: PresetName;
  /** the canvas's device pixel ratio is capped at this */
  pixelRatioCap: number;
  /** drops a fountain has at full detail (jet drops and splash drops share them). Scales the vertex work (4 vertices a
   *  drop) and the pixels the drops cover. Beyond `lodNear` metres the count falls with the fountain's projected area,
   *  and the survivors grow brighter so the spray reads the same; no fountain ever draws more than this */
  drops: number;
  /** mist puffs a fountain has at full detail: soft blended sprites, the most overdraw a fountain makes */
  mist: number;
  /** the distance (m) within which a fountain draws all its drops and mist */
  lodNear: number;
  /** rings around a jet's column and segments along it (one instanced draw for all of a fountain's columns) */
  columnRadial: number;
  columnLength: number;
  /** a sheet's (a bell's dome, a bowl's overflow curtain) segments around and down */
  sheetAround: number;
  sheetDown: number;
  /** the pool's ripple simulation, texels across (0 = none: the surface keeps its wind ripples and foam only).
   *  One small pass a frame per pool in view: 96^2 to 384^2 texels */
  sim: number;
  /** drops falling into a pool push its ripple simulation where they land (one point a drop, into the sim's texture) */
  impacts: boolean;
  /** caustics on the pool's floor and walls: 0 none, 1 from the simulation, 2 also the fine network from the wind */
  caustics: number;
  /** the jets and sheets bend what is behind them (a half-resolution copy of the frame after the pools are drawn) */
  jetRefraction: boolean;
  /** mist fades where it meets the ground and the walls instead of cutting into them (one depth fetch a pixel) */
  softMist: boolean;
  /** mist drawn at half resolution (a quarter of its pixels; the most overdraw a fountain makes) and laid over the
   *  frame in the final pass, which reads one more texel; its depth test is the frame's copy (taken anyway for the
   *  pools), so it costs a clear of a half-size target. On every preset: it halved the mist on all of them */
  mistHalf: boolean;
  /** and further down, at a quarter of the frame's size each way (a sixteenth of its pixels): the mist is a soft haze,
   *  and at half size it was still 1.4 ms of a frame at a fall's foot (High, 2.5 MP); a quarter, 0.5 */
  mistQuarter: boolean;
  /** bloom: 0 off, else the number of levels in its chain (each half the size of the last) */
  bloom: number;
  /** the sun's shadow map (texels a side); drawn only when the sun moves */
  shadowRes: number;
  /** the reflection probe's cube faces (texels a side); drawn only when the sun moves */
  envRes: number;
  /** rainbows in the mist and the drops when the sun is behind the camera and low enough */
  rainbow: boolean;
  /** water running down a wall's face, in the wall's own material (no surface of its own): 0 the face only darkened
   *  wet; 1 a flowing film (two fetches of ripple slope and one of streaks a pixel of the film); its cost is the
   *  film's pixels only */
  wallFilm: number;
  /** a thick sheet (a fall's) drawn as two layers, the second its thickness behind: twice its pixels, so on Ultra only;
   *  below, one layer whose fraying and white carry the thickness */
  sheetLayers: number;
  /** a river's surface: its finest wavelets (2 more fetches a water pixel; without them, their light only), the
   *  flashes in the sun's glitter (4 hashed cells a pixel, nothing fetched), leaves afloat (one hashed cell a pixel). Each a shader
   *  variant chosen at load: off is none of its code. Off on Low (no bloom to carry the sparks, phones' fill) */
  waterFine: number;
  waterGlints: number;
  waterLeaves: number;
  /** a river mirrors the land round it (banks, rocks, cliffs, trees): the steps its mirrored ray takes through the
   *  frame's copy, a fetch each, on the water's pixels that mirror enough to show (none looked down into). 0: the
   *  sky's probe only. (8, 10, 16 from 10, 16, 26: as many as half again cost up to 0.4 ms a frame for no difference
   *  that showed; docs/perf.md, tenth round) */
  waterMirror: number;
  /** where falls land the water is simulated (its flow, the foam and air in it, its waves; src/river/plunge.ts):
   *  texels a side of each simulated square (three at most, 16 to 34 m across), 20 small passes a step for those in
   *  view; and each square's own fine mesh, which the simulation moves. 0: none (the foam, rings and outflow baked
   *  for the falls instead, on a flat surface) */
  waterSim: number;
  /** a real 3D particle fluid (FLIP) at the foot of the biggest fall (src/river/fluid.ts): its particles. The
   *  simulation is ~45 small passes a step (1/120 s) plus the particles drawn three times onto its grid; the surface
   *  is the particles drawn once at half size, four blur passes and a composite, all within the box's rectangle on
   *  the screen. ~1.5 ms a frame on High stepped at full speed; it steps slower the less of the screen it covers
   *  (docs/perf.md, tenth round). 0: none */
  waterFluid: number;
  /** the plunge pools' old simulation (waterSim) runs and shows (1), or is off in every pool (0: not stepped, and nothing
   *  of it reaches the water: flat, with the foam baked at the foot; the particle fluid is the moving water at the main
   *  fall's foot). A uniform: the panel switches it live */
  waterSimOn: number;
}

const PRESETS: Record<PresetName, Quality> = {
  low: {
    preset: 'low', pixelRatioCap: 1, drops: 5000, mist: 120, lodNear: 25, columnRadial: 8, columnLength: 24,
    sheetAround: 32, sheetDown: 10, sim: 96, impacts: false, caustics: 1, jetRefraction: false, softMist: false, mistHalf: true, mistQuarter: true,
    bloom: 0, shadowRes: 1024, envRes: 64, rainbow: true, wallFilm: 0, sheetLayers: 1, waterFine: 0, waterGlints: 0, waterLeaves: 0, waterMirror: 0, waterSim: 0, waterFluid: 0, waterSimOn: 1,
  },
  medium: {
    preset: 'medium', pixelRatioCap: 1, drops: 14000, mist: 320, lodNear: 30, columnRadial: 10, columnLength: 32,
    sheetAround: 48, sheetDown: 14, sim: 160, impacts: true, caustics: 1, jetRefraction: false, softMist: false, mistHalf: true, mistQuarter: true,
    bloom: 4, shadowRes: 1536, envRes: 128, rainbow: true, wallFilm: 1, sheetLayers: 1, waterFine: 1, waterGlints: 1, waterLeaves: 1, waterMirror: 8, waterSim: 256, waterFluid: 24576, waterSimOn: 0,
  },
  high: {
    preset: 'high', pixelRatioCap: 1.5, drops: 32000, mist: 700, lodNear: 40, columnRadial: 14, columnLength: 48,
    sheetAround: 72, sheetDown: 20, sim: 256, impacts: true, caustics: 2, jetRefraction: true, softMist: true, mistHalf: true, mistQuarter: true,
    bloom: 6, shadowRes: 2048, envRes: 256, rainbow: true, wallFilm: 1, sheetLayers: 1, waterFine: 1, waterGlints: 1, waterLeaves: 1, waterMirror: 10, waterSim: 384, waterFluid: 49152, waterSimOn: 0,
  },
  ultra: {
    preset: 'ultra', pixelRatioCap: 2, drops: 70000, mist: 1400, lodNear: 55, columnRadial: 20, columnLength: 64,
    sheetAround: 96, sheetDown: 28, sim: 384, impacts: true, caustics: 2, jetRefraction: true, softMist: true, mistHalf: true, mistQuarter: false,
    bloom: 6, shadowRes: 4096, envRes: 256, rainbow: true, wallFilm: 1, sheetLayers: 2, waterFine: 1, waterGlints: 1, waterLeaves: 1, waterMirror: 16, waterSim: 512, waterFluid: 98304, waterSimOn: 0,
  },
};

export const PRESET_NAMES = Object.keys(PRESETS) as PresetName[];

/** the preset from the URL (?q=), with any ?qset=name:value,name:value overrides */
export function qualityFrom(search: string, fallback: PresetName = 'high'): Quality {
  const p = new URLSearchParams(search);
  const name = (p.get('q') ?? fallback) as PresetName;
  const q: Quality = { ...(PRESETS[name] ?? PRESETS[fallback]) };
  const set = p.get('qset');
  if (set) for (const kv of set.split(',')) {
    const [k, v] = kv.split(':');
    if (!(k in q) || v === undefined) continue;
    const rec = q as unknown as Record<string, unknown>;
    const cur = rec[k];
    rec[k] = typeof cur === 'boolean' ? v === '1' || v === 'true' : typeof cur === 'number' ? Number(v) : v;
  }
  return q;
}

export const preset = (name: PresetName): Quality => ({ ...PRESETS[name] });
