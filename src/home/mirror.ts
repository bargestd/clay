// What his mirrors show: the room as it is, its furniture, his doors, the sky in its windows, and whoever stands before it (Kobina, 1 Jan 2027, of the plain room they showed: "fix the things
// still wrong"). The nearest one the eye can see into is drawn from the eye's place behind the glass, through a frustum whose near end is the glass itself: the picture is the mirror, no more, so
// nothing beside it is drawn and nothing behind it has to be cut away. The city is left out of it (a mirror looks into a room); the other mirrors, and all of them on Low, show the plain room
// worked out in their shader (src/rail/stationLook.ts).
//
// Cost: nothing, no pass and no memory, until one stands within REACH before a mirror in its own room. Then one more drawing of the house a frame, no shadow maps, into a picture of `long` points
// (Quality.heroHouse's last); let go of when he leaves the house.
import * as THREE from 'three';
import type { LocalLights } from '../render/lights';
import { NO_PROBE_LAYER, SKY_LAYER } from '../render/lighting/probes';
import { CITY_NAMES } from '../render/mainCull';
import { viewCull } from '../render/viewCull';
import type { StationTold } from '../rail/stationLook';
import { memory } from '../stream/memory';

const REACH = 6.5, /** out at the door of its room one still sees into it */ DOOR = 1.4, FAR = 40;
/** the eye behind the glass: its near end is the pane (left, right, foot, head of it, seen from there, at `near`) */
class Behind extends THREE.PerspectiveCamera {
  l = -1; r = 1; b = -1; t = 1;
  override updateProjectionMatrix(): void { if (this.l === undefined) return; this.projectionMatrix.makePerspective(this.l, this.r, this.t, this.b, this.near, this.far, this.coordinateSystem, this.reversedDepth); this.projectionMatrixInverse.copy(this.projectionMatrix).invert(); }
}
/** what of the picture the glass is told (the station's material): the picture; the pane's middle and its number (-1: none); the way along it over its width, and 1 over its height */
export interface MirrorTold { uStMirror: { value: THREE.Texture | null }; uStMir: { value: THREE.Vector4 }; uStMirU: { value: THREE.Vector4 } }

export class HomeMirror {
  private rt: THREE.WebGLRenderTarget | null = null; private held = 0; private readonly cam = new Behind(); private readonly off: THREE.Object3D[] = [];
  private readonly x = new THREE.Vector3(); private readonly y = new THREE.Vector3(0, 1, 0); private readonly z = new THREE.Vector3(); private readonly p = new THREE.Vector3(); /** how many it has drawn, and which it last showed */ drawn = 0; shown = -1;
  constructor(private readonly renderer: THREE.WebGLRenderer, private readonly scene: THREE.Scene, private readonly root: THREE.Object3D, private readonly t: StationTold & MirrorTold, /** six numbers a room, then the pane's middle, half its width and height, the way it looks (0 +x, 1 -x, 2 +y, 3 -y) */ private readonly panes: readonly number[][], /** the picture's longer side */ private readonly long: number) { this.cam.matrixAutoUpdate = false; this.cam.matrixWorldAutoUpdate = false; }

  /** the one he looks into: he is in its room or at its door, before its face, and it is in the picture */
  private pick(x: number, y: number, z: number): number {
    let best = -1, least = REACH;
    for (let i = 0; i < this.panes.length; i++) { const q = this.panes[i]; if (x < q[0] - DOOR || x > q[3] + DOOR || y < q[1] - DOOR || y > q[4] + DOOR || z < q[2] || z > q[5]) continue;
      const d = (q[11] < 2 ? x - q[6] : y - q[7]) * (q[11] & 1 ? -1 : 1); if (d < 0.06) continue; const far = Math.hypot(x - q[6], y - q[7], z - q[8]); if (far > least) continue;
      const at = this.p.set(q[6], q[8], -q[7]).applyMatrix4(this.root.matrixWorld); if (viewCull.sees(at.x, at.y, at.z, Math.hypot(q[9], q[10]))) { best = i; least = far; } }
    return best;
  }

  /** a frame, before the picture itself is drawn; the eye in the house's own places */
  step(x: number, y: number, z: number, lights: LocalLights | null): void {
    const i = this.long > 0 ? this.pick(x, y, z) : -1, T = this.t; if (i < 0) { if (this.shown >= 0) { this.shown = -1; T.uStMir.value.w = -1; } return; }
    const q = this.panes[i], [cx, cy, cz, hw, hh, way] = q.slice(6), s = way & 1 ? -1 : 1, d = (way < 2 ? x - cx : y - cy) * s, W = Math.round(hw >= hh ? this.long : (this.long * hw) / hh), H = Math.round((W * hh) / hw);
    if (!this.rt || this.rt.width !== W || this.rt.height !== H) { this.drop(); this.rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); memory.add('hero mirror', this.held = W * H * 12); }
    // (three's own axes in the house: x, up, and away from the sea the other way about)
    const n = this.z.set(way < 2 ? s : 0, 0, way < 2 ? 0 : -s), right = this.x.crossVectors(n, this.y), C = this.cam, rx = right.x * (cx - x) + right.z * (y - cy), ry = cz - z;
    T.uStMir.value.set(cx, cz, -cy, i); T.uStMirU.value.set(right.x / (2 * hw), 0, right.z / (2 * hw), 1 / (2 * hh));
    C.l = rx - hw; C.r = rx + hw; C.b = ry - hh; C.t = ry + hh; C.near = d; const e = this.p.set(x, z, -y).addScaledVector(n, -2 * d); C.matrixWorld.makeBasis(right, this.y, n.negate()).setPosition(e).premultiply(this.root.matrixWorld); C.matrixWorldInverse.copy(C.matrixWorld).invert();
    const r = this.renderer, was = r.getRenderTarget(), face = r.getActiveCubeFace(), mip = r.getActiveMipmapLevel(), clear = r.autoClear, auto = r.shadowMap.autoUpdate, due = r.shadowMap.needsUpdate;
    // (what of it is the city's stays out; the sun too, for its shadows are drawn for the eye's own view and behind him it would come through the walls)
    let sun = 0, light: THREE.Light | null = null; for (const o of this.scene.children) { if ((o as THREE.DirectionalLight).isDirectionalLight && !light) { light = o as THREE.Light; sun = light.intensity; light.intensity = 0; } else if (o !== this.root && o.visible && CITY_NAMES.test(o.name)) { o.visible = false; this.off.push(o); } }
    T.uStMirror.value = null; T.uStMir.value.w = -1; r.autoClear = false; r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = false;
    r.setRenderTarget(this.rt); r.clear(true, true, true);   // core: a mirror's picture is another view of the room, asked for only while one looks into it from its own room
    C.far = 90000; C.layers.set(SKY_LAYER); C.updateProjectionMatrix(); r.render(this.scene, C); r.clearDepth();
    C.far = FAR; C.layers.set(0); C.layers.enable(NO_PROBE_LAYER); C.updateProjectionMatrix(); const draw = (): void => r.render(this.scene, C); if (lights) lights.aside(C, Math.max(Math.abs(C.l), Math.abs(C.r)) / d, Math.max(Math.abs(C.b), Math.abs(C.t)) / d, draw); else draw();
    for (const o of this.off) o.visible = true; this.off.length = 0; if (light) light.intensity = sun;
    r.shadowMap.autoUpdate = auto; r.shadowMap.needsUpdate = due; r.autoClear = clear; r.setRenderTarget(was, face, mip); T.uStMirror.value = this.rt.texture; T.uStMir.value.w = i; this.shown = i; this.drawn++;
  }
  /** its picture let go of: nobody is in the house */
  drop(): void { if (!this.rt) return; this.rt.dispose(); this.rt = null; memory.remove('hero mirror', this.held); this.held = 0; this.t.uStMirror.value = null; this.t.uStMir.value.w = -1; this.shown = -1; }
}
