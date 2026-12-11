// Tree impostors (Kobina, 11 Dec 2026: "I want to be able to view the LODs, imposters, billboards"): a tree drawn far
// off as one quad facing the camera, painted from pictures of the tree itself taken from every side.
//
// The bake: the tree is drawn from N x N directions over the upper half of the sky, the directions laid out on a
// hemi-octahedron (a direction's (x, z) over the sum of its parts, turned 45 degrees: an even spread, no crowding at
// the top), each into its own cell of an atlas, twice: its colour and cover (alpha), and its normals (world space).
// The cells are orthographic, the tree's bounding sphere filling each.
//
// The draw: a quad through the tree's centre facing the camera. A pixel's point on it is projected into each of the
// four cells nearest the direction it is seen from, by that cell's own camera, and the four blended by how near each
// is (so turning round it never pops, and the parallax between cells is small); then lit by the sun on its normals,
// the sky from above, as the trees near it are. The billboard is the same atlas read only along the horizon's ring of
// cells, turning about the tree's upright (a cheaper look that cannot be seen from above).
//
// Capturing: a material that is to be baked takes IMPOSTOR_PARS and IMPOSTOR_OUT (its last fragment line), so the bake
// switches it to write its colour or its normal (uImpPass). Cost: bake once (load, or offline); draw two triangles and
// eight texture reads a pixel. The game's far rung takes it (Quality.vegImpostor), with these numbers measured there.
import * as THREE from 'three';

/** the uniform every capturable material shares: 0 drawn as usual, 1 its colour and cover, 2 its normal (world) */
export const IMPOSTOR_PASS = { value: 0 };
export const IMPOSTOR_PARS = /* glsl */ `uniform int uImpPass;`;
/** after the material's last line: its colour (unlit; its square root, so eight bits keep the dark bark) or its world
 *  normal, its cover kept */
export const IMPOSTOR_OUT = /* glsl */ `
  if (uImpPass == 1) gl_FragColor = vec4(sqrt(max(diffuseColor.rgb, 0.0)), 1.0);
  else if (uImpPass == 2) gl_FragColor = vec4(normalize((vec4(normal, 0.0) * viewMatrix).xyz) * 0.5 + 0.5, 1.0);`;

/** a cell's direction (unit, y up) from its place on the N x N grid */
export function cellDir(i: number, j: number, n: number, out = new THREE.Vector3()): THREE.Vector3 {
  const u = ((i + 0.5) / n) * 2 - 1, v = ((j + 0.5) / n) * 2 - 1;
  const x = (u + v) / 2, z = (u - v) / 2;
  return out.set(x, Math.max(1 - Math.abs(x) - Math.abs(z), 0), z).normalize();
}

/** a cell's camera's right and up (the same in the shader: CELL_BASIS) */
function cellBasis(d: THREE.Vector3, right: THREE.Vector3, up: THREE.Vector3): void {
  const ref = Math.abs(d.y) > 0.999 ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0);
  right.crossVectors(ref, d).normalize();
  up.crossVectors(d, right).normalize();
}

export interface Impostor {
  color: THREE.Texture; normal: THREE.Texture; n: number; size: number;
  /** the tree's bounding sphere (its own space): the quads are sized and centred on it */
  centre: THREE.Vector3; radius: number;
  dispose(): void;
}

/** Bake an impostor of `tree` (its materials taking IMPOSTOR_PARS / IMPOSTOR_OUT): `n` x `n` cells in a `size` atlas */
export function bakeImpostor(renderer: THREE.WebGLRenderer, tree: THREE.Object3D, n = 8, size = 2048): Impostor {
  const box = new THREE.Box3().setFromObject(tree);
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const R = sphere.radius, C = sphere.center.clone();
  const scene = new THREE.Scene();
  const parent = tree.parent;
  scene.add(tree);
  const cam = new THREE.OrthographicCamera(-R, R, R, -R, 0.01, R * 4);
  const make = () => {
    const t = new THREE.WebGLRenderTarget(size, size, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, samples: 4 });
    return t;
  };
  const col = make(), nrm = make();
  const was = { target: renderer.getRenderTarget(), auto: renderer.autoClear, color: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(),
    tone: renderer.toneMapping, shadow: renderer.shadowMap.autoUpdate };
  renderer.toneMapping = THREE.NoToneMapping;
  // (no shadow map drawn for each cell: the colour pass is unlit)
  renderer.shadowMap.autoUpdate = false;
  renderer.autoClear = false;
  const d = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3();
  const cell = size / n;
  for (const [pass, rt] of [[1, col], [2, nrm]] as const) {
    IMPOSTOR_PASS.value = pass;
    renderer.setRenderTarget(rt);
    // (the empty texels hold the colour of what is near them after the bake's bleed; cleared to a mid green here so
    // the edges of the leaves never fade towards black in the mips)
    renderer.setClearColor(pass === 1 ? 0x3a4a2a : 0x8080ff, 0);
    renderer.clear();
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      cellDir(i, j, n, d);
      cellBasis(d, right, up);
      cam.position.copy(C).addScaledVector(d, R * 2);
      cam.up.copy(up);
      cam.lookAt(C);
      cam.updateMatrixWorld();
      rt.viewport.set(i * cell, j * cell, cell, cell);
      rt.scissor.set(i * cell, j * cell, cell, cell);
      rt.scissorTest = true;
      renderer.setRenderTarget(rt);
      renderer.render(scene, cam);
    }
    rt.scissorTest = false;
  }
  IMPOSTOR_PASS.value = 0;
  renderer.setRenderTarget(was.target);
  renderer.autoClear = was.auto;
  renderer.setClearColor(was.color, was.alpha);
  renderer.toneMapping = was.tone;
  renderer.shadowMap.autoUpdate = was.shadow;
  if (parent) parent.add(tree); else scene.remove(tree);
  return { color: col.texture, normal: nrm.texture, n, size, centre: C, radius: R, dispose: () => { col.dispose(); nrm.dispose(); } };
}

const IMP_VERT = /* glsl */ `
  uniform vec3 uImpC; uniform float uImpR; uniform float uImpRing;
  varying vec3 vImpP; varying vec3 vImpV;
  void main() {
    // (the quad through the centre, facing the camera; the billboard keeps upright, turning only about y)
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
    vec3 p = uImpC + (r * position.x + u * position.y) * uImpR;
    vImpP = p; vImpV = v;
    gl_Position = projectionMatrix * viewMatrix * mW * vec4(p, 1.0);
  }`;

const IMP_FRAG = /* glsl */ `
  uniform sampler2D uImpCol; uniform sampler2D uImpNrm; uniform float uImpN; uniform vec3 uImpC; uniform float uImpR; uniform float uImpRing;
  uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uSkyCol; uniform vec3 uGroundCol;
  varying vec3 vImpP; varying vec3 vImpV;
  vec3 cellDir(vec2 g) {
    vec2 uv = (g + 0.5) / uImpN * 2.0 - 1.0;
    float x = (uv.x + uv.y) * 0.5, z = (uv.x - uv.y) * 0.5;
    return normalize(vec3(x, max(1.0 - abs(x) - abs(z), 0.0), z));
  }
  // a cell's sample of the point p: p seen by that cell's orthographic camera
  vec4 cellCol; vec3 cellN;
  void cellAt(vec2 g, vec3 p, out vec4 c, out vec3 nn) {
    vec3 d = cellDir(g);
    vec3 ref = abs(d.y) > 0.999 ? vec3(0.0, 0.0, -1.0) : vec3(0.0, 1.0, 0.0);
    vec3 r = normalize(cross(ref, d)), u = cross(d, r);
    vec2 q = vec2(dot(p - uImpC, r), dot(p - uImpC, u)) / (2.0 * uImpR) + 0.5;
    // (inside its own cell only: a point outside it is no part of the tree from there)
    vec2 inCell = step(vec2(0.0), q) * step(q, vec2(1.0));
    vec2 auv = (g + clamp(q, 0.002, 0.998)) / uImpN;
    c = texture2D(uImpCol, auv) * inCell.x * inCell.y;
    nn = texture2D(uImpNrm, auv).xyz * 2.0 - 1.0;
  }
  void main() {
    vec3 v = vImpV;
    if (uImpRing > 0.5) v = normalize(vec3(v.x, 0.0, v.z));
    float s = abs(v.x) + abs(v.y) + abs(v.z);
    vec2 o = vec2(v.x / s + v.z / s, v.x / s - v.z / s);
    vec2 g = (o * 0.5 + 0.5) * uImpN - 0.5;
    vec2 g0 = clamp(floor(g), vec2(0.0), vec2(uImpN - 1.0)), f = clamp(g - g0, 0.0, 1.0);
    vec2 g1 = min(g0 + 1.0, vec2(uImpN - 1.0));
    vec4 c00, c10, c01, c11; vec3 n00, n10, n01, n11;
    cellAt(g0, vImpP, c00, n00); cellAt(vec2(g1.x, g0.y), vImpP, c10, n10);
    cellAt(vec2(g0.x, g1.y), vImpP, c01, n01); cellAt(g1, vImpP, c11, n11);
    vec4 w = vec4((1.0 - f.x) * (1.0 - f.y), f.x * (1.0 - f.y), (1.0 - f.x) * f.y, f.x * f.y);
    vec4 c = c00 * w.x + c10 * w.y + c01 * w.z + c11 * w.w;
    vec3 nn = n00 * w.x * c00.a + n10 * w.y * c10.a + n01 * w.z * c01.a + n11 * w.w * c11.a;
    // (the edge by coverage, not a hard cut: alpha to coverage on a multisampled target smooths it)
    if (c.a < 0.2) discard;
    vec3 base = c.rgb * c.rgb;
    vec3 N = normalize(nn + vec3(0.0, 1e-4, 0.0));
    float sun = max(dot(N, uSunDir), 0.0);
    // (the leaves pass some of the sun behind them, as the near trees' do)
    float thru = pow(max(dot(-vImpV, uSunDir), 0.0), 4.0) * 0.6;
    vec3 sky = mix(uGroundCol, uSkyCol, N.y * 0.5 + 0.5);
    vec3 lit = base * (uSunCol * (sun + thru) + sky) / 3.14159;
    gl_FragColor = vec4(lit, smoothstep(0.3, 0.7, c.a));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/** a quad drawing `imp`; `ring` the billboard (the horizon's cells only, upright). The light: the sun's way (towards
 *  it, world) and colour times its strength, the sky's and the ground's light */
export function impostorMesh(imp: Impostor, ring = false): THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uImpCol: { value: imp.color }, uImpNrm: { value: imp.normal }, uImpN: { value: imp.n }, uImpC: { value: imp.centre }, uImpR: { value: imp.radius },
      uImpRing: { value: ring ? 1 : 0 }, uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.3).normalize() }, uSunCol: { value: new THREE.Color(3, 2.85, 2.6) },
      uSkyCol: { value: new THREE.Color(0.42, 0.5, 0.6) }, uGroundCol: { value: new THREE.Color(0.18, 0.16, 0.12) },
    },
    vertexShader: IMP_VERT, fragmentShader: IMP_FRAG, alphaToCoverage: true,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  m.frustumCulled = false;
  return m;
}
