// A median barrier's unit shoved off its line by a crash (wasm/accra-phys lib.rs jersey_hit): drawn where its loose
// body goes (src/game/draw.ts drawLoose) as one model, the New Jersey section swept a metre each way and closed at
// both ends (src/gen/walls.ts medianLine, its full height), stretched to the unit's length by its record (its half
// length in the loose body's size). One geometry and one material for every unit; a few at most a session.
import * as THREE from 'three';
import type { DebrisPlacer } from '../game/draw';
import { MEDIAN } from '../gen/wallStyles';

let geom: THREE.BufferGeometry | null = null;

/** the unit's section (across, up), its foot at the ground, swept from x -1 to 1 and capped */
function unitGeometry(): THREE.BufferGeometry {
  const F = MEDIAN.foot / 2, T = MEDIAN.tip, H = MEDIAN.h;
  const sec: [number, number][] = [[-F, 0], [-F, 0.075], [-0.125, T], [-0.075, H], [0.075, H], [0.125, T], [F, 0.075], [F, 0]];
  const pos: number[] = [], idx: number[] = [];
  // the faces round the section, each its own four corners (flat shaded)
  for (let q = 0; q + 1 < sec.length; q++) {
    const [o0, h0] = sec[q], [o1, h1] = sec[q + 1], b = pos.length / 3;
    pos.push(-1, h0, o0, 1, h0, o0, 1, h1, o1, -1, h1, o1);
    idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
  }
  // the underside, and the two ends (the section as a fan from its middle)
  { const b = pos.length / 3; pos.push(-1, 0, F, 1, 0, F, 1, 0, -F, -1, 0, -F); idx.push(b, b + 2, b + 1, b, b + 3, b + 2); }
  for (const x of [-1, 1]) {
    const b = pos.length / 3;
    pos.push(x, 0.35, 0);
    for (const [o, h] of sec) pos.push(x, h, o);
    for (let q = 0; q + 1 < sec.length; q++) x > 0 ? idx.push(b, b + 1 + q, b + 2 + q) : idx.push(b, b + 2 + q, b + 1 + q);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  const flat = g.toNonIndexed();
  flat.computeVertexNormals();
  g.dispose();
  return flat;
}

/** up to `cap` loose units: an instanced mesh whose placer stretches each to its own length */
export function jerseyDebris(cap: number): THREE.Object3D {
  geom ??= unitGeometry();
  const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(150 / 255, 147 / 255, 140 / 255).convertSRGBToLinear(), roughness: 0.92, metalness: 0 });
  const m = new THREE.InstancedMesh(geom, mat, cap);
  m.frustumCulled = false;
  m.count = 0;
  const scale = new THREE.Vector3(), m4 = new THREE.Matrix4();
  const placer: DebrisPlacer = {
    place(k, at, q, rec, o) {
      // (the record's size is half the unit's length: lib.rs jersey_hit)
      scale.set(Math.max(0.5, rec[o + 8]), 1, 1);
      m.setMatrixAt(k, m4.compose(at, q, scale));
    },
    count(n) { m.count = n; m.instanceMatrix.needsUpdate = n > 0; },
  };
  m.userData = placer;
  return m;
}
