// Culling by view for the systems that keep their own instance lists (Quality.viewCull): street and rooftop props, the
// street kit, the night light volumes. One InstancedMesh of theirs spans a whole disc round the camera, so three's
// per-object frustum test cannot help; each system instead asks `keeps()` for every instance while it fills its
// buffers, and fills them again when `version` changes.
//
// The view is widened by the margin on every side, so a turn of up to half the margin needs no new lists; `version`
// steps when the camera has turned that far or moved 8 m. Instances within 30 m of the camera are always kept (a
// sideways step brings near things into view faster than a turn), and with the sun up an instance is also kept when
// its shadow can fall inside the view: its sphere swept along the sun's direction to the ground, as one larger sphere.
//
// Cost: `update()` a frame is two comparisons until the camera has turned or moved enough, then one frustum (16
// multiplications). `keeps()` is at most two sphere tests against six planes. Nothing is allocated after construction.
import * as THREE from 'three';

/** near things are kept whichever way the camera looks (m) */
const NEAR_KEEP = 30;
/** the lists are chosen again after this much travel (m) */
const MOVE = 8;
/** a sun lower than this (sine of its elevation) casts no shadow the lists need to keep */
const SUN_MIN = 0.08;
/** a shadow is followed no farther than this along the ground (m) */
const SHADOW_MAX = 120;

export class ViewCull {
  /** steps when the lists should be chosen again (and when the culling is switched on or off) */
  version = 0;
  /** the margin round the view (degrees); 0 = off: `keeps()` says yes to everything */
  private margin = 0;
  private readonly cam = new THREE.PerspectiveCamera();
  private readonly frustum = new THREE.Frustum();
  private readonly m4 = new THREE.Matrix4();
  /** the planes as flat numbers: nx, ny, nz, d for each of six */
  private readonly pl = new Float64Array(24);
  private readonly lastPos = new THREE.Vector3(Infinity, 0, 0);
  private readonly lastQuat = new THREE.Quaternion();
  private lastFov = 0;
  private lastAspect = 0;
  private cx = 0;
  private cy = 0;
  private cz = 0;
  /** the shadow's offset along the ground for one metre of height (three's axes), 0 with no sun to follow */
  private sx = 0;
  private sz = 0;
  private sunOn = false;
  private readonly lastSun = new THREE.Vector3();

  /** the margin (Quality.viewCull); a change steps `version` so every list is chosen again */
  setMargin(deg: number): void {
    if (deg === this.margin) return;
    this.margin = deg;
    this.lastPos.set(Infinity, 0, 0);
    this.version++;
  }

  get on(): boolean { return this.margin > 0; }

  /** once a frame, after the camera's matrices are up to date; `sunDir` points towards the sun (null: no shadows) */
  update(camera: THREE.PerspectiveCamera, sunDir: THREE.Vector3 | null): void {
    if (this.margin <= 0) return;
    // (back from the night the sun may stand where it did: what casts from out of the view is asked for again)
    const sunMoved = sunDir ? sunDir.distanceToSquared(this.lastSun) > 1e-6 || this.sunOn !== sunDir.y > SUN_MIN : this.sunOn;
    const turned = camera.quaternion.angleTo(this.lastQuat);
    if (camera.position.distanceToSquared(this.lastPos) < MOVE * MOVE && turned < (this.margin * Math.PI) / 360
      && camera.fov === this.lastFov && camera.aspect === this.lastAspect && !sunMoved) return;
    this.lastPos.copy(camera.position);
    this.lastQuat.copy(camera.quaternion);
    this.lastFov = camera.fov;
    this.lastAspect = camera.aspect;
    camera.updateMatrixWorld();
    this.cx = camera.position.x; this.cy = camera.position.y; this.cz = camera.position.z;
    // the view widened by the margin on every side: the vertical angle directly, the horizontal through a wider aspect
    const half = THREE.MathUtils.degToRad(camera.fov / 2), m = THREE.MathUtils.degToRad(this.margin);
    const vHalf = Math.min(half + m, 1.5), hHalf = Math.min(Math.atan(Math.tan(half) * camera.aspect) + m, 1.5);
    const c = this.cam;
    c.fov = THREE.MathUtils.radToDeg(vHalf * 2);
    c.aspect = Math.tan(hHalf) / Math.tan(vHalf);
    c.near = camera.near;
    c.far = camera.far;
    c.updateProjectionMatrix();
    this.m4.multiplyMatrices(c.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.m4);
    for (let i = 0; i < 6; i++) {
      const p = this.frustum.planes[i];
      this.pl[i * 4] = p.normal.x; this.pl[i * 4 + 1] = p.normal.y; this.pl[i * 4 + 2] = p.normal.z; this.pl[i * 4 + 3] = p.constant;
    }
    this.sunOn = !!sunDir && sunDir.y > SUN_MIN;
    if (sunDir) this.lastSun.copy(sunDir);
    if (this.sunOn) {
      const k = 1 / sunDir!.y;
      this.sx = -sunDir!.x * k;
      this.sz = -sunDir!.z * k;
    } else { this.sx = this.sz = 0; }
    this.version++;
  }

  /** the view as numbers, for a worker that keeps its own lists (wasm/accra-gen balcony_select.rs View): margin, camera
   *  x, y, z, the shadow's offset x, z, sun on, near keep, shadow max, then the six planes; 33 floats from `at` */
  pack(out: Float32Array, at: number): void {
    out[at] = this.margin; out[at + 1] = this.cx; out[at + 2] = this.cy; out[at + 3] = this.cz;
    out[at + 4] = this.sx; out[at + 5] = this.sz; out[at + 6] = this.sunOn ? 1 : 0; out[at + 7] = NEAR_KEEP; out[at + 8] = SHADOW_MAX;
    for (let i = 0; i < 24; i++) out[at + 9 + i] = this.pl[i];
  }

  /** a sphere at three's (x, y, z) of radius r inside the widened view */
  sees(x: number, y: number, z: number, r: number): boolean {
    const p = this.pl;
    for (let i = 0; i < 24; i += 4) if (p[i] * x + p[i + 1] * y + p[i + 2] * z + p[i + 3] < -r) return false;
    return true;
  }

  /** Is an instance kept: its sphere at three's (x, y, z), radius r, in the view or within 30 m; and when it casts
   *  (`h` its height above the ground, 0 = it casts none) also when its shadow can fall in the view. */
  keeps(x: number, y: number, z: number, r: number, h = 0): boolean {
    if (this.margin <= 0) return true;
    const dx = x - this.cx, dy = y - this.cy, dz = z - this.cz, n = NEAR_KEEP + r;
    if (dx * dx + dy * dy + dz * dz < n * n) return true;
    if (this.sees(x, y, z, r)) return true;
    if (h <= 0 || !this.sunOn) return false;
    // the shadow of the top runs this far along the ground from the foot; the sphere half way, wide enough for both
    let ox = this.sx * h, oz = this.sz * h;
    const len = Math.hypot(ox, oz);
    if (len > SHADOW_MAX) { ox *= SHADOW_MAX / len; oz *= SHADOW_MAX / len; }
    return this.sees(x + ox / 2, y - h / 2, z + oz / 2, r + Math.min(len, SHADOW_MAX) / 2 + h / 2);
  }
  /** For the shadow pass (Quality.shadowCull, src/render/lighting): can a caster's shadow fall inside the view? Its
   *  sphere at three's (x, y, z), radius r, swept along the sun's direction `h` metres down to the ground, the whole
   *  length, as one sphere half way. With the culling off, no sun to follow or the sun low, yes. */
  shadowReaches(x: number, y: number, z: number, r: number, h: number, part: readonly { x: number; y: number; z: number; w: number }[] | null = null): boolean {
    if (this.margin <= 0 || !this.sunOn) return true;
    // (`part`: the sides of the only part of the picture the sun is in, from indoors: half a metre more for the steps between two choices)
    if (part) { const ox = this.sx * h, oz = this.sz * h, R = r + Math.hypot(ox, oz) / 2 + h / 2 + 0.6; for (const p of part) if (p.x * (x + ox / 2) + p.y * (y - h / 2) + p.z * (z + oz / 2) + p.w < -R) return false; }
    const dx = x - this.cx, dy = y - this.cy, dz = z - this.cz, n = NEAR_KEEP + r;
    if (dx * dx + dy * dy + dz * dz < n * n) return true;
    if (this.sees(x, y, z, r)) return true;
    const ox = this.sx * h, oz = this.sz * h, len = Math.hypot(ox, oz);
    return this.sees(x + ox / 2, y - h / 2, z + oz / 2, r + len / 2 + h / 2);
  }
}

/** the one the game's systems share; main.ts sets its margin and updates it once a frame */
export const viewCull = new ViewCull();
