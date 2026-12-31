// The few shadows of the placed lights (Quality.lightShadows; docs/research/placeable-lights): one atlas of small depth
// views, chosen and kept by wasm/accra-lights shadows.rs. What stands still is drawn once; a view is drawn again only when
// its light changed or something moved by it, a few a frame at most.
//
// Drawn by three's own shadow pass, one view at a time (so castShadow, customDepthMaterial and the layers mean what they
// do for the sun), into this atlas; the shaders read it as `llShadow` (glsl.ts LL_SHADOW_GLSL). Every lit program gets
// that sampler and no material knows of it, so it is set here: the last texture unit but one (three hands them out from the
// first up, and uploads on the last), and
// each program told of it once, the first time it is used.
import * as THREE from 'three';
import { memory } from '../../stream/memory';

/** a view's size (px) */
const TILE = 512, COLS = 6, JOB = 16;

class ViewShadow extends (THREE.LightShadow as unknown as new (c: THREE.Camera) => THREE.LightShadow) {
  job = new Float32Array(JOB);
  private readonly port = new THREE.Vector4(0, 0, 1, 1);
  constructor(cols: number, rows: number) {
    super(new THREE.PerspectiveCamera(90, 1, 0.06, 10));
    this.mapSize.set(TILE, TILE);
    (this as unknown as { _frameExtents: THREE.Vector2 })._frameExtents.set(cols, rows);
    this.autoUpdate = true;
  }
  override getViewport(): THREE.Vector4 { return this.port; }
  override updateMatrices(): void {
    const j = this.job, c = this.camera as THREE.PerspectiveCamera;
    this.port.set(j[0] % COLS, Math.floor(j[0] / COLS), 1, 1);
    // (its columns: right, up, and back from the way it looks)
    c.matrixWorld.set(j[4], j[7], -j[10], j[1], j[5], j[8], -j[11], j[2], j[6], j[9], -j[12], j[3], 0, 0, 0, 1);
    c.matrixWorldInverse.copy(c.matrixWorld).invert();
    c.fov = (2 * Math.atan(j[13]) * 180) / Math.PI; c.near = j[14]; c.far = j[15];
    c.updateProjectionMatrix();
    // (mirrored: three draws the back faces of what throws a shadow, and turned over they are the front ones. Of two wall
    // pieces side by side, the hidden end of the first, a back face, shaded the whole of the second)
    c.projectionMatrix.elements[0] *= -1;
    M.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    this.getFrustum().setFromProjectionMatrix(M, c.coordinateSystem, c.reversedDepth);
  }
}
const M = new THREE.Matrix4();

export class ShadowPool {
  /** tiles in the atlas (shadows.rs holds at most 31: the light's word has five bits) */
  readonly tiles: number;
  readonly defines: string;
  readonly map: THREE.WebGLRenderTarget;
  /** views drawn since the start */
  drawn = 0;
  private readonly light: THREE.Light;
  private readonly shadow: ViewShadow;

  constructor(private readonly renderer: THREE.WebGLRenderer, lights: number) {
    const rows = Math.min(5, Math.ceil((lights * 4) / COLS));
    this.tiles = COLS * rows;
    const rev = (renderer.capabilities as unknown as { reversedDepthBuffer?: boolean }).reversedDepthBuffer === true;
    // (the depth a perspective view writes at z ahead, 0 to 1; the other way round where the renderer's is)
    const depth = rev ? '( LL_NEAR * ( (f) - (z) ) / ( (z) * ( (f) - LL_NEAR ) ) )' : '( (f) * ( (z) - LL_NEAR ) / ( (z) * ( (f) - LL_NEAR ) ) )';
    this.defines = `\n#define LL_TILE ${TILE}.0\n#define LL_COLS ${COLS}\n#define LL_ROWS ${rows}\n#define LL_NEAR 0.06\n#define LL_DEPTH( z, f ) ${depth}\n`;
    const map = (this.map = new THREE.WebGLRenderTarget(COLS * TILE, rows * TILE, { format: THREE.RedFormat }));
    const d = (map.depthTexture = new THREE.DepthTexture(COLS * TILE, rows * TILE, THREE.UnsignedIntType));
    d.format = THREE.DepthFormat;
    d.compareFunction = rev ? THREE.GreaterEqualCompare : THREE.LessEqualCompare;
    d.minFilter = d.magFilter = THREE.LinearFilter;
    map.scissorTest = true;
    memory.add('light shadows', map.width * map.height * 5);
    this.shadow = new ViewShadow(COLS, rows);
    this.shadow.map = map;
    this.light = { shadow: this.shadow, name: 'placed lights' } as unknown as THREE.Light;
    this.install();
  }

  /** the atlas on its unit, and every program told of it as it is first used */
  private install(): void {
    const r = this.renderer, gl = r.getContext() as WebGL2RenderingContext;
    const unit = (gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS) as number) - 2;
    r.initRenderTarget(this.map);
    const tex = (r.properties.get(this.map.depthTexture!) as { __webglTexture: WebGLTexture }).__webglTexture;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    r.resetState();
    const told = new WeakSet<WebGLProgram>(), use = gl.useProgram.bind(gl);
    gl.useProgram = (p: WebGLProgram | null) => {
      use(p);
      if (!p || told.has(p)) return;
      told.add(p);
      const at = gl.getUniformLocation(p, 'llShadow');
      if (at) gl.uniform1i(at, unit);
    };
  }

  private readonly nowhere = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  private readonly empty = Object.assign(new THREE.Scene(), { matrixWorldAutoUpdate: false, onAfterRender: () => this.views() });
  private jobs: Float32Array | null = null;
  private count = 0;
  private primed = false;
  private of: THREE.Scene | null = null;
  private eye: THREE.Camera | null = null;
  private readonly list: THREE.Light[] = [];
  private views(): void {
    const S = this.renderer.shadowMap as unknown as { enabled: boolean; needsUpdate: boolean; autoUpdate: boolean; render(l: THREE.Light[], s: THREE.Scene, c: THREE.Camera): void };
    const on = S.enabled, need = S.needsUpdate, auto = S.autoUpdate;
    S.enabled = S.autoUpdate = true;
    if (!this.primed) {
      // (three's first shadow draw throws away the map it is handed and makes its own: a one pixel one is handed to it)
      this.primed = true;
      const one = new ViewShadow(1, 1);
      one.mapSize.set(1, 1);
      one.job.set([0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, -1, 1, 0.1, 1]);
      S.render([{ shadow: one, name: 'none' } as unknown as THREE.Light], this.empty, this.eye!);
      one.map?.dispose();
    }
    this.list[0] = this.light;
    for (let i = 0; i < this.count; i++) {
      for (let k = 0; k < JOB; k++) this.shadow.job[k] = this.jobs![i * JOB + k];
      const t = this.shadow.job[0];
      this.map.scissor.set((t % COLS) * TILE, Math.floor(t / COLS) * TILE, TILE, TILE);
      S.render(this.list, this.of!, this.eye!);
    }
    S.enabled = on; S.needsUpdate = need; S.autoUpdate = auto;
  }

  draw(jobs: Float32Array, n: number, scene: THREE.Scene, camera: THREE.Camera): void {
    // (three draws shadows only inside a render, where its state is set: an empty one gives it that)
    this.jobs = jobs; this.count = n; this.of = scene; this.eye = camera;
    scene.updateMatrixWorld();
    const r = this.renderer, to = r.getRenderTarget(), clear = r.autoClear;
    r.autoClear = false;
    r.setRenderTarget(this.nowhere);
    r.render(this.empty, camera);
    r.setRenderTarget(to);
    r.autoClear = clear;
    this.drawn += n;
  }
}
