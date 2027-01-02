// Weather (the editor's Weather row under Sky; Clay's Weather made the game's): rain, the city wet after it, the
// harmattan's dust, wind and lightning. What it costs:
// - rain: one draw of thin streaks round the camera, placed and moved entirely in the vertex shader from the instance's
//   number and the clock (no buffer but a quad, nothing on the CPU a frame but three uniforms); as many as
//   Quality.rain, the lighter the rain the fewer drawn (the rest folded away in the vertex shader); none when dry;
// - wet: shared.uWet in the city's materials (materials.ts wetPatch): darker, glossier surfaces; it comes on as rain
//   falls and dries over minutes after;
// - harmattan dust: the distance haze drawn in (the shared haze distance) and tinted the colour of the dust;
// - lightning: in a storm, a flash now and then: a full-screen additive quad for a tenth of a second (one draw then).
// Nothing exists until a weather is set; a clear sky costs nothing.
import * as THREE from 'three';
import type { SharedUniforms } from './materials';
import { Rain, type Roof } from './rain';
import { setWind, wind } from '../core/wind';

export interface WeatherState {
  /** rain, 0..1 (0 dry) */
  rain: number;
  /** the cloud cover, 0..1: past half it dims the sun and lifts the sky's fill (overcastLight) */
  cover: number;
  /** harmattan dust, 0..1 */
  dust: number;
  /** wind (m/s) and where it comes from (degrees from north): the one wind's (src/core/wind.ts), read and set through
   *  these */
  wind: number; windFrom: number;
  lightning: boolean;
}

const DUST = new THREE.Color(0.78, 0.65, 0.5).convertSRGBToLinear();
/** what a weather of a project's own says of the air (src/systems/weather): over the row's, which is kept under it; rain, dust and lightning left out are none */
export interface WeatherSays { rain?: number; cover?: number; dust?: number; dustColour?: THREE.Color; lightning?: boolean; wet?: number }
const BOX = 70, FALL = 9;

export class Weather {
  state: WeatherState = {
    rain: 0, cover: 0.3, dust: 0, lightning: false,
    // (the wind is the world's one, src/core/wind.ts: a weather set sets it, and making the weather no longer changes it)
    get wind() { return wind.speed; }, set wind(v: number) { setWind({ speed: v }); },
    get windFrom() { return wind.from; }, set windFrom(v: number) { setWind({ from: v }); },
  };
  private told: WeatherSays | null = null;
  private readonly mixed = { rain: 0, cover: 0, dust: 0, lightning: false, get wind() { return wind.speed; }, get windFrom() { return wind.from; } };
  /** the weather there is: what the row has, or what a weather of the project's own says over it */
  get now(): Readonly<WeatherState> { return this.told ? this.mixed : this.state; }
  /** each frame, before `update`; null: the row's again */
  says(t: WeatherSays | null): void {
    this.told = t; if (!t) return;
    const m = this.mixed; m.rain = t.rain ?? 0; m.dust = t.dust ?? 0; m.lightning = !!t.lightning; m.cover = t.cover ?? this.state.cover;
    if (m.rain > 0 && !this.rainMesh) this.falls();
  }
  /** a flash, as it happens (its thunder: src/sound/ambience.ts) */
  onFlash: (() => void) | null = null;
  /** how long it has rained (s, half an hour at most): it runs back down at a quarter of the pace once it is dry. With `state.rain`, how hard
   *  it rains now, all that lies out in it goes by these two; nobody keeps a wetness of their own */
  rained = 0;
  private rainMesh: THREE.Object3D | null = null;
  /** the new rain's low grey sky (rain.ts) */
  private low: THREE.Mesh | null = null;
  private readonly rainU = { uCam: { value: new THREE.Vector3() }, uTime: { value: 0 }, uWind: { value: new THREE.Vector2() }, uRain: { value: 0 }, uNight: { value: 0 }, uGrey: { value: new THREE.Color() },
    uOver: { value: new THREE.Vector2() }, tDepth: { value: null as THREE.Texture | null },
    uRoofAt: { value: new THREE.Vector4() }, uRoofUp: { value: 0 }, tRoof: { value: null as THREE.Texture | null } };
  /** the roof one is under or by (null: none near) */
  roof(r: Roof | null): void { const u = this.rainU; if (r) { u.uRoofAt.value.set(r.x, r.y, 1 / r.w, 1 / r.h); u.uRoofUp.value = r.up; u.tRoof.value = r.map; } else { u.uRoofAt.value.set(0, 0, 0, 0); u.tRoof.value = null; } }
  /** the rain on its own, while the sea's pass draws it (over()) */
  private readonly alone = new THREE.Scene();
  private flash: THREE.Mesh | null = null;
  private flashT = 0;
  private nextFlash = 0;
  private wet = 0;
  /** the haze's distance and the fog's colour as the sky last set them, and what this last made of them */
  private hazeBase = 0;
  private hazeSet = -1;
  private readonly fogBase = new THREE.Color();
  private readonly fogSet = new THREE.Color(-1, -1, -1);
  private nearBase = 0; private farBase = 0; private nearSet = -1; private farSet = -1;

  constructor(private readonly scene: THREE.Scene, private readonly shared: SharedUniforms, private readonly drops: number,
    /** Quality.rainLook: how many near drops of the rain with depth (rain.ts); 0: the streaks below */
    private readonly look = 0) {}

  set(s: Partial<WeatherState>): void {
    Object.assign(this.state, s);
    if (this.state.rain > 0) this.falls();
  }
  /** what falls, made once it first rains */
  private falls(): void {
    if (this.look > 0 && !this.rainMesh) {
      const r = new Rain(this.look, this.rainU);
      this.scene.add((this.rainMesh = r.object), (this.low = r.sky));
    }
    if (this.drops > 0 && !this.rainMesh) this.makeRain();
  }

  private makeRain(): void {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.instanceCount = this.drops;
    const m = new THREE.ShaderMaterial({
      uniforms: this.rainU, transparent: true, depthWrite: false,
      vertexShader: /* glsl */ `
        uniform vec3 uCam; uniform float uTime; uniform vec2 uWind; uniform float uRain;
        varying vec2 vA; varying float vY;
        vec3 h3(float n) { return fract(sin(vec3(n, n + 17.13, n + 41.71)) * vec3(43758.5453, 22578.1459, 19642.3490)); }
        void main() {
          vec3 h = h3(float(gl_InstanceID) * 1.618);
          // (lighter rain: fewer drops; the rest out of the picture)
          if (h.z * 0.999 > uRain) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vA = vec2(0.0); vY = 0.0; return; }
          float B = ${BOX.toFixed(1)}, fall = ${FALL.toFixed(1)} + h.x * 2.0;
          vec3 drift = vec3(uWind.x, -fall, uWind.y);
          // where it is: a fixed place in a box that wraps round the camera, falling
          vec3 p = vec3(h.x, h.y, fract(h.z * 7.31)) * B + drift * uTime;
          p = uCam + (fract((p - uCam) / B) - 0.5) * B;
          vec3 dir = normalize(drift), toCam = normalize(cameraPosition - p);
          vec3 side = normalize(cross(dir, toCam));
          // (a streak a pixel and a half wide wherever it is: as the eye and the camera see rain, a blur of its fall)
          float d0 = distance(p, cameraPosition);
          vec3 w = p + side * position.x * max(0.004, 0.0016 * d0) + dir * position.y * (0.7 + 0.45 * h.y);
          float d = distance(w, cameraPosition);
          // (along the streak, faded at its ends in the fragment; near and far drops fade out)
          vA = vec2(position.y, smoothstep(0.6, 3.0, d) * (1.0 - smoothstep(B * 0.3, B * 0.5, d)));
          vY = w.y;
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uNight; uniform vec2 uOver; uniform highp sampler2D tDepth;
        varying vec2 vA; varying float vY;
        void main() {
          // (drawn after the sea: against the scene's depth by hand, and none of it under the water)
          if (uOver.x > 0.5 && (vY < uOver.y || texelFetch(tDepth, ivec2(gl_FragCoord.xy), 0).r < gl_FragCoord.z)) discard;
          gl_FragColor = vec4(vec3(0.74, 0.78, 0.82) * (1.0 - 0.75 * uNight), vA.x * (1.0 - vA.x) * 4.0 * vA.y * 0.5);
        }`,
    });
    const mesh = new THREE.Mesh(g, m);
    mesh.name = 'weather_rain';
    mesh.frustumCulled = false;
    mesh.renderOrder = 50;
    this.scene.add((this.rainMesh = mesh));
  }

  /** a frame: the rain's few uniforms, the wet coming on and drying, the dust on the haze, a storm's flash */
  update(camera: THREE.Camera, dt: number, now: number): void {
    const s = this.now, rad = ((s.windFrom + 180) * Math.PI) / 180;
    if (this.rainMesh) {
      this.rainMesh.visible = s.rain > 0;
      if (this.low) this.low.visible = s.rain > 0;
      if (s.rain > 0) {
        this.rainU.uCam.value.copy(camera.position);
        this.rainU.uTime.value = (now / 1000) % 600;
        // (the wind blows the rain the way it goes: from `windFrom`)
        this.rainU.uWind.value.set(Math.sin(rad) * s.wind, -Math.cos(rad) * s.wind);
        this.rainU.uRain.value = s.rain;
        this.rainU.uNight.value = this.shared.uNight.value;
      }
    }
    this.rained = s.rain > 0 ? Math.min(1800, this.rained + dt) : Math.max(0, this.rained - dt / 4);
    // wet comes on in a minute or so of rain, dries in five once it stops
    const said = this.told?.wet, want = said ?? Math.min(1, s.rain * 1.6);
    this.wet += (want - this.wet) * Math.min(1, dt / (said !== undefined ? 1 : want > this.wet ? 40 : 300));
    if (Math.abs(this.shared.uWet.value - this.wet) > 0.002 || (this.wet < 0.003 && this.shared.uWet.value !== 0)) this.shared.uWet.value = this.wet < 0.003 ? 0 : this.wet;
    // dust: the haze drawn in and tinted (from what the sky last set, whenever it sets it again): at full dust its
    // distance is 900 m, as a harmattan haze is, the way there taken in proportion (a log scale)
    const fog = this.scene.fog as THREE.Fog | null;
    if (this.shared.uHaze.value !== this.hazeSet) this.hazeBase = this.shared.uHaze.value;
    if (fog && !fog.color.equals(this.fogSet)) this.fogBase.copy(fog.color);
    if (fog && (fog.near !== this.nearSet || fog.far !== this.farSet)) { this.nearBase = fog.near; this.farBase = fog.far; }
    // (the rain with depth hides what is far behind a grey veil the same way: some 900 m in a downpour, several kilometres in a drizzle)
    const veil = this.look > 0 ? Math.pow(s.rain, 0.6) : 0, k = Math.max(s.dust, veil), f = k > 0 ? Math.exp((1 - k) * Math.log(this.hazeBase) + k * Math.log(Math.min(this.hazeBase, 900))) / this.hazeBase : 1;
    this.hazeSet = this.hazeBase * f;
    this.shared.uHaze.value = this.hazeSet;
    if (fog) {
      fog.color.copy(this.fogBase).lerp(this.told?.dustColour ?? DUST, s.dust * 0.85);
      if (veil > 0) {
        const c = fog.color, l = (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) * (1 - 0.3 * s.rain), t = Math.min(1, s.rain * 3);
        c.setRGB(c.r + (l * 0.96 - c.r) * t, c.g + (l - c.g) * t, c.b + (l * 1.04 - c.b) * t);
        this.rainU.uGrey.value.copy(c);
      }
      this.fogSet.copy(fog.color);
      // (three's own fog, which the people, the seats and others use, comes in with it: the straight line nearest the haze's own curve, never
      // farther than the city's edge has it. As a share of that edge it had everything 30 m off gone white in a downpour while the sand under it
      // was clear: 25 Dec 2026)
      fog.near = this.nearSet = k > 0 ? Math.min(this.nearBase, 0.05 * this.hazeSet) : this.nearBase; fog.far = this.farSet = k > 0 ? Math.min(this.farBase, 1.7 * this.hazeSet) : this.farBase;
    }
    // lightning
    if (s.lightning && (s.rain > 0 || this.told)) {
      if (now > this.nextFlash) {
        this.flashT = 0.12 + Math.random() * 0.1;
        this.nextFlash = now + 4000 + Math.random() * 14000;
        this.onFlash?.();
      }
      if (this.flashT > 0 || this.flash) this.drawFlash(Math.max(0, this.flashT), camera);
      this.flashT -= dt;
    } else if (this.flash) this.flash.visible = false;
  }

  /** the sea's pass draws the rain on top of its own frame while it is on (Quality.surf; gpuocean/composite.ts `over`): drawn with
   *  the scene, the sea dimmed the streaks in front of it as if they lay on its bed, or hid them. The same one draw. A frame,
   *  after the pass is switched for it; null, or a pass that is off: with the scene, as ever */
  over(pass: { enabled: boolean; over: THREE.Scene | null; depth: THREE.Texture | null; sea: number } | null): void {
    const on = !!pass?.enabled && !!this.rainMesh?.visible, to = on ? this.alone : this.scene;
    if (pass) pass.over = on ? this.alone : null;
    if (!this.rainMesh) return;
    if (this.rainMesh.parent !== to) to.add(this.rainMesh);
    this.rainU.uOver.value.set(on ? 1 : 0, on ? pass!.sea : 0);
    this.rainU.tDepth.value = on ? pass!.depth : null;
  }

  /** the eye is under water (`on`): what falls is not drawn. It streaked through the water on Low and Medium, and stood as a grey band over it on High
   *  (25 Dec 2026). A frame, after `over` */
  under(on: boolean): void { if (on && this.rainMesh) this.rainMesh.visible = false; }

  private drawFlash(t: number, camera: THREE.Camera): void {
    if (!this.flash) {
      this.flash = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
        uniforms: { uA: { value: 0 } }, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader: 'uniform float uA; void main() { gl_FragColor = vec4(vec3(0.75, 0.8, 1.0) * uA, 1.0); }',
      }));
      this.flash.name = 'weather_flash';
      this.flash.frustumCulled = false;
      this.flash.renderOrder = 9999;
      this.scene.add(this.flash);
    }
    // (a double flicker)
    const a = t > 0 ? (Math.sin(t * 90) > 0 ? 0.35 : 0.12) * Math.min(1, t * 12) : 0;
    (this.flash.material as THREE.ShaderMaterial).uniforms.uA.value = a;
    this.flash.visible = a > 0;
    void camera;
  }

  /**
   * Under a heavy sky the sun goes in (a frame, after the lighting has set the sun and the sky's fill): the cloud cover
   * past half and the rain take the sun's light down by up to 82% and lift the hemisphere's fill by up to 70%, so the
   * shadows soften as the light goes diffuse. Eased over a few seconds; nothing when the sky is clear or at night.
   */
  private dim = 0;
  overcastLight(sun: THREE.Light, hemi: THREE.Light, night: boolean, dt: number): void {
    const s = this.now, c = Math.min(1, Math.max(0, (s.cover - 0.55) / 0.42));
    const want = Math.max(c * c * (3 - 2 * c), Math.min(1, s.rain * 1.2));
    this.dim += (want - this.dim) * Math.min(1, dt / 3);
    if (this.dim < 0.002 || night) return;
    sun.intensity *= 1 - 0.82 * this.dim;
    hemi.intensity *= 1 + 0.7 * this.dim;
  }

  /** the share of the sun that comes through the cloud (1 a clear sky): what the sea's glitter and light take
   *  (src/render/gpuocean, Quality.surf), eased as the sun itself is above */
  get sunShare(): number { return this.dim < 0.002 ? 1 : 1 - 0.82 * this.dim; }

  /** what it draws (none when the weather is clear) */
  get drawing(): boolean { return !!(this.rainMesh?.visible || this.flash?.visible); }
}
