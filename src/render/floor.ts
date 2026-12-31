// A project's floor (docs/research/studio, D6): the blocks it has, side by side, flat, in one colour with a line every 10 m and a
// stronger one every 100 m. One draw however many blocks there are; the lines are worked out by the pixel, so there is no texture to
// repeat, and each fades out before it is thinner than a pixel. Nothing is done a frame.
import * as THREE from 'three';
import { RIVER_CUT_GLSL, RIVER_CUT_U } from './riverCut';
import { stencilCut } from './stencilCut';

/** a block by where it is from the middle one, "0,0": east, north */
export const blocksOf = (s: string): [number, number][] => s.split(' ').map((k) => k.split(',').map(Number) as [number, number]).filter((k) => k.length === 2 && k.every(Number.isInteger));
export const FLOOR = { blocks: '0,0', colour: '#8b9096', lines: true };

export class Floor {
  readonly mesh: THREE.InstancedMesh;
  private readonly lines = { value: 1 };
  private readonly mat = new THREE.MeshStandardMaterial({ color: FLOOR.colour, roughness: 0.95 });
  private has = new Set<string>();
  /** told when it has other blocks */
  readonly onSet = new Set<() => void>();
  private wet: ((sh: THREE.WebGLProgramParametersWithUniforms) => void) | null = null;
  /** how it takes the rain, where there is any (before it is first drawn) */
  wets(patch: (sh: THREE.WebGLProgramParametersWithUniforms) => void): void { this.wet = patch; this.mat.needsUpdate = true; }
  /** it may be opened: by a pool or a lake (marked in the stencil before it: openingMaterial), and by a river's own ground (before it is first drawn) */
  opens(): void { stencilCut(this.mat); this.mat.defines = { ...this.mat.defines, RIVERS: 1, RIVER_CLEAN: 1 }; this.mesh.renderOrder = 6; this.mat.needsUpdate = true; }

  /** `side`: a block's (m); `most`: how many there can be */
  constructor(readonly side: number, readonly most: number) {
    this.mat.onBeforeCompile = (sh) => {
      sh.uniforms.uLines = this.lines; Object.assign(sh.uniforms, RIVER_CUT_U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vFloor;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFloor = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec2 vFloor; uniform float uLines;
        #ifdef RIVERS
        ${RIVER_CUT_GLSL}
        #endif
        float ruled(float step_, float wide) {
          vec2 p = vFloor / step_, w = fwidth(p), d = abs(fract(p - 0.5) - 0.5);
          vec2 half_ = max(vec2(wide / step_) * 0.5, w * 0.6);
          vec2 on = (1.0 - smoothstep(half_ - w * 0.5, half_ + w * 0.5, d)) * (1.0 - smoothstep(0.12, 0.35, w));
          return max(on.x, on.y);
        }`)
        .replace('#include <color_fragment>', '#include <color_fragment>\n#ifdef RIVERS\nif (riverCut(vFloor, 0.0)) discard;\n#endif\ndiffuseColor.rgb *= 1.0 - uLines * max(0.16 * ruled(10.0, 0.04), 0.34 * ruled(100.0, 0.1));');
      this.wet?.(sh);
    };
    const g = new THREE.PlaneGeometry(side, side).rotateX(-Math.PI / 2);
    this.mesh = new THREE.InstancedMesh(g, this.mat, most);
    this.mesh.name = 'floor';
    this.mesh.receiveShadow = true;
    this.set(FLOOR.blocks);
  }
  set(blocks: string): void {
    const l = blocksOf(blocks).slice(0, this.most), m = new THREE.Matrix4();
    this.has = new Set(l.map((k) => k.join()));
    l.forEach(([i, j], n) => this.mesh.setMatrixAt(n, m.makeTranslation(i * this.side, 0, -j * this.side)));
    this.mesh.count = l.length;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.computeBoundingSphere();
    this.mesh.computeBoundingBox();
    for (const f of this.onSet) f();
  }
  get colour(): THREE.Color { return this.mat.color; }
  get blocks(): [number, number][] { return [...this.has].map((k) => k.split(',').map(Number) as [number, number]); }
  look(colour: string, lines: boolean): void { this.mat.color.set(colour); this.lines.value = lines ? 1 : 0; }
  keyAt(x: number, y: number): string { return `${Math.round(x / this.side)},${Math.round(y / this.side)}`; }
  at(x: number, y: number): boolean { return this.has.has(this.keyAt(x, y)); }
}
