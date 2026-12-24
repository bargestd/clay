// The beach bars' fittings (22 Dec 2026): counters, shelves, bottles, stools, signs, rails. A beach's model had them all
// in it (its near_* parts), so everybody who came near Labadi or Laboma downloaded 20 MB of them and the GPU held and
// drew every bar's as far as the hand-built models' small parts go. Now each bar's are a file of their own of about
// 50 kB (tools/hero/nearpack.mjs, public/data/v1/landmarks/near/), a site each of a streamed layer: fetched when
// somebody comes near that bar, read in a generation worker (src/gen/nearKit.ts, wasm/accra-gen/src/nearkit.rs) and
// drawn as one mesh of 24 bytes a vertex with the small parts' own shader (heroMaterial.ts landmarkDetail).
//
// Quality.barKit is how far they show, in metres; 0 makes none of this. What is small (a bottle, a stool, a cup) dithers
// out over the last 30% of it. What still shows from there (a sign, a rail, a post: the packer puts these first in the
// file) goes on to FAR times that, so a bar does not lose its name board as one walks away from it. A bar takes one draw
// while all of it is close, two where its small parts are fading, one past them.
import * as THREE from 'three';
import type { NearKitMesh } from '../gen/nearKit';
import { LANDMARKS } from '../hero/landmarks.gen';
import type { Cell, LayerSpec } from '../stream/streaming';
import type { GenChunkResult } from '../workers/protocol';
import type { HeroMaterials } from './heroMaterial';
import { placeLandmark, type LandmarkPlacement } from './landmarks';
import { takePacked, type NearKitEntry, type NearKitIndex } from './nearKitList';

/** how far what shows from afar is drawn, in times the small parts' range. At 2.5 (175 m on High) the balconies lost
 *  their railings and the bars their painted boards while they were still two pixels thick; past 4 it is not seen */
const FAR = 4;

/** a bar's fittings in the scene: all of it (or what shows from afar), and the small parts while they fade */
interface Kit { all: THREE.InstancedMesh; small: THREE.InstancedMesh; far: number; mode: number; site: number }

const kitBytes = (m: NearKitMesh): number => m.pos.byteLength + m.nrm.byteLength + m.uv.byteLength + m.col.byteLength + m.pbr.byteLength + m.idx.byteLength + 64;

/** the fittings as a streamed layer: `range` is Quality.barKit */
export function nearKitLayer(scene: THREE.Scene, mats: HeroMaterials, index: NearKitIndex, range: number,
  placement: { get(id: string): LandmarkPlacement | undefined; groundAt(x: number, y: number): number }): LayerSpec {
  const near = mats.nearTo({ value: range }), far = mats.nearTo({ value: range * FAR }), end = range * FAR;
  const kits = new Set<Kit>();
  const eye = new THREE.Vector3(0, 1e9, 0);

  // `ci` is the site's index for the streamer, `cj` the model's in the registry for the worker
  let entries: NearKitEntry[] = [];
  const listed = (ix: NearKitIndex): Cell[] => {
    const sites: Cell[] = [];
    entries = [];
    LANDMARKS.forEach((l, i) => {
      for (const e of ix[l.id] ?? []) {
        const [x0, y0, x1, y1] = e.bounds;
        sites.push({ ci: sites.length, cj: i, key: sites.length, x0, y0, x1, y1, file: `landmarks/${e.file}`, roadFile: null, wallFile: null, affinity: sites.length, dist: Infinity });
        entries.push(e);
      }
    });
    return sites;
  };

  /** the ground's height under a model where the editor put it, over its height where it was built */
  const lift = (i: number, e: LandmarkPlacement | undefined): number => {
    const [ax, ay] = LANDMARKS[i].anchor;
    return e?.dx || e?.dy ? placement.groundAt(ax + (e.dx ?? 0), ay + (e.dy ?? 0)) - placement.groundAt(ax, ay) : 0;
  };

  // A model moved, turned or stretched in the editor takes its bars' sites with it: their rectangles are written over
  // from where they were built. Looked at with every streaming update (4 Hz), two models' few numbers.
  const models: { i: number; dx: number; dy: number; turn: number; sx: number; sz: number }[] = [];
  const follow = (sites: Cell[]): boolean => {
    let any = false;
    for (const m of models) {
      const l = LANDMARKS[m.i], e = placement.get(l.id), dx = e?.dx ?? 0, dy = e?.dy ?? 0, turn = e?.turn ?? 0, sx = e?.scale?.[0] ?? 1, sz = e?.scale?.[2] ?? 1;
      if (dx === m.dx && dy === m.dy && turn === m.turn && sx === m.sx && sz === m.sz) continue;
      m.dx = dx; m.dy = dy; m.turn = turn; m.sx = sx; m.sz = sz;
      any = true;
      const c = Math.cos(turn), s = Math.sin(turn), [ax, ay] = l.anchor;
      for (const site of sites) {
        if (site.cj !== m.i) continue;
        const b = entries[site.ci].bounds;
        site.x0 = site.y0 = Infinity; site.x1 = site.y1 = -Infinity;
        for (let k = 0; k < 4; k++) {
          const x = (b[k & 1 ? 2 : 0] - ax) * sx, y = (b[k & 2 ? 3 : 1] - ay) * sz, wx = ax + dx + x * c - y * s, wy = ay + dy + x * s + y * c;
          site.x0 = Math.min(site.x0, wx); site.x1 = Math.max(site.x1, wx); site.y0 = Math.min(site.y0, wy); site.y1 = Math.max(site.y1, wy);
        }
      }
    }
    return any;
  };
  const begin = (ix: NearKitIndex): Cell[] => {
    const sites = listed(ix);
    models.length = 0;
    LANDMARKS.forEach((l, i) => { if (ix[l.id]?.length) models.push({ i, dx: 0, dy: 0, turn: 0, sx: 1, sz: 1 }); });
    follow(sites);
    return sites;
  };

  const geometry = (m: NearKitMesh, uploads: THREE.BufferAttribute[]): [THREE.BufferGeometry, THREE.BufferGeometry] => {
    const uv = new THREE.BufferAttribute(m.uv, 2);
    // (half floats: three's own class for them would copy the list)
    (uv as THREE.BufferAttribute & { isFloat16BufferAttribute: boolean }).isFloat16BufferAttribute = true;
    const at: [string, THREE.BufferAttribute][] = [['position', new THREE.BufferAttribute(m.pos, 4)], ['normal', new THREE.BufferAttribute(m.nrm, 4, true)], ['uv', uv],
      ['aCol', new THREE.BufferAttribute(m.col, 4, true)], ['aPbr', new THREE.BufferAttribute(m.pbr, 4, true)]];
    const ix = new THREE.BufferAttribute(m.idx, 1);
    const one = (): THREE.BufferGeometry => {
      const g = new THREE.BufferGeometry();
      for (const [n, a] of at) g.setAttribute(n, a);
      g.setIndex(ix);
      g.boundingSphere = new THREE.Sphere();
      return g;
    };
    for (const [, a] of at) uploads.push(a);
    return [one(), one()];
  };

  /** the two meshes of a kit over one set of buffers, at the anchor's place: the step's scale is the instance's, so the
   *  program is the one the instanced small parts compiled */
  const build = (cj: number, m: NearKitMesh, e: NearKitEntry | null, uploads: THREE.BufferAttribute[]): [THREE.InstancedMesh, THREE.InstancedMesh] => {
    const l = LANDMARKS[cj], [g0, g1] = geometry(m, uploads);
    const step = new THREE.InstancedBufferAttribute(new Float32Array([m.step, 0, 0, 0, 0, m.step, 0, 0, 0, 0, m.step, 0, 0, 0, 0, 1]), 16);
    uploads.push(step);
    g1.setDrawRange(m.far, m.idx.length - m.far);
    const mesh = (g: THREE.BufferGeometry, mat: THREE.Material): THREE.InstancedMesh => {
      const o = new THREE.InstancedMesh(g, mat, 0);
      o.instanceMatrix = step;
      o.count = 1;
      o.position.set(l.anchor[0] + m.x, m.g0, -l.anchor[1] + m.z);
      // (a small part casts no shadow: its name is not a caster's; the model editor and the landmarks' own window go by it)
      o.name = `landmarkseat_${l.id}_inst`;
      o.userData.near = true;
      o.visible = false;
      if (e) {
        const [a, b] = e.box;
        o.boundingSphere = new THREE.Sphere(new THREE.Vector3(e.sphere[0] - m.x, e.sphere[1], e.sphere[2] - m.z), e.sphere[3]);
        o.boundingBox = new THREE.Box3(new THREE.Vector3(a[0] - m.x, a[1], a[2] - m.z), new THREE.Vector3(b[0] - m.x, b[1], b[2] - m.z));
      }
      return o;
    };
    return [mesh(g0, far), mesh(g1, near)];
  };

  // The kits' vertex layout is their own, and on Metal the costly step of a program comes with its first draw in a
  // layout: a triangle of no area with each of the two materials while the city loads, then taken away (landmarks.ts
  // does the same for the models' programs).
  const warm: THREE.InstancedMesh[] = [];
  let draws = 0, since = performance.now(), version = -1;
  {
    const none: NearKitMesh = { pos: new Int16Array(12), nrm: new Int8Array(12), uv: new Uint16Array(6), col: new Uint8Array(12), pbr: new Uint8Array(12), idx: new Uint16Array([0, 1, 2]), far: 0, x: 0, z: 0, step: 1, g0: 0, genMs: 0 };
    for (const o of build(0, none, null, [])) {
      o.name = 'landmarkseat_warm';
      o.visible = true;
      o.frustumCulled = false;
      o.matrixAutoUpdate = false;
      o.onAfterRender = () => { draws++; };
      scene.add(o);
      warm.push(o);
    }
  }
  const warmed = (): void => {
    if (!warm.length) return;
    const v = near.version + far.version, now = performance.now();
    if (v !== version) { version = v; since = now; draws = 0; }
    if (draws < 64 || now - since < 3000) return;
    for (const o of warm) { scene.remove(o); o.geometry.dispose(); o.dispose(); }
    warm.length = 0;
  };

  /** what of a bar is drawn from where the camera is: 0 nothing, 1 what shows from afar, 2 that and the small parts as
   *  they fade, 3 all of it as one. With 15 m to spare: the camera moves between two updates */
  const show = (k: Kit): void => {
    const s = spec.sites![k.site], e = entries[k.site], y0 = k.all.position.y + e.box[0][1], y1 = k.all.position.y + e.box[1][1], cx = eye.x, cy = -eye.z;
    const dx = Math.max(s.x0 - cx, 0, cx - s.x1), dy = Math.max(s.y0 - cy, 0, cy - s.y1), dz = Math.max(y0 - eye.y, 0, eye.y - y1), d = Math.hypot(dx, dy, dz);
    const most = Math.hypot(Math.max(cx - s.x0, s.x1 - cx), Math.max(cy - s.y0, s.y1 - cy), Math.max(eye.y - y0, y1 - eye.y));
    const mode = k.all.userData.hidden || d > end + 15 ? 0 : d > range + 15 ? 1 : most > range * 0.7 - 15 ? 2 : 3;
    k.all.visible = mode > 0 && (mode === 3 || k.far > 0);
    k.small.visible = mode === 2;
    if (mode !== k.mode) { k.mode = mode; k.all.geometry.setDrawRange(0, mode === 3 ? Infinity : k.far); }
  };

  const staged = new WeakMap<GenChunkResult, [THREE.InstancedMesh, THREE.InstancedMesh]>();
  let high = false;
  const spec: LayerSpec = {
    kind: 'nearkit', memKind: 'nearKits', bias: 1, sites: begin(index),
    // (from the air: the circle on the ground that is within reach of the eye; nothing above it, with room so that a
    // flight at that height does not fetch and drop them over and over)
    radius(agl) {
      high = agl > end + (high ? 0 : 60);
      return high ? 0 : Math.sqrt(Math.max(0, end * end - agl * agl)) + 40;
    },
    bytes: (r) => (r.kit ? kitBytes(r.kit) : 0),
    gen: (r) => (r.kit && r.kit.idx.length ? { ms: r.kit.genMs, items: 1 } : null),
    stage(c, r) {
      const uploads: THREE.BufferAttribute[] = [];
      staged.set(r, build(c.cj, r.kit!, entries[c.ci], uploads));
      return uploads;
    },
    unstage(_c, r) { staged.delete(r); },
    attach(c, r) {
      const [all, small] = staged.get(r) ?? build(c.cj, r.kit!, entries[c.ci], []);
      staged.delete(r);
      mats.bar.want();
      const l = LANDMARKS[c.cj], e = placement.get(l.id);
      if (e) placeLandmark([all, small], l.anchor, e, lift(c.cj, e));
      const k: Kit = { all, small, far: r.kit!.far, mode: -1, site: c.ci };
      all.userData.kit = k;
      kits.add(k);
      show(k);
      return { objects: [all, small], bytes: kitBytes(r.kit!), tris: r.kit!.idx.length / 3, items: 1 };
    },
    detach(_c, a) {
      kits.delete(a.objects[0].userData.kit as Kit);
      // (the streamer disposes the geometries; an instanced mesh holds its matrices' buffer itself)
      for (const o of a.objects) (o as THREE.InstancedMesh).dispose();
    },
    update(camera) {
      warmed();
      eye.copy(camera.position);
      for (const k of kits) show(k);
    },
    resited() {
      const again = takePacked();
      if (again) { spec.sites = begin(again); return 'new'; }
      return follow(spec.sites!) ? 'moved' : null;
    },
  };
  return spec;
}
