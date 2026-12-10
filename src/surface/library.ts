// The concrete library on the GPU (pipeline concrete.py: public/textures/conc_{albedo,normal,orm}.ktx2 and conc.json):
// three texture arrays of eleven layers each, loaded once, only where Quality.concrete asks for them (High and Ultra).
// Until they are in, one texel a layer stands in (the same sampler type, so nothing recompiles when they arrive), and
// each base kind's mean colour comes from conc.json.
import * as THREE from 'three';
import { loadKtx2 } from '../render/ktx2';
import { memory } from '../stream/memory';
import { CONC_KINDS } from './look';

const ROOT = `${import.meta.env.BASE_URL}textures/`;
const LAYERS = 11;

/** one layer of conc.json */
export interface ConcLayer { id: string; label: string; kind: 'surface' | 'growth' | 'metal' | 'mask' | 'stamp'; metres: number; mean: number[]; rough: number; ao: number; source: string }
export interface ConcMeta { size: number; layers: ConcLayer[]; bytes: Record<string, number> }

function stand(rgba: (i: number) => number[], srgb: boolean): THREE.DataArrayTexture {
  const d = new Uint8Array(LAYERS * 4);
  for (let i = 0; i < LAYERS; i++) d.set(rgba(i), i * 4);
  const t = new THREE.DataArrayTexture(d, 1, 1, LAYERS);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}

const lin = (c: number) => { const x = c / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };

/** the shader's library (src/surface/glsl.ts): uCA, uCN, uCO, and each base kind's mean albedo (linear) and its
 *  luminance */
export const concUniforms = {
  uCA: { value: stand(() => [150, 148, 144, 255], true) as THREE.Texture },
  uCN: { value: stand(() => [128, 128, 128, 255], false) as THREE.Texture },
  uCO: { value: stand(() => [240, 220, 0, 255], false) as THREE.Texture },
  uCMean: { value: CONC_KINDS.map(() => new THREE.Vector4(0.3, 0.29, 0.28, 0.29)) },
};

let meta: Promise<ConcMeta> | null = null;
/** conc.json (3 kB): the layers, their sources and means; the editor's swatches name them from it */
export function concMeta(): Promise<ConcMeta> {
  meta ??= fetch(`${ROOT}conc.json`).then((r) => r.json() as Promise<ConcMeta>).then((m) => {
    m.layers.slice(0, CONC_KINDS.length).forEach((l, i) => {
      const [r, g, b] = l.mean.map(lin);
      concUniforms.uCMean.value[i].set(r, g, b, 0.2126 * r + 0.7152 * g + 0.0722 * b);
    });
    return m;
  });
  return meta;
}

let loading: Promise<void> | null = null;
/** the library's arrays, loaded once (6.1 MB download, 9.6 MB on the GPU once transcoded): from then on every
 *  material that reads concUniforms draws them */
export function concTextures(renderer: THREE.WebGLRenderer): Promise<void> {
  loading ??= (async () => {
    await concMeta();
    try {
      const r = await loadKtx2(renderer, ['albedo', 'normal', 'orm'].map((k) => `${ROOT}conc_${k}.ktx2`), { repeat: true, color: [true, false, false], aniso: 4 });
      memory.add('concrete', r.gpuBytes);
      [concUniforms.uCA.value, concUniforms.uCN.value, concUniforms.uCO.value] = r.textures;
    } catch (e) { console.warn('concrete library', e); }
  })();
  return loading;
}
