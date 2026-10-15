// Road edits waiting for the bake, shown in the editor: the city's roads are built by the pipeline (merged surfaces,
// kerbs, markings, lane graph), so a stretch changed in the editor takes effect when the roads stage runs again
// (src/editor/bake.ts). Until then it is a ghost over the road: the stretch as it will be, a translucent ribbon of its
// new width along its new line with its lanes marked (cyan), or hatched red where it is taken out, or tinted with its
// new surface; and where it is now, dashed edges (where its width or line changes). One mesh, one draw, drawn only
// while the editor is open; nothing per frame but the stripes' clock.
import * as THREE from 'three';
import type { TerrainSampler } from '../gen/terrainSampler';
import type { RoadEdit, SurfaceKind } from '../roads/types';
import { lineLength, type RoadIndex } from './roadIndex';

const KIND = { changed: 0, hidden: 1, surface: 2, was: 3, baking: 4 } as const;
const SURFACE_RGB: Record<SurfaceKind, [number, number, number]> = {
  asphalt: [0.16, 0.17, 0.19], dirt: [0.62, 0.33, 0.19], concrete: [0.72, 0.71, 0.68], gravel: [0.55, 0.52, 0.47], pavers: [0.58, 0.5, 0.44],
};

export interface GhostItem { edit: RoadEdit; baking: boolean; selected: boolean }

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

  /** rebuild from the edits shown (the index loaded) */
  refresh(items: GhostItem[], index: RoadIndex, terrain: TerrainSampler, on: boolean): void {
    const pos: number[] = [], g: number[] = [], c: number[] = [], idx: number[] = [];
    this.count = 0;
    const ribbon = (q: [number, number][], hw: number, lanes: number, rgb: readonly number[], kind: number, lift: number) => {
      // points every <= 3 m with the line's direction; the along-distance for the dashes
      const xs: number[] = [], ys: number[] = [];
      for (let i = 0; i + 1 < q.length; i++) {
        const n = Math.max(1, Math.ceil(Math.hypot(q[i + 1][0] - q[i][0], q[i + 1][1] - q[i][1]) / 3));
        for (let k = i === 0 ? 0 : 1; k <= n; k++) { xs.push(q[i][0] + ((q[i + 1][0] - q[i][0]) * k) / n); ys.push(q[i][1] + ((q[i + 1][1] - q[i][1]) * k) / n); }
      }
      let prev = -1, s = 0;
      for (let i = 0; i < xs.length; i++) {
        if (i) s += Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]);
        const a = Math.max(0, i - 1), b = Math.min(xs.length - 1, i + 1);
        let tx = xs[b] - xs[a], ty = ys[b] - ys[a];
        const tl = Math.hypot(tx, ty) || 1;
        tx /= tl; ty /= tl;
        const base = pos.length / 3;
        for (const sd of [-1, 1]) {
          const x = xs[i] - ty * hw * sd, y = ys[i] + tx * hw * sd;
          pos.push(x, Math.max(terrain.heightAt(x, y), terrain.heightAt(xs[i], ys[i])) + lift, -y);
          g.push(sd, s, hw, lanes);
          c.push(rgb[0], rgb[1], rgb[2], kind);
        }
        if (prev >= 0) idx.push(prev, prev + 1, base + 1, prev, base + 1, base);
        prev = base;
      }
    };
    for (const { edit: e, baking, selected } of items) {
      const was = index.stretch(e.way, e.t0, e.t1);
      if (was.length < 2) continue;
      const row = index.byId.get(e.way)?.find((w) => w.t0 <= e.t0 + 1e-6 && w.t1 >= e.t1 - 1e-6) ?? index.byId.get(e.way)?.[0];
      const w0 = row?.width ?? 6, lanes0 = row?.lanes ?? 2;
      const line = e.line && e.line.length >= 2 ? e.line : was;
      const width = e.width ?? (e.lanes && e.lanes !== lanes0 && row ? e.lanes * (w0 / Math.max(1, lanes0)) : w0);
      const lanes = e.lanes ?? lanes0;
      const lift = selected ? 0.42 : 0.32;
      this.count++;
      if (e.hidden) { ribbon(was, w0 / 2 + 0.2, 0, [0.95, 0.22, 0.18], KIND.hidden, lift); continue; }
      const moved = !!e.line || Math.abs(width - w0) > 0.05;
      if (moved) {
        // dashed edges where it is now
        for (const sd of [-1, 1]) ribbon(offsetLine(was, sd * (w0 / 2)), 0.18, 0, [1.0, 0.55, 0.15], KIND.was, lift - 0.02);
      }
      const geom = moved || e.lanes !== undefined;
      const rgb = geom ? (selected ? [0.35, 0.92, 1.0] : [0.15, 0.75, 0.95]) : e.surface ? SURFACE_RGB[e.surface] : [0.15, 0.75, 0.95];
      ribbon(line, width / 2, geom ? lanes : 0, rgb, baking ? KIND.baking : geom ? KIND.changed : e.surface ? KIND.surface : KIND.changed, lift);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aG', new THREE.Float32BufferAttribute(g, 4));
    geo.setAttribute('aC', new THREE.Float32BufferAttribute(c, 4));
    geo.setIndex(idx);
    this.mesh.geometry.dispose();
    this.mesh.geometry = geo;
    this.mesh.visible = on && idx.length > 0;
  }

  show(on: boolean): void { this.mesh.visible = on && (this.mesh.geometry.index?.count ?? 0) > 0; }
}

/** a polyline moved sideways by d metres (left of travel positive) */
export function offsetLine(q: [number, number][], d: number): [number, number][] {
  return q.map((p, i) => {
    const a = q[Math.max(0, i - 1)], b = q[Math.min(q.length - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1];
    const l = Math.hypot(tx, ty) || 1;
    tx /= l; ty /= l;
    return [p[0] - ty * d, p[1] + tx * d];
  });
}

/** a line's points thinned to about one every `step` metres (its ends kept): the handles of a realigned stretch */
export function handlePoints(q: [number, number][], step: number): [number, number][] {
  const len = lineLength(q), n = Math.max(1, Math.round(len / step));
  const out: [number, number][] = [];
  let i = 0, acc = 0;
  for (let k = 0; k <= n; k++) {
    const s = (len * k) / n;
    while (i < q.length - 2 && acc + Math.hypot(q[i + 1][0] - q[i][0], q[i + 1][1] - q[i][1]) < s) { acc += Math.hypot(q[i + 1][0] - q[i][0], q[i + 1][1] - q[i][1]); i++; }
    const sl = Math.hypot(q[i + 1][0] - q[i][0], q[i + 1][1] - q[i][1]) || 1, f = Math.max(0, Math.min(1, (s - acc) / sl));
    out.push([+(q[i][0] + (q[i + 1][0] - q[i][0]) * f).toFixed(2), +(q[i][1] + (q[i + 1][1] - q[i][1]) * f).toFixed(2)]);
  }
  return out;
}
