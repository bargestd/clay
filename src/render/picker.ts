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

  /** World point under client pixel (x, y), or null when the pixel shows sky. */
  pick(camera: THREE.PerspectiveCamera, x: number, y: number): THREE.Vector3 | null {
    // (client pixels: the canvas may not fill the window while the editor is open)
    const w = viewRect.w, h = viewRect.h;
    x -= viewRect.x; y -= viewRect.y;
    this.cam.copy(camera);
    this.cam.setViewOffset(w, h, Math.floor(x), Math.floor(y), 1, 1);
    this.cam.updateProjectionMatrix();
    const own = this.faces ? [...this.own, ...Array.from(this.faces.meshes, (obj) => ({ obj, material: this.faces!.material }))] : this.own;
    const hidden = [...this.hide, ...own.map((o) => o.obj)];
    const vis = hidden.map((o) => o.visible);
    hidden.forEach((o) => (o.visible = false));
    const override = this.scene.overrideMaterial, fog = this.scene.fog, bg = this.scene.background;
    const alpha = this.renderer.getClearAlpha();
    this.renderer.getClearColor(this.clear);
    const target = this.renderer.getRenderTarget();
    this.scene.overrideMaterial = this.mat;
    this.scene.fog = null;
    this.scene.background = null;
    this.renderer.setRenderTarget(this.rt);
    this.renderer.setClearColor(0xffffff, 1);          // packed depth 1.0 = nothing hit
    this.renderer.clear();
    this.renderer.render(this.scene, this.cam);
    const autoClear = this.renderer.autoClear;
    this.renderer.autoClear = false;
    own.forEach((o, i) => {
      // (drawn on its own: only when the scene would draw it, not when it or a group it is in is hidden or out of the
      // scene, as a part of the city the editor took out of the view: src/stream/streaming.ts setShown)
      if (!vis[this.hide.length + i] || !this.inScene(o.obj)) return;
      const m = o.obj.material;
      o.obj.material = o.material;
      o.obj.visible = true;
      this.renderer.render(o.obj, this.cam);
      o.obj.material = m;
    });
    this.renderer.autoClear = autoClear;
    this.renderer.readRenderTargetPixels(this.rt, 0, 0, 1, 1, this.buf);
    this.renderer.setRenderTarget(target);
    this.renderer.setClearColor(this.clear, alpha);
    this.scene.overrideMaterial = override;
    this.scene.fog = fog;
    this.scene.background = bg;
    hidden.forEach((o, i) => (o.visible = vis[i]));
    const [r, g, b, a] = this.buf;
    if (r === 255 && g === 255 && b === 255 && a === 255) return null;
    // three's unpackRGBAToDepth: dot(v, vec4(UD, UD / 256, UD / 65536, 1 / 16777216)) with v = bytes / 255
    const d = (r / 255) * UD + (g / 255) * (UD / 256) + (b / 255) * (UD / 65536) + (a / 255) / 16777216;
    if (d >= 0.99999) return null;
    const ndc = new THREE.Vector3(((x + 0.5) / w) * 2 - 1, -(((y + 0.5) / h) * 2 - 1), d * 2 - 1);
    return ndc.unproject(camera);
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
    this.mat.dispose();
  }
}
