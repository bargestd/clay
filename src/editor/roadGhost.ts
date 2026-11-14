// Road edits waiting for the bake, shown in the editor: the city's roads are built by the pipeline (merged surfaces,
// kerbs, markings, lane graph), so a stretch changed in the editor takes effect when the roads stage runs again
// (src/editor/bake.ts). Until then it is a ghost over the road: the stretch as it will be, a translucent ribbon of its
// new width along its new line with its lanes marked (cyan), or hatched red where it is taken out, or tinted with its
// new surface; and where it is now, dashed edges (where its width or line changes). One mesh, one draw, drawn only
// while the editor is open; nothing per frame but the stripes' clock.
import * as THREE from 'three';

export type { GhostItem } from '../gen/place/ghost';
import type { GhostArrays } from '../gen/place/ghost';

export class RoadGhosts {
  readonly mesh: THREE.Mesh;
  private readonly mat: THREE.ShaderMaterial;
  count = 0;

  constructor(scene: THREE.Scene) {
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -8,
      side: THREE.DoubleSide,
      // each pixel blended once (Kobina, 14 Nov 2026: at a junction the ghosts of the roads through a moved node
      // overlapped darker): the first ghost fragment on a pixel sets the stencil's top bit, later ones there are left
      // out (the marks and bands come first in the index, src/gen/place/ghost.ts). The bit is the ghosts' alone: the
      // open drains' and the pools' masks write 1 and the terrain tests 1, before the ghosts in the frame; the frame's
      // clear clears it (src/render/lighting/post.ts; the renderer is made with a stencil, src/main.ts)
      stencilWrite: true,
      stencilRef: 0x80,
      stencilFuncMask: 0x80,
      stencilWriteMask: 0x80,
      stencilFunc: THREE.NotEqualStencilFunc,
      stencilZPass: THREE.ReplaceStencilOp,
      vertexShader: /* glsl */ `
        attribute vec4 aG;      // across (-1..1), along (m), half width (m), lanes
        attribute vec4 aC;      // colour, kind
        varying vec4 vG;
        varying vec4 vC;
        void main() {
          vG = aG; vC = aC;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec4 vG;
        varying vec4 vC;
        void main() {
          float k = vC.w, u = vG.x, s = vG.y, hw = vG.z, lanes = vG.w;
          float x = u * hw;                                            // metres from the centreline
          vec3 col = vC.rgb;
          float a = 0.0;
          if (k < 0.5 || k > 3.5) {
            // the stretch as it will be: a tinted body, solid edges, its lanes dashed (baking: slow pulse)
            float edge = step(hw - 0.35, abs(x));
            float lane = 0.0;
            if (lanes > 1.0) {
              float w = 2.0 * hw / lanes;
              float d = abs(fract((x + hw) / w + 0.5) - 0.5) * w;        // metres from the nearest lane line
              lane = (1.0 - step(0.09, d)) * step(0.5, fract(s / 6.0)) * (1.0 - edge);
            }
            float pulse = k > 3.5 ? 0.5 + 0.5 * sin(uTime * 3.0) : 1.0;
            a = mix(0.4, 0.95, edge) * pulse + lane * 0.8;
            col = mix(col, vec3(1.0), lane);
          } else if (k < 1.5) {
            // taken out: red hatching
            float h = step(0.5, fract((s + x + uTime * 0.6) / 2.4));
            float edge = step(hw - 0.35, abs(x));
            a = max(edge * 0.9, h * 0.55);
          } else if (k < 2.5) {
            // a new surface: its colour, with a fine edge
            a = mix(0.62, 0.95, step(hw - 0.25, abs(x)));
          } else {
            // where it is now: dashed edges
            a = step(0.5, fract(s / 3.0 - uTime * 0.25)) * 0.95;
          }
          if (a < 0.02) discard;
          gl_FragColor = vec4(col, a);
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.mat);
    this.mesh.name = 'editor_road_ghosts';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 20;
    this.mesh.visible = false;
    this.mesh.onBeforeRender = () => { this.mat.uniforms.uTime.value = performance.now() / 1000; };
    scene.add(this.mesh);
  }

  /** the ghosts as the place worker made them (src/gen/place/ghost.ts) */
  set(a: GhostArrays, on: boolean): void {
    this.count = a.count;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(a.pos, 3));
    geo.setAttribute('aG', new THREE.BufferAttribute(a.g, 4));
    geo.setAttribute('aC', new THREE.BufferAttribute(a.c, 4));
    geo.setIndex(new THREE.BufferAttribute(a.index, 1));
    this.mesh.geometry.dispose();
    this.mesh.geometry = geo;
    this.mesh.visible = on && a.index.length > 0;
  }

  show(on: boolean): void { this.mesh.visible = on && (this.mesh.geometry.index?.count ?? 0) > 0; }
}

export { handlePoints, offsetLine } from '../gen/place/ghost';
