import type { HairColor } from './style';

/**
 * Hair colour from pigment concentrations.
 *
 * The parameters are the physical ones (eumelanin amount, share of pheomelanin,
 * fraction of unpigmented strands) and colour comes from Beer–Lambert absorption,
 * base = exp(-(eu·σe + pheo·σp)). The absorption spectra σe, σp are *effective*
 * spectra, fitted to real hair swatches from jet black to platinum, auburn and
 * ginger: they fold in the inter-fibre multiple scattering that makes real hair
 * much less saturated than the raw pigment spectra (d'Eon 2011, Chiang 2016) predict.
 *
 * The result is the shader's base colour: the transmittance of one fibre, which
 * the Marschner TT/TRT lobes raise to path-length-dependent powers.
 */
const SIGMA_EU = [1.0252, 1.1533, 1.2249];
const SIGMA_PHEO = [0.1666, 0.7562, 1.3067];

/** Linear-RGB base colour (single-fibre transmittance). */
export function hairBaseColor(c: HairColor): [number, number, number] {
  const m = Math.max(0, Math.min(1, c.melanin));
  const red = Math.max(0, Math.min(1, c.redness));
  const total = 0.0753 + 5.5916 * Math.pow(m, 1.0736);
  const eu = total * (1 - 0.85 * red);
  const pheo = red * (1.8809 + 1.5528 * total);
  const rgb = [0, 1, 2].map((i) => Math.exp(-(eu * SIGMA_EU[i] + pheo * SIGMA_PHEO[i]))) as [number, number, number];
  // The most pigmented hair is black, not the darkest brown: its warm cast goes, and it darkens a little further.
  const t = Math.max(0, Math.min(1, (m - 0.88) / 0.12)), black = t * t * (3 - 2 * t) * (1 - red);
  const grey = (0.3 * rgb[0] + 0.5 * rgb[1] + 0.2 * rgb[2]) * (1 - 0.45 * black);
  return rgb.map((v) => v + (grey - v) * black) as [number, number, number];
}

/** A dye over the hair's own colour: on the tips, on the top of the head, or all of it. */
export interface HairDye {
  mode: 'tips' | 'top' | 'all';
  /** The dyed colour as it looks, #rrggbb. */
  color: string;
  /** How far the dye reaches, 0..1: from the tips towards the roots, or from the crown down the head. */
  reach: number;
}

export const DYE_PRESETS: Array<[string, string]> = [
  ['Blonde', '#d9b36a'], ['Platinum', '#e9e2cf'], ['Honey', '#b9772e'], ['Copper', '#b4552a'], ['Burgundy', '#6e1a2c'],
  ['Red', '#c0202a'], ['Blue', '#2a5bd0'], ['Purple', '#6a3aa8'], ['Pink', '#e06aa0'], ['Green', '#2f9a5a'],
];

/** Base colour (single-fibre transmittance) of a dyed colour given as it looks. */
export function dyeBaseColor(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255, lin = s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    // Hair shows about base^0.7 of its base colour.
    return Math.min(0.97, Math.max(0.002, Math.pow(lin, 1 / 0.7)));
  }) as [number, number, number];
}

export interface ColorPreset extends HairColor {
  name: string;
}

export const COLOR_PRESETS: ColorPreset[] = [
  { name: 'Jet black', melanin: 1, redness: 0.02, grey: 0 },
  { name: 'Dark brown', melanin: 0.78, redness: 0.08, grey: 0 },
  { name: 'Ash brown', melanin: 0.6, redness: 0.1, grey: 0 },
  { name: 'Chestnut', melanin: 0.56, redness: 0.32, grey: 0 },
  { name: 'Light brown', melanin: 0.44, redness: 0.2, grey: 0 },
  { name: 'Dark blonde', melanin: 0.3, redness: 0.24, grey: 0 },
  { name: 'Golden blonde', melanin: 0.17, redness: 0.34, grey: 0 },
  { name: 'Platinum', melanin: 0.05, redness: 0.02, grey: 0 },
  { name: 'Auburn', melanin: 0.48, redness: 0.62, grey: 0 },
  { name: 'Ginger', melanin: 0.3, redness: 0.88, grey: 0 },
  { name: 'Salt & pepper', melanin: 0.72, redness: 0.05, grey: 0.45 },
  { name: 'Silver', melanin: 0.12, redness: 0, grey: 0.92 },
];
