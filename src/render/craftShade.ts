// The shadow of a craft drawn up on the beach, where the sun's shadow maps have none of it. On Low and Medium street furniture is in no map
// (Quality.shadowProps), and every boat stood as if lifted off the sand, the people and the quads beside her with their shadows; on High and Ultra
// the maps' nearest texels are 9 cm and the soft edge three of them, and a ski a metre high or a dugout of half a metre was a smudge (both seen in the
// full game on 25 Dec 2026). It is the street's own way (src/npc/materials.ts castMaterial, Quality.lifeShadows): her far model once more (a ski's or a
// rod's middle one), laid flat along the sun's rays, dark only by what the city's own shadows have left lit, a stencil bit keeping any pixel from being
// darkened twice. She lies along the ground (wasm/accra-sea craft_table.rs lies), so in her own frame the ground is level, `aLie` up: a slope costs
// nothing and cuts nothing off. It follows the ground from her bow to her stern a finger's breadth over it: 4 cm over its highest it came up through
// the boards of a canoe, a dark patch on her bottom (Low, 25 Dec 2026).
// One draw a size ashore in a block, 282 to 737 triangles each (a ski 2,576); nothing where there is none, none at night and none afloat.
import * as THREE from 'three';
import type { TerrainSampler } from '../gen/terrainSampler';
import { castFragment, castMaterial, castSun } from '../npc/materials';
import { sharing } from './levels';
import type { SharedUniforms } from './materials';

/** the sun's share of the light on a beach at noon on High and Ultra (its shadow maps' shadow beside the fishing boat, 25 Dec 2026: 0.30 of the sand's light left) */
const SUNK = 0.7;

export class CraftShade {
  private readonly uSun = { value: new THREE.Vector3(0, 1, 0) };
  private readonly material: THREE.ShadowMaterial;
  /** the shapes, and whose each of their instances is */
  private readonly of = new Map<THREE.InstancedMesh, string[]>();

  constructor(private readonly shared: SharedUniforms, private readonly sun: () => THREE.Vector3, private readonly terrain: TerrainSampler,
    /** Quality.craftShade: the height (m) up to which a craft's shadow is this one */
    readonly upTo: number,
    /** the city's own lighting is on (High and Ultra): it takes SUNK of the light, as a real shadow beside it does; else the street's 0.44 */
    private readonly lit: () => boolean) {
    const m = this.material = castMaterial();
    m.side = THREE.DoubleSide;
    m.polygonOffsetFactor = 0;                       // (that pulls it up through her boards too, the more the flatter it is seen)
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uSun: this.uSun, uNight: shared.uNight });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uSun;\nattribute vec4 aLie;\nfloat lieAt(float x) { float s = clamp(x * aLie.w, -1.0, 1.0); return mix(aLie.y, s < 0.0 ? aLie.x : aLie.z, abs(s)); }')
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
        .replace('#include <begin_vertex>', /* glsl */ `
        vec3 transformed = position;
        {
          // (the way to the sun in her frame; a low sun's shadow is cut off at about four times the height)
          mat3 lM = mat3(instanceMatrix);
          vec3 lS = normalize((uSun * lM) / vec3(dot(lM[0], lM[0]), dot(lM[1], lM[1]), dot(lM[2], lM[2])));
          transformed.xz -= lS.xz / max(lS.y, 0.24) * max(transformed.y - lieAt(position.x), 0.0);
          // (farther off the ground itself is drawn coarser, and nobody sees her boards)
          transformed.y = lieAt(transformed.x) + 0.015 + 0.0015 * max(length((modelViewMatrix * instanceMatrix[3]).xyz) - 14.0, 0.0);
        }`);
      castFragment(sh);
    };
    m.customProgramCacheKey = () => 'craft-lies-shade';
    this.turn();
  }

  /** the sun has moved (asked a few times a second); nothing is drawn at night or under full cloud */
  turn(): void {
    this.uSun.value.copy(this.sun()).normalize();
    this.material.opacity = this.lit() ? SUNK : 0.44;
    this.material.visible = this.shared.uNight.value < 0.99 && castSun.value > 0.01;
  }

  /** how high the ground is in the frame of the one at `k`, under her bow, her middle and her stern, into `to` at `at`; then what makes a place
   *  along her -1 at the first and 1 at the last */
  private lie(m: ArrayLike<number>, k: number, half: number, to: { [i: number]: number }, at: number): void {
    const o = k * 16;
    for (let i = 0; i < 3; i++) {
      const x = (i - 1) * 0.75 * half;
      to[at + i] = (this.terrain.heightAt(m[o + 12] + x * m[o], -(m[o + 14] + x * m[o + 2])) - m[o + 13] - x * m[o + 1]) / m[o + 5];
    }
    to[at + 3] = 1 / (0.75 * half);
  }

  /** a batch's: `geometry` her far model, `half` half her length in her own frame (m) */
  add(geometry: THREE.BufferGeometry, ids: string[], matrices: Float32Array, half: number): THREE.InstancedMesh {
    const g = sharing(geometry), mesh = new THREE.InstancedMesh(g, this.material, ids.length);
    mesh.instanceMatrix = new THREE.InstancedBufferAttribute(matrices, 16);
    const lie = new Float32Array(ids.length * 4);
    for (let k = 0; k < ids.length; k++) this.lie(matrices, k, half, lie, k * 4);
    g.setAttribute('aLie', new THREE.InstancedBufferAttribute(lie, 4));
    mesh.userData.ownGeometry = true;
    mesh.userData.half = half;
    mesh.name = 'craft_shade';
    mesh.matrixAutoUpdate = false;
    mesh.receiveShadow = true;                       // (what it asks the city's shadows with)
    mesh.renderOrder = 19;                           // (with the street's own)
    mesh.raycast = () => {};                         // (nothing is picked by its shadow)
    this.of.set(mesh, ids);
    return mesh;
  }

  /** one of them dragged in the editor */
  move(id: string, m: THREE.Matrix4): void {
    for (const [mesh, ids] of this.of) {
      const k = ids.indexOf(id);
      if (k < 0) continue;
      mesh.setMatrixAt(k, m);
      mesh.instanceMatrix.needsUpdate = true;
      const lie = mesh.geometry.getAttribute('aLie');
      this.lie(mesh.instanceMatrix.array, k, mesh.userData.half as number, lie.array, k * 4);
      lie.needsUpdate = true;
    }
  }

  /** a mesh taken off again (its geometry and its buffers are its batch's to let go of) */
  forget(mesh: THREE.Object3D): void { this.of.delete(mesh as THREE.InstancedMesh); }
}
