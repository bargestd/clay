// A person's shadow in fewer draws (13 Dec 2026). three draws an object with a material a group into the shadow map a
// call a group, every one with the same depth material: the body's face parts as well, whose triangles it hides there
// (figure.ts: their counts held at 0 while the shadow is drawn, a call each with nothing in it), a garment's panels, a
// pair of shoes' materials. A twin draws the same triangles into the shadow map in one call: it shares the mesh's
// attributes and index (nothing copied, nothing sent to the GPU again), draws the range of its groups that cast, with
// the mesh's own depth material and skin, and draws nothing on the screen; the mesh then casts none. Where the groups
// that cast are not one range, or their materials would make depth materials that differ (side, alpha test,
// clipping), the mesh keeps casting as before. Measured at 60 people on High: see docs/worklog/adam-scale-session.md.
//
// The screen's pass is told from a shadow map's by its frustum: three culls an object against the renderer's own
// frustum for the screen and against the light's for a shadow map. A sentinel, first in the person's object, casts
// nothing, so only the screen's pass ever asks it; it keeps each frustum it is asked with and is never drawn. The
// screen's pass comes first in a render (three culls the scene, then draws the shadow maps), so a twin knows a screen's
// frustum before it is asked with it.
//
// TypeScript for three's objects (wasm cannot hold them); per frame it is a few property copies a twin.
import * as THREE from 'three';

/** whether people cast through twins (Quality.humanShadowTwins, ?twins=0|1 in the playground), read as a person is
 *  made */
export const SHADOW_TWINS = { on: true };

/** the frusta the screen is drawn with (one a renderer) */
const screens = new WeakSet<THREE.Frustum>();

/** the first child of a person's object: tells the screen's frustum to the twins */
class Sentinel extends THREE.Mesh {
  constructor() {
    super(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
    this.name = 'shadow-twin-sentinel';
    // (never a caster, whoever sets it: a shadow map's cull would tell it a light's frustum)
    Object.defineProperty(this, 'castShadow', { get: () => false, set: () => {}, configurable: true });
    this.receiveShadow = false;
    this.frustumCulled = true;
  }
  override intersectsFrustum(f: THREE.Frustum): boolean { screens.add(f); return false; }
  override raycast(): void {}
}

/** three's skin on a mesh, as gpuSkin.ts skinMesh puts it on a plain mesh or a SkinnedMesh has it */
interface Skinned {
  isSkinnedMesh?: boolean; skeleton?: THREE.Skeleton | null; bindMatrix?: THREE.Matrix4; bindMatrixInverse?: THREE.Matrix4; bindMode?: THREE.BindMode;
}

/** which of a mesh's groups cast: the body's own triangles only (its face parts cast none), or every group */
export type CastGroups = 'first' | 'all';

const SIDE: Record<number, THREE.Side> = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide };
/** what three's depth material takes from a group's material (WebGLShadowMap getDepthMaterial): groups drawn in one
 *  call only when these are the same, and no alpha test or map cuts the shadow */
function sameDepth(a: THREE.Material, b: THREE.Material): boolean {
  const sa = a.shadowSide ?? SIDE[a.side], sb = b.shadowSide ?? SIDE[b.side];
  const x = a as THREE.MeshStandardMaterial, y = b as THREE.MeshStandardMaterial;
  return a.visible && b.visible && sa === sb && !!x.wireframe === !!y.wireframe
    && !a.alphaTest && !b.alphaTest && !a.alphaToCoverage && !b.alphaToCoverage && !x.alphaMap && !y.alphaMap
    && a.clipShadows === b.clipShadows && a.clippingPlanes === b.clippingPlanes
    && !x.displacementMap && !y.displacementMap;
}

/** a mesh's twin: drawn only into shadow maps, its triangles the range of the source's groups that cast */
class Twin extends THREE.Mesh {
  /** the source's geometry this twin's is made for, and its index */
  private geoOf: THREE.BufferGeometry | null = null;
  private indexOf: THREE.BufferAttribute | null = null;
  /** whether the range was found on the last look: the source casts itself when not */
  ok = false;
  /** whether the source is to cast now (its person's shadow, as the person set it) */
  wanted = false;
  constructor(readonly src: THREE.Mesh, readonly cast: CastGroups) {
    super(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
    this.name = 'shadow-twin';
    this.receiveShadow = false;
    this.frustumCulled = true;
    this.castShadow = true;
    this.matrixAutoUpdate = false;
  }
  /** the source's geometry, index, groups, skin and depth material taken over (each shadow map's cull asks it) */
  look(): boolean {
    const s = this.src, g = s.geometry;
    if (g !== this.geoOf || g.index !== this.indexOf) {
      this.share(g);
    }
    const mats = s.material, groups = g.groups;
    if (!Array.isArray(mats) || !g.index) { this.ok = false; return false; }
    // (the range of the groups that cast, in one piece, their materials alike for the depth pass)
    let first = -1, end = -1, mat: THREE.Material | null = null;
    for (let i = 0; i < groups.length; i++) {
      const gr = groups[i], m = mats[gr.materialIndex ?? 0];
      if (!m || !m.visible || (this.cast === 'first' && (gr.materialIndex ?? 0) > 0) || gr.count === 0) continue;
      if (mat === null) { mat = m; first = gr.start; end = gr.start + gr.count; continue; }
      if (gr.start !== end || !sameDepth(mat, m)) { this.ok = false; return false; }
      end = gr.start + gr.count;
    }
    // (within the source's own draw range, as three cuts each group's)
    const dr = g.drawRange;
    first = Math.max(first, dr.start); end = Math.min(end, dr.start + dr.count);
    if (mat === null || end <= first) { this.ok = false; return false; }
    this.geometry.drawRange.start = first;
    this.geometry.drawRange.count = end - first;
    this.material = mat;
    this.customDepthMaterial = s.customDepthMaterial;
    this.customDistanceMaterial = s.customDistanceMaterial;
    const a = s as unknown as Skinned, t = this as unknown as Skinned;
    t.isSkinnedMesh = !!a.isSkinnedMesh;
    t.skeleton = a.skeleton ?? null;
    if (a.bindMatrix) { t.bindMatrix = a.bindMatrix; t.bindMatrixInverse = a.bindMatrixInverse; t.bindMode = a.bindMode; }
    this.ok = true;
    return true;
  }
  /** the source's attributes and index shared: the same buffers on the GPU */
  private share(g: THREE.BufferGeometry): void {
    const t = this.geometry;
    // (the attributes' table itself shared: one set later on the source is the twin's too)
    (t as { attributes: Record<string, THREE.BufferAttribute | THREE.InterleavedBufferAttribute> }).attributes = g.attributes;
    t.morphAttributes = g.morphAttributes;
    t.morphTargetsRelative = g.morphTargetsRelative;
    t.index = g.index;
    if (g !== this.geoOf) {
      this.geoOf?.removeEventListener('dispose', this.onSourceGone);
      g.addEventListener('dispose', this.onSourceGone);
    }
    this.geoOf = g;
    this.indexOf = g.index;
  }
  /** the source's geometry gone: the twin's let go of its buffers without freeing them (they are the source's, some
   *  shared by everyone drawn on a topology), and its own state on the GPU freed */
  private readonly onSourceGone = (): void => { this.release(); };
  release(): void {
    const t = this.geometry;
    (t as { attributes: Record<string, unknown> }).attributes = {};
    t.morphAttributes = {};
    t.index = null;
    this.geoOf?.removeEventListener('dispose', this.onSourceGone);
    this.geoOf = null;
    this.indexOf = null;
    t.dispose();
    this.geometry = new THREE.BufferGeometry();
    this.ok = false;
  }
  override intersectsFrustum(f: THREE.Frustum): boolean {
    if (screens.has(f)) return false;
    if (!this.look()) return false;
    return !this.src.frustumCulled || this.src.intersectsFrustum(f);
  }
  override raycast(): void {}
}

/** a person's twins: made for the meshes that cast in more than one draw, kept while they cast */
export class ShadowTwins {
  private readonly sentinel = new Sentinel();
  private readonly twins = new Map<THREE.Mesh, Twin>();
  constructor(private readonly root: THREE.Object3D) {
    root.add(this.sentinel);
    // (first: the screen's pass asks it before any twin)
    root.children.splice(root.children.indexOf(this.sentinel), 1);
    root.children.unshift(this.sentinel);
  }
  /** after the person's meshes were told whether they cast: each mesh drawn in more than one group that `castOf`
   *  says how to cast ('first' for the body, whose face parts cast none; null: not twinned) casts through a twin when
   *  it casts; twins of meshes no longer in the person let go */
  apply(castOf: (m: THREE.Mesh) => CastGroups | null): void {
    const seen = new Set<THREE.Mesh>();
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || m instanceof Twin || m === this.sentinel || !Array.isArray(m.material) || m.geometry.groups.length < 2) return;
      const cast = castOf(m);
      if (!cast) return;
      let t = this.twins.get(m);
      // (none made for a mesh that does not cast now: a far stand-in's, a small part's)
      if (!t && !m.castShadow) return;
      if (!t || t.cast !== cast) {
        if (t) { t.removeFromParent(); t.release(); }
        t = new Twin(m, cast);
        this.twins.set(m, t);
      }
      // (its world the source's: computed on the next update even where the source's own does not change)
      if (t.parent !== m) { m.add(t); t.matrixWorldNeedsUpdate = true; }
      t.wanted = m.castShadow;
      seen.add(m);
    });
    for (const [m, t] of this.twins) {
      if (seen.has(m)) continue;
      t.removeFromParent();
      t.release();
      this.twins.delete(m);
    }
    this.frame();
  }
  /** each frame, before the render: a source whose groups stopped being one range casts itself again, and the other
   *  way (a few property reads a twin) */
  frame(): void {
    for (const [m, t] of this.twins) {
      const ok = t.wanted && t.look();
      t.castShadow = ok;
      m.castShadow = t.wanted && !ok;
    }
  }
  dispose(): void {
    for (const [, t] of this.twins) { t.removeFromParent(); t.release(); }
    this.twins.clear();
    this.sentinel.removeFromParent();
    this.sentinel.geometry.dispose();
    (this.sentinel.material as THREE.Material).dispose();
  }
}
