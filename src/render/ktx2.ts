// KTX2 (Basis Universal) textures, transcoded in workers to whatever compressed format the GPU supports; and WebP for
// the M3 macro-colour A/B (decoded by the browser, uploaded uncompressed with GPU mipmaps).
import * as THREE from 'three';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';

export interface Ktx2Result { textures: THREE.CompressedTexture[]; bytes: number; gpuBytes: number; format: string }

/** Load a batch of KTX2 files (one transcoder pool for the batch). `color[i]` marks albedo-like textures (sRGB);
 *  `aniso` caps anisotropic filtering (0: the GPU's maximum). */
export async function loadKtx2(renderer: THREE.WebGLRenderer, urls: string[], o: { repeat?: boolean; color?: boolean[]; aniso?: number } = {}): Promise<Ktx2Result> {
  const loader = new KTX2Loader().setTranscoderPath(`${import.meta.env.BASE_URL}basis/`).detectSupport(renderer);
  let bytes = 0;
  try {
    const textures = await Promise.all(urls.map(async (url) => {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
      const buf = await res.arrayBuffer();
      bytes += buf.byteLength;
      return new Promise<THREE.CompressedTexture>((resolve, reject) => loader.parse(buf, resolve as (t: THREE.CompressedTexture) => void, reject));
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
    gpuBytes += Math.round(img.width * img.height * 4 * 4 / 3);
    return t as unknown as THREE.CompressedTexture;
  }));
  return { textures, bytes, gpuBytes, format: 'rgba8' };
}
