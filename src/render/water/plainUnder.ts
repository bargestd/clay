// Under the plain sea of Low and Medium (Quality.plainUnder; High and Ultra have gpuocean's own view from inside). The sheet has no underside and
// the water no colour from below: with the eye under it there was the sky over a bare bed. For the frames the eye is under, the city's haze (every
// material has it) is the water's: its colour, and a few metres deep in place of tens of kilometres; and over the eye lies a ceiling, the
// surface from below, bright straight up where the sky comes in and the water's own colour round it. Nothing is lit again and no pass is
// added. The terrain draws its bed of sand then, not the photograph (`bed`). Cost: with the eye over the water, one comparison; under it one box more
// (12 triangles, what the bed leaves of the picture, no textures), and on the bed's pixels the branch High always takes (terrain.ts uWaterOwn) and two noises.
import * as THREE from 'three';
import { warmPrograms } from '../warm';

/** the light water a little under the surface by day, as Labadi's looks from inside; deeper it goes towards the second */
const NEAR = new THREE.Color(0x2b959a), DEEP = new THREE.Color(0x12515e);
/** and the city's lakes, lagoons and rivers, as gpuocean has them from inside (Weija on Ultra): milky and greener, and one sees half as far */
const FRESH = new THREE.Color(0x66aaa3), FRESH_DEEP = new THREE.Color(0x35665f), FRESH_SEE = 0.5;
/** how far the surface from below reaches, and how far down the water's own colour stands round it, so no sky shows past the bed's end: beyond this
 * the water has hidden all many times over (m) */
const REACH = 600, DOWN = 400;

/** how strong the net of light on the bed is at noon (as strong again as the light round it where it is brightest) */
const NET = 0.3;
/** how far over the water the ceiling hangs (m): a boat's wake, which lies on the sheet, is seen on it from below */
const OVER = 0.08;
/** the eye as near the water as this (m), either side: the near plane comes in to `CLOSE`. At its 20 cm it cut the sheet open at one's chin, and the sky
 *  showed through */
const AT = 0.4, CLOSE = 0.03;

export class PlainUnder {
  private readonly ceiling: THREE.Mesh;
  private readonly u = { uWater: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uSee: { value: 9 }, uT: { value: 0 }, fogColor: { value: new THREE.Color() }, fogNear: { value: 1 }, fogFar: { value: 1 } };
  private readonly kept = { colour: new THREE.Color(), near: 0, far: 0, haze: 0 };
  private on = false;
  private off = Infinity;
  private net = 0;
  private warming: (() => boolean) | null;
  /** `see`: how far one sees in it (m) */
  constructor(private readonly scene: THREE.Scene, private readonly fog: THREE.Fog, private readonly haze: { value: number }, private readonly see: number) {
    const m = new THREE.ShaderMaterial({
      uniforms: this.u, side: THREE.DoubleSide, fog: true,
      // (the sheet's mark, plainSea.ts: the boats' wakes are drawn where it is)
      stencilWrite: true, stencilRef: 0x20, stencilWriteMask: 0x20, stencilZPass: THREE.ReplaceStencilOp,
      vertexShader: 'varying vec3 vP; void main() { vP = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }',
      fragmentShader: `
        varying vec3 vP;
        uniform vec3 uWater, uSky, fogColor; uniform float uSee, uT;
        void main() {
          vec3 d = vP - cameraPosition;
          float off = length(d);
          vec2 p = vP.xz;
          // (waves in six directions, none a multiple of another: how the surface leans)
          vec2 lean = 0.10 * cos(dot(p, vec2(0.83, 0.42)) + uT * 1.3) * vec2(0.83, 0.42) + 0.09 * cos(dot(p, vec2(-0.51, 1.27)) + uT * 1.7) * vec2(-0.51, 1.27)
            + 0.05 * cos(dot(p, vec2(2.31, -1.13)) + uT * 2.2) * vec2(2.31, -1.13) + 0.035 * cos(dot(p, vec2(1.71, 3.07)) - uT * 2.6) * vec2(1.71, 3.07)
            + 0.016 * cos(dot(p, vec2(-5.23, 3.61)) + uT * 3.4) * vec2(-5.23, 3.61) + 0.012 * cos(dot(p, vec2(6.77, 5.39)) + uT * 4.1) * vec2(6.77, 5.39);
          float up = dot(d / off, normalize(vec3(-lean.x, 1.0, -lean.y)));
          // (the sky comes in within 48.6 degrees of straight up; round that the water sees itself)
          float in1 = smoothstep(0.62, 0.74, up);
          vec3 c = mix(uWater * 0.8, uSky, in1 * (0.55 + 0.45 * up));
          c += uSky * 0.35 * smoothstep(0.55, 0.66, up) * (1.0 - smoothstep(0.66, 0.8, up));
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          // (the water between, last and as three gives a fog's colour, as every material here has its haze: else a line showed where the bed's end met it)
          gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, 1.0 - exp(-pow(off / uSee, 1.3)));
        }`,
    });
    const g = new THREE.BoxGeometry(REACH * 2, DOWN, REACH * 2).translate(0, -DOWN / 2, 0);
    this.ceiling = new THREE.Mesh(g, m);
    Object.assign(this.ceiling, { frustumCulled: false, matrixAutoUpdate: false, visible: false, name: 'plain_under' });
    scene.add(this.ceiling);
    // (its program is made now, by a plane of no size, not in the frame somebody goes under)
    const none = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
    this.warming = warmPrograms(scene, [new THREE.Mesh(none, m)]);
  }
  /** how near the near plane has to be this frame (m), as the eye stood to the water in the last */
  get near(): number { return this.off < AT ? CLOSE : Infinity; }
  /** before the main view is drawn: the eye, how high the water stands over it at its place, the clock (s), the share of the sun
   *  the clouds let through (Weather.sunShare: under a storm the water is dark, as High's is), and whether it is a lake's, a lagoon's or a
   *  river's water. True: it is under */
  begin(eye: THREE.Vector3, level: number, t: number, sun = 1, fresh = false): boolean {
    if (this.warming?.()) this.warming = null;
    const d = level - eye.y;
    this.off = Math.abs(d);
    if (d <= 0) return false;
    this.on = true;
    const f = this.fog, k = this.kept;
    k.colour.copy(f.color); k.near = f.near; k.far = f.far; k.haze = this.haze.value;
    // (as light as the day is: the haze's own colour says, and the clouds; and darker the deeper)
    const through = 0.4 + 0.6 * sun, day = Math.min(1, (0.2126 * f.color.r + 0.7152 * f.color.g + 0.0722 * f.color.b) * 1.9) * through, w = this.u.uWater.value;
    w.copy(fresh ? FRESH : NEAR).lerp(fresh ? FRESH_DEEP : DEEP, 1 - Math.exp(-d / (fresh ? 4 : 12))).multiplyScalar(0.02 + 0.98 * day);
    this.u.uSky.value.copy(k.colour).multiplyScalar(1.25 * through * Math.exp(-d / 14));
    const see = this.see * (fresh ? FRESH_SEE : 1);
    this.u.uSee.value = see;
    this.net = fresh ? 0 : NET * day;
    this.u.uT.value = t % 3600;
    f.color.copy(w); f.near = 0; f.far = see * 2.6;
    this.haze.value = see;
    this.ceiling.position.set(eye.x, level + OVER, eye.z);
    this.ceiling.updateMatrix();
    this.ceiling.matrixWorld.copy(this.ceiling.matrix);
    this.ceiling.visible = true;
    return true;
  }
  /** after `begin`: under it the terrain draws the bed, sand or mud, and not the photograph the sheet covers from above (terrain.ts BED_SAND).
   *  `own`: it does so anyway. And the net of light the waves throw on it and on the fish, in the sea */
  bed(t: { setWaterOwned(own: boolean): void; u: { uCaust: { value: THREE.Vector2 } } }, own: boolean): void {
    t.setWaterOwned(own || this.on);
    t.u.uCaust.value.set(this.on ? this.net : 0, this.u.uT.value % 1000);
  }
  /** after it: the air's haze back */
  end(): void {
    if (!this.on) return;
    this.on = false;
    const k = this.kept;
    this.fog.color.copy(k.colour); this.fog.near = k.near; this.fog.far = k.far;
    this.haze.value = k.haze;
    this.ceiling.visible = false;
  }
}
