// The road signs' faces on the page (src/render/signs/signs.ts): the fixed designs' list with each one's shape and ground
// colour, and the texture arrays the faces live in (four inks as signed distances, drawn and baked in a worker:
// src/workers/signs.worker.ts, src/render/signs/draw.ts, wasm/accra-signs face.rs), a layer uploaded as it comes back.
import * as THREE from 'three';
import { memory } from '../../stream/memory';
import type { SignAsk, SignFace } from '../../workers/signs.worker';

/** the shapes (wasm/accra-signs mesh.rs `shape`) */
export const SIGN = { stop: 0, giveway: 1, round: 2, busstop: 3, name: 4, board2: 5, board3: 6, overhead: 7, ramp: 8, warning: 9 } as const;
/** the plates' ground colours (src/render/signs/material.ts GROUND) */
export const GROUND = { blue: 0, green: 1, red: 2, white: 3 } as const;

/** the fixed designs in their layers' order: the shape each is printed on, and its ground */
const DESIGNS = [
  ['stop', SIGN.stop, GROUND.red], ['giveway', SIGN.giveway, GROUND.red],
  ['speed30', SIGN.round, GROUND.red], ['speed50', SIGN.round, GROUND.red], ['speed60', SIGN.round, GROUND.red], ['speed80', SIGN.round, GROUND.red], ['speed100', SIGN.round, GROUND.red],
  ['noentry', SIGN.round, GROUND.red], ['ramp', SIGN.ramp, GROUND.red], ['busstop', SIGN.busstop, GROUND.blue],
  ['noparking', SIGN.round, GROUND.blue], ['nostopping', SIGN.round, GROUND.blue], ['keepright', SIGN.round, GROUND.blue],
  ['roundabout', SIGN.warning, GROUND.red], ['crossroads', SIGN.warning, GROUND.red], ['bendleft', SIGN.warning, GROUND.red], ['bendright', SIGN.warning, GROUND.red], ['crossing', SIGN.warning, GROUND.red],
] as const;
export type FixedDesign = (typeof DESIGNS)[number][0];
export const SPEEDS = [30, 50, 60, 80, 100] as const;
/** a fixed design's layer */
export const designOf = (id: FixedDesign): number => DESIGNS.findIndex((d) => d[0] === id);
export const isDesign = (id: string): id is FixedDesign => DESIGNS.some((d) => d[0] === id);
export const shapeOfDesign = (k: number): number => DESIGNS[k][1];
export const groundOfDesign = (k: number): number => DESIGNS[k][2];
/** the speed limit's design (the nearest the designs have) */
export const speedDesign = (kmh: number): number => designOf(`speed${SPEEDS.reduce((a, b) => (Math.abs(b - kmh) < Math.abs(a - kmh) ? b : a))}`);

/** an arrow for a direction board's way: ahead, left, right, half left, half right */
export type Arrow = 'up' | 'left' | 'right' | 'upleft' | 'upright' | '';

/** a layer's size of each kind (boards 4:3, names 6:1, the fixed designs square) */
const SIZE = [[512, 384], [384, 64], [256, 256]] as const;

/** the three arrays: 0 boards, 1 street names, 2 the fixed designs */
export class FaceArrays {
  readonly tex: THREE.DataArrayTexture[];
  /** layers drawn, the worker's time on them (ms), bytes on the GPU */
  readonly stats = { drawn: 0, ms: 0, bytes: 0 };
  private readonly worker: Worker;
  /** `boards`, `names`: layers of each; `into`: called when a layer's picture is in (kind, layer, text id) */
  constructor(private readonly renderer: THREE.WebGLRenderer, boards: number, names: number, into: (kind: number, layer: number, id: number) => void) {
    this.tex = SIZE.map(([w, h], k) => {
      const n = [boards, names, DESIGNS.length][k], t = new THREE.DataArrayTexture(null, w, h, n);
      t.colorSpace = THREE.NoColorSpace;
      t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
      t.anisotropy = 4;
      // (its storage with every mip made now, empty; each layer's own mips come from the worker)
      t.generateMipmaps = true; t.source.dataReady = false; t.needsUpdate = true;
      renderer.initTexture(t);
      t.generateMipmaps = false;
      this.stats.bytes += w * h * 4 * n * 1.34;
      return t;
    });
    memory.add('signs', this.stats.bytes);
    this.worker = new Worker(new URL('../../workers/signs.worker.ts', import.meta.url), { type: 'module', name: 'signs' });
    this.worker.onmessage = (e: MessageEvent<SignFace>) => { this.put(e.data); into(e.data.kind, e.data.layer, e.data.id); };
    this.worker.onerror = (e) => console.error('signs worker', e.message);
    DESIGNS.forEach((d, k) => this.ask(2, k, k, d[0]));
  }
  /** draw `text` into a layer; `part`: how much of its height the drawing takes */
  ask(kind: number, layer: number, id: number, text: string, part = 1): void {
    const [w, h] = SIZE[kind];
    this.worker.postMessage({ kind, layer, id, text, w, h, part } satisfies SignAsk);
  }
  private put(f: SignFace): void {
    const r = this.renderer, gl = r.getContext() as WebGL2RenderingContext;
    const tex = (r.properties.get(this.tex[f.kind]) as { __webglTexture?: WebGLTexture }).__webglTexture;
    if (!tex) return;
    const st = r.state as unknown as { bindTexture(type: number, tex: WebGLTexture): void; pixelStorei(k: number, v: number | boolean): void };
    st.bindTexture(gl.TEXTURE_2D_ARRAY, tex);
    st.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); st.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); st.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    for (let l = 0, w = f.w, h = f.h, o = 0; o < f.px.length; l++) {
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, l, 0, 0, f.layer, w, h, 1, gl.RGBA, gl.UNSIGNED_BYTE, f.px, o);
      o += w * h * 4; w = Math.max(1, w >> 1); h = Math.max(1, h >> 1);
    }
    this.stats.drawn++; this.stats.ms += f.ms;
  }
}
