// Adam's pictures (the fabrics' maps, the garments' own, the shoes', the jewellery's, the face's parts') made textures
// without a frame paying for them (14 Dec 2026, the crowd's long frames: tools/human/scale/stutter.mjs).
//
// three's TextureLoader gives an <img>, which the browser decodes on the page's thread when it is first sent to the
// GPU: Chrome's trace showed "Decode Image" of 7 to 26 ms inside the frame that drew it (60 people on High, the street
// playground), and every picture that had come in by then was sent in that one frame (up to 84 sends, 10 MB). Here the
// file is decoded off the page (createImageBitmap on its bytes, on the browser's decoding threads) into the texels the
// <img> gave three (flipped as three flips it, no alpha multiplied in, no colour converted: three sends an <img> with
// UNPACK_COLORSPACE_CONVERSION NONE for sRGB and data maps alike), and the decoded pictures are let onto their textures
// a few a frame, each one's GPU process time counted (into an sRGB texture 1.4 ms a MB on this Mac's ANGLE Metal, into
// a linear one 0.2: SRGB_MS_A_MB), sent there and then when the renderer is
// known (drawnBy) so a picture of someone out of view does not land in a later frame with others. A crowd coming near
// sends its maps over a few frames instead of in one; the picture as before, a frame or two later.
//
// PICTURES.ms is Quality.humanPictures (the GPU's ms a frame for them; 0: three's TextureLoader, as before). OFF (0) on every
// preset until its A/B and texel check are done (14 Dec 2026 hand-over: ?pictures=2 in the playground turns it on).

import * as THREE from 'three';

export const PICTURES = { ms: 0 };

/** what sending a picture costs the GPU process, ms a MB of its first level by its texture's colour space, and a
 *  picture's own (14 Dec 2026, M3 Pro, ANGLE Metal, one page: 512 px fabric maps 1.37 ms into sRGB and 0.17 into
 *  linear, 256 px ones 0.40 and 0.10; the mips made after, 0.05) */
const SRGB_MS_A_MB = 1.4, LINEAR_MS_A_MB = 0.2, MS_A_PICTURE = 0.03;

/** a decoded picture waiting to land; `later` a taker who sets its colour space when it lands (loadAsync's): counted
 *  as sRGB, the dearer */
interface Landing { t: THREE.Texture; image: ImageBitmap; onLoad?: (t: THREE.Texture) => void; gone: boolean; later: boolean }
const queue: Landing[] = [];
let pumping = false;
let renderer: THREE.WebGLRenderer | null = null;

/** the renderer the pictures are drawn by (HumanKit.drawnBy): each sent as it lands */
export function picturesDrawnBy(r: THREE.WebGLRenderer | null): void { renderer = r; }

const costOf = (l: Landing): number => {
  const mb = (l.image.width * l.image.height * 4) / 1048576;
  return MS_A_PICTURE + mb * (l.later || l.t.colorSpace === THREE.SRGBColorSpace ? SRGB_MS_A_MB : LINEAR_MS_A_MB);
};

/** a frame's share: pictures landed until PICTURES.ms of the GPU's time is spent (one at least) */
function pump(): void {
  let left = PICTURES.ms;
  while (queue.length) {
    const l = queue[0];
    if (!l.gone) {
      const ms = costOf(l);
      if (ms > left && left < PICTURES.ms) break;
      left -= ms;
    }
    queue.shift();
    if (l.gone) { l.image.close(); continue; }
    l.t.image = l.image;
    l.t.needsUpdate = true;
    // (its taker's settings first, then the send: a loadAsync's taker sets the colour space in its callback)
    l.onLoad?.(l.t);
    if (renderer && !l.gone) renderer.initTexture(l.t);
  }
  if (queue.length) requestAnimationFrame(pump);
  else pumping = false;
}

/** `t`'s picture from `url`, decoded off the page and landed under the budget; `onLoad` when it has landed */
function decodeInto(t: THREE.Texture, url: string, later: boolean, onLoad?: (t: THREE.Texture) => void, onError?: (e: unknown) => void): void {
  const l: Landing = { t, image: null as unknown as ImageBitmap, onLoad, gone: false, later };
  // (a texture let go before its picture lands: never sent; retireTexture's version 0 kept)
  t.addEventListener('dispose', () => { l.gone = true; });
  void fetch(url)
    .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(`${url}: HTTP ${r.status}`))))
    // (the flip three would make, decided when the bytes are in: its taker's settings are made by then)
    .then((b) => createImageBitmap(b, { imageOrientation: t.flipY ? 'flipY' : 'from-image', premultiplyAlpha: t.premultiplyAlpha ? 'premultiply' : 'none', colorSpaceConversion: 'none' }))
    .then((image) => {
      // (flipped already: a bitmap is sent as it is)
      t.flipY = false;
      l.image = image;
      if (l.gone) { image.close(); return; }
      queue.push(l);
      if (!pumping) { pumping = true; requestAnimationFrame(pump); }
    })
    .catch((e: unknown) => { if (onError) onError(e); else console.warn('Adam: a picture did not load', url, e); });
}

/** TextureLoader's load and loadAsync, the picture decoded off the page and landed under PICTURES.ms */
export class PictureLoader {
  private readonly three = new THREE.TextureLoader();
  load(url: string, onLoad?: (t: THREE.Texture) => void, _onProgress?: unknown, onError?: (e: unknown) => void): THREE.Texture {
    return this.take(url, false, onLoad, onError);
  }
  loadAsync(url: string): Promise<THREE.Texture> {
    return new Promise((ok, bad) => { this.take(url, true, ok, bad); });
  }
  private take(url: string, later: boolean, onLoad?: (t: THREE.Texture) => void, onError?: (e: unknown) => void): THREE.Texture {
    if (!(PICTURES.ms > 0) || typeof createImageBitmap === 'undefined') return this.three.load(url, onLoad, undefined, onError);
    const t = new THREE.Texture();
    decodeInto(t, url, later, onLoad, onError);
    return t;
  }
}
