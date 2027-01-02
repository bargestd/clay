// One of a developer's own weathers, made ready to run from what its script says: `frame`, which says each frame what the air is like now (so a weather that changes by itself is a few lines),
// and `falls`, what comes down in it: snow, ash, leaves, embers, rising or falling, as their shader has them look and move.
import * as THREE from 'three';
import type { Runs, System, Theirs, Values } from '../door';
import type { On } from '../hand';
import { head, namesFit, numbersOf, own, ready, SCREEN, screenSets, setsOf, toScreen, tried } from '../shader';

/** what frame() is told. The same object every time */
export interface WeatherAsk { time: number; dt: number; hour: number; night: boolean; x: number; y: number; z: number; props: Values }
/** what it says: each from 0 to 1 but the wind (m/s, and the side it comes from in degrees); a colour as '#rrggbb'. Left out: none of it, and the row's own wind and cover */
export interface WeatherSaid { rain?: number; wet?: number; cover?: number; haze?: number; hazeColor?: string; wind?: number; windFrom?: number; lightning?: boolean; falls?: number; ground?: number; groundColor?: string }
export interface WeatherRun extends Runs {
  /** none: our own, whose numbers are the row's */
  frame?(now: WeatherAsk): WeatherSaid | undefined;
  falls?: Falls;
}

/** how many there are at the most, on any preset */
const TOP = 60000;
/** how far each goes of what all do: n eighths, so that the way gone can begin again every eight boxes and nobody see it */
const SLOW = 6, KINDS = 5;
const CORNERS = (top: string, code: string, sways: boolean, stretch: number): string => `${top}
in vec3 position; uniform mat4 projectionMatrix, viewMatrix; uniform vec3 uEye, uGone, uToward; uniform vec4 uOf; uniform float uMuch;
out vec2 clAt; flat out float clWhich; out float clSeen;
${code}
uint clMix(uint n) { n = (n ^ 61u) ^ (n >> 16); n *= 9u; n ^= n >> 4; n *= 0x27d4eb2du; return n ^ (n >> 15); }
float clNext(inout uint s) { s = clMix(s + 0x9e3779b9u); return float(s >> 8) / 16777216.0; }
void main() {
  // uOf: the box's side, their size (m), how wide a place of the picture is at one metre, -
  uint s = uint(gl_InstanceID) * 7919u; vec3 h = vec3(clNext(s), clNext(s), clNext(s)); float which = clNext(s), B = uOf.x, k = (${SLOW}.0 + floor(clNext(s) * ${KINDS}.0)) / 8.0;
  clWhich = which; clAt = position.xy;
  vec3 p = h * B + uGone * k${sways ? ' + sway(which)' : ''};
  p = uEye + (fract((p - uEye) / B) - 0.5) * B;
  float d = distance(p, uEye), r = uOf.y * (0.7 + 0.6 * clNext(s)), w = max(r, uOf.z * d);
  // (never thinner than a place of the picture: fainter in its stead. Gone before the box ends, and right before the eye)
  clSeen = min(1.0, r / w) * (r / w) * smoothstep(0.25, 1.0, d) * (1.0 - smoothstep(B * 0.36, B * 0.5, d));
  if (clNext(s) * 0.999 > uMuch || clSeen < 0.004) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec4 v = viewMatrix * vec4(p, 1.0);
  ${stretch > 1 ? `vec2 along = (mat3(viewMatrix) * uToward).xy; float l = length(along); along = l > 1e-3 ? along / l : vec2(0.0, 1.0);
  v.xy += vec2(along.y, -along.x) * position.x * w + along * position.y * w * mix(1.0, ${stretch.toFixed(3)}, l);` : 'v.xy += position.xy * w;'}
  gl_Position = projectionMatrix * v;
}`;
const LOOKS = (top: string, code: string, looks: boolean, glows: boolean): string => `${top}
in vec2 clAt; flat in float clWhich; in float clSeen;
${code}
${SCREEN}
void main() {
  vec4 c = ${looks ? 'fall(clAt, clWhich)' : 'vec4(1.0, 1.0, 1.0, smoothstep(1.0, 0.2, length(clAt)))'}; float a = clamp(c.a, 0.0, 1.0) * clSeen;
  if (!(a > 0.003)) discard;
  clOut = vec4(clScreen(max(c.rgb, 0.0)${glows ? '' : ' * (skyLight + sunLight * 0.6)'}), a);
}`;

/** one draw: a quad for each, placed and moved by the graphics card from its number and how far all of them have gone */
export class Falls {
  readonly mesh: THREE.Mesh;
  private readonly gone = new THREE.Vector3();
  private readonly uni: Record<string, THREE.IUniform>;
  constructor(readonly most: number, private readonly box: number, size: number, private readonly speed: number, material: THREE.RawShaderMaterial) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = most;
    this.uni = material.uniforms; (this.uni.uOf.value as THREE.Vector4).set(box, size, 0, 0);
    this.mesh = new THREE.Mesh(g, material); this.mesh.name = 'weather_falls'; this.mesh.renderOrder = 51; this.mesh.visible = false; this.mesh.raycast = () => { /* nothing to click on */ };
    this.mesh.frustumCulled = false; // core: it is a box round the eye, always in the picture
    this.mesh.onBeforeRender = (r, _s, _c, _g, m) => { this.uni.clTo.value = toScreen(r); (m as THREE.RawShaderMaterial).uniformsNeedUpdate = true; };
  }
  /** a frame: how many of them, and the wind's way (m/s) */
  go(dt: number, much: number, x: number, z: number, camera: THREE.PerspectiveCamera, high: number): void {
    const on = much > 0, g = this.gone, far = this.box * 8;
    this.mesh.visible = on; if (!on) return;
    g.set((g.x + x * dt) % far, (g.y - this.speed * dt) % far, (g.z + z * dt) % far);
    (this.uni.uGone.value as THREE.Vector3).copy(g); (this.uni.uToward.value as THREE.Vector3).set(x, -this.speed, z).normalize(); (this.uni.uEye.value as THREE.Vector3).setFromMatrixPosition(camera.matrixWorld);
    this.uni.uMuch.value = Math.min(1, much); (this.uni.uOf.value as THREE.Vector4).z = 1 / (camera.projectionMatrix.elements[5] * high);
  }
  stop(): void { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

interface FallsSaid { many?: unknown; size?: unknown; speed?: unknown; box?: unknown; stretch?: unknown; glows?: unknown; shader?: unknown }
export function weatherOf(on: On): (o: Theirs) => System<WeatherRun> {
  return (o) => {
    const w = o.what as { name?: unknown; about?: unknown; frame?: unknown; falls?: unknown; quality?: unknown }, f = (w.falls && typeof w.falls === 'object' ? w.falls : null) as FallsSaid | null;
    return {
      id: o.id, file: o.file || undefined, props: o.props, name: String(w.name || o.id.split(':')[1]), about: w.about ? String(w.about) : undefined,
      async start(set) {
        namesFit(o.props);
        if (typeof w.frame !== 'function' && !f) throw new Error('a weather needs a frame(now) that says what the air is like, or something that falls');
        const frame = w.frame as ((now: WeatherAsk) => WeatherSaid | undefined) | undefined, run: WeatherRun = { frame: (now) => (frame ? frame.call(w, now) : {}), set() { /* read each frame */ }, stop() { run.falls?.stop(); } };
        if (!f) return run;
        const num = (v: unknown, or: number, least: number, most: number, what: string): number => { if (v === undefined) return or; if (!Number.isFinite(v)) throw new Error(`falls: “${what}” is a number`); return Math.min(most, Math.max(least, v as number)); };
        const { many = 3000 } = numbersOf({ many: f.many ?? [800, 2000, 5000, 10000] }, on.preset), numbers = numbersOf(w.quality, on.preset), code = typeof f.shader === 'string' ? f.shader : '', stretch = num(f.stretch, 1, 1, 200, 'stretch');
        const corners = CORNERS(head(o.props, numbers, true), own(code), /\bvec3\s+sway\s*\(/.test(code), stretch), looks = LOOKS(head(o.props, numbers), own(code), /\bvec4\s+fall\s*\(/.test(code), f.glows === true), gl = on.renderer.getContext() as WebGL2RenderingContext;
        tried(gl, looks, o, [code]); tried(gl, corners, o, [code], true);
        const { uniforms: theirs, take } = setsOf(o.props); take(set); run.set = take;
        const m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: corners, fragmentShader: looks, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: {
          ...on.air, clNoise: { value: on.noise() }, ...theirs, ...screenSets(on.renderer), uEye: { value: new THREE.Vector3() }, uGone: { value: new THREE.Vector3() }, uToward: { value: new THREE.Vector3(0, -1, 0) }, uOf: { value: new THREE.Vector4() }, uMuch: { value: 1 } } });
        await ready(on.renderer, [m]);
        // (rising: a speed below nothing)
        run.falls = new Falls(Math.round(Math.min(TOP, Math.max(0, many))), num(f.box, 24, 4, 200, 'box'), num(f.size, 0.02, 0.001, 5, 'size'), num(f.speed, 1, -60, 60, 'speed'), m);
        return run;
      },
    };
  };
}
