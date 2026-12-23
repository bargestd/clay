// The place the drinks stand in on their page (playground/drinks.html): a small beach bar of plain shapes in scanned wood,
// thatch and sand, with the sea, palms, umbrellas and a sky of clouds round it, so there is something real for glass to
// bend and shine with. The counter and the back shelves have the bars' own measures (1.08 m high, 0.55 deep; boards at 0.98,
// 1.38 and 1.75, 0.27 deep). The beach is towards -z, the bar's back wall towards +z. Dev only.
import * as THREE from 'three';

export type Light = 'noon' | 'shade' | 'evening';
export const COUNTER = 1.08;
const TEX = '/pipeline/cache/textures/';

const SKY = /* glsl */ `
  varying vec3 vD;
  uniform vec3 uSun; uniform float uDusk;
  float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float n(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 6; i++) { s += a * n(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
  void main() {
    vec3 d = normalize(vD);
    float y = max(d.y, 0.0), c = max(dot(d, uSun), 0.0);
    vec3 day = mix(vec3(0.72, 0.86, 1.02), vec3(0.13, 0.31, 0.74), pow(y, 0.55)) + vec3(1.0, 0.9, 0.7) * (0.55 * pow(c, 24.0) + 0.12 * pow(c, 4.0));
    vec3 dusk = mix(mix(vec3(0.95, 0.36, 0.10), vec3(0.30, 0.17, 0.26), smoothstep(0.0, 0.22, y)), vec3(0.020, 0.032, 0.085), smoothstep(0.10, 0.65, y)) * (0.22 + 0.42 * pow(max(dot(normalize(vec3(d.x, 0.0, d.z)), normalize(vec3(uSun.x, 0.0, uSun.z))), 0.0), 2.0) * (1.0 - smoothstep(0.0, 0.5, y)));
    vec3 k = mix(day, dusk, uDusk);
    if (d.y > 0.015) {
      vec2 p = d.xz / (d.y + 0.10) * 1.15 + 3.7;
      float m = smoothstep(0.47, 0.74, fbm(p)), t = fbm(p + uSun.xz * 0.16);
      vec3 w = mix(mix(vec3(1.55, 1.52, 1.48), vec3(0.62, 0.68, 0.78), smoothstep(0.35, 0.8, t)), vec3(0.30, 0.13, 0.12) * (1.2 - y), uDusk);
      k = mix(k, w, m * smoothstep(0.015, 0.14, d.y) * 0.92);
    }
    // the sea, and the sand of the land side below the horizon
    if (d.y < 0.0) k = mix(k, mix(vec3(0.05, 0.16, 0.20), vec3(0.02, 0.02, 0.03), uDusk), smoothstep(0.0, -0.01, d.y));
    gl_FragColor = vec4(k, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

interface Tex { map: THREE.Texture; normalMap?: THREE.Texture; roughnessMap?: THREE.Texture }

export class DrinksSet {
  readonly scene = new THREE.Scene();
  readonly sun = new THREE.DirectionalLight(0xfff0da, 5.5);
  readonly sunDir = new THREE.Vector3(0, 1, 0);
  readonly ready: Promise<void>;
  private sky: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private bulbs = new THREE.Group();
  private lamps: THREE.PointLight[] = [];
  private roof = new THREE.Group();
  private probe = new THREE.WebGLCubeRenderTarget(512, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  private env: THREE.WebGLRenderTarget | null = null;
  private waits: Promise<unknown>[] = [];

  constructor() {
    const s = this.scene, loader = new THREE.TextureLoader();
    const load = (f: string, srgb: boolean, rx: number, ry: number) => {
      const t = loader.load(TEX + f, undefined, undefined, () => console.error('no texture', f));
      this.waits.push(new Promise<void>((ok) => { const go = () => (t.image && (t.image as HTMLImageElement).complete ? ok() : setTimeout(go, 20)); go(); }));
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };
    const cg = (n: string, rx: number, ry: number): Tex => ({ map: load(`ambientcg/${n}/${n}_1K-JPG_Color.jpg`, true, rx, ry), normalMap: load(`ambientcg/${n}/${n}_1K-JPG_NormalGL.jpg`, false, rx, ry), roughnessMap: load(`ambientcg/${n}/${n}_1K-JPG_Roughness.jpg`, false, rx, ry) });
    const mat = (t: Tex | null, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ roughness: 1, ...(t ?? {}), ...o });
    const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, into: THREE.Object3D = s, shadow = true) => {
      const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; into.add(o); return o;
    };
    // (a box whose faces take the texture by the metre)
    const box = (w: number, h: number, d: number, k = 1) => {
      const g = new THREE.BoxGeometry(w, h, d), uv = g.getAttribute('uv'), n = g.getAttribute('normal');
      for (let i = 0; i < uv.count; i++) {
        const ax = Math.abs(n.getX(i)) > 0.5, ay = Math.abs(n.getY(i)) > 0.5;
        uv.setXY(i, uv.getX(i) * (ax ? d : w) * k, uv.getY(i) * (ay ? d : h) * k);
      }
      return g;
    };
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uSun: { value: new THREE.Vector3() }, uDusk: { value: 0 } },
      vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: SKY }));
    this.sky.renderOrder = -10;
    s.add(this.sky);

    // ---- the counter: planks, varnished once
    const top = mat(cg('Planks023A', 1, 1), { color: new THREE.Color(2.1, 1.55, 1.05), roughness: 0.72, normalScale: new THREE.Vector2(0.7, 0.7) });
    add(box(3.2, 0.045, 0.55, 1.25), top, 0, COUNTER - 0.0225, 0);
    const paint = mat(cg('PaintedWood007A', 1, 1), { roughness: 0.9 });
    add(box(3.1, COUNTER - 0.05, 0.04, 0.8), paint, 0, (COUNTER - 0.05) / 2, -0.2);
    // ---- the back bar: a boarded wall, three shelves
    const board = mat(cg('Planks023A', 1, 1), { color: 0xb58a62, roughness: 0.85 });
    add(box(3.4, 2.5, 0.04, 0.7), mat(cg('PaintedWood007A', 1, 1), { color: 0xffffff, roughness: 1 }), 0, 1.25, 1.55);
    for (const y of [0.98, 1.38, 1.75]) add(box(3.0, 0.03, 0.27, 1.1), board, 0, y - 0.015, 1.40);
    for (const x of [-1.5, 0, 1.5]) add(box(0.04, 1.0, 0.27, 1.1), board, x, 1.30, 1.40);
    add(box(3.0, 0.9, 0.42, 0.8), board, 0, 0.45, 1.34);
    // ---- posts and the thatch
    const pole = mat(cg('Planks023A', 2, 1), { color: 0x9a7a58 });
    for (const [x, z] of [[-1.72, 0.32], [1.72, 0.32], [-1.72, 3.4], [1.72, 3.4]]) add(new THREE.CylinderGeometry(0.055, 0.065, 2.5, 14), pole, x, 1.25, z);
    const thatch = load('polyhaven4k/reed_roof_04/reed_roof_04_diff_4k.jpg', true, 2.4, 1.6);
    const straw = mat({ map: thatch }, { color: 0xc9b48c, side: THREE.DoubleSide });
    const roofG = new THREE.PlaneGeometry(5.6, 3.0, 1, 1);
    const front = add(roofG, straw, 0, 2.72, 1.42, this.roof); front.rotation.x = -Math.PI / 2 + 0.36;
    const fringe = add(new THREE.PlaneGeometry(5.6, 0.22, 140, 1), straw, 0, 2.08, 0.03, this.roof);
    { const p = fringe.geometry.getAttribute('position'); for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) p.setY(i, p.getY(i) + ((Math.sin(i * 12.9898) * 43758.5453) % 1) * 0.09); }
    for (let i = -3; i <= 3; i++) { const b = add(new THREE.CylinderGeometry(0.03, 0.035, 3.1, 8), pole, i * 0.85, 2.66, 1.42, this.roof); b.rotation.x = Math.PI / 2 + 0.36; }
    s.add(this.roof);
    // ---- the beach
    const sand = mat({ map: load('polyhaven/sand_01/sand_01_diff_1k.jpg', true, 1, 1), normalMap: load('polyhaven/sand_01/sand_01_nor_gl_1k.jpg', false, 1, 1) }, { color: 0xf0d8b0 });
    const flat = (w: number, d: number, m: number) => { const g = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), uv = g.getAttribute('uv'); for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / m, uv.getY(i) * d / m); return g; };
    add(flat(300, 60, 2.6), sand, 0, 0, 0, s, false);
    add(flat(300, 220, 2.6), sand, 0, -0.01, 138, s, false);
    const sea = mat(null, { color: 0x0f5560, roughness: 0.16, normalMap: load('polyhaven/sand_01/sand_01_nor_gl_1k.jpg', false, 60, 60), normalScale: new THREE.Vector2(1.6, 1.6) });
    add(new THREE.PlaneGeometry(1600, 700).rotateX(-Math.PI / 2), sea, 0, -0.05, -379, s, false);
    const surf = new THREE.MeshStandardMaterial({ color: 0xf4f8f6, roughness: 0.9 });
    for (let i = 0; i < 4; i++) add(new THREE.PlaneGeometry(300, 0.7 + i * 0.5, 200, 1).rotateX(-Math.PI / 2), surf, 0, 0.01 + i * 0.002, -30.2 - i * 5.5 - i * i, s, false);
    // ---- palms
    const leaf = new THREE.MeshStandardMaterial({ color: 0x3f6b2a, roughness: 0.7, side: THREE.DoubleSide }), bark = new THREE.MeshStandardMaterial({ color: 0x7b6a55, roughness: 1 });
    const frond = new THREE.PlaneGeometry(0.5, 2.9, 2, 9);
    { const p = frond.getAttribute('position'); for (let i = 0; i < p.count; i++) { const u = (p.getY(i) + 1.45) / 2.9; p.setXYZ(i, p.getX(i) * Math.sin(Math.PI * Math.min(1, u * 0.93 + 0.07)) * 1.4, 1.0 * Math.sin(u * 1.5) - 1.55 * u * u - 0.35 * Math.abs(p.getX(i)), u * 2.75); } frond.computeVertexNormals(); }
    for (const [x, z, h, k] of [[-6.5, -13, 7, 1], [-9.5, -17, 8.5, 2], [5.6, -16, 7.6, 3], [11, -12, 8, 4], [2.4, -26, 8.4, 5], [-3.4, -25, 7, 6], [-6.2, 9, 8, 7], [8, 12, 9, 8], [-14, 2, 8, 9], [15, -1, 9, 10]]) {
      const g = new THREE.Group(), pts = [0, 0.35, 0.7, 1].map((t) => new THREE.Vector3(Math.sin(k) * t * t * 1.3, h * t, Math.cos(k * 1.7) * t * t * 1.1));
      add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.13, 8), bark, 0, 0, 0, g);
      for (let i = 0; i < 17; i++) { const f = add(frond, leaf, pts[3].x, h, pts[3].z, g); f.rotation.set(0, i * 2.399 + k, 0); f.rotateX(-0.5 + (i / 17) * 1.15); }
      g.position.set(x, 0, z); s.add(g);
    }
    // ---- umbrellas, tables, chairs
    const cols = [0xe7ab10, 0x15130f, 0xc8202a, 0xf4f1ea, 0x1a5fa8, 0xf4f1ea], cone = (c0: number, c1: number) => {
      const g = new THREE.ConeGeometry(1.35, 0.5, 8, 1, true).toNonIndexed(), n = g.getAttribute('position').count, c: number[] = [];
      for (let i = 0; i < n; i++) { const k = new THREE.Color(Math.floor(i / 6) % 2 ? c0 : c1); c.push(k.r, k.g, k.b); }
      g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.computeVertexNormals(); return g;
    };
    const cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }), white = new THREE.MeshStandardMaterial({ color: 0xf2f0ea, roughness: 0.45 }), red = new THREE.MeshStandardMaterial({ color: 0xb81d1f, roughness: 0.4 });
    for (const [x, z, k] of [[-2.6, -6.2, 0], [2.5, -8.0, 1], [-5.6, -10.5, 2], [6.4, -9.6, 0], [0.4, -13.5, 2], [-1.6, -18, 1]] as const) {
      add(cone(cols[k * 2], cols[k * 2 + 1]), cloth, x, 2.25, z); add(new THREE.CylinderGeometry(0.022, 0.022, 2.4, 8), white, x, 1.2, z);
      add(new THREE.CylinderGeometry(0.42, 0.42, 0.03, 24), k === 1 ? red : white, x, 0.72, z); add(new THREE.CylinderGeometry(0.03, 0.2, 0.7, 10), white, x, 0.36, z);
      for (let i = 0; i < 4; i++) { const a = i * 1.571 + k, g = new THREE.Group(); add(new THREE.BoxGeometry(0.42, 0.03, 0.42), k === 1 ? red : white, 0, 0.43, 0, g); add(new THREE.BoxGeometry(0.42, 0.42, 0.03), k === 1 ? red : white, 0, 0.66, 0.2, g); for (const [lx, lz] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) add(new THREE.BoxGeometry(0.03, 0.43, 0.03), white, lx, 0.21, lz, g); g.position.set(x + Math.sin(a) * 0.85, 0, z + Math.cos(a) * 0.85); g.rotation.y = a; s.add(g); }
    }
    // ---- things beside the bar: a painted wall, a chest freezer, a speaker, a canoe
    add(box(4, 3.0, 0.2, 0.4), new THREE.MeshStandardMaterial({ color: 0xe9b7a2, roughness: 0.95 }), 5.4, 1.5, 2.4);
    add(box(0.2, 3.4, 5, 0.4), new THREE.MeshStandardMaterial({ color: 0x9fc4b6, roughness: 0.95 }), -5.2, 1.7, 3.0);
    add(new THREE.BoxGeometry(1.2, 0.85, 0.6), white, 3.1, 0.43, 0.6); add(new THREE.BoxGeometry(1.2, 0.04, 0.6), red, 3.1, 0.88, 0.6);
    add(new THREE.BoxGeometry(0.5, 1.1, 0.45), new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.6 }), -2.5, 0.55, 0.8);
    { const g = new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2); g.scale(4.2, 0.8, 0.8); const o = add(g, new THREE.MeshStandardMaterial({ color: 0x1c6d9c, roughness: 0.6, side: THREE.DoubleSide }), 4.5, 0.75, -22); o.rotation.y = 0.5; }

    // ---- light
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(4096, 4096); this.sun.shadow.normalBias = 0.012; this.sun.shadow.bias = -0.0002;
    Object.assign(this.sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 60 });
    s.add(this.sun, this.sun.target);
    // (bulbs on a wire along the eave and over the back bar)
    const glass = new THREE.SphereGeometry(0.028, 16, 12);
    for (const [x, y, z, on] of [[-1.35, 2.02, 0.10, 0], [-0.8, 1.97, 0.10, 1], [-0.27, 1.95, 0.10, 0], [0.27, 1.95, 0.10, 0], [0.8, 1.97, 0.10, 1], [1.35, 2.02, 0.10, 0], [-0.9, 2.05, 1.2, 1], [0, 2.02, 1.2, 1], [0.9, 2.05, 1.2, 1], [-3, 2.3, -4, 1], [-1, 2.1, -4.4, 0], [1, 2.1, -4.8, 0], [3, 2.3, -5.2, 1], [-4, 2.6, -9, 0], [0, 2.5, -9, 1], [4, 2.6, -9, 0]]) {
      const b = new THREE.Mesh(glass, new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.62, 0.26).multiplyScalar(26), toneMapped: true })); b.position.set(x, y, z); this.bulbs.add(b);
      if (on) { const l = new THREE.PointLight(0xffb066, z < -1 ? 7 : 2.6, 0, 2); l.position.set(x, y, z); this.lamps.push(l); this.bulbs.add(l); }
    }
    s.add(this.bulbs);
    this.ready = Promise.all(this.waits).then(() => undefined);
  }

  /** the light it stands in, and the surroundings' map as seen from the counter (`hide` left out of it); `from`: the map from
   *  there instead (high up: the sky and the ground alone, as the city's own map has them) */
  setLight(renderer: THREE.WebGLRenderer, light: Light, at: THREE.Vector3, hide: THREE.Object3D[], from = at): void {
    this.roof.position.z = light === 'noon' ? 1.25 : 0;
    const dir = light === 'noon' ? new THREE.Vector3(-0.60, 0.74, 0.40) : light === 'shade' ? new THREE.Vector3(0.45, 0.80, 0.62) : new THREE.Vector3(-0.35, 0.02, -1);
    dir.normalize(); this.sunDir.copy(dir);
    this.sun.position.copy(dir).multiplyScalar(30).add(at); this.sun.target.position.copy(at); this.sun.target.updateMatrixWorld();
    this.sun.intensity = light === 'evening' ? 0 : 5.5;
    this.sky.material.uniforms.uSun.value.copy(dir); this.sky.material.uniforms.uDusk.value = light === 'evening' ? 1 : 0;
    this.bulbs.visible = light === 'evening';
    const cam = new THREE.CubeCamera(0.02, 2000, this.probe), pmrem = new THREE.PMREMGenerator(renderer), was = hide.map((o) => o.visible);
    for (const o of hide) o.visible = false;
    cam.position.copy(from);
    // (twice: the second time what the sky lights lights the rest)
    for (let i = 0; i < 2; i++) {
      cam.update(renderer, this.scene);
      const next = pmrem.fromCubemap(this.probe.texture);
      this.env?.dispose(); this.env = next; this.scene.environment = next.texture;
    }
    pmrem.dispose();
    hide.forEach((o, i) => { o.visible = was[i]; });
  }
}
