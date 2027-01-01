// Tree impostors (Kobina, 11 Dec 2026: "I want to be able to view the LODs, imposters, billboards"; 12 Dec: "the
// impostors should look like LOD 0 ... they should be able to stand on their own in the distance and look good and
// nearly indistinguishable from the original, while being cheap"): a tree drawn far off as one quad facing the camera,
// painted from pictures of the tree itself, every card of it as it is drawn close to, taken from every side.
//
// The bake (once, offline: tools/veg/impbake.mjs; or live in the plant playground): the tree is drawn from N x N
// directions over the upper half of the sky, the directions laid out on a hemi-octahedron (a direction's (x, z) over
// the sum of its parts, turned 45 degrees: an even spread, no crowding at the top), each into its own cell of an atlas,
// three times: its colour (unlit), its normals (the tree's own space) and its depth (from that cell's camera). Each
// cell is drawn at `ss` times the size it is kept at and filtered down here, so a leaf thinner than a texel still adds
// its share of cover (processImpostor):
//   - cover: the share of the samples under a texel that hit the tree; colour, normal, depth and what it is the
//     average over the samples that hit (colour in linear light);
//   - empty texels take what is nearest them in their own cell, so filtering never pulls in a colour the tree has not;
//   - each mip level is filtered from the one above, its colour by cover and its cover the plain mean; the shader cuts
//     the cover by a noise fixed to the tree (impCut), so a crown keeps its fullness at every distance and in every
//     blend of cells, with no gaps opening as its leaves average with the sky between them;
//   - colour atlas: the colour's square root (eight bits keep the dark bark), the scaled cover; normal atlas: the
//     normal octahedron-coded in two bytes (at half the colour's size), the depth (0 at the sphere's front, 1 at its back), and what the texel is:
//     0 wood, from a quarter up leaves, the rest of the way the card's place in its tree's flowering order (a tree in
//     flower shows its bloom where that is under its share in flower, as the cards close to do).
//
// The draw (IMPOSTOR_GLSL, shared by the game's far rung and the playground): a quad through the tree's sphere facing
// the camera. A pixel's point on it is carried along the eye's ray to the tree's surface as the nearest cell's depth
// gives it, then looked up in the three cells round the way it is seen from (the triangle of the grid it falls in,
// weighted by nearness: turning round it never pops, and the three line up instead of ghosting), blended by cover.
// Cost: two triangles a tree, seven texture reads a pixel (five without the depth: the billboard).
import * as THREE from 'three';

/** the uniform every capturable material shares: 0 drawn as usual, 1 its colour and cover, 2 its normal and what it
 *  is, 3 its depth */
export const IMPOSTOR_PASS = { value: 0 };
export const IMPOSTOR_PARS = /* glsl */ `uniform int uImpPass; uniform float uImpClass;
#ifndef IMP_T
#define IMP_T 1.0
#endif
`;
/** after the material's last line: its colour (unlit; its square root), its normal in the bake's space with what it
 *  is (IMP_T: a leaf card's place in the flowering order, 0 to 1; see the head of this file), or its depth from the
 *  cell's camera (orthographic: linear between its near and far) */
export const IMPOSTOR_OUT = /* glsl */ `
  if (uImpPass == 1) gl_FragColor = vec4(sqrt(max(diffuseColor.rgb, 0.0)), 1.0);
  else if (uImpPass == 2) gl_FragColor = vec4(normalize((vec4(normal, 0.0) * viewMatrix).xyz) * 0.5 + 0.5, uImpClass > 0.5 ? 0.25 + 0.75 * IMP_T : 0.0);
  else if (uImpPass == 3) gl_FragColor = vec4(floor(gl_FragCoord.z * 255.0) / 255.0, fract(gl_FragCoord.z * 255.0), 0.0, 1.0);`;

/** A copy of one of the game's materials that the bake can capture: its own shader, then IMPOSTOR_OUT (the game's
 *  materials carry no capture code of their own: it would ride in every frame for a bake run once, offline). A leaf
 *  card's place in the flowering order is the card's own hash as the leaf shader takes it (src/render/vegetation.ts
 *  leafMaterial: a twig card flowers under its share, a clump card under half of it) */
export function capturable<M extends THREE.Material>(mat: M, cls: number): M {
  const m = mat.clone() as M;
  const prev = mat.onBeforeCompile.bind(mat), key = mat.customProgramCacheKey.bind(mat);
  const FLOWER = 'vFlower = (lk < 0.5 || lk > 3.5) && aRank';
  m.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    Object.assign(sh.uniforms, { uImpPass: IMPOSTOR_PASS, uImpClass: { value: cls } });
    const t = cls > 0.5 && sh.vertexShader.includes(FLOWER);
    if (t) {
      sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying float vImpT;\nvoid main() {')
        .replace(FLOWER, `vImpT = aRank < 0.0 ? 1.0 : lk > 1.5 && lk < 3.5 ? fh : lk < 0.5 || lk > 3.5 ? min(2.0 * fh, 1.0) : 1.0;\n${FLOWER}`);
    }
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', `${t ? 'varying float vImpT;\n#define IMP_T vImpT\n' : ''}${IMPOSTOR_PARS}\nvoid main() {`)
      .replace(/}\s*$/, `${IMPOSTOR_OUT}\n}`);
  };
  m.customProgramCacheKey = () => `${key()}-capture2-${cls}`;
  return m;
}

/** a cell's direction (unit, y up) from its place on the N x N grid */
export function cellDir(i: number, j: number, n: number, out = new THREE.Vector3()): THREE.Vector3 {
  const u = ((i + 0.5) / n) * 2 - 1, v = ((j + 0.5) / n) * 2 - 1;
  const x = (u + v) / 2, z = (u - v) / 2;
  return out.set(x, Math.max(1 - Math.abs(x) - Math.abs(z), 0), z).normalize();
}

/** a cell's camera's right and up (the same in the shader: impBasis) */
function cellBasis(d: THREE.Vector3, right: THREE.Vector3, up: THREE.Vector3): void {
  const ref = Math.abs(d.y) > 0.999 ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0);
  right.crossVectors(ref, d).normalize();
  up.crossVectors(d, right).normalize();
}

/** A baked impostor: its colour atlas (`n` x `n` cells of `cell` px) and its normal atlas at half that (the light on
 *  a far crown is soft, and a quarter of the bytes), a level of each a mip, rows from the bottom (as GL holds them),
 *  RGBA bytes; round the sphere it was taken in (the tree's own space) */
export interface Impostor {
  n: number; cell: number; col: Uint8Array[]; nrm: Uint8Array[]; centre: THREE.Vector3; radius: number;
  /** the sun's reach into the crown, a quarter of the colour's size (see processImpostor) */
  vis: Uint8Array[];
  /** the upright cylinder round the middle that holds the tree: its radius and half its height (the quad drawn is
   *  only as large as that seen from the camera's side) */
  rc: number; hh: number;
}

/** The tree's extent as drawn (its shape is its vertex shader's: its geometry's bounds can be far off): its pictures
 *  from four sides and from above, `guess` grown until nothing touches the edge. The sphere's middle is the middle of
 *  the box the pictures give; its radius the farthest drawn point seen from any side (each side sees a point at most
 *  22.5 degrees off its plane: 1.09 times over); the cylinder's the same about the upright through it */
function measure(renderer: THREE.WebGLRenderer, scene: THREE.Scene, guess: THREE.Sphere): { centre: THREE.Vector3; radius: number; rc: number; hh: number } {
  const res = 256, rt = new THREE.WebGLRenderTarget(res, res, { type: THREE.UnsignedByteType, depthBuffer: true });
  const px = new Uint8Array(res * res * 4), C0 = guess.center.clone();
  let G = guess.radius * 1.25;
  const right = new THREE.Vector3(), up = new THREE.Vector3(), p = new THREE.Vector3();
  const views = [0, 45, 90, 135, -1];
  for (let tries = 0; tries < 6; tries++, G *= 2) {
    const cam = new THREE.OrthographicCamera(-G, G, G, -G, 0.01, 4 * G);
    const box = new THREE.Box3(), seen: { v: number; pts: Float32Array; n: number }[] = [];
    let edge = false;
    for (const az of views) {
      const d = az < 0 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(Math.sin((az * Math.PI) / 180), 0, Math.cos((az * Math.PI) / 180));
      cam.position.copy(C0).addScaledVector(d, 2 * G);
      cam.up.set(az < 0 ? 0 : 0, az < 0 ? 0 : 1, az < 0 ? -1 : 0);
      cam.lookAt(C0);
      cam.updateMatrixWorld();
      right.setFromMatrixColumn(cam.matrixWorld, 0); up.setFromMatrixColumn(cam.matrixWorld, 1);
      renderer.setRenderTarget(rt);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      renderer.render(scene, cam);
      renderer.readRenderTargetPixels(rt, 0, 0, res, res, px);
      const pts = new Float32Array(res * res * 3);
      let n = 0;
      for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) {
        if (px[(j * res + i) * 4 + 3] < 128) continue;
        if (i < 1 || j < 1 || i > res - 2 || j > res - 2) edge = true;
        const x = ((i + 0.5) / res * 2 - 1) * G, y = ((j + 0.5) / res * 2 - 1) * G;
        p.copy(C0).addScaledVector(right, x).addScaledVector(up, y);
        pts[n * 3] = p.x; pts[n * 3 + 1] = p.y; pts[n * 3 + 2] = p.z; n++;
        // (the box from the sides at 0 and 90 degrees and from above, each along the axes it sees)
        if (az === 0) { box.expandByPoint(new THREE.Vector3(p.x, p.y, C0.z)); }
        else if (az === 90) { box.expandByPoint(new THREE.Vector3(C0.x, p.y, p.z)); }
        else if (az < 0) { box.expandByPoint(new THREE.Vector3(p.x, C0.y, p.z)); }
      }
      seen.push({ v: az, pts, n });
    }
    if (edge || box.isEmpty()) continue;
    rt.dispose();
    const c = box.getCenter(new THREE.Vector3());
    let R = 0, rc = 0, hh = 0;
    for (const s of seen) for (let k = 0; k < s.n; k++) {
      // (each picture's point lies on the plane through the old middle; measured from the new middle along that plane)
      const x = s.pts[k * 3] - c.x, y = s.pts[k * 3 + 1] - c.y, z = s.pts[k * 3 + 2] - c.z;
      if (s.v < 0) { R = Math.max(R, Math.hypot(x, z)); rc = Math.max(rc, Math.hypot(x, z)); continue; }
      const a = (s.v * Math.PI) / 180, h = x * Math.cos(a) - z * Math.sin(a);
      R = Math.max(R, Math.hypot(h, y)); rc = Math.max(rc, Math.abs(h)); hh = Math.max(hh, Math.abs(y));
    }
    return { centre: c, radius: R * 1.09 + 2 * G / res, rc: rc * 1.09 + 2 * G / res, hh: hh * 1.02 + 2 * G / res };
  }
  rt.dispose();
  return { centre: C0, radius: guess.radius, rc: guess.radius, hh: guess.radius };
}

/** Bake `tree` (its materials made capturable): `n` x `n` cells of `cell` px, drawn at `ss` times that and filtered
 *  down, `levels` mips (the last with cells of cell >> (levels - 1) px); `bounds` a first guess at its sphere (it is
 *  measured from its pictures) */
export function bakeImpostor(renderer: THREE.WebGLRenderer, tree: THREE.Object3D, o: { n?: number; cell?: number; ss?: number; levels?: number; bounds?: THREE.Sphere } = {}): Impostor {
  const n = o.n ?? 8, cell = o.cell ?? 64, ss = o.ss ?? 4, levels = o.levels ?? 6;
  const scene = new THREE.Scene();
  const parent = tree.parent;
  scene.add(tree);
  const was = { target: renderer.getRenderTarget(), auto: renderer.autoClear, color: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(),
    tone: renderer.toneMapping, shadow: renderer.shadowMap.autoUpdate };
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.autoUpdate = false;
  // (its textures read at their full size: a tree a few hundred pixels tall reads its leaves' small mips, whose alpha
  // falls under the cut and the leaves vanish, a bare tree baked; the samples a texel average the cover instead)
  const sharp = fullMips(renderer, tree, 0);
  // (a tree whose shape its vertex shader makes, as the game's and the playground's are, cannot be measured from its
  // geometry: its pictures measure it, from a first guess that holds it)
  IMPOSTOR_PASS.value = 1;
  const m = measure(renderer, scene, o.bounds ?? new THREE.Box3().setFromObject(tree).getBoundingSphere(new THREE.Sphere()));
  const R = m.radius, C = m.centre;
  // (the camera 2R from the middle, its depth from R to 3R: the sphere's whole depth in the eight bits)
  const cam = new THREE.OrthographicCamera(-R, R, R, -R, R, 3 * R);
  const cs = cell * ss, size = n * cs;
  const rt = new THREE.WebGLRenderTarget(size, size, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, generateMipmaps: false,
    minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true });
  renderer.autoClear = false;
  const d = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3();
  const raw: Uint8Array[] = [];
  const rev = (renderer.capabilities as unknown as { reversedDepthBuffer?: boolean }).reversedDepthBuffer === true;
  for (const pass of [1, 2, 3]) {
    IMPOSTOR_PASS.value = pass;
    renderer.setRenderTarget(rt);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      cellDir(i, j, n, d);
      cellBasis(d, right, up);
      cam.position.copy(C).addScaledVector(d, R * 2);
      cam.up.copy(up);
      cam.lookAt(C);
      cam.updateMatrixWorld();
      rt.viewport.set(i * cs, j * cs, cs, cs);
      rt.scissor.set(i * cs, j * cs, cs, cs);
      rt.scissorTest = true;
      renderer.setRenderTarget(rt);
      renderer.render(scene, cam);
    }
    rt.scissorTest = false;
    const px = new Uint8Array(size * size * 4);
    renderer.readRenderTargetPixels(rt, 0, 0, size, size, px);
    raw.push(px);
  }
  IMPOSTOR_PASS.value = 0;
  sharp();
  renderer.setRenderTarget(was.target);
  renderer.autoClear = was.auto;
  renderer.setClearColor(was.color, was.alpha);
  renderer.toneMapping = was.tone;
  renderer.shadowMap.autoUpdate = was.shadow;
  rt.dispose();
  if (parent) parent.add(tree); else scene.remove(tree);
  // (the depth in sixteen bits, two bytes; 0 at the sphere's front)
  const dz = new Float32Array(size * size);
  for (let k = 0; k < dz.length; k++) { const z = (raw[2][k * 4] + raw[2][k * 4 + 1] / 255) / 255; dz[k] = rev ? 1 - z : z; }
  // (where the tree is: the colour pass's alpha, 1 where drawn, 0 where cleared)
  const { col, nrm, vis } = processImpostor(raw[0], raw[1], dz, n, cell, ss, levels);
  return { n, cell, col, nrm: nrm.slice(1), vis, centre: C, radius: R, rc: m.rc, hh: m.hh };
}

/** every texture the tree's materials read held to its level `lod` and finer (GL's TEXTURE_MAX_LOD, which three does
 *  not track); returns what undoes it */
function fullMips(renderer: THREE.WebGLRenderer, tree: THREE.Object3D, lod: number): () => void {
  const gl = renderer.getContext() as WebGL2RenderingContext, texs = new Set<THREE.Texture>();
  tree.traverse((o) => {
    const mm = (o as THREE.Mesh).material;
    for (const m of (Array.isArray(mm) ? mm : mm ? [mm] : []) as unknown as Record<string, unknown>[]) {
      for (const k of ['map', 'alphaMap', 'normalMap', 'roughnessMap']) if ((m[k] as THREE.Texture | undefined)?.isTexture) texs.add(m[k] as THREE.Texture);
      const u = m.uniforms as Record<string, { value: unknown }> | undefined;
      if (u) for (const k in u) if ((u[k].value as THREE.Texture | undefined)?.isTexture) texs.add(u[k].value as THREE.Texture);
    }
  });
  // (on the GPU first: a tree baked before it was ever drawn has its textures still to send)
  for (const t of texs) if ((t as { image?: unknown }).image) renderer.initTexture(t);
  const set = (v: number) => {
    for (const t of texs) {
      const w = (renderer.properties.get(t) as { __webglTexture?: WebGLTexture }).__webglTexture;
      if (!w) continue;
      const tt = t as unknown as { isDataArrayTexture?: boolean; isCompressedArrayTexture?: boolean };
      const target = tt.isDataArrayTexture || tt.isCompressedArrayTexture ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D;
      renderer.state.bindTexture(target, w);
      gl.texParameterf(target, gl.TEXTURE_MAX_LOD, v);
    }
  };
  set(lod);
  return () => set(1000);
}

/** The atlases from the three passes drawn at `ss` times the cells' size (see the head of this file) */
export function processImpostor(c0: Uint8Array, n0: Uint8Array, d0: Float32Array, n: number, cell: number, ss: number, levels: number): { col: Uint8Array[]; nrm: Uint8Array[]; vis: Uint8Array[] } {
  const S = n * cell * ss, W = n * cell, N = W * W, k2 = ss * ss;
  // level 0, in floats: cover, colour (linear), normal, depth, what it is
  let cov = new Float32Array(N), rgb = new Float32Array(N * 3), nv = new Float32Array(N * 3), dep = new Float32Array(N), cls = new Float32Array(N);
  const dmin = new Float32Array(N).fill(1);
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    let c = 0, r = 0, g = 0, b = 0, nx = 0, ny = 0, nz = 0, dd = 0, cc = 0, dm = 1;
    for (let sy = 0; sy < ss; sy++) {
      let k = ((y * ss + sy) * S + x * ss) * 4;
      for (let sx = 0; sx < ss; sx++, k += 4) {
        if (c0[k + 3] < 128) continue;
        c++;
        const R = c0[k] / 255, G = c0[k + 1] / 255, B = c0[k + 2] / 255;
        r += R * R; g += G * G; b += B * B;   // (the capture's square root squared: linear light)
        nx += n0[k] / 127.5 - 1; ny += n0[k + 1] / 127.5 - 1; nz += n0[k + 2] / 127.5 - 1;
        cc += n0[k + 3] / 255;
        dd += d0[k >> 2]; dm = Math.min(dm, d0[k >> 2]);
      }
    }
    const i = y * W + x;
    cov[i] = c / k2; dmin[i] = dm;
    if (c) {
      rgb[i * 3] = r / c; rgb[i * 3 + 1] = g / c; rgb[i * 3 + 2] = b / c;
      const l = Math.hypot(nx, ny, nz) || 1;
      nv[i * 3] = nx / l; nv[i * 3 + 1] = ny / l; nv[i * 3 + 2] = nz / l;
      dep[i] = dd / c; cls[i] = cc / c;
    }
  }
  const vis = sunReach(cov, dep, dmin, n, cell);
  const outC: Uint8Array[] = [], outN: Uint8Array[] = [];
  let w = W, ce = cell;
  for (let L = 0; L < levels; L++) {
    if (L === 0) fill(cov, rgb, nv, dep, cls, w, ce);
    else {
      // the next level: each texel the cover-weighted mean of the four above it (all four in one cell while cells are
      // two texels or more); where none of the four is covered, their plain mean (they are filled already)
      const w2 = w >> 1, M = w2 * w2;
      const cv = new Float32Array(M), cr = new Float32Array(M * 3), cn = new Float32Array(M * 3), cd = new Float32Array(M), cl = new Float32Array(M);
      for (let y = 0; y < w2; y++) for (let x = 0; x < w2; x++) {
        const o = y * w2 + x, i0 = 2 * y * w + 2 * x, a0 = i0, a1 = i0 + 1, a2 = i0 + w, a3 = i0 + w + 1;
        const s = cov[a0] + cov[a1] + cov[a2] + cov[a3];
        cv[o] = s / 4;
        let nx = 0, ny = 0, nz = 0;
        for (const i of [a0, a1, a2, a3]) {
          const q = s > 0 ? cov[i] / s : 0.25;
          cr[o * 3] += rgb[i * 3] * q; cr[o * 3 + 1] += rgb[i * 3 + 1] * q; cr[o * 3 + 2] += rgb[i * 3 + 2] * q;
          nx += nv[i * 3] * q; ny += nv[i * 3 + 1] * q; nz += nv[i * 3 + 2] * q;
          cd[o] += dep[i] * q; cl[o] += cls[i] * q;
        }
        const l = Math.hypot(nx, ny, nz) || 1;
        cn[o * 3] = nx / l; cn[o * 3 + 1] = ny / l; cn[o * 3 + 2] = nz / l;
      }
      cov = cv; rgb = cr; nv = cn; dep = cd; cls = cl; w = w2; ce = Math.max(1, ce >> 1);
    }
    // the cover as it is, the mean of the samples (each level the mean of the one above): the shader's cut is a noise
    // fixed to the tree, not a half, so a texel covered 0.3 is drawn three times in ten at any level and any blend of the
    // three cells. (12 Dec 2026: texels all or nothing, by error diffusion, kept each cell's cover alone, but three cells'
    // uncorrelated dots blended and cut at a half lost most of a thin crown: the feathery flamboyant and neem came out torn)
    const alpha = new Float32Array(w * w);
    for (let i = 0; i < w * w; i++) alpha[i] = Math.min(1, Math.max(0, cov[i]));
    const C = new Uint8Array(w * w * 4), Nn = new Uint8Array(w * w * 4);
    for (let i = 0; i < w * w; i++) {
      // (the colour's square root of linear light, as the shader squares it back)
      C[i * 4] = Math.round(Math.sqrt(rgb[i * 3]) * 255); C[i * 4 + 1] = Math.round(Math.sqrt(rgb[i * 3 + 1]) * 255);
      C[i * 4 + 2] = Math.round(Math.sqrt(rgb[i * 3 + 2]) * 255); C[i * 4 + 3] = Math.round(alpha[i] * 255);
      let x = nv[i * 3], y = nv[i * 3 + 1], z = nv[i * 3 + 2];
      const s = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1;
      x /= s; y /= s; z /= s;
      if (z < 0) { const ox = (1 - Math.abs(y)) * (x >= 0 ? 1 : -1), oy = (1 - Math.abs(x)) * (y >= 0 ? 1 : -1); x = ox; y = oy; }
      Nn[i * 4] = Math.round((x * 0.5 + 0.5) * 255); Nn[i * 4 + 1] = Math.round((y * 0.5 + 0.5) * 255);
      Nn[i * 4 + 2] = Math.round(Math.min(Math.max(dep[i], 0), 1) * 255); Nn[i * 4 + 3] = Math.round(cls[i] * 255);
    }
    outC.push(C); outN.push(Nn);
  }
  return { col: outC, nrm: outN, vis };
}

/**
 * The sun's reach into the crown (12 Dec 2026: close to, the shadow map leaves most of a crown's leaves in the shade of
 * those before them, and an impostor lit without it came out twice as bright). Every covered texel is a point on the
 * tree (its cell's direction, its place in the cell, its depth); each of the N x N cells is a depth map of the tree
 * from its own direction, so a point is lit from that direction where it is in front of what the cell drew there, and
 * behind it gets through the cover that is there, less the deeper it lies. The 64 answers are fitted by a + b . d (d
 * the direction, the tree's space), so the shader takes the sun's reach for any sun as clamp(a + b . L, 0, 1). Kept a
 * quarter of the colour's size (shade is soft), cover-weighted, with its own mips; four bytes, each (c / 3 + 0.5).
 */
function sunReach(cov: Float32Array, dep: Float32Array, dmin: Float32Array, n: number, cell: number): Uint8Array[] {
  const W = n * cell, K = n * n;
  const D: THREE.Vector3[] = [], Rt: THREE.Vector3[] = [], Up: THREE.Vector3[] = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const d = cellDir(i, j, n), r = new THREE.Vector3(), u = new THREE.Vector3();
    cellBasis(d, r, u); D.push(d); Rt.push(r); Up.push(u);
  }
  // the least-squares fit's matrix, once: (A^T A)^-1 A^T, A's rows (1, d)
  const AtA = new THREE.Matrix4().set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0), e = AtA.elements;
  for (const d of D) { const v = [1, d.x, d.y, d.z]; for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) e[b * 4 + a] += v[a] * v[b]; }
  const inv = AtA.clone().invert().elements;
  const pinv = new Float32Array(4 * K);
  D.forEach((d, k) => { const v = [1, d.x, d.y, d.z]; for (let a = 0; a < 4; a++) { let t = 0; for (let b = 0; b < 4; b++) t += inv[b * 4 + a] * v[b]; pinv[a * K + k] = t; } });
  const bias = 2 / cell, coef = new Float32Array(W * W * 4), lit = new Float32Array(K);
  for (let k = 0; k < K; k++) {
    const ci = k % n, cj = (k - ci) / n, d = D[k], r = Rt[k], u = Up[k];
    for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) {
      const i = (cj * cell + y) * W + ci * cell + x;
      if (cov[i] <= 0) continue;
      // (the point, the sphere's radius 1)
      const sx = ((x + 0.5) / cell) * 2 - 1, sy = ((y + 0.5) / cell) * 2 - 1, sd = 1 - 2 * dep[i];
      const px = r.x * sx + u.x * sy + d.x * sd, py = r.y * sx + u.y * sy + d.y * sd, pz = r.z * sx + u.z * sy + d.z * sd;
      for (let m = 0; m < K; m++) {
        const R2 = Rt[m], U2 = Up[m], D2 = D[m];
        const qx = Math.floor(((px * R2.x + py * R2.y + pz * R2.z) * 0.5 + 0.5) * cell), qy = Math.floor(((px * U2.x + py * U2.y + pz * U2.z) * 0.5 + 0.5) * cell);
        if (qx < 0 || qy < 0 || qx >= cell || qy >= cell) { lit[m] = 1; continue; }
        const mi = m % n, mj = (m - mi) / n, t = (mj * cell + qy) * W + mi * cell + qx;
        const c = cov[t];
        if (c <= 0) { lit[m] = 1; continue; }
        const behind = (1 - (px * D2.x + py * D2.y + pz * D2.z)) * 0.5 - dmin[t] - bias;
        lit[m] = behind <= 0 ? 1 : Math.pow(1 - Math.min(c, 1), 1 + 4 * behind);
      }
      for (let a = 0; a < 4; a++) { let t = 0; for (let m = 0; m < K; m++) t += pinv[a * K + m] * lit[m]; coef[i * 4 + a] = t; }
    }
  }
  // a quarter of the size, by cover; the empty texels their cell's mean; then its mips, plain means
  const out: Uint8Array[] = [];
  const ce = Math.max(1, cell >> 2), w = n * ce, f = cell / ce;
  let lv = new Float32Array(w * w * 4);
  const wt = new Float32Array(w * w);
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, c = cov[i];
    if (c <= 0) continue;
    const o = Math.floor(y / f) * w + Math.floor(x / f);
    wt[o] += c; for (let a = 0; a < 4; a++) lv[o * 4 + a] += coef[i * 4 + a] * c;
  }
  for (let cj = 0; cj < n; cj++) for (let ci = 0; ci < n; ci++) {
    const m = [0, 0, 0, 0]; let s = 0;
    for (let y = cj * ce; y < (cj + 1) * ce; y++) for (let x = ci * ce; x < (ci + 1) * ce; x++) { const o = y * w + x; s += wt[o]; for (let a = 0; a < 4; a++) m[a] += lv[o * 4 + a]; }
    for (let y = cj * ce; y < (cj + 1) * ce; y++) for (let x = ci * ce; x < (ci + 1) * ce; x++) {
      const o = y * w + x;
      for (let a = 0; a < 4; a++) lv[o * 4 + a] = wt[o] > 0 ? lv[o * 4 + a] / wt[o] : s > 0 ? m[a] / s : a === 0 ? 1 : 0;
    }
  }
  const pack = (v: Float32Array, ww: number) => { const b = new Uint8Array(ww * ww * 4); for (let k = 0; k < b.length; k++) b[k] = Math.round(Math.min(Math.max(v[k] / 3 + 0.5, 0), 1) * 255); return b; };
  let ww = w;
  out.push(pack(lv, ww));
  while (ww > n) {
    const w2 = ww >> 1, nx = new Float32Array(w2 * w2 * 4);
    for (let y = 0; y < w2; y++) for (let x = 0; x < w2; x++) for (let a = 0; a < 4; a++)
      nx[(y * w2 + x) * 4 + a] = (lv[(2 * y * ww + 2 * x) * 4 + a] + lv[(2 * y * ww + 2 * x + 1) * 4 + a] + lv[((2 * y + 1) * ww + 2 * x) * 4 + a] + lv[((2 * y + 1) * ww + 2 * x + 1) * 4 + a]) / 4;
    lv = nx; ww = w2; out.push(pack(lv, ww));
  }
  return out;
}

/** every empty texel within `rings` of the tree takes the mean of its filled neighbours, ring by ring outwards, within
 *  its own cell; the rest its cell's mean (the filtering reaches no farther, and a plain field packs small) */
function fill(cov: Float32Array, rgb: Float32Array, nv: Float32Array, dep: Float32Array, cls: Float32Array, w: number, ce: number, rings = 4): void {
  const N = w * w, done = new Uint8Array(N);
  let front: number[] = [];
  for (let i = 0; i < N; i++) if (cov[i] > 0) done[i] = 1; else front.push(i);
  // (each cell's mean over what the tree covers in it)
  const per = w / ce, mean = new Float32Array(per * per * 9);
  for (let i = 0; i < N; i++) {
    if (!done[i]) continue;
    const x = i % w, y = (i - x) / w, c = (Math.floor(y / ce) * per + Math.floor(x / ce)) * 9;
    mean[c] += 1; mean[c + 1] += rgb[i * 3]; mean[c + 2] += rgb[i * 3 + 1]; mean[c + 3] += rgb[i * 3 + 2];
    mean[c + 4] += nv[i * 3]; mean[c + 5] += nv[i * 3 + 1]; mean[c + 6] += nv[i * 3 + 2]; mean[c + 7] += dep[i]; mean[c + 8] += cls[i];
  }
  const nb = [-1, 1, -w, w, -w - 1, -w + 1, w - 1, w + 1];
  for (let ring = 0; front.length; ring++) {
    if (ring >= rings) {
      for (const i of front) {
        const x = i % w, y = (i - x) / w, c = (Math.floor(y / ce) * per + Math.floor(x / ce)) * 9, k = mean[c];
        if (!k) { rgb[i * 3] = 0.04; rgb[i * 3 + 1] = 0.06; rgb[i * 3 + 2] = 0.03; nv[i * 3 + 1] = 1; dep[i] = 0.5; cls[i] = 1; continue; }
        rgb[i * 3] = mean[c + 1] / k; rgb[i * 3 + 1] = mean[c + 2] / k; rgb[i * 3 + 2] = mean[c + 3] / k;
        const l = Math.hypot(mean[c + 4], mean[c + 5], mean[c + 6]) || 1;
        nv[i * 3] = mean[c + 4] / l; nv[i * 3 + 1] = mean[c + 5] / l; nv[i * 3 + 2] = mean[c + 6] / l;
        dep[i] = mean[c + 7] / k; cls[i] = mean[c + 8] / k;
      }
      break;
    }
    const got: number[] = [], rest: number[] = [];
    for (const i of front) {
      const x = i % w, y = (i - x) / w, cx = Math.floor(x / ce), cy = Math.floor(y / ce);
      let c = 0, r = 0, g = 0, b = 0, nx = 0, ny = 0, nz = 0, dd = 0, cc = 0;
      for (const o of nb) {
        const j = i + o;
        if (j < 0 || j >= N || done[j] !== 1) continue;
        const jx = j % w, jy = (j - jx) / w;
        if (Math.abs(jx - x) > 1 || Math.floor(jx / ce) !== cx || Math.floor(jy / ce) !== cy) continue;
        c++;
        r += rgb[j * 3]; g += rgb[j * 3 + 1]; b += rgb[j * 3 + 2];
        nx += nv[j * 3]; ny += nv[j * 3 + 1]; nz += nv[j * 3 + 2];
        dd += dep[j]; cc += cls[j];
      }
      if (!c) { rest.push(i); continue; }
      rgb[i * 3] = r / c; rgb[i * 3 + 1] = g / c; rgb[i * 3 + 2] = b / c;
      const l = Math.hypot(nx, ny, nz) || 1;
      nv[i * 3] = nx / l; nv[i * 3 + 1] = ny / l; nv[i * 3 + 2] = nz / l;
      dep[i] = dd / c; cls[i] = cc / c;
      got.push(i);
    }
    if (!got.length) {
      // (a cell with nothing in it: a mid green, facing up, at the middle depth)
      for (const i of rest) { rgb[i * 3] = 0.04; rgb[i * 3 + 1] = 0.06; rgb[i * 3 + 2] = 0.03; nv[i * 3 + 1] = 1; dep[i] = 0.5; cls[i] = 1; }
      break;
    }
    // (marked after the ring, so a ring takes only from the rings before it)
    for (const i of got) done[i] = 1;
    front = rest;
  }
}

/**
 * The impostor's lookup, for a fragment shader. Needs IMP_N (the grid) and IMP_CELL (a cell's side in texels), both
 * floats, and IMP_C(uv, dx, dy), IMP_NM(uv, dx, dy) reading the colour and normal atlases with textureGrad (a layer of
 * an array in the game, a texture of its own in the playground); IMP_VS the sun's reach (sunReach) where there is one.
 * IMP_DEPTH: the point carried to the tree's surface first (the billboard goes without).
 *
 * impSample(p, v, R, out col, out N, out cls, out vis): `p` the pixel's point on the quad from the sphere's middle, in
 * the tree's own space (metres; carried to the surface), `v` the way to the eye (unit, the same space), `R` the
 * sphere's radius. Returns the cover less its cut (impCut) plus a half: drop the pixel under 0.5. And the colour
 * (linear albedo), the normal (the tree's space), what it is (the atlas's byte: 0 wood, a quarter up leaves) and the
 * sun's reach, of the one of its three nearest pictures the pixel reads (impPick).
 */
export const IMPOSTOR_GLSL = /* glsl */ `
  vec3 impDir(vec2 g) {
    vec2 uv = (g + 0.5) / IMP_N * 2.0 - 1.0;
    float x = (uv.x + uv.y) * 0.5, z = (uv.x - uv.y) * 0.5;
    return normalize(vec3(x, max(1.0 - abs(x) - abs(z), 0.0), z));
  }
  void impBasis(vec3 d, out vec3 r, out vec3 u) {
    vec3 ref = abs(d.y) > 0.999 ? vec3(0.0, 0.0, -1.0) : vec3(0.0, 1.0, 0.0);
    r = normalize(cross(ref, d)); u = cross(d, r);
  }
  vec3 impOct(vec2 e) {
    e = e * 2.0 - 1.0;
    vec3 n = vec3(e, 1.0 - abs(e.x) - abs(e.y));
    float t = max(-n.z, 0.0);
    n.xy += vec2(n.x >= 0.0 ? -t : t, n.y >= 0.0 ? -t : t);
    return normalize(n);
  }
  // where p is in cell g's picture (the atlas's uv), and its gradients; inside: 0 off the cell
  vec2 impUv(vec2 g, vec3 p, float k, vec3 dpx, vec3 dpy, out vec2 gx, out vec2 gy, out float inside) {
    vec3 d = impDir(g), r, u;
    impBasis(d, r, u);
    vec2 q = vec2(dot(p, r), dot(p, u)) * k + 0.5;
    gx = vec2(dot(dpx, r), dot(dpx, u)) * k / IMP_N; gy = vec2(dot(dpy, r), dot(dpy, u)) * k / IMP_N;
    inside = step(0.0, q.x) * step(q.x, 1.0) * step(0.0, q.y) * step(q.y, 1.0);
    return (g + clamp(q, 0.004, 0.996)) / IMP_N;
  }
  float impCell(vec2 g, vec3 p, float k, vec3 dpx, vec3 dpy, out vec3 col, out vec3 N, out float cls, out vec4 vis) {
    vec2 gx, gy; float inside;
    vec2 uv = impUv(g, p, k, dpx, dpy, gx, gy, inside);
    vec4 c = IMP_C(uv, gx, gy), n = IMP_NM(uv, gx, gy);
    col = c.rgb * c.rgb; N = impOct(n.rg); cls = n.a;
    #ifdef IMP_VS
    vis = IMP_VS(uv, gx, gy) * 3.0 - 1.5;
    #else
    vis = vec4(1.0, 0.0, 0.0, 0.0);
    #endif
    return c.a * inside;
  }
  // the cubes a noise fixed to the tree is made in: its point, in cubes a texel of the level read there across, or a
  // pixel across where the picture is drawn larger than its texels (12 Dec 2026: cubes a texel across cut a magnified
  // crown's edge into squares; the line-up showed it)
  vec3 impLat(vec3 p, vec3 dpx, vec3 dpy, float R) {
    float t0 = 2.0 * R / IMP_CELL, fp = max(length(dpx), length(dpy));
    float t = t0 * exp2(clamp(floor(log2(max(fp, 1e-6) / t0) + 0.5), -4.0, 16.0));
    return floor(p / t);
  }
  // (an integer hash of the cube (pcg3d, Jarzynski and Olano 2020): the float one this replaced, fed whole numbers, laid
  // its noise out in diagonal stripes, seen as hatching on the far crowns)
  float impHash(vec3 c, uint salt) {
    uvec3 v = uvec3(ivec3(c)) * 1664525u + uvec3(1013904223u + salt, 1013904223u, 1013904223u);
    v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
    v ^= v >> 16u;
    v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
    return float(v.x >> 8u) * (1.0 / 16777216.0);
  }
  // the cut a pixel's cover is tested against: a noise fixed to the tree, so the share drawn is the cover at every
  // distance and every blend, and the dots move with the tree (from 0.06 up: the faint cover a coarse level spreads
  // round a crown never shows as specks in the sky)
  float impCutAt(vec3 c) { return 0.06 + 0.94 * impHash(c, 0u); }
  float impCut(vec3 p, vec3 dpx, vec3 dpy, float R) { return impCutAt(impLat(p, dpx, dpy, R)); }
  // the three cells round the way it is seen from: the triangle of the grid it falls in, weighted by nearness
  void impTri(vec3 v, out vec2 gA, out vec2 gB, out vec2 gC, out vec3 w) {
    vec3 w3 = v; w3.y = max(w3.y, 0.0);
    float s = abs(w3.x) + abs(w3.y) + abs(w3.z);
    vec2 g = clamp((vec2(w3.x + w3.z, w3.x - w3.z) / s * 0.5 + 0.5) * IMP_N - 0.5, vec2(0.0), vec2(IMP_N - 1.001));
    vec2 g0 = floor(g), f = g - g0;
    if (f.x + f.y < 1.0) { gA = g0; gB = g0 + vec2(1.0, 0.0); gC = g0 + vec2(0.0, 1.0); w = vec3(1.0 - f.x - f.y, f.x, f.y); }
    else { gA = g0 + vec2(1.0); gB = g0 + vec2(0.0, 1.0); gC = g0 + vec2(1.0, 0.0); w = vec3(f.x + f.y - 1.0, 1.0 - f.x, 1.0 - f.y); }
  }
  // which of the three a pixel reads: one, picked by a noise fixed to the tree (c, impLat's cube) by the weights
  // sharpened, so the nearest picture takes nearly every pixel and the next comes in only as the eye nears it (12 Dec
  // 2026, late: the three blended in each pixel did not line up at the scale of a leaf, and a crown seen large was a
  // smear of three pictures; one picture is the tree as it was baked, as crisp as its texels)
  vec2 impPick(vec3 v, vec3 c, out vec2 gA) {
    vec2 gB, gC; vec3 w;
    impTri(v, gA, gB, gC, w);
    vec3 s = w * w; s *= s; s /= s.x + s.y + s.z;
    float h = impHash(c, 7919u);
    return h < s.x ? gA : h < s.x + s.y ? gB : gC;
  }
  // the tree's cover there, its colour, normal, what it is and the sun's reach; the returned cover is moved so that a
  // half is the cut (impCut): a caller drops the pixel under 0.5. (dpx, dpy: p's gradients, taken by the caller where
  // every pixel of the four takes them.) Four texture reads: the depth, then the picture's colour, normal and sun
  float impSampleD(inout vec3 p, vec3 dpx, vec3 dpy, vec3 v, float R, out vec3 col, out vec3 N, out float cls, out vec4 vis) {
    float k = 0.5 / R;
    vec2 gA;
    vec2 g = impPick(v, impLat(p, dpx, dpy, R), gA);
    #ifdef IMP_DEPTH
    {
      // (the point carried along the eye's ray to where the picture's depth puts the tree's surface: 0 at R in front of
      // the middle, 1 at R behind it; so the picture taken from a little to one side lands where the eye sees it. The
      // depth three levels coarser than the colour's, and never finer than a twelfth of the cell, however near: the
      // crown's shape, not each leaf's, or the picture bends round every leaf)
      vec2 gx, gy; float inside;
      vec2 uv = impUv(g, p, k, dpx, dpy, gx, gy, inside);
      vec2 dX = gx * 8.0, dY = gy * 8.0;
      float mD = 1.0 / (IMP_N * 12.0);
      if (max(length(dX), length(dY)) < mD) { dX = vec2(mD, 0.0); dY = vec2(0.0, mD); }
      float D = IMP_NM(uv, dX, dY).b;
      vec3 d = impDir(g);
      float t = (dot(p, d) - R * (1.0 - 2.0 * D)) / max(dot(v, d), 0.3);
      p -= v * t;
    }
    #endif
    float a = impCell(g, p, k, dpx, dpy, col, N, cls, vis);
    return a - impCut(p, dpx, dpy, R) + 0.5;
  }
  float impSample(inout vec3 p, vec3 v, float R, out vec3 col, out vec3 N, out float cls, out vec4 vis) {
    return impSampleD(p, dFdx(p), dFdy(p), v, R, col, N, cls, vis);
  }
  // the same with no depth, for a tree a few tens of pixels tall (the game's far trees: at that size the depth moves a
  // point a pixel or two): three reads
  float impSampleOne(vec3 p, vec3 dpx, vec3 dpy, vec3 v, float R, out vec3 col, out vec3 N, out float cls, out vec4 vis) {
    vec3 c = impLat(p, dpx, dpy, R);
    vec2 gA;
    vec2 g = impPick(v, c, gA);
    float a = impCell(g, p, 0.5 / R, dpx, dpy, col, N, cls, vis), cut = impCutAt(c);
    #ifdef IMP_NEAR
    // (Low, where the pictures are the trees however near: drawn larger than its texels the picture's own edge cuts it, a little ragged; the whole
    // noise there wore trunks and crowns to dust)
    cut = mix(0.34 + 0.2 * cut, cut, smoothstep(0.35, 1.0, max(length(dpx), length(dpy)) * IMP_CELL / (2.0 * R)));
    #endif
    return a - cut + 0.5;
  }
  // how much of the sun reaches this point of the crown (the bake's fit, sunReach): 'L' towards the sun, the tree's space
  float impSun(vec4 vis, vec3 L) { return clamp(vis.x + dot(vis.yzw, L), 0.0, 1.0); }
  // the sun's highlight as MeshStandardMaterial gives the leaves and bark close to (three's BRDF_GGX, a dielectric: F0
  // 0.04): at their dark colours about as strong as their diffuse light, and white, so a crown without it is too green
  float impGGX(vec3 N, vec3 V, vec3 L, float rough) {
    vec3 H = normalize(L + V);
    float nl = clamp(dot(N, L), 0.0, 1.0), nv = clamp(dot(N, V), 0.0, 1.0), nh = clamp(dot(N, H), 0.0, 1.0), vh = clamp(dot(V, H), 0.0, 1.0);
    float a = rough * rough, a2 = a * a;
    float F = 0.04 + 0.96 * exp2((-5.55473 * vh - 6.98316) * vh);
    float Vis = 0.5 / max(nl * sqrt(a2 + (1.0 - a2) * nv * nv) + nv * sqrt(a2 + (1.0 - a2) * nl * nl), 1e-6);
    float d = nh * nh * (a2 - 1.0) + 1.0;
    return F * Vis * 0.31830989 * a2 / (d * d);
  }`;

const IMP_VERT = /* glsl */ `
  uniform vec3 uImpC; uniform float uImpR; uniform float uImpRing;
  varying vec3 vImpP; flat varying vec3 vImpV;
  void main() {
    // (the quad through the middle, facing the camera; the billboard keeps upright, turning only about y)
    #ifdef USE_INSTANCING
    mat4 mW = modelMatrix * instanceMatrix;
    #else
    mat4 mW = modelMatrix;
    #endif
    vec3 camL = (inverse(mW) * vec4(cameraPosition, 1.0)).xyz;
    vec3 v = camL - uImpC;
    if (uImpRing > 0.5) v.y = 0.0;
    v = normalize(v);
    vec3 ref = abs(v.y) > 0.999 ? vec3(0.0, 0.0, -1.0) : vec3(0.0, 1.0, 0.0);
    vec3 r = normalize(cross(ref, v)), u = cross(v, r);
    vec3 p = (r * position.x + u * position.y) * uImpR;
    vImpP = p; vImpV = v;
    gl_Position = projectionMatrix * viewMatrix * mW * vec4(uImpC + p, 1.0);
  }`;

const IMP_FRAG = /* glsl */ `
  uniform sampler2D uImpCol; uniform sampler2D uImpNrm; uniform sampler2D uImpVis; uniform float uImpR; uniform float uImpThrough;
  uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uSkyCol; uniform vec3 uGroundCol;
  varying vec3 vImpP; flat varying vec3 vImpV;
  #define IMP_C(uv, dx, dy) textureGrad(uImpCol, uv, dx, dy)
  #define IMP_NM(uv, dx, dy) textureGrad(uImpNrm, uv, dx, dy)
  #define IMP_VS(uv, dx, dy) textureGrad(uImpVis, uv, dx, dy)
  ${IMPOSTOR_GLSL}
  void main() {
    vec3 col, N, p = vImpP; float cls; vec4 vis;
    float a = impSample(p, vImpV, uImpR, col, N, cls, vis);
    if (a < 0.5) discard;
    float leaf = smoothstep(0.05, 0.2, cls);
    float nl = max(dot(N, uSunDir), 0.0), sv = impSun(vis, uSunDir);
    // (the leaves pass some of the sun behind them, as the near trees' do: tools/veg/plants.ts leafMaterial)
    float vl = max(dot(-vImpV, uSunDir), 0.0);
    vec3 thru = leaf * (pow(vl, 4.0) * 1.6 + vl * 0.25) * uImpThrough * vec3(1.0, 1.05, 0.55);
    vec3 sky = mix(uGroundCol, uSkyCol, N.y * 0.5 + 0.5);
    vec3 spec = uSunCol * nl * sv * impGGX(N, vImpV, uSunDir, mix(0.93, 0.75, leaf));
    gl_FragColor = vec4(col * (uSunCol * (nl * sv + thru) + sky) / 3.14159 + spec, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/** a texture of the levels processImpostor made (its own mips) */
export function impostorTexture(levels: Uint8Array[], w: number): THREE.DataTexture {
  const t = new THREE.DataTexture(levels[0], w, w, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.mipmaps = levels.map((data, l) => ({ data, width: w >> l, height: w >> l })) as unknown as THREE.DataTexture['mipmaps'];
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.flipY = false;
  t.needsUpdate = true;
  return t;
}

/** a quad drawing `imp`; `ring` the billboard (the horizon's cells only, upright). The light: the sun's way (towards
 *  it, world) and colour times its strength, the sky's and the ground's light */
export function impostorMesh(imp: Impostor, ring = false): THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> {
  const w = imp.n * imp.cell;
  const mat = new THREE.ShaderMaterial({
    defines: { IMP_N: imp.n.toFixed(1), IMP_CELL: imp.cell.toFixed(1), ...(ring ? {} : { IMP_DEPTH: 1 }) },
    uniforms: {
      uImpCol: { value: impostorTexture(imp.col, w) }, uImpNrm: { value: impostorTexture(imp.nrm, w >> 1) }, uImpC: { value: imp.centre }, uImpR: { value: imp.radius },
      uImpVis: { value: impostorTexture(imp.vis, w >> 2) }, uImpThrough: { value: 1 },
      uImpRing: { value: ring ? 1 : 0 }, uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.3).normalize() }, uSunCol: { value: new THREE.Color(3, 2.85, 2.6) },
      uSkyCol: { value: new THREE.Color(0.42, 0.5, 0.6) }, uGroundCol: { value: new THREE.Color(0.18, 0.16, 0.12) },
    },
    vertexShader: IMP_VERT, fragmentShader: IMP_FRAG,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  m.frustumCulled = false;
  return m;
}
