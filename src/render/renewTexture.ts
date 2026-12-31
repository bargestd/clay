// A picture that changed on the disk, read again into every texture that shows it. Asked for when one changes, never by a frame.
import * as THREE from 'three';

const path = (src: string): string => { try { return new URL(src, location.href).pathname; } catch { return ''; } };
/** the textures in the scene that were loaded from this address (the ones that know it: a picture element's own) */
function of(scene: THREE.Object3D, url: string): Set<THREE.Texture> {
  const out = new Set<THREE.Texture>(), want = path(url);
  const see = (v: unknown): void => {
    const t = v as THREE.Texture | null;
    if (t?.isTexture && t.image instanceof HTMLImageElement && path(t.image.src) === want) out.add(t);
  };
  const mat = (m: THREE.Material): void => { for (const v of Object.values(m)) see(v); for (const u of Object.values((m as THREE.ShaderMaterial).uniforms ?? {})) see(u?.value); };
  scene.traverse((o) => { const m = (o as THREE.Mesh).material; if (Array.isArray(m)) m.forEach(mat); else if (m) mat(m); });
  if (scene instanceof THREE.Scene) { see(scene.background); see(scene.environment); }
  return out;
}
/** how many textures show it now. One that cannot be read leaves what was there */
export async function renewTexture(scene: THREE.Object3D, url: string): Promise<number> {
  const all = of(scene, url);
  if (!all.size) return 0;
  const img = new Image();
  img.src = `${path(url)}?v=${Date.now()}`;
  try { await img.decode(); } catch { return 0; }
  const done = new Set<unknown>();
  for (const t of all) {
    // (a texture's room on the card is made once: another size needs another room)
    const was = t.image as HTMLImageElement;
    if (was.naturalWidth !== img.naturalWidth || was.naturalHeight !== img.naturalHeight || done.has(t.source)) t.dispose();
    if (!done.has(t.source)) { t.source.data = img; done.add(t.source); }
    t.needsUpdate = true;
  }
  return all.size;
}
