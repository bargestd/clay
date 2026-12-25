// One fish of the kit's drawn whole and near, where somebody else has it: the one on the player's hook (src/game/angling.ts; the physics moves it,
// turns it and beats its tail: wasm/accra-phys rod.rs). Its near model, its picture and its swimming are the shoals' own (kitFish.ts); its place, its
// turn and its beat are three uniforms. One draw while there is one, nothing else; the file and the pictures are the shoals', fetched once for both.
import * as THREE from 'three';
import { dropKitGeometry, kitFishMaterial, loadKitFish, type HeroUniforms, type KitFish } from './kitFish';
import { LEAPS } from './fishGlsl';
import { FISH } from './species';

export class HeroFish {
  private readonly u: HeroUniforms = { uHeroP: { value: new THREE.Vector3() }, uHeroQ: { value: new THREE.Vector4(0, 0, 0, 1) }, uHeroK: { value: new THREE.Vector3(0, 0.3, 0.37) }, uHeroBeat: { value: new THREE.Vector4() }, uSeaT: { value: 0 } };
  private readonly uWaterY = { value: 0 };
  private readonly uFishClear = { value: 0 };
  private readonly mesh: THREE.Mesh;
  private readonly of = new Map<number, THREE.InstancedBufferGeometry>();
  private readonly none = new THREE.BufferGeometry();
  private readonly off = new THREE.Vector3();
  private readonly q = new THREE.Quaternion();

  private constructor(private readonly kit: KitFish, private readonly parent: THREE.Object3D, caust: { value: THREE.Vector2 }, plain: number | null) {
    const u = { uFishLod: { value: new THREE.Vector2() }, uFishPx: { value: new THREE.Vector4() }, uFishTop: { value: 0 }, uLeaps: { value: new Float32Array(LEAPS * 3) }, uFishClear: this.uFishClear, uSeaT: this.u.uSeaT, uCaust: caust, uWaterY: this.uWaterY };
    this.mesh = new THREE.Mesh(this.none, kitFishMaterial(u, kit.uniforms, 0, plain !== null, this.u));
    Object.assign(this.mesh, { frustumCulled: false, matrixAutoUpdate: false, visible: false, name: 'hero_fish' });
    if (plain !== null) this.mesh.renderOrder = plain;
    parent.add(this.mesh);
  }
  /** `caust`: the sea bed's web of light; `plain`: the water is the plain sheet, drawn in this order (Low and Medium), null: it is not */
  static async make(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, pictures: number, caust: { value: THREE.Vector2 }, plain: number | null): Promise<HeroFish> {
    const h = new HeroFish(await loadKitFish(renderer, pictures), scene, caust, plain);
    // (its program made before it is on a hook)
    h.wear(0);
    await renderer.compileAsync(h.mesh, camera as THREE.PerspectiveCamera, scene);
    return h;
  }
  private wear(kind: number): boolean {
    let g = this.of.get(kind);
    if (!g) {
      const k = this.kit.geometry(FISH[kind]?.id ?? '', 0);
      if (!k) return false;
      k.instanceCount = 1;
      this.of.set(kind, g = k);
    }
    this.mesh.geometry = g;
    return true;
  }
  hide(): void { this.mesh.visible = false; }
  /** as it is this frame: its kind (FISH's order), its length (m), its mouth's place, its turn (x ahead, y its back), its beat (where in it, how wide,
   *  how it bends, how hard), the clock (s), how high the water stands there; `over`: seen from over the plain sheet */
  set(kind: number, long: number, mouth: THREE.Vector3, turn: THREE.Quaternion, beat: ArrayLike<number>, at: number, t: number, water: number, over: boolean): void {
    if (!this.wear(kind)) { this.hide(); return; }
    const m = this.kit.mouth(FISH[kind].id);
    this.u.uHeroP.value.copy(mouth).sub(this.off.set(m[0] * long, m[1] * long, 0).applyQuaternion(this.q.copy(turn)));
    this.u.uHeroQ.value.set(turn.x, turn.y, turn.z, turn.w);
    this.u.uHeroK.value.set(kind, long, 0.37);
    this.u.uHeroBeat.value.set(beat[at], beat[at + 1], beat[at + 2], beat[at + 3]);
    // (kept near nought: a sine of thousands loses its bits)
    this.u.uSeaT.value = t % 1000;
    this.uWaterY.value = water;
    this.uFishClear.value = over && this.mesh.renderOrder ? 0.45 : 0;
    this.mesh.visible = true;
  }
  get tris(): number { return this.mesh.visible ? this.mesh.geometry.drawRange.count / 3 : 0; }
  dispose(): void {
    this.parent.remove(this.mesh);
    (this.mesh.material as THREE.Material).dispose();
    for (const g of this.of.values()) dropKitGeometry(g);
    this.none.dispose();
    this.kit.dispose();
  }
}
