// KTX2 (Basis Universal) textures, transcoded in workers to whatever compressed format the GPU supports; and WebP for
// the M3 macro-colour A/B (decoded by the browser, uploaded uncompressed with GPU mipmaps).
import * as THREE from 'three';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';

// Which textures came from which file, so that one changed on the disk can be shown (src/editor/watch.ts). In the editor alone.
const from = new Map<string, WeakRef<THREE.Texture>[]>();
const pathOf = (url: string): string => new URL(url, globalThis.location?.href).pathname;
function cameFrom(url: string, t: THREE.Texture): void {
  if (!__EDITOR__) return;
  const k = pathOf(url), had = from.get(k)?.filter((r) => r.deref()) ?? [];
  from.set(k, [...had, new WeakRef(t)]);
}
/** the textures loaded from this file, read again into the same textures. How many: 0 where none is in use, or the file has another
 *  number of layers than what draws them counts on. One that cannot be read leaves what was there */
export async function renewLoaded(renderer: THREE.WebGLRenderer, url: string): Promise<number> {
  const k = pathOf(url), all = (from.get(k) ?? []).map((r) => r.deref()).filter((t) => t !== undefined);
  if (!all.length) return 0;
  const layers = (t: THREE.Texture): number => (t.image as { depth?: number }).depth ?? 1;
  const { textures: [now] } = await (/\.ktx2$/i.test(k) ? loadKtx2 : loadImages)(renderer, [`${k}?v=${Date.now()}`]);
  const same = all.filter((t) => layers(t) === layers(now));
  for (const t of same) {
    // (its room on the card was made for the file as it was)
    t.dispose();
    t.image = now.image; t.mipmaps = now.mipmaps; t.format = now.format; t.type = now.type; t.needsUpdate = true;
  }
  return same.length;
}

export interface Ktx2Result { textures: THREE.CompressedTexture[]; bytes: number; gpuBytes: number; format: string }

/** Load a batch of KTX2 files (one transcoder pool for the batch). `color[i]` marks albedo-like textures (sRGB);
 *  `aniso` caps anisotropic filtering (0: the GPU's maximum). */
export async function loadKtx2(renderer: THREE.WebGLRenderer, urls: string[], o: { repeat?: boolean; color?: boolean[]; aniso?: number; /** read as arrays in the shader: a file of one layer is one too (three makes a plain texture of it, which reads black there) */ array?: boolean } = {}): Promise<Ktx2Result> {
  const loader = new KTX2Loader().setTranscoderPath(`${import.meta.env.BASE_URL}basis/`).detectSupport(renderer);
  let bytes = 0;
    const layered = (t: THREE.CompressedTexture): THREE.CompressedTexture => {
      if (!o.array || (t as unknown as { isCompressedArrayTexture?: boolean }).isCompressedArrayTexture) return t;
      const { width, height } = t.image as { width: number; height: number }, a = new THREE.CompressedArrayTexture(t.mipmaps as unknown as ImageData[], width, height, 1, t.format as THREE.CompressedPixelFormat, t.type);
      a.colorSpace = t.colorSpace; return a;
    };
  try {
    const textures = await Promise.all(urls.map(async (url) => {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
      const buf = await res.arrayBuffer();
      bytes += buf.byteLength;
      return new Promise<THREE.CompressedTexture>((resolve, reject) => loader.parse(buf, ((t: THREE.CompressedTexture) => resolve(layered(t))) as (t: THREE.CompressedTexture) => void, reject));
    }));
    const aniso = Math.min(o.aniso || Infinity, renderer.capabilities.getMaxAnisotropy());
    let gpuBytes = 0;
    textures.forEach((t, i) => {
      t.wrapS = t.wrapT = o.repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.magFilter = THREE.LinearFilter;
      t.anisotropy = aniso;
      if (o.color && !o.color[i]) t.colorSpace = THREE.NoColorSpace;
      t.needsUpdate = true;
      cameFrom(urls[i], t);
      for (const mip of t.mipmaps as unknown as { data: ArrayBufferView }[]) gpuBytes += mip.data.byteLength;
    });
    return { textures, bytes, gpuBytes, format: String(textures[0]?.format) };
  } finally {
    loader.dispose();
  }
}

/** WebP (or PNG / JPEG) images as sRGB textures with mipmaps: north-first rows, no flip */
export async function loadImages(renderer: THREE.WebGLRenderer, urls: string[]): Promise<Ktx2Result> {
  let bytes = 0, gpuBytes = 0;
  const textures = await Promise.all(urls.map(async (url) => {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    const blob = await res.blob();
    bytes += blob.size;
    const img = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    const t = new THREE.Texture(img);
    t.flipY = false;
    t.colorSpace = THREE.SRGBColorSpace;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    t.needsUpdate = true;
    cameFrom(url, t);
    gpuBytes += Math.round(img.width * img.height * 4 * 4 / 3);
    return t as unknown as THREE.CompressedTexture;
  }));
  return { textures, bytes, gpuBytes, format: 'rgba8' };
}
