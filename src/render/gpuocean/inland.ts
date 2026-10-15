// The look of the inland water. gpuocean has three looks for water that is not the sea (its presets: river, lake,
// lagoon), each a set of overrides of its panel defaults. One instance of the renderer draws all the inland water in
// view, so it wears one look at a time: the one most of that water has (scenes.ts InlandScene.looks), changed as the
// camera moves from one body to another. What a change may do smoothly it does (colour, clarity, amplitude); the
// parameters that set the scale and travel of the wave pattern cannot be blended without the pattern swimming, so
// they change at once.
import type { GpuOcean } from './host';
import { OCEAN_PARAMS } from './host';
import type { InlandScene } from './scenes';
import { PRESETS } from './vendor/presets';
import type { OceanParams } from './vendor/types';
import { INLAND_LOOKS, type InlandLook } from '../water/water.worker';

/** what a preset says about the water itself rather than its waves: its clarity, its colour, what drifts in it */
const BODY = ['sTurbidity', 'uwTurbidity', 'chlorophyll', 'sChlorophyll', 'sCaustics', 'uwCaustics', 'uwFog', 'particleDensity'];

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
  return p;
}

/** the parameters the wave fields' scale, direction and speed come from */
const PATTERN = ['wavelength', 'layers', 'spread', 'waveDir', 'dispersion', 'rippleScale', 'rippleAniso'];

export class InlandLooks {
  readonly table: Record<InlandLook, OceanParams>;
  /** the look worn now */
  look: InlandLook;
  /** look-dev: keep this look whatever is in view */
  pin: InlandLook | null = null;

  constructor(private readonly ocean: GpuOcean, private readonly scene: InlandScene, first: InlandLook = 'lagoon') {
    this.table = { lake: lookParams('lake'), river: lookParams('river'), lagoon: lookParams('lagoon') };
    this.look = first;
    Object.assign(ocean.params, this.table[first], { quality: ocean.params.quality });
  }

  /** the parameters a look starts from (what the instance is created with) */
  static params(look: InlandLook): OceanParams { return lookParams(look); }

  /** call after the ocean's render (which is what looks at the water in view) */
  update(dt: number): void {
    const v = this.scene.looks, total = v[0] + v[1] + v[2];
    let want = this.pin ?? this.look;
    if (!this.pin && total > 0) {
      // (the look worn keeps its place unless another has clearly more of the view)
      let best = INLAND_LOOKS.indexOf(this.look);
      for (let k = 0; k < 3; k++) if (v[k] > v[best] * 1.6 + 0.05 * total) best = k;
      want = INLAND_LOOKS[best];
    }
    const p = this.ocean.params, to = this.table[want];
    // (a new look's pattern at once; and the look worn now when its table is changed, which is the editor's Inland
    // water row: its wavelength and the rest of the pattern then follow at once too)
    if (want !== this.look || PATTERN.some((k) => p[k] !== to[k])) {
      this.look = want;
      for (const k of PATTERN) p[k] = to[k];
    }
    const a = 1 - Math.exp(-dt / 0.6);
    for (const k in to) {
      const t = to[k], c = p[k];
      if (typeof t === 'number' && typeof c === 'number' && !PATTERN.includes(k)) p[k] = Math.abs(t - c) < 1e-4 ? t : c + (t - c) * a;
    }
  }
}
