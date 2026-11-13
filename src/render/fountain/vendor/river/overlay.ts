// What the river tool draws over the picture: its paths (thick lines with a dark edge, a fixed width on the screen),
// its handles (round points, a fixed size on the screen) and the chevrons along a river. All of it after the frame,
// with no depth buffer of its own; what the picture has in front of it is found in the scene's depth (the frame's
// depth texture) and that part is not drawn: a node behind a hill is not shown. A handle goes all at once (its centre
// decides); a path a pixel at a time. Which handles were drawn is read back (a pixel each, a frame or so late) so the
// tool picks only what can be seen.
import * as THREE from 'three';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';

/** handles read back per row of the target (it is this square) */
const COLS = 64;

/** the scene's depth, and whether something in it is in front of a point: by more than a little (a handle sits just
 *  over the water or the ground it marks; seen low, the ground just in front of it may stand as high) */
const DEPTH_GLSL = /* glsl */ `
  uniform sampler2D uSceneDepth;
  uniform vec2 uView;
  uniform vec3 uDepthK;
  float viewDist(float d) { return uDepthK.x * uDepthK.y / (uDepthK.y - d * (uDepthK.y - uDepthK.x)); }
  bool behindScene(vec2 uv, float dist) {
    if (uDepthK.z < 0.5 || any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return false;
    float s = textureLod(uSceneDepth, uv, 0.0).r;
    return s < 1.0 && viewDist(s) < dist - max(0.35, dist * 0.012);
  }
`;

const POINT_VERT = /* glsl */ `
  attribute vec3 aCol;
  attribute float aSize;
  varying vec3 vCol;
  ${DEPTH_GLSL}
  void main() {
    vCol = aCol;
    vec4 c = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_Position = c;
    gl_PointSize = aSize;
    // (behind the scene: none of it)
    if (c.w > 0.0 && behindScene(c.xy / c.w * 0.5 + 0.5, c.w)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; }
  }
`;
const POINT_FRAG = /* glsl */ `
  varying vec3 vCol;
  void main() {
    vec2 q = gl_PointCoord * 2.0 - 1.0;
    float r = length(q);
    if (r > 1.0) discard;
    gl_FragColor = vec4(r > 0.68 ? vec3(0.05) : vCol, 1.0);
  }
`;
/** the same test, a pixel per handle (its index across and down the target): 1 seen, 0 not */
const SEEN_VERT = /* glsl */ `
  varying float vSeen;
  ${DEPTH_GLSL}
  void main() {
    vec4 c = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    vec3 n = c.xyz / c.w;
    vSeen = c.w > 0.0 && all(lessThan(abs(n), vec3(1.0))) && !behindScene(n.xy * 0.5 + 0.5, c.w) ? 1.0 : 0.0;
    float i = float(gl_VertexID);
    vec2 t = vec2(mod(i, ${COLS.toFixed(1)}), floor(i / ${COLS.toFixed(1)}));
    gl_Position = vec4((t + 0.5) / ${COLS.toFixed(1)} * 2.0 - 1.0, 0.0, 1.0);
    gl_PointSize = 1.0;
  }
`;
const SEEN_FRAG = /* glsl */ `varying float vSeen; void main() { gl_FragColor = vec4(vSeen, 0.0, 0.0, 1.0); }`;

export class EditorOverlay {
  readonly scene = new THREE.Scene();
  private readonly u = { uSceneDepth: { value: null as THREE.Texture | null }, uView: { value: new THREE.Vector2(1, 1) }, uDepthK: { value: new THREE.Vector3(0.1, 1000, 0) } };
  private readonly points: THREE.Points;
  /** the paths (centre, banks, a fall's lip, a river being drawn) and the thin ties from a node to its banks: each a
   *  dark edge and the colour over it, sharing one geometry */
  private readonly paths: LineSegments2[];
  private readonly ties: LineSegments2[];
  private readonly lineMats: LineMaterial[] = [];
  private readonly arrows: THREE.Mesh;
  private readonly seenScene = new THREE.Scene();
  private readonly seenTarget = new THREE.WebGLRenderTarget(COLS, COLS, { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
  private readonly seenRead = new Uint8Array(COLS * COLS * 4);
  private readonly seenNow = new Uint8Array(COLS * COLS);
  private reading = false;
  /** the points as last set, and the set the read-back is of (it counts only for the same one) */
  private gen = 0;
  private seenGen = -1;
  private count = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const pm = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: POINT_VERT, fragmentShader: POINT_FRAG, depthTest: false, depthWrite: false, transparent: true });
    this.points = new THREE.Points(new THREE.BufferGeometry(), pm);
    // (paths: a dark edge under the colour; ties thinner)
    const line = (width: number, edge: number, order: number) => {
      const under = this.occlude(new LineMaterial({ color: 0x0b0d10, linewidth: width + edge, transparent: true, opacity: 0.5, depthTest: false, depthWrite: false }));
      const over = this.occlude(new LineMaterial({ vertexColors: true, linewidth: width, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false }));
      this.lineMats.push(under, over);
      const geo = new LineSegmentsGeometry(), a = new LineSegments2(geo, under), b = new LineSegments2(geo, over);
      a.renderOrder = order; b.renderOrder = order + 1;
      return [a, b];
    };
    this.ties = line(2, 2, 2);
    this.paths = line(4, 2.5, 4);
    this.arrows = new THREE.Mesh(new THREE.BufferGeometry(), this.occlude(new THREE.MeshBasicMaterial({ vertexColors: true, depthTest: false, depthWrite: false, transparent: true, opacity: 0.8, side: THREE.DoubleSide })));
    // (drawn in this order, over one another: the chevrons, the ties, the paths, the handles)
    this.arrows.renderOrder = 0;
    this.points.renderOrder = 10;
    this.scene.add(this.arrows, ...this.ties, ...this.paths, this.points);
    for (const o of this.scene.children) o.frustumCulled = false;
    const seen = new THREE.Points(this.points.geometry, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: SEEN_VERT, fragmentShader: SEEN_FRAG, depthTest: false, depthWrite: false }));
    seen.frustumCulled = false;
    this.seenScene.add(seen);
  }

  /** the scene's depth (the frame's depth texture), or null: nothing hidden */
  setDepth(t: THREE.Texture | null): void { this.u.uSceneDepth.value = t; }

  /** a material drawn only where the scene is not in front of it */
  private occlude<M extends THREE.Material>(m: M): M {
    const u = this.u;
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u);
      s.fragmentShader = DEPTH_GLSL + s.fragmentShader.replace('void main() {', 'void main() {\n  if (behindScene(gl_FragCoord.xy / uView, viewDist(gl_FragCoord.z))) discard;');
    };
    m.customProgramCacheKey = () => 'river-tool-occluded';
    return m;
  }

  setPoints(pos: number[], col: number[], size: number[]): void {
    const g = this.points.geometry;
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aCol', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('aSize', new THREE.Float32BufferAttribute(size.map((s) => s * Math.min(2, window.devicePixelRatio)), 1));
    this.count = Math.min(COLS * COLS, pos.length / 3);
    this.gen++;
  }

  /** segments (pairs of points) and a colour per point. (A new geometry each time: three keeps the number of
   *  instances an instanced geometry had when it was first drawn as the most it will ever draw) */
  setLines(paths: number[], pathCol: number[], ties: number[], tieCol: number[]): void {
    const put = (pair: LineSegments2[], pos: number[], col: number[]) => {
      const old = pair[0].geometry, g = new LineSegmentsGeometry();
      g.setPositions(pos).setColors(col);
      for (const o of pair) { o.geometry = g; o.visible = pos.length > 0; }
      old.dispose();
    };
    put(this.paths, paths, pathCol);
    put(this.ties, ties, tieCol);
  }

  setArrows(pos: number[], col: number[]): void {
    const g = this.arrows.geometry;
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  }

  /** before it is drawn: the camera's depth range and the screen's size */
  frame(camera: THREE.PerspectiveCamera): void {
    this.u.uDepthK.value.set(camera.near, camera.far, this.u.uSceneDepth.value ? 1 : 0);
    this.u.uView.value.set(this.canvas.width, this.canvas.height);
    for (const m of this.lineMats) m.resolution.set(this.canvas.clientWidth, this.canvas.clientHeight);
  }

  /** after it is drawn (the same camera, the same depth): which handles were, read back when the GPU has it */
  afterDraw(renderer: THREE.WebGLRenderer, camera: THREE.Camera): void {
    if (!this.scene.visible || this.reading || !this.count || !this.u.uSceneDepth.value) return;
    const was = renderer.getRenderTarget(), gen = this.gen, rows = Math.ceil(this.count / COLS);
    renderer.setRenderTarget(this.seenTarget);
    renderer.render(this.seenScene, camera);
    renderer.setRenderTarget(was);
    this.reading = true;
    renderer.readRenderTargetPixelsAsync(this.seenTarget, 0, 0, COLS, rows, this.seenRead).then(() => {
      this.reading = false;
      if (gen !== this.gen) return;
      for (let i = 0; i < rows * COLS; i++) this.seenNow[i] = this.seenRead[i * 4];
      this.seenGen = gen;
    }, () => { this.reading = false; });
  }

  /** whether point i was drawn (not hidden by the scene, on the screen); not known yet: yes */
  seen(i: number): boolean { return this.seenGen !== this.gen || i >= this.count || this.seenNow[i] > 127; }

  set visible(v: boolean) { this.scene.visible = v; }
}
