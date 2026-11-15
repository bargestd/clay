// Shader programs used for the first time while the city loads, not in flight.
//
// three finds a material's program when an object with it is first drawn, and on a program's first use asks the GPU
// process about it (the link's log, then each uniform and attribute): calls that wait for an answer. With the frame
// rate capped that wait was 11 ms on the development machine; on the uncapped bench, where the page runs ahead of the
// GPU process, it was one frame of 0.36 to 0.45 s. Asking three to compile ahead (`renderer.compileAsync`) is not
// that first use, and it compiles the program of the object it is given: a program's key holds whether the geometry
// has normals (and tangents, a fourth colour component, instancing), so a stand-in triangle with another vertex layout
// than the real meshes compiles a program nothing draws, and the real one is made on the frame the first real mesh
// appears. Both happened here (docs/worklog/hitch-session.md; tools/firstuse.mjs shows either).
//
// So each system whose meshes arrive later gives one of each (material, vertex layout, kind of object) here, built by
// the code that builds its real ones from a record of no size, under the names the real ones carry (the lighting
// flags shadow casters and probe layers by name). They are drawn with the scene, in every pass that draws it, until
// each has been drawn `minDraws` times with materials that have stopped changing, then taken away.
//
// Cost (perf-gate): a draw call of one triangle of no area for each, for the first second or two; nothing afterwards
// (the caller's check is a comparison a call once it answers true, and callers that run every frame drop it then).
// No memory to speak of (tens of bytes a geometry), no pixels.
import * as THREE from 'three';

export type Warm = THREE.Mesh | THREE.LineSegments;

/**
 * Put `objects` under `parent` to be drawn while the city loads. Returns what to call now and then (a few times a
 * second is plenty): it takes them away once they are warm and answers true from then on. `shared`: their geometries
 * are the real meshes' own and stay (an instanced mesh's own buffers go either way).
 */
export function warmPrograms(parent: THREE.Object3D, objects: Warm[], shared = false, minDraws = 32, settleMs = 1500): () => boolean {
  const draws = new Uint32Array(objects.length);
  const mats: THREE.Material[] = [];
  objects.forEach((o, i) => {
    o.frustumCulled = false;                    // wherever the camera looks
    o.matrixAutoUpdate = false;
    o.raycast = () => {};
    o.onAfterRender = () => { draws[i]++; };
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      // (three draws a blended two-sided material back then front, and marks it changed each time: it never settles)
      if (!mats.includes(m) && !(m.transparent && m.side === THREE.DoubleSide && !m.forceSinglePass)) mats.push(m);
    }
    parent.add(o);
  });
  let since = performance.now(), version = -1, done = objects.length === 0;
  return () => {
    if (done) return true;
    let v = 0;
    for (let i = 0; i < mats.length; i++) v += mats[i].version;
    const now = performance.now();
    // (a material that changed is another program on its next draw: count again from there)
    if (v !== version) { version = v; since = now; draws.fill(0); }
    if (now - since < settleMs) return false;
    for (let i = 0; i < draws.length; i++) if (draws[i] < minDraws) return false;
    for (const o of objects) {
      parent.remove(o);
      if (!shared) o.geometry.dispose();
      if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
      // (a batch's own textures: its matrices, and its colours where it has them)
      if ((o as THREE.BatchedMesh).isBatchedMesh) (o as THREE.BatchedMesh).dispose();
    }
    objects.length = 0;
    return (done = true);
  };
}
