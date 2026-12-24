// The look of the inland water. gpuocean has three looks for water that is not the sea (its presets: river, lake,
// lagoon), each a set of overrides of its panel defaults. One instance of the renderer draws all the inland water in
// view, so it wears one look at a time: the one most of that water has (scenes.ts InlandScene.looks), changed as the
// camera moves from one body to another. What a change may do smoothly it does (colour, clarity, amplitude); the
// parameters that set the scale and travel of the wave pattern cannot be blended without the pattern swimming, so
// they change at once.
// A body the editor gave a look of its own (its Properties: Look, Reflections and gpuocean's groups) is a look of
// its own here, a slot after the three (InlandCustom): its water wears it the same way, and its numbers change live.
import type { GpuOcean } from './host';
import { OCEAN_PARAMS } from './params';
import type { InlandScene } from './scenes';
import { PRESETS } from './vendor/presets';
import { SPEC } from './vendor/spec';
import type { OceanParams } from './vendor/types';
import { INLAND_LOOKS, type InlandLook } from '../water/looks';
import type { Pt } from '../../gen/place/geom';

/** what a preset says about the water itself rather than its waves: its clarity, its colour, what drifts in it */
const BODY = ['sTurbidity', 'uwTurbidity', 'chlorophyll', 'sChlorophyll', 'sCaustics', 'uwCaustics', 'uwFog', 'particleDensity'];
/** no net of light on any water's bed, whatever its preset says (params.ts; a body may still be given one by hand) */
const NO_NET = { sCaustics: 0, uwCaustics: 0 };
/** gpuocean's panel groups that are the water's (not its scene, sky and clouds: the sky is the game's) */
const WATER_SPEC = new Set(['edge', 'waves', 'ripples', 'surface (s)', 'underwater (uw)', 'both (b)', 'foam']);

/**
 * A preset as gpuocean's panel applies one (src/ui.js: every number of its panel from the preset, or the panel's
 * default where the preset says nothing), over the sea's own parameters for the rest. Not its sky and clouds (the
 * game's), nor the swell's heading, which is geography (Accra's comes from the south-west), not a look.
 */
export function presetParams(name: string): OceanParams {
  const p: OceanParams = { ...OCEAN_PARAMS }, pr = (PRESETS as Record<string, Record<string, number>>)[name] ?? {};
  for (const g of SPEC) {
    if (!WATER_SPEC.has(g.group)) continue;
    for (const it of g.items) if (!it.type && !it.skipParam && it.id !== 'waveDir') p[it.id] = pr[it.id] ?? Number(it.value);
  }
  return Object.assign(p, NO_NET);
}

/**
 * A preset over gpuocean's defaults, as its panel applies one. Its sky and cloud entries are left out (the sky here is
 * the game's). One departure: gpuocean's lagoon is a clear tropical one over white sand, and Accra's (Korle, the Densu
 * delta, the salt ponds) are silted and brackish, so here the lagoon keeps its preset's waves and takes the river
 * preset's water.
 */
function lookParams(look: InlandLook): OceanParams {
  const p: OceanParams = { ...OCEAN_PARAMS, wavelength: 10, amplitude: 0.2, layers: 5 };      // (the defaults the sea departs from)
  for (const [k, v] of Object.entries(PRESETS[look])) if (!k.startsWith('cloud') && !k.startsWith('sky')) p[k] = v;
  if (look === 'lagoon') for (const k of BODY) p[k] = PRESETS.river[k];
  return Object.assign(p, NO_NET);
}

/** a body's look of its own (src/editor/modules/water.tsx): where its water is, and its numbers. `reflSky` and
 *  `reflSun` in them are how much of the sky and the sun's glitter it reflects (0 off, 1 gpuocean's own), `reflEnv`
 *  and `reflEnvAmt` its surroundings' switch and amount (main.ts reads them off the look worn) */
export interface InlandCustom {
  id: string; pts: Pt[]; river: boolean; width: number; params: Record<string, number | string | boolean>;
  /** a row of several pieces (the city's Streams, its ponds): its other outlines and lines */
  more?: Pt[][]; lines?: { pts: Pt[]; width: number }[];
}

/** a body's numbers: gpuocean's preset it starts from (else its kind's look), its own over them */
export function customParams(preset: string | null | undefined, kind: InlandLook, own: Record<string, number | string | boolean> = {}): OceanParams {
  return Object.assign(preset ? presetParams(preset) : lookParams(kind), own) as OceanParams;
}

/** the parameters the wave fields' scale, direction and speed come from */
const PATTERN = ['wavelength', 'layers', 'spread', 'waveDir', 'dispersion', 'rippleScale', 'rippleAniso'];

export class InlandLooks {
  /** each look's numbers: the three kinds', then the bodies' own by their ids */
  readonly table: Record<string, OceanParams>;
  /** the look grid's values (1 + the index here; scenes.ts): the kinds, then the bodies' */
  readonly slots: string[];
  /** the look worn now */
  look: string;
  /** look-dev: keep this look whatever is in view */
  pin: string | null = null;

  constructor(private readonly ocean: GpuOcean, private readonly scene: InlandScene, custom: InlandCustom[] = [], first: InlandLook = 'lagoon') {
    this.table = { lake: lookParams('lake'), river: lookParams('river'), lagoon: lookParams('lagoon') };
    for (const c of custom) this.table[c.id] = { ...(c.params as OceanParams) };
    this.slots = [...INLAND_LOOKS, ...custom.map((c) => c.id)];
    this.look = first;
    Object.assign(ocean.params, this.table[first], { quality: ocean.params.quality });
  }

  /** the parameters a look starts from (what the instance is created with) */
  static params(look: InlandLook): OceanParams { return lookParams(look); }

  /** a body's numbers changed (live, when it has a slot here: false when the water must be made again for it) */
  setCustom(id: string, params: Record<string, number | string | boolean>): boolean {
    if (!this.slots.includes(id) || INLAND_LOOKS.includes(id as InlandLook)) return false;
    this.table[id] = { ...(params as OceanParams) };
    return true;
  }

  /** call after the ocean's render (which is what looks at the water in view) */
  update(dt: number): void {
    const v = this.scene.looks, n = this.slots.length;
    let total = 0;
    for (let k = 0; k < n; k++) total += v[k];
    let want = this.pin && this.table[this.pin] ? this.pin : this.look;
    if (!this.pin && total > 0) {
      // (the look worn keeps its place unless another has clearly more of the view)
      let best = Math.max(0, this.slots.indexOf(this.look));
      for (let k = 0; k < n; k++) if (v[k] > v[best] * 1.6 + 0.05 * total) best = k;
      want = this.slots[best];
    }
    if (!this.table[want]) want = 'lagoon';
    const p = this.ocean.params, to = this.table[want];
    // (a new look's pattern at once; and the look worn now when its table is changed, which is the editor: its
    // wavelength and the rest of the pattern then follow at once too)
    if (want !== this.look || PATTERN.some((k) => p[k] !== to[k])) {
      this.look = want;
      for (const k of PATTERN) p[k] = to[k];
    }
    const a = 1 - Math.exp(-dt / 0.6);
    for (const k in to) {
      const t = to[k], c = p[k];
      if (typeof t === 'number' && typeof c === 'number' && !PATTERN.includes(k)) p[k] = Math.abs(t - c) < 1e-4 ? t : c + (t - c) * a;
      else if (typeof t !== 'number' && k !== 'quality') p[k] = t;
    }
    // (its reflection switches, faded as its colours are)
    const r = this.ocean.refl, sky = Number(to.reflSky ?? 1), sun = Number(to.reflSun ?? 1);
    r.sky += (sky - r.sky) * a; r.sun += (sun - r.sun) * a;
  }
}
