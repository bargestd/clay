// Exact 3D point under a screen pixel: render depth for a 1x1 viewport (setViewOffset) and read it back.
// Works for buildings, terrain and sea alike, without CPU raycasts against 100k-triangle chunk meshes.
// Depth is packed into RGBA8 (three's packDepthToRGBA) so it runs on every WebGL2 device. Objects whose shape comes from
// their vertex shader (the GPU terrain) bring their own depth material and are drawn in a second pass; so are the
// authored buildings' packed faces (`faces`: whichever of their meshes are in the scene, src/stream/layers.ts).
import * as THREE from 'three';
import { viewRect } from '../ui/viewport';

const UD = 255 / 256;

export class Picker {
  private readonly rt = new THREE.WebGLRenderTarget(1, 1);
  private readonly mat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  private readonly cam = new THREE.PerspectiveCamera();
  private readonly buf = new Uint8Array(4);
  private readonly clear = new THREE.Color();

  constructor(private readonly renderer: THREE.WebGLRenderer, private readonly scene: THREE.Scene,
    private readonly hide: THREE.Object3D[], private readonly own: { obj: THREE.Mesh; material: THREE.Material }[] = [],
    private readonly faces: { meshes: Set<THREE.Mesh>; material: THREE.Material } | null = null) {
    this.mat.side = THREE.DoubleSide;
  }

  /** the depth `cam` sees, packed, into `rt` and read back */
  private depth(cam: THREE.PerspectiveCamera, rt: THREE.WebGLRenderTarget, size: number, buf: Uint8Array, also: readonly THREE.Object3D[] = []): void {
    const own = this.faces ? [...this.own, ...Array.from(this.faces.meshes, (obj) => ({ obj, material: this.faces!.material }))] : this.own;
    const hidden = [...this.hide, ...own.map((o) => o.obj), ...also];
    const vis = hidden.map((o) => o.visible);
    hidden.forEach((o) => (o.visible = false));
    const override = this.scene.overrideMaterial, fog = this.scene.fog, bg = this.scene.background;
    const alpha = this.renderer.getClearAlpha();
    this.renderer.getClearColor(this.clear);
    const target = this.renderer.getRenderTarget();
    this.scene.overrideMaterial = this.mat;
    this.scene.fog = null;
    this.scene.background = null;
    this.renderer.setRenderTarget(rt);
    this.renderer.setClearColor(0xffffff, 1);          // packed depth 1.0 = nothing hit
    this.renderer.clear();
    this.renderer.render(this.scene, cam);
    const autoClear = this.renderer.autoClear;
    this.renderer.autoClear = false;
    own.forEach((o, i) => {
      // (drawn on its own: only when the scene would draw it, not when it or a group it is in is hidden or out of the
      // scene, as a part of the city the editor took out of the view: src/stream/streaming.ts setShown)
      if (!vis[this.hide.length + i] || !this.inScene(o.obj)) return;
      const m = o.obj.material;
      o.obj.material = o.material;
      o.obj.visible = true;
      this.renderer.render(o.obj, cam);
      o.obj.material = m;
    });
    this.renderer.autoClear = autoClear;
    this.renderer.readRenderTargetPixels(rt, 0, 0, size, size, buf);
    this.renderer.setRenderTarget(target);
    this.renderer.setClearColor(this.clear, alpha);
    this.scene.overrideMaterial = override;
    this.scene.fog = fog;
    this.scene.background = bg;
    hidden.forEach((o, i) => (o.visible = vis[i]));
  }

  /** a packed depth (0 to 1), or -1 where nothing was drawn */
  private static far(buf: Uint8Array, i: number): number {
    const r = buf[i], g = buf[i + 1], b = buf[i + 2], a = buf[i + 3];
    if (r === 255 && g === 255 && b === 255 && a === 255) return -1;
    // three's unpackRGBAToDepth: dot(v, vec4(UD, UD / 256, UD / 65536, 1 / 16777216)) with v = bytes / 255
    const d = (r / 255) * UD + (g / 255) * (UD / 256) + (b / 255) * (UD / 65536) + (a / 255) / 16777216;
    return d >= 0.99999 ? -1 : d;
  }

  /** World point under client pixel (x, y), or null when the pixel shows sky. */
  pick(camera: THREE.PerspectiveCamera, x: number, y: number): THREE.Vector3 | null {
    // (client pixels: the canvas may not fill the window while the editor is open)
    const w = viewRect.w, h = viewRect.h;
    x -= viewRect.x; y -= viewRect.y;
    this.cam.copy(camera);
    this.cam.setViewOffset(w, h, Math.floor(x), Math.floor(y), 1, 1);
    this.cam.updateProjectionMatrix();
    this.depth(this.cam, this.rt, 1, this.buf);
    const d = Picker.far(this.buf, 0);
    if (d < 0) return null;
    const ndc = new THREE.Vector3(((x + 0.5) / w) * 2 - 1, -(((y + 0.5) / h) * 2 - 1), d * 2 - 1);
    return ndc.unproject(camera);
  }

  private round: { rt: THREE.WebGLRenderTarget; cam: THREE.PerspectiveCamera; buf: Uint8Array; pts: (THREE.Vector3 | null)[] } | null = null;
  /** The surface nearest a place, all round it, within so far (m), and the way it faces: what a lamp put there is fixed to (the editor, after a
   *  light is placed or moved: src/render/lights/gameLights.ts). Six small views that see no further than that, so next to nothing is drawn in
   *  them. `also`: what else to leave out (the lamp itself) */
  around(at: THREE.Vector3, within: number, also: readonly THREE.Object3D[] = []): { point: THREE.Vector3; normal: THREE.Vector3 } | null {
    const N = 33, R = (this.round ??= { rt: new THREE.WebGLRenderTarget(N, N, { magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter }), cam: new THREE.PerspectiveCamera(92, 1, 0.012, 1), buf: new Uint8Array(N * N * 4), pts: [] });
    let best: { point: THREE.Vector3; normal: THREE.Vector3 } | null = null, bestD = within;
    const u = new THREE.Vector3(), v = new THREE.Vector3(), to = new THREE.Vector3();
    R.cam.far = within * 2.2;
    R.cam.position.copy(at);
    for (const [x, y, z] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
      R.cam.up.set(0, y ? 0 : 1, y ? 1 : 0);
      R.cam.lookAt(to.set(at.x + x, at.y + y, at.z + z));
      R.cam.updateMatrixWorld(true);
      R.cam.updateProjectionMatrix();
      this.depth(R.cam, R.rt, N, R.buf, also);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const d = Picker.far(R.buf, (j * N + i) * 4);
        R.pts[j * N + i] = d < 0 ? null : new THREE.Vector3(((i + 0.5) / N) * 2 - 1, ((j + 0.5) / N) * 2 - 1, d * 2 - 1).unproject(R.cam);
      }
      for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) {
        const k = j * N + i, p = R.pts[k], a = R.pts[k - 1], b = R.pts[k + 1], c = R.pts[k - N], e = R.pts[k + N];
        if (!p || !a || !b || !c || !e) continue;
        u.subVectors(b, a); v.subVectors(e, c).cross(u).normalize();
        // (a corner or an edge is no surface: its two sides do not lie on one plane)
        if (Math.abs(v.dot(to.subVectors(a, p))) + Math.abs(v.dot(to.subVectors(c, p))) > 0.004) continue;
        const off = v.dot(to.subVectors(at, p)), D = Math.abs(off);
        if (D < bestD - 1e-4) { bestD = D; best = { point: p.clone(), normal: v.clone().multiplyScalar(Math.sign(off) || 1) }; }
      }
    }
    return best;
  }

  /** the object's groups up to the scene are all shown (the object's own `visible` is the caller's) */
  private inScene(o: THREE.Object3D): boolean {
    for (let p = o.parent; p; p = p.parent) {
      if (p === this.scene) return true;
      if (!p.visible) return false;
    }
    return false;
  }

  dispose(): void {
    this.rt.dispose();
    this.round?.rt.dispose();
    this.mat.dispose();
  }
}
