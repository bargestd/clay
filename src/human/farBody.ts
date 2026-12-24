// The shared far body (Adam at scale, 13 Dec 2026; Kobina: "at some LODS I believe body can be shared/referenced or
// instances to save memory").
//
// At the far level (ladder.ts L4: 8 to 35 px tall, colour a vertex, skinned on the GPU, gpuSkin.ts) a person who has
// stayed there a while (SpawnOptions.sharedFar, the game's Quality.humanSharedFar) is drawn by a stand-in and lets its
// own full-size body go (spawn.ts sleep): its buffers on the GPU (21,049 render vertices for the 217 the far level
// draws), its Human in the body's worker and its fits in the clothes'. Kept, as letting them go cost a wake more than
// a frame has (figure.ts releaseGpu): its arrays on the page and its expressions' table on the GPU. Its clothes, shoes
// and hair stay as they were drawn. Coming nearer, its workers are loaded and baked again (spawn.ts rouse), and it is
// switched to its new level as any person is; the stand-in drawn until that switch is shown.
//
// The stand-in is the far level's mesh on its variant's street rest (ADR-0014's ten; archetypes.json), one copy for
// everyone of that variant, scaled about the feet in the vertex stage by the mesh's bind matrix (so it is skinned by
// the person's own street palette, the one its clothes are, and costs nothing a pose). The person's own: its paint
// (the far level's colour, figure.ts paintFar) and its far triangles as drawn (the outfit's hides out). The variant is
// the one whose scaled rest comes nearest the person's own (the body's worker: farbody.rs far_fit); measured over the
// playground's 19 (seed 7), the farthest vertex 21.5 mm off, 0.44 px at the level's tallest. A person no variant
// comes within FAR_FIT_MOST of is stood in for by its own far rest (217 vertices of its own, 5 KB).
//
// Its base layer (the minors' vest and shorts, the adults' pants; baseLayer.ts), where the far level draws it: the
// layer's own far triangles as drawn, its shape's offset from the skin (Adam's, BaseLayerShape over the person's street
// rest) laid on the variant's, its normals and hem field, drawn with the layer's own material (baseLayerMaterial and
// patchBaseLayer, the knit, the cut at the hem and its band), one a cut and band.
//
// Not the far level's look exactly: the stand-in's material is the far material's values (figure.ts FAR_LOOK) without
// its live slopes (none under the GPU's skinning anyway) and without the expressions, so a far face is at rest (an
// expression's moves at the far level's face are under a tenth of a pixel there); the layer's without the wet and the
// dirt (a person wet or dirty is not stood in for: spawn.ts sleepable).
import * as THREE from 'three';
import { FAR_LOOK, type FarParts } from './figure';
import { baseLayerMaterial, patchBaseLayer } from './baseLayer';
import { bodySkin, skinMesh, type StreetPalette } from './gpuSkin';
import { DNA_DEFAULT, type HumanDNA } from './dna.gen';
import type { Topology } from './protocol';
import { layerRest } from './farBatch';

/** the farthest a variant's scaled far rest may come from a person's own at any vertex and stand in for it (m): 0.6 px
 *  at the far level's tallest (35 px for 1.7 m) */
export const FAR_FIT_MOST = 0.03;

/** a far rest drawn by stand-ins: a variant's (everyone of it), or one person's own */
export interface FarShape {
  /** the variant's id; null: a person's own */
  variant: string | null;
  /** its attributes, the stand-ins' shared: position, normal, the street skin */
  readonly attributes: Record<'position' | 'normal' | 'skinIndex' | 'skinWeight', THREE.BufferAttribute>;
}

/** a variant a person may be stood in for by: its id, its DNA as made for its people (archetypes.json over the
 *  defaults: the playground's personDna, before each person's own changes) */
interface Candidate { id: string; minor: boolean; text: string }

/** one person's stand-in: its body (the shape's attributes, its own paint and triangles) and its base layer, drawn by
 *  its palette */
export class FarStandIn {
  readonly object = new THREE.Group();
  readonly mesh: THREE.Mesh;
  readonly layer: THREE.Mesh | null = null;
  private readonly bind = new THREE.Matrix4();
  constructor(readonly shape: FarShape, parts: FarParts, readonly scale: number, bodies: FarBodies, palette: StreetPalette) {
    this.object.name = 'far-stand-in';
    this.bind.makeScale(scale, scale, scale);
    const g = new THREE.BufferGeometry();
    for (const [k, a] of Object.entries(shape.attributes)) g.setAttribute(k, a);
    g.setAttribute('color', new THREE.BufferAttribute(parts.colour, 3));
    g.setIndex(new THREE.BufferAttribute(parts.index, 1));
    this.mesh = this.part(g, bodies.material, palette);
    const l = parts.layer;
    if (l) {
      // (the layer's shape: the variant's rest and Adam's offset from the person's skin, which the scale leaves as it is)
      // (in the crowd's kernel, wasm/accra-crowd layer_rest: the same floats to the bit)
      const pos = layerRest(shape.attributes.position.array as Float32Array, l.offset, scale);
      const lg = new THREE.BufferGeometry();
      lg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      lg.setAttribute('normal', new THREE.BufferAttribute(l.normal, 3));
      lg.setAttribute('aBase', new THREE.BufferAttribute(l.base, 1));
      lg.setAttribute('skinIndex', shape.attributes.skinIndex);
      lg.setAttribute('skinWeight', shape.attributes.skinWeight);
      lg.setIndex(new THREE.BufferAttribute(l.index, 1));
      this.layer = this.part(lg, bodies.layerMaterial(l.iso, l.band), palette);
    }
  }
  private part(g: THREE.BufferGeometry, material: THREE.Material, palette: StreetPalette): THREE.Mesh {
    const m = new THREE.Mesh(g, material);
    // (culled with its person, Human.see; no shadow, as the far level casts none)
    m.frustumCulled = false;
    m.castShadow = false;
    m.receiveShadow = true;
    skinMesh(m, palette, this.bind);
    this.object.add(m);
    return m;
  }
  /** its own buffers let go (the paint, the triangles, the layer's, and its own far rest if it had no variant's); a
   *  variant's shape and the skin are everyone's */
  dispose(): void {
    this.object.removeFromParent();
    const g = this.mesh.geometry;
    for (const k of this.shape.variant ? Object.keys(this.shape.attributes) : ['skinIndex', 'skinWeight']) g.deleteAttribute(k);
    g.dispose();
    if (this.layer) {
      const lg = this.layer.geometry;
      lg.deleteAttribute('skinIndex');
      lg.deleteAttribute('skinWeight');
      lg.dispose();
    }
  }
}

/** A kit's far bodies: the far level's vertices and street skin, read once; the variants' shapes, made once each */
export class FarBodies {
  /** each far vertex's render vertex, and each render vertex's far vertex (-1: none) */
  readonly render: Uint32Array;
  readonly local: Int32Array;
  /** the one material every stand-in is drawn with (one program) */
  readonly material = new THREE.MeshStandardMaterial({ ...FAR_LOOK });
  private readonly skinIndex: THREE.BufferAttribute;
  private readonly skinWeight: THREE.BufferAttribute;
  private readonly shapes = new Map<string, FarShape>();
  /** the base layer's material a cut and band (baseLayer.ts as it is: two in all, the minors' layer and the pants) */
  private readonly layers = new Map<string, THREE.Material>();
  private candidatesNow: Promise<Candidate[]> | null = null;
  private readonly warmed = new Map<string, Promise<void>>();

  private constructor(topology: Topology, far: NonNullable<Topology['levels']>[number], private readonly packUrl: string) {
    const R = far.render, n = R.length;
    this.render = R;
    this.local = new Int32Array(topology.vertices).fill(-1);
    for (let i = 0; i < n; i++) this.local[R[i]] = i;
    // (the street skin as the far level draws it on the GPU: the body's, a finger's bone folded into its hand)
    const s = bodySkin(topology.skin), si = s.index.array as Uint8Array, sw = s.weight.array as Float32Array;
    const ix = new Uint8Array(4 * n), w = new Float32Array(4 * n);
    for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { ix[4 * i + k] = si[4 * R[i] + k]; w[4 * i + k] = sw[4 * R[i] + k]; }
    this.skinIndex = new THREE.BufferAttribute(ix, 4);
    this.skinWeight = new THREE.BufferAttribute(w, 4);
  }
  /** the kit's, or null when its pack has no far level */
  static of(topology: Topology, packUrl: string): FarBodies | null {
    const far = topology.levels?.find((l) => l.name === 'far');
    return far ? new FarBodies(topology, far, packUrl) : null;
  }

  /** the variants a person may be stood in for by, as their DNA's texts: those of its age's (a minor's, an adult's) */
  async candidates(dna: HumanDNA): Promise<Candidate[]> {
    this.candidatesNow ??= fetch(new URL('archetypes.json', new URL(this.packUrl, location.href)))
      .then((r) => (r.ok ? r.json() as Promise<{ variants: { id: string; band: string; ages: [number, number]; dna: HumanDNA }[] }> : { variants: [] }))
      .then((a) => a.variants.map((v) => ({
        id: v.id, minor: v.band === 'child' || v.band === 'teen' || v.ages[0] < 18,
        text: JSON.stringify({ ...structuredClone(DNA_DEFAULT), ...structuredClone(v.dna) }),
      })))
      .catch(() => []);
    const minor = dna.body.age < 18;
    return (await this.candidatesNow).filter((c) => c.minor === minor);
  }

  /** a variant's shape (its far rest and that rest's own normals, as the body's worker made them: 'farFit'), made by
   *  the first person stood in for by it and drawn by everyone after; or a person's own (`variant` null) */
  shape(variant: string | null, position: Float32Array, normal: Float32Array): FarShape {
    const had = variant ? this.shapes.get(variant) : undefined;
    if (had) return had;
    const shape: FarShape = {
      variant,
      attributes: { position: new THREE.BufferAttribute(position, 3), normal: new THREE.BufferAttribute(normal, 3), skinIndex: this.skinIndex, skinWeight: this.skinWeight },
    };
    if (variant) this.shapes.set(variant, shape);
    return shape;
  }
  /** the base layer's material for a stand-in, by its cut and band */
  layerMaterial(iso: number, band: readonly [number, number, number]): THREE.Material {
    const key = `${iso}|${band.join(',')}`;
    let m = this.layers.get(key);
    if (!m) {
      const u = { uLayerIso: { value: iso }, uLayerBand: { value: new THREE.Vector3(...band) } };
      const mat = baseLayerMaterial();
      mat.onBeforeCompile = (sh) => patchBaseLayer(sh, u, false);
      mat.customProgramCacheKey = () => 'Adam-far-stand-in-layer';
      this.layers.set(key, (m = mat));
    }
    return m;
  }
  /** the variants' shapes made so far (each one copy, everyone's) */
  get shared(): number { return this.shapes.size; }

  /** the stand-ins' programs (the body's, the layer's) made on `renderer` before the first of each is shown (in
   *  parallel where the GPU can, as the GPU's skinning's are: spawn.ts warmGpu), skinned as they are drawn; at once
   *  with no renderer */
  warm(drawer: { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.Camera } | null, standIn: FarStandIn): Promise<void> {
    if (!drawer) return Promise.resolve();
    const key = standIn.layer ? 'layer' : 'body';
    let w = this.warmed.get(key);
    if (!w) this.warmed.set(key, (w = drawer.renderer.compileAsync(standIn.object, drawer.camera, drawer.scene).then(() => undefined)));
    return w;
  }
}
