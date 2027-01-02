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

// One set of transcoding workers for every batch that is under way, let go a few seconds after the last: each batch had its own (four workers, each with its own copy of the
// transcoder to start), and what loads a file at a time, as the cars' insides do, started them again for every one
const pools = new WeakMap<THREE.WebGLRenderer, { loader: KTX2Loader; users: number; rest: ReturnType<typeof setTimeout> | undefined }>();
function hold(renderer: THREE.WebGLRenderer): KTX2Loader {
  let p = pools.get(renderer);
  if (!p) pools.set(renderer, p = { loader: new KTX2Loader().setTranscoderPath(`${import.meta.env.BASE_URL}basis/`).detectSupport(renderer), users: 0, rest: undefined });
  clearTimeout(p.rest); p.users++; return p.loader;
}
function release(renderer: THREE.WebGLRenderer): void {
  const p = pools.get(renderer); if (!p || --p.users > 0) return;
  p.rest = setTimeout(() => { if (p.users === 0) { pools.delete(renderer); p.loader.dispose(); } }, 5000);
}

/** Load a batch of KTX2 files (one transcoder pool for all batches). `color[i]` marks albedo-like textures (sRGB);
 *  `aniso` caps anisotropic filtering (0: the GPU's maximum). */
export async function loadKtx2(renderer: THREE.WebGLRenderer, urls: string[], o: { repeat?: boolean; color?: boolean[]; aniso?: number; /** read as arrays in the shader: a file of one layer is one too (three makes a plain texture of it, which reads black there) */ array?: boolean } = {}): Promise<Ktx2Result> {
  const loader = hold(renderer);
  let bytes = 0;
  try {
    const layered = (t: THREE.CompressedTexture): THREE.CompressedTexture => {
      if (!o.array || (t as unknown as { isCompressedArrayTexture?: boolean }).isCompressedArrayTexture) return t;
      const { width, height } = t.image as { width: number; height: number }, a = new THREE.CompressedArrayTexture(t.mipmaps as unknown as ImageData[], width, height, 1, t.format as THREE.CompressedPixelFormat, t.type);
      a.colorSpace = t.colorSpace; return a;
    };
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
    release(renderer);
  }
}

/** A compressed array texture onto the card in strips, `step` bytes a frame, before anything draws with it. Sent whole, two sheets of 2,048 (11 MB) had the card's process at them for 80 ms
 *  and the next frame waited for it (31 Dec 2026: the inside of a car got into). Its room is made by three, so it is three's texture as any other afterwards */
export async function sendInStrips(renderer: THREE.WebGLRenderer, t: THREE.CompressedArrayTexture, step = 1 << 19): Promise<void> {
  const props = renderer.properties.get(t) as { __version?: number; __webglTexture?: WebGLTexture };
  if (props.__version === t.version && props.__webglTexture) return;
  t.source.dataReady = false;                       // (three makes the room and sends nothing)
  try { renderer.initTexture(t); } finally { t.source.dataReady = true; }
  const gl = renderer.getContext() as WebGL2RenderingContext, format = new THREE.WebGLUtils(gl, renderer.extensions).convert(t.format, t.colorSpace) as number, deep = (t.image as { depth: number }).depth;
  let sent = 0;
  for (const [level, m] of (t.mipmaps as unknown as { data: Uint8Array; width: number; height: number }[]).entries()) {
    const rows = Math.ceil(m.height / 4), one = m.data.byteLength / deep / rows, most = Math.max(1, Math.floor(step / one));
    for (let l = 0; l < deep; l++) for (let r = 0; r < rows; r += most) {
      const n = Math.min(most, rows - r);
      if (sent + n * one > step && sent) { sent = 0; await new Promise((ok) => setTimeout(ok, 17)); }
      const tex = (renderer.properties.get(t) as { __webglTexture?: WebGLTexture }).__webglTexture; if (!tex) return;      // (let go of meanwhile)
      renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, tex);
      gl.compressedTexSubImage3D(gl.TEXTURE_2D_ARRAY, level, 0, r * 4, l, m.width, Math.min(n * 4, m.height - r * 4), 1, format, m.data, (l * rows + r) * one, n * one);
      sent += n * one;
    }
  }
  renderer.state.unbindTexture();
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
