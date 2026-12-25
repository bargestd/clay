// A fishing rod in somebody's hand: the model of src/render/craft.ts (`accra/fishing-rod~up`: its crank's corners marked), bent by what pulls
// at its tip, its reel's handle turned, and its line from the spool through the rings to wherever its end is. The bend is one sum, the same
// for the drawing (below), the line's rings and the physics (wasm/accra-sea craft_table.rs rod_at): the rod's middle goes aside by the square of the
// way along it. The line is a strip of 25 quads an instance each, turned to the eye, as wide as it is or most of a pixel, and as faint as that makes it.
// Who fishes, casts and reels is the game's (wasm/accra-phys); it tells this one thing a frame: `set`.
// A frame: one call into Rust, 312 bytes to the GPU, two draws (the rod, the line); hidden, nothing.
import * as THREE from 'three';
import { rodBend, rodLine } from '../wasm/sea/accra_sea.js';
import type { SharedUniforms } from './materials';
import { FLOAT_ABOVE, kitMaterial } from './kit/material';

/** the asset a rod in the hand is made from (src/render/placedAssets.ts template) */
export const ROD_HELD = 'accra/fishing-rod~up';
/** craft_table.rs: where it begins to give, how far from there to its tip, its crank's axle (along z), the places of its line, the most it bends */
const GIVES = 0.16, LONG = 2.2495 - GIVES, AXLE = [-0.0129, -0.1248], PLACES = 26, MOST = 1.1;
/** the line: half as thick as it is drawn at the least (px), and its own half (m) */
const LINE_PX = 0.6, LINE_R = 0.0004;
/** how much of what is behind it the line covers at the least; the rod: half as thick as it is drawn at the least (px), and its own half where it begins to
 *  give and at its tip (m): from a few metres its upper half was thinner than a pixel and was not there at all, 25 Dec 2026 */
const LINE_SHOWS = 0.42, ROD_PX = 0.55, ROD_R = [0.0055, 0.0012];

/** what a rod asks of the model it is made from: its geometry near to far, one part each */
export interface RodModel { parts: { geometry: THREE.BufferGeometry }[]; lods?: { parts: { geometry: THREE.BufferGeometry }[][] } }

/** the kit's material with the rod's bend and its crank's turn */
function rodMaterial(shared: SharedUniforms, u: { uBend: { value: THREE.Vector2 }; uCrank: { value: THREE.Vector2 }; uPx: { value: number } }): THREE.MeshStandardMaterial {
  const m = kitMaterial(shared, THREE.DoubleSide), kit = m.onBeforeCompile.bind(m);
  m.onBeforeCompile = (sh, r) => {
    kit(sh, r);
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec2 uBend, uCrank;\nuniform float uPx;')
      // (the kit has it twice, for what floats and for what does not)
      .replace(/#include <beginnormal_vertex>/g, /* glsl */ `#include <beginnormal_vertex>
        vec3 rP = position;
        if (aKit.w > 254.5) {
          mat2 rC = mat2(uCrank.y, uCrank.x, -uCrank.x, uCrank.y);
          vec2 rA = vec2(${AXLE[0]}, ${AXLE[1]});
          rP.xy = rA + rC * (rP.xy - rA); objectNormal.xy = rC * objectNormal.xy;
        }
        // (craft_table.rs rod_at; the normals turn with the rod's own way)
        float rT = max(rP.x - ${GIVES}, 0.0) / ${LONG.toFixed(4)};
        float rO = length(objectNormal.yz), rL = ${ROD_PX.toFixed(2)} * uPx * length((modelMatrix * vec4(position, 1.0)).xyz - cameraPosition) - mix(${ROD_R[0]}, ${ROD_R[1]}, min(rT, 1.0));
        if (rP.x > ${GIVES} && rL > 0.0 && rO > 0.1) rP.yz += objectNormal.yz * (rL / rO);
        vec2 rW = uBend * (2.0 * rT / ${LONG.toFixed(4)});
        float rI = inversesqrt(1.0 + dot(rW, rW));
        objectNormal = normalize(vec3((objectNormal.x - dot(rW, objectNormal.yz)) * rI, objectNormal.yz + rW * objectNormal.x * rI));
        rP = vec3(rP.x - ${(2 / 3).toFixed(5)} * dot(uBend, uBend) * rT * rT * rT / ${LONG.toFixed(4)} - dot(rP.yz, rW) * rI, rP.yz + uBend * rT * rT);`)
      .replace('#include <begin_vertex>', 'vec3 transformed = rP;')
      // (the mark is no glow of its own)
      .replace('vKit = aKit * vec4(1.0, 1.0 / 255.0, 1.0 / 255.0, 1.0 / 255.0);', 'vKit = aKit * vec4(1.0, 1.0 / 255.0, 1.0 / 255.0, 0.0);');
  };
  m.customProgramCacheKey = () => 'propskit-rod2';
  return m;
}

/** the line's: a pale thread in the day's light, less at night. `laid`: the sea is laid over the finished picture by its depth and its mark (High and Ultra), so
 *  the line says both, and what of it shows is one share all along: without, it ended at the horizon */
function lineMaterial(shared: SharedUniforms, uPx: { value: number }, laid: boolean): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    ...(laid ? { defines: { ROD_LAID: '' }, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusConstantAlphaFactor, blendAlpha: LINE_SHOWS, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.ZeroFactor } : {}),
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uPx, uNight: shared.uNight }, transparent: true, depthWrite: laid, side: THREE.DoubleSide, fog: true,
    vertexShader: /* glsl */ `
      attribute vec3 aA, aB;
      attribute vec2 aCorner;
      uniform float uPx;
      varying float vShow;
      #include <common>
      #include <fog_pars_vertex>
      #include <logdepthbuf_pars_vertex>
      void main() {
        vec3 p = (modelMatrix * vec4(mix(aA, aB, aCorner.x), 1.0)).xyz, eye = cameraPosition - p;
        float far = max(length(eye), 1e-3), least = ${LINE_PX.toFixed(2)} * uPx * far, half_ = max(least, ${LINE_R});
        vec3 side = cross(aB - aA, eye);
        p += (dot(side, side) > 1e-12 ? normalize(side) : vec3(1.0, 0.0, 0.0)) * half_ * aCorner.y;
        // (thinner than its strip, it covers less of it; no fainter than an angler's eye still finds it, and gone by 60 m)
        vShow = max(${LINE_R} / half_, ${LINE_SHOWS}) * (1.0 - smoothstep(35.0, 60.0, far));
        vec4 mvPosition = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <logdepthbuf_vertex>
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform float uNight;
      varying float vShow;
      #include <common>
      #include <fog_pars_fragment>
      #include <logdepthbuf_pars_fragment>
      void main() {
        #include <logdepthbuf_fragment>
        gl_FragColor = vec4(vec3(0.78, 0.82, 0.8) * (1.0 - 0.93 * uNight), vShow);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
        #ifdef ROD_LAID
          if (vShow < 0.2) discard;
          gl_FragColor = vec4(gl_FragColor.rgb * ${LINE_SHOWS}, ${FLOAT_ABOVE});
        #endif
      }`,
  });
}

export class Rod {
  readonly mesh: THREE.Mesh;
  readonly line: THREE.Mesh;
  private readonly levels: THREE.BufferGeometry[];
  private readonly uPx = { value: 0.001 };
  private readonly u = { uBend: { value: new THREE.Vector2() }, uCrank: { value: new THREE.Vector2(0, 1) }, uPx: this.uPx };
  private readonly io = new Float32Array(PLACES * 3);
  private readonly run: THREE.InstancedInterleavedBuffer;
  private level = 0;

  constructor(model: RodModel, shared: SharedUniforms, private readonly parent: THREE.Object3D, laid = false) {
    this.levels = [model.parts[0].geometry, ...(model.lods?.parts.map((l) => l[0].geometry) ?? [])];
    this.mesh = new THREE.Mesh(this.levels[0], rodMaterial(shared, this.u));
    // (bent it leaves the bounds it was made with)
    this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.castShadow = false; this.mesh.receiveShadow = true;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3));
    g.setAttribute('aCorner', new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, 1, -1, 1, 1]), 2));
    g.setIndex([0, 2, 3, 0, 3, 1]);
    this.run = new THREE.InstancedInterleavedBuffer(this.io, 3).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedInterleavedBuffer;
    g.setAttribute('aA', new THREE.InterleavedBufferAttribute(this.run, 3, 0));
    g.setAttribute('aB', new THREE.InterleavedBufferAttribute(this.run, 3, 3));
    g.instanceCount = PLACES - 1;
    this.line = new THREE.Mesh(g, lineMaterial(shared, this.uPx, laid));
    this.line.frustumCulled = false; this.line.matrixAutoUpdate = false; this.line.renderOrder = 6;
    this.mesh.name = 'rod'; this.line.name = 'rod_line';
    this.show(false);
    parent.add(this.mesh, this.line);
  }

  show(on: boolean): void { this.mesh.visible = this.line.visible = on; }

  /** what a pull of so many newtons at its tip bends it (m, up and aside as the rod lies): craft_table.rs rod_bend */
  static bend(x: number, y: number, z: number): [number, number] { const b = rodBend(x, y, z); return [b[0], b[1]]; }

  /**
   * As it is this frame. `at`: the rod's place in the world (its x along it to the tip, y up from the reel's side, its origin where the hand
   * is); `up`, `aside`: how far its tip is bent (m, Rod.bend); `crank`: how far its handle has turned (rad); `end`: where the line ends in the world,
   * null: no line out; `slack`: how much more of it is out than the way there (m); `eye`, `px`: the camera's place, and how high a pixel is a metre off
   */
  set(at: THREE.Matrix4, up: number, aside: number, crank: number, end: THREE.Vector3 | null, slack: number, eye: THREE.Vector3, px: number): void {
    const e = at.elements, k = Math.min(1, MOST / Math.max(1e-6, Math.hypot(up, aside)));
    this.u.uBend.value.set(up * k, aside * k);
    this.u.uCrank.value.set(Math.sin(crank), Math.cos(crank));
    this.uPx.value = px;
    for (let i = 0; i < 9; i++) this.io[i] = e[i + (i / 3 | 0)];
    const l = rodLine(this.io, up * k, aside * k, (end?.x ?? e[12]) - e[12], (end?.y ?? e[13]) - e[13], (end?.z ?? e[14]) - e[14], slack, Math.hypot(eye.x - e[12], eye.y - e[13], eye.z - e[14]), this.level);
    if (l !== this.level) { this.level = l; this.mesh.geometry = this.levels[Math.min(l, this.levels.length - 1)]; }
    this.mesh.matrix.copy(at); this.mesh.matrixWorldNeedsUpdate = true;
    this.line.matrix.makeTranslation(e[12], e[13], e[14]); this.line.matrixWorldNeedsUpdate = true;
    this.run.needsUpdate = true;
    this.mesh.visible = true; this.line.visible = !!end;
  }

  dispose(): void {
    this.parent.remove(this.mesh, this.line);
    (this.mesh.material as THREE.Material).dispose(); (this.line.material as THREE.Material).dispose(); this.line.geometry.dispose();
  }
}
