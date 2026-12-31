// The view: the original and the remeshed model under one camera, side by side across a divider that is dragged
// (the original left of it, the result right), drawn with a raw THREE.WebGLRenderer on demand: a frame only when
// something changed or the camera is still gliding.
//
// The result is drawn with the textures baked for it and the tangents they were baked against (the core's:
// wasm/remesh-core/src/bake.rs), so its normal map reads exactly as it was written.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { MapsAnswer, MeshAnswer } from './protocol';

export type View = 'split' | 'original' | 'result';
export type Shading = 'textured' | 'clay' | 'normals';

const CLAY = 0xb9b4ad, WIRE = 0x0d0f14;

export class Viewer {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera = new THREE.PerspectiveCamera(32, 1, 0.01, 100);
  readonly controls: OrbitControls;
  /** where the divider is, as a share of the view's width */
  split = 0.5;
  view: View = 'split';
  shading: Shading = 'textured';
  wire = true;
  bakedNormals = true;

  private readonly sceneA = new THREE.Scene();
  private readonly sceneB = new THREE.Scene();
  private readonly grids: THREE.GridHelper[] = [];
  private original: THREE.Object3D | null = null;
  private readonly originalMaterials = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  private originalWire: THREE.Group | null = null;
  private result: THREE.Mesh | null = null;
  private resultWire: THREE.LineSegments | null = null;
  private textures: { color: THREE.Texture; normal: THREE.Texture; orm: THREE.Texture; emissive: THREE.Texture | null; alpha: boolean } | null = null;
  private doubleSided = false;
  private dirty = true;
  private readonly box = new THREE.Box3();

  constructor(readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.setScissorTest(true);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
    pmrem.dispose();
    for (const scene of [this.sceneA, this.sceneB]) {
      scene.background = new THREE.Color(0x14161b);
      scene.environment = env;
      scene.environmentIntensity = 0.85;
      const key = new THREE.DirectionalLight(0xffffff, 1.6);
      key.position.set(2.5, 4, 3);
      scene.add(key);
      const grid = new THREE.GridHelper(1, 20, 0x3a3f4a, 0x23262d);
      (grid.material as THREE.Material).transparent = true;
      (grid.material as THREE.Material).opacity = 0.6;
      scene.add(grid);
      this.grids.push(grid);
    }
    this.camera.position.set(2.2, 1.4, 3.2);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.12;
    this.controls.addEventListener('change', () => { this.dirty = true; });
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();
    const frame = (): void => {
      requestAnimationFrame(frame);
      this.controls.update();
      if (!this.dirty) return;
      this.dirty = false;
      this.render();
    };
    requestAnimationFrame(frame);
  }

  invalidate(): void { this.dirty = true; }

  private resize(): void {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.dirty = true;
  }

  private render(): void {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    const x = !this.result || this.view === 'original' ? w : this.view === 'result' ? 0 : Math.round(this.split * w);
    this.renderer.setViewport(0, 0, w, h);
    if (x > 0) {
      this.renderer.setScissor(0, 0, x, h);
      this.renderer.render(this.sceneA, this.camera);
    }
    if (x < w) {
      this.renderer.setScissor(x, 0, w - x, h);
      this.renderer.render(this.sceneB, this.camera);
    }
  }

  /** the model as the file had it; the camera is put to see all of it */
  setOriginal(object: THREE.Object3D): void {
    if (this.original) this.sceneA.remove(this.original);
    if (this.originalWire) { this.sceneA.remove(this.originalWire); this.originalWire = null; }
    this.originalMaterials.clear();
    this.clearResult();
    this.original = object;
    object.updateMatrixWorld(true);
    object.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      this.originalMaterials.set(m, m.material);
      for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
        // (so the wireframe drawn over it is not half inside it)
        mat.polygonOffset = true;
        mat.polygonOffsetFactor = 1;
        mat.polygonOffsetUnits = 1;
      }
    });
    this.sceneA.add(object);
    this.box.setFromObject(object);
    const size = this.box.getSize(new THREE.Vector3()), center = this.box.getCenter(new THREE.Vector3());
    const r = Math.max(size.length() / 2, 1e-6);
    for (const g of this.grids) {
      g.position.set(center.x, this.box.min.y, center.z);
      g.scale.setScalar(r * 5);
    }
    const dist = r / Math.sin((this.camera.fov * Math.PI) / 360) * 1.05;
    this.camera.near = r / 200;
    this.camera.far = r * 200;
    this.camera.position.copy(center).add(new THREE.Vector3(0.55, 0.32, 0.77).normalize().multiplyScalar(dist));
    this.camera.updateProjectionMatrix();
    this.controls.target.copy(center);
    this.controls.update();
    this.applyShading();
  }

  clearResult(): void {
    if (this.result) {
      this.sceneB.remove(this.result);
      this.result.geometry.dispose();
      (this.result.material as THREE.Material).dispose();
      this.result = null;
    }
    if (this.resultWire) {
      this.sceneB.remove(this.resultWire);
      this.resultWire.geometry.dispose();
      this.resultWire = null;
    }
    this.disposeTextures();
    this.dirty = true;
  }

  private disposeTextures(): void {
    if (!this.textures) return;
    for (const t of [this.textures.color, this.textures.normal, this.textures.orm, this.textures.emissive]) t?.dispose();
    this.textures = null;
  }

  /** the new mesh, before its textures are baked */
  setResult(m: MeshAnswer): void {
    this.clearResult();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(m.positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(m.normals, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(m.uvs, 2));
    geo.setAttribute('tangent', new THREE.BufferAttribute(m.tangents, 4));
    geo.setIndex(new THREE.BufferAttribute(m.indices, 1));
    geo.computeBoundingSphere();
    this.doubleSided = m.stats.openEdges > 0;
    this.result = new THREE.Mesh(geo, new THREE.MeshStandardMaterial());
    this.sceneB.add(this.result);
    const lines = new THREE.BufferGeometry();
    lines.setAttribute('position', geo.attributes.position);
    lines.setIndex(new THREE.BufferAttribute(m.wire, 1));
    this.resultWire = new THREE.LineSegments(lines, new THREE.LineBasicMaterial({ color: WIRE, transparent: true, opacity: 0.6 }));
    this.sceneB.add(this.resultWire);
    this.applyShading();
  }

  setMaps(m: MapsAnswer): void {
    this.disposeTextures();
    const aniso = this.renderer.capabilities.getMaxAnisotropy();
    const tex = (data: Uint8Array, srgb: boolean): THREE.DataTexture => {
      const t = new THREE.DataTexture(data, m.size, m.size, THREE.RGBAFormat, THREE.UnsignedByteType);
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.flipY = false;
      t.generateMipmaps = true;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.magFilter = THREE.LinearFilter;
      t.anisotropy = aniso;
      t.needsUpdate = true;
      return t;
    };
    this.textures = { color: tex(m.color, true), normal: tex(m.normal, false), orm: tex(m.orm, false), emissive: m.emissive ? tex(m.emissive, true) : null, alpha: m.stats.alpha };
    this.textures.color.name = 'baseColor';
    this.textures.normal.name = 'normal';
    this.textures.orm.name = 'occlusionRoughnessMetallic';
    if (this.textures.emissive) this.textures.emissive.name = 'emissive';
    this.applyShading();
  }

  /** the result as it is exported: its own material with every baked map, whatever is on show */
  exportMesh(name: string): THREE.Mesh | null {
    if (!this.result) return null;
    const mesh = new THREE.Mesh(this.result.geometry, this.texturedMaterial());
    mesh.name = name;
    return mesh;
  }

  private texturedMaterial(): THREE.MeshStandardMaterial {
    const t = this.textures;
    const side = this.doubleSided ? THREE.DoubleSide : THREE.FrontSide;
    if (!t) return new THREE.MeshStandardMaterial({ color: CLAY, roughness: 0.7, side });
    const mat = new THREE.MeshStandardMaterial({
      map: t.color, normalMap: t.normal, roughnessMap: t.orm, metalnessMap: t.orm, aoMap: t.orm, roughness: 1, metalness: 1, side,
    });
    if (t.emissive) { mat.emissiveMap = t.emissive; mat.emissive.set(0xffffff); }
    if (t.alpha) { mat.transparent = true; mat.alphaTest = 0.05; }
    return mat;
  }

  /** put the chosen shading on both models, and the wireframes on or off */
  applyShading(): void {
    const offset = (m: THREE.Material): THREE.Material => {
      m.polygonOffset = true;
      m.polygonOffsetFactor = 1;
      m.polygonOffsetUnits = 1;
      return m;
    };
    const plain = (side: THREE.Side): THREE.Material => offset(this.shading === 'normals'
      ? new THREE.MeshNormalMaterial({ side })
      : new THREE.MeshStandardMaterial({ color: CLAY, roughness: 0.62, metalness: 0, side }));
    for (const [mesh, own] of this.originalMaterials) {
      const first = Array.isArray(own) ? own[0] : own;
      if (mesh.material !== own) for (const old of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) old.dispose();
      mesh.material = this.shading === 'textured' ? own : plain(first?.side ?? THREE.FrontSide);
    }
    if (this.result) {
      (this.result.material as THREE.Material).dispose();
      const side = this.doubleSided ? THREE.DoubleSide : THREE.FrontSide;
      let mat: THREE.Material;
      if (this.shading === 'textured') mat = offset(this.texturedMaterial());
      else {
        mat = plain(side);
        if (this.textures) (mat as THREE.MeshStandardMaterial).normalMap = this.textures.normal;
      }
      if (!this.bakedNormals) (mat as THREE.MeshStandardMaterial).normalMap = null;
      this.result.material = mat;
    }
    if (this.resultWire) this.resultWire.visible = this.wire;
    if (this.wire && !this.originalWire && this.original) this.originalWire = this.buildOriginalWire(this.original);
    if (this.originalWire) this.originalWire.visible = this.wire;
    this.dirty = true;
  }

  /** every triangle edge of the original, as lines over it (not built for a model too heavy to draw twice) */
  private buildOriginalWire(root: THREE.Object3D): THREE.Group | null {
    let tris = 0;
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) tris += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3;
    });
    if (tris > 1_500_000) return null;
    const group = new THREE.Group();
    const mat = new THREE.LineBasicMaterial({ color: WIRE, transparent: true, opacity: tris > 60_000 ? 0.28 : 0.5 });
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const lines = new THREE.LineSegments(new THREE.WireframeGeometry(m.geometry), mat);
      lines.matrixAutoUpdate = false;
      lines.matrix.copy(m.matrixWorld);
      group.add(lines);
    });
    this.sceneA.add(group);
    return group;
  }
}
