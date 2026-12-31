// Hand-built landmark models (blender/landmarks/*.py -> public/data/v1/landmarks/*.glb; registry src/hero/landmarks.gen.ts),
// placed at their anchors on High and Ultra and drawn with the authored-building materials: each glTF material's name
// carries its look (blender/lib/accra.py), which becomes the per-vertex attributes of src/render/heroMaterial.ts.
// On Low and Medium only the models with a low-poly version load (`low` in the registry: places the building data
// misses altogether), from that file.
// The models stream as the chunks do (src/stream/streaming.ts), a site each, within the building radius: a generation
// worker reads the file and makes the model ready to draw (src/gen/landmark.ts); here its buffers are wrapped, go to
// the GPU a few a frame within the upload budget, and it is shown whole. The shader programs are used once while the
// city loads, so the first model to arrive compiles nothing.
import type { LightDoc } from './lights/doc';
import * as THREE from 'three';
import type { LandmarkMesh, LandmarkPart } from '../gen/landmark';
import { LANDMARKS } from '../hero/landmarks.gen';
import type { Cell, LayerSpec } from '../stream/streaming';
import type { GenChunkResult } from '../workers/protocol';
import type { HeroMaterials } from './heroMaterial';
import { kitMeans } from './kit/material';
import { occlusion } from './occlusion';
import { solidWalls } from './solidWalls';

/** Bytes a part holds on the GPU (its vertex attributes), for the memory estimate and the upload budget. */
function partBytes(p: LandmarkPart | null): number {
  return p ? p.positions.byteLength + p.normals.byteLength + p.uvs.byteLength + p.colors.byteLength + p.extra.byteLength + (p.frame?.byteLength ?? 0) : 0;
}

function modelBytes(m: LandmarkMesh): number {
  let n = partBytes(m.opaque) + partBytes(m.glass) + partBytes(m.clear);
  for (const i of m.instanced) n += partBytes(i.shape) + i.matrices.byteLength;
  return n;
}

const sphere = (s: [number, number, number, number]) => new THREE.Sphere(new THREE.Vector3(s[0], s[1], s[2]), s[3]);

/** A part's geometry over the worker's buffers; its attributes are added to `bufs`, the model's upload list. */
export function geometry(p: LandmarkPart, glass: boolean, bufs: THREE.BufferAttribute[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const set = (name: string, a: THREE.BufferAttribute) => { g.setAttribute(name, a); bufs.push(a); };
  set('position', new THREE.BufferAttribute(p.positions, 3));
  set('normal', new THREE.BufferAttribute(p.normals, 3));
  set('uv', new THREE.BufferAttribute(p.uvs, 2));
  set('aCol', new THREE.BufferAttribute(p.colors, 4, true));
  set(glass ? 'aRoom' : 'aPbr', new THREE.BufferAttribute(p.extra, 4, true));
  if (p.frame) set('aFrame', new THREE.BufferAttribute(p.frame, 4, true));
  g.boundingSphere = sphere(p.sphere);
  return g;
}

/** a hand-built model moved, turned (radians, counter-clockwise) or hidden in the editor (src/data/worldEdits.ts) */
export interface LandmarkPlacement { dx?: number; dy?: number; turn?: number; hidden?: boolean;
  /** stretched along its own axes about its anchor (east-west, up, north-south as it stood) */
  scale?: [number, number, number];
  /** what is changed of the lights its model carries (src/render/lights/doc.ts) */
  lights?: Record<string, Partial<LightDoc>> }

const _P = new THREE.Matrix4(), _R = new THREE.Matrix4(), _T = new THREE.Matrix4(), _M = new THREE.Matrix4(), _S = new THREE.Matrix4();

/**
 * Where a model's objects stand after the editor moved or turned it: about its anchor, `dz` being how much higher the
 * ground is where it now stands. Set as each object's position, rotation and scale (the streamer composes the matrix),
 * from the placement the object was built with (`userData.base`).
 */
export function placeLandmark(objects: THREE.Object3D[], anchor: readonly [number, number], e: LandmarkPlacement | undefined, dz = 0): void {
  const [ax, ay] = anchor;
  // (its walls are known where it was built: moved, it hides nothing until it comes in again)
  dropWalls(objects);
  const sc = e?.scale ?? [1, 1, 1];
  _P.makeTranslation(ax + (e?.dx ?? 0), dz, -(ay + (e?.dy ?? 0)))
    .multiply(_R.makeRotationY(e?.turn ?? 0)).multiply(_S.makeScale(sc[0], sc[1], sc[2])).multiply(_T.makeTranslation(-ax, 0, ay));
  for (const o of objects) {
    const base = (o.userData.base as THREE.Matrix4 | undefined) ?? (o.userData.base = o.matrix.clone().compose(o.position, o.quaternion, o.scale));
    _M.multiplyMatrices(_P, base).decompose(o.position, o.quaternion, o.scale);
    o.updateMatrix();
    o.visible = !e?.hidden;
    o.userData.hidden = !!e?.hidden;
  }
}

/** its solid walls, for the vehicles behind them (src/render/solidWalls.ts), from the first time `m` is drawn in the main view: until then it hides nothing */
function giveWalls(m: THREE.Object3D, key: number, walls: Float32Array, view: () => THREE.Camera | null): void {
  m.userData.walls = key;
  m.onAfterRender = (_r, _s, camera) => {
    if (camera !== view()) return;
    m.onAfterRender = THREE.Object3D.prototype.onAfterRender;
    occlusion.addWalls(key, walls.slice()); solidWalls.add(key, { uprights: walls });
  };
}
function dropWalls(objects: readonly THREE.Object3D[]): void {
  for (const o of objects) {
    if (o.userData.walls === undefined) continue;
    solidWalls.remove(o.userData.walls as number); occlusion.dropWalls(o.userData.walls as number);
    o.userData.walls = undefined;
    o.onAfterRender = THREE.Object3D.prototype.onAfterRender;
  }
}

/** a model's scene objects, made when its result arrives and shown once its buffers are on the GPU */
interface Staged { objects: THREE.Object3D[]; bufs: THREE.BufferAttribute[] }

/**
 * The landmark models as a streamed layer. `radius` is the building radius (the models replace footprints the building
 * chunks leave out, so the two come and go together). `lowOnly` (Low and Medium): only the models that have a low-poly
 * file, drawn from it.
 */
export function landmarkLayer(scene: THREE.Scene, mats: HeroMaterials, radius: () => number, lowOnly = false,
  placement?: { get(id: string): LandmarkPlacement | undefined; groundAt(x: number, y: number): number }): LayerSpec {
  // (the timber finish samples the props kit's scans: each layer's mean until the arrays arrive)
  void kitMeans();
  // `ci` is the site's index for the streamer, `cj` the model's index in the registry for the worker
  const sites: Cell[] = [];
  LANDMARKS.forEach((l, i) => {
    if (lowOnly && !l.low) return;
    const [x0, y0, x1, y1] = l.bounds;
    sites.push({ ci: sites.length, cj: i, key: i, x0, y0, x1, y1, file: lowOnly ? l.low! : l.file, roadFile: null, wallFile: null, affinity: i, dist: Infinity });
  });
  const staged = new WeakMap<GenChunkResult, Staged>();

  // The programs are used before any model needs them: a triangle of no area with each (a material, plain and
  // instanced), in the parts' own vertex layout, drawn with the scene in every pass that draws the models (the shadow
  // cascades too: the names make them casters) while the city loads, then taken away. Asking three to compile ahead
  // is not enough: on Metal the costly step comes with a program's first draw, and one of these takes about a second
  // (the first model to arrive on Low froze the frame for 1.0 to 1.3 s). The glass is kept until its material has
  // stopped changing, because the lighting gives it the reflection probe a few frames after the first capture.
  const warm: THREE.Mesh[] = [];
  let warmDraws = 0, warmSince = performance.now(), warmVersion = -1;
  for (const glass of [false, true]) {
    const part: LandmarkPart = { positions: new Float32Array(9), normals: new Float32Array(9), uvs: new Float32Array(6), colors: new Uint8Array(12),
      extra: new Uint8Array(12), sphere: [0, 0, 0, 1] };
    if (glass) part.frame = new Uint8Array(12);
    const mat = glass ? mats.landmarkGlass : mats.landmark;
    for (const m of [new THREE.Mesh(geometry(part, glass, []), mat), new THREE.InstancedMesh(geometry(part, glass, []), mat, 1)]) {
      m.name = (glass ? 'landmarkglass_' : 'landmark_') + 'warm';
      m.frustumCulled = false;
      m.matrixAutoUpdate = false;
      m.onAfterRender = () => { warmDraws++; };
      scene.add(m);
      warm.push(m);
    }
  }
  {
    const part: LandmarkPart = { positions: new Float32Array(9), normals: new Float32Array(9), uvs: new Float32Array(6), colors: new Uint8Array(12),
      extra: new Uint8Array(12), sphere: [0, 0, 0, 1] };
    const m = new THREE.InstancedMesh(geometry(part, false, []), mats.landmarkDetail, 1);
    m.name = 'landmarkseat_warm';
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    m.onAfterRender = () => { warmDraws++; };
    scene.add(m);
    warm.push(m);
  }
  {
    const part: LandmarkPart = { positions: new Float32Array(9), normals: new Float32Array(9), uvs: new Float32Array(6), colors: new Uint8Array(12),
      extra: new Uint8Array(12), sphere: [0, 0, 0, 1] };
    const m = new THREE.Mesh(geometry(part, false, []), mats.landmarkClear);
    m.name = 'landmarkclear_warm';
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    m.onAfterRender = () => { warmDraws++; };
    scene.add(m);
    warm.push(m);
  }
  /** (at the streamer's 4 Hz) the warm-up triangles go once they have been drawn a while with materials that have settled */
  // The near parts (near_* in Blender: a stadium's seats) are drawn only within the detail range: their material dithers
  // them out over its last 30%, and beyond it (with 25 m of hysteresis) they are not drawn at all. At the streamer's
  // 4 Hz, over the near parts of the models that are in (a few dozen meshes at most).
  const near = new Set<THREE.InstancedMesh>();
  let view: THREE.Camera | null = null;
  const _c = new THREE.Vector3();
  const reach = (camera: THREE.Camera): void => {
    const R = mats.detailR.value;
    for (const m of near) {
      if (m.userData.hidden) { m.visible = false; continue; }
      const s = m.boundingSphere!;
      const d = _c.copy(s.center).applyMatrix4(m.matrixWorld).distanceTo(camera.position) - s.radius;
      m.visible = m.visible ? d < R + 25 : d < R;
    }
  };
  const warmed = (): void => {
    // the clear glass reflects what the glass reflects: the lighting's probe, once it has one
    if (mats.landmarkClear.envMap !== mats.landmarkGlass.envMap) {
      mats.landmarkClear.envMap = mats.landmarkGlass.envMap;
      mats.landmarkClear.needsUpdate = true;
    }
    if (!warm.length) return;
    const v = mats.landmark.version + mats.landmarkGlass.version + mats.landmarkClear.version, now = performance.now();
    if (v !== warmVersion) { warmVersion = v; warmSince = now; warmDraws = 0; }
    if (warmDraws < 64 || now - warmSince < 3000) return;
    for (const m of warm) {
      scene.remove(m);
      m.geometry.dispose();
      if ((m as THREE.InstancedMesh).isInstancedMesh) (m as THREE.InstancedMesh).dispose();
    }
    warm.length = 0;
  };

  const build = (c: Cell, model: LandmarkMesh): Staged => {
    const entry = LANDMARKS[c.cj];
    if (model.thatch) mats.thatch.want();
    if (model.bar) mats.bar.want();
    const objects: THREE.Object3D[] = [], bufs: THREE.BufferAttribute[] = [];
    for (const [part, glass] of [[model.opaque, false], [model.glass, true]] as const) {
      if (!part) continue;
      const m = new THREE.Mesh(geometry(part, glass, bufs), glass ? mats.landmarkGlass : mats.landmark);
      m.name = (glass ? 'landmarkglass_' : 'landmark_') + entry.id;
      objects.push(m);
    }
    // clear glass: blended after the opaque scene; its name keeps it out of the shadow casters and the probe's glass
    if (model.clear) {
      const m = new THREE.Mesh(geometry(model.clear, false, bufs), mats.landmarkClear);
      m.name = 'landmarkclear_' + entry.id;
      // (a bar's: the chillers' doors, over the bottles in them, which are drawn at 5, and under the glasses on the counter, at 6:
      // src/render/tradeDrinks.ts)
      if (model.bar) m.renderOrder = 5.5;
      objects.push(m);
    }
    // instanced parts: the mesh stands at the anchor, at the anchor's ground level (heroMaterial.ts reads the instance
    // matrix for the haze, the normal and the facade uv)
    for (const inst of model.instanced) {
      const m = new THREE.InstancedMesh(geometry(inst.shape, inst.glass, bufs), inst.glass ? mats.landmarkGlass : inst.near ? mats.landmarkDetail : mats.landmark, 0);
      m.instanceMatrix = new THREE.InstancedBufferAttribute(inst.matrices, 16);
      m.count = inst.count;
      bufs.push(m.instanceMatrix);
      m.boundingSphere = sphere(inst.sphere);
      m.position.set(entry.anchor[0], model.g0, -entry.anchor[1]);
      // (a near part casts no shadow: its name is not a caster's)
      m.name = (inst.glass ? 'landmarkglass_' : inst.near ? 'landmarkseat_' : 'landmark_') + entry.id + '_inst';
      if (inst.near) { m.userData.near = true; m.visible = false; }
      objects.push(m);
    }
    return { objects, bufs };
  };

  return {
    kind: 'landmark', memKind: 'landmarks', bias: 1, sites,
    radius,
    bytes: (r) => (r.landmark ? modelBytes(r.landmark) : 0),
    gen: (r) => (r.landmark && (r.landmark.opaque || r.landmark.glass || r.landmark.clear || r.landmark.instanced.length) ? { ms: r.landmark.genMs, items: 1 } : null),
    stage(c, r) {
      const s = build(c, r.landmark!);
      staged.set(r, s);
      return s.bufs;
    },
    update(camera) { view = camera; warmed(); reach(camera); },
    unstage(_c, r) { staged.delete(r); },
    attach(c, r) {
      const model = r.landmark!;
      const s = staged.get(r) ?? build(c, model);
      staged.delete(r);
      // moved, turned or hidden in the editor (once, as it arrives)
      const entry = LANDMARKS[c.cj], e = placement?.get(entry.id);
      if (e && placement) {
        const [ax, ay] = entry.anchor;
        placeLandmark(s.objects, entry.anchor, e, placement.groundAt(ax + (e.dx ?? 0), ay + (e.dy ?? 0)) - placement.groundAt(ax, ay));
      }
      for (const o of s.objects) if (o.userData.near) near.add(o as THREE.InstancedMesh);
      // (the opaque part comes first: build; a model's keys are below the chunks')
      if (r.walls && !e) giveWalls(s.objects[0], -1 - c.cj, r.walls, () => view);
      return { objects: s.objects, bytes: modelBytes(model), tris: model.tris, items: 1 };
    },
    detach(_c, a) {
      dropWalls(a.objects);
      // (the streamer disposes the geometries; an instanced mesh holds its matrices' buffer itself)
      for (const o of a.objects) if ((o as THREE.InstancedMesh).isInstancedMesh) { near.delete(o as THREE.InstancedMesh); (o as THREE.InstancedMesh).dispose(); }
    },
  };
}
