// One of a developer's own cloud systems, made ready to run from what its script says: a shader (`shader`, and `shade` where they work the shade on the ground out
// themselves), or a picture they draw on the graphics card by hand (`start`). Either answers the same: how the sky looks from here, and how much of the sun is kept from the ground.
import { into } from '../../core/frame/picture';
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import type { PresetName } from '../../core/quality';
import { Placed, type Prop } from '../../script/files';
import type { Runs, System, Theirs, Values } from '../door';
import { shadeOf, TAKEN, typeOf, VERT, viewOf } from './glsl';

/** what the air is like now, for whoever draws clouds (three's axes: x east, y up, z south) */
export interface Air { time: { value: number }; drift: { value: THREE.Vector2 }; sun: { value: THREE.Vector3 }; sunLight: { value: THREE.Color }; skyLight: { value: THREE.Color }; night: { value: number }; cover: { value: number } }
/** an eye: the picture to draw into, where it is, and the way through each place of the picture: rays * (x, y, 1), x and y from -1 to 1 */
export interface View { to: THREE.WebGLRenderTarget; face: number; eye: THREE.Vector3; rays: THREE.Matrix3 }
export interface CloudsRun extends Runs {
  /** our own are drawn with our sky and need none of this */
  draw?(v: View): void;
  /** how much of the sun is kept from a square of ground (its corner x, z and its side, m), into `to`; none: it lays no shade */
  shade?(to: THREE.WebGLRenderTarget, x: number, z: number, side: number): void;
}
export interface On { renderer: THREE.WebGLRenderer; preset: PresetName; air: Air; noise(): THREE.Texture }

const AT: Record<PresetName, number> = { low: 0, medium: 1, high: 2, ultra: 3 };
/** each preset's number, where one is said for all four */
function numbersOf(q: unknown, preset: PresetName): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries((q ?? {}) as Record<string, unknown>)) {
    const n = Array.isArray(v) ? Number(v[Math.min(AT[preset], v.length - 1)]) : Number(v);
    if (!/^[a-z]\w*$/i.test(k) || TAKEN.has(k) || !Number.isFinite(n)) throw new Error(`quality: “${k}” is four numbers, for Low, Medium, High and Ultra, under a name that is free`);
    out[k] = n;
  }
  return out;
}
/** tried on its own first: what the compiler says is given with the line of their file it is about */
function tried(gl: WebGL2RenderingContext, code: string, o: Theirs, parts: (string | undefined)[]): void {
  const s = gl.createShader(gl.FRAGMENT_SHADER)!;
  gl.shaderSource(s, `#version 300 es\n${code}`); gl.compileShader(s);
  const ok = gl.getShaderParameter(s, gl.COMPILE_STATUS) as boolean, log = gl.getShaderInfoLog(s) ?? '';
  gl.deleteShader(s);
  if (ok || gl.isContextLost()) return;
  const m = /ERROR: (\d+):(\d+): (.*)/.exec(log), part = m && parts[+m[1] - 1];
  if (!m || !part) throw new Error(log.trim() || 'the shader cannot be read');
  const from = o.text?.indexOf(part) ?? -1, line = from >= 0 ? o.text!.slice(0, from).split('\n').length + +m[2] - 1 : 0, said = `${m[3].replace(/^'([^']*)' : /, '“$1”: ')}${line ? '' : ` (line ${m[2]} of the shader)`}`;
  throw new Placed(o.file, line, said);
}

/** checked, and a system like ours from then on */
export function cloudsOf(on: On): (o: Theirs) => System<CloudsRun> {
  return (o) => {
    const w = o.what as { name?: unknown; about?: unknown; shader?: unknown; shade?: unknown; height?: unknown; quality?: unknown; start?: unknown }, shader = typeof w.shader === 'string' ? w.shader : '', hand = typeof w.start === 'function' ? w.start as Hand : null;
    return {
      id: o.id, file: o.file, props: o.props, name: String(w.name || o.id.split(':')[1]), about: w.about ? String(w.about) : undefined,
      async start(set) {
        for (const [k, p] of Object.entries(o.props)) if (!/^[a-z]\w*$/i.test(k) || TAKEN.has(k)) throw new Error(`“${k}” cannot be the name of a ${p.type} here: it is taken, or no name for one`);
        const numbers = numbersOf(w.quality, on.preset);
        if (hand) return byHand(on, hand, numbers, set);
        if (!/\bvec4\s+clouds\s*\(/.test(shader)) throw new Error('clouds need a shader with “vec4 clouds(vec3 from, vec3 way)” in it, or a start() that draws them');
        const shade = typeof w.shade === 'string' ? w.shade : undefined;
        return byShader(on, o, shader, w.shade !== false, shade, Number(w.height) || 0, numbers, set);
      },
    };
  };
}

const plain = { blending: THREE.NoBlending, depthTest: false, depthWrite: false, glslVersion: THREE.GLSL3, vertexShader: VERT } as const;
async function byShader(on: On, o: Theirs, code: string, shades: boolean, shade: string | undefined, height: number, numbers: Record<string, number>, set: Values): Promise<CloudsRun> {
  const { renderer, air } = on, { props } = o, gl = renderer.getContext() as WebGL2RenderingContext;
  const view = viewOf(code, props, numbers), ground = shades ? shadeOf(code, shade, height, props, numbers) : '';
  tried(gl, view, o, [code]); if (ground) tried(gl, ground, o, [code, shade]);
  const theirs: Record<string, THREE.IUniform> = {};
  const take = (v: Values): void => {
    for (const [k, p] of Object.entries(props)) if (typeOf(p)) {
      const x = v[k], to = p.type === 'color' ? new THREE.Color(String(x)) : p.type === 'choice' ? Math.max(0, p.list?.indexOf(String(x)) ?? 0) : x;
      if (theirs[k]) theirs[k].value = to; else theirs[k] = { value: to };
    }
  };
  take(set);
  const all = { ...air, clNoise: { value: on.noise() }, ...theirs }, uRays = { value: new THREE.Matrix3() }, uEye = { value: new THREE.Vector3() }, uMap = { value: new THREE.Vector3() };
  const look = new THREE.RawShaderMaterial({ ...plain, fragmentShader: view, uniforms: { ...all, uRays, uEye } }), from = ground ? new THREE.RawShaderMaterial({ ...plain, fragmentShader: ground, uniforms: { ...all, uMap } }) : null;
  const quad = new FullScreenQuad(look), made = new THREE.Scene(), cam = new THREE.OrthographicCamera();
  // (made ready beside the game, which goes on meanwhile)
  for (const m of [look, from]) if (m) { const e = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); made.add(e); }
  await renderer.compileAsync(made, cam);
  made.traverse((e) => (e as THREE.Mesh).geometry?.dispose());
  const paint = (r: THREE.WebGLRenderer): void => quad.render(r);
  const run: CloudsRun = {
    set: take,
    stop() { look.dispose(); from?.dispose(); },
    draw(v) { uRays.value.copy(v.rays); uEye.value.copy(v.eye); quad.material = look; into(renderer, v.to, v.face, paint, renderer); },
  };
  if (from) run.shade = (to, x, z, side) => { uMap.value.set(x, z, side); quad.material = from; into(renderer, to, 0, paint, renderer); };
  return run;
}

/** what a start() is handed for each picture. The same object every time: its numbers are of that picture alone */
interface HandView { width: number; height: number; eye: Float32Array; rays: Float32Array; time: number; drift: Float32Array; sun: Float32Array; sunLight: Float32Array; skyLight: Float32Array; night: number; cover: number; props: Values; x: number; z: number; side: number }
type Hand = (on: { gl: WebGL2RenderingContext; preset: PresetName; quality: Record<string, number> }) => Made | Promise<Made>;
interface Made { frame(v: HandView): void; shade?(v: HandView): void; stop?(): void }
async function byHand(on: On, start: Hand, numbers: Record<string, number>, set: Values): Promise<CloudsRun> {
  const { renderer, air } = on, gl = renderer.getContext() as WebGL2RenderingContext;
  const made = await start({ gl, preset: on.preset, quality: numbers });
  renderer.resetState();
  if (typeof made?.frame !== 'function') throw new Error('what start() gives back needs a frame(view) that draws them');
  const v: HandView = { width: 0, height: 0, eye: new Float32Array(3), rays: new Float32Array(9), time: 0, drift: new Float32Array(2), sun: new Float32Array(3), sunLight: new Float32Array(3), skyLight: new Float32Array(3), night: 0, cover: 0, props: set, x: 0, z: 0, side: 0 };
  // (the graphics card's state is theirs to change as they like: all of it is put back)
  const theirs = (draw: (v: HandView) => void): void => { renderer.clear(); try { draw(v); } finally { renderer.resetState(); } };
  const hand = (to: THREE.WebGLRenderTarget, face: number, draw: (v: HandView) => void): void => {
    v.width = to.width; v.height = to.height; v.time = air.time.value; v.night = air.night.value; v.cover = air.cover.value;
    air.drift.value.toArray(v.drift); air.sun.value.toArray(v.sun); air.sunLight.value.toArray(v.sunLight); air.skyLight.value.toArray(v.skyLight);
    into(renderer, to, face, theirs, draw);
  };
  const frame = (x: HandView): void => made.frame(x), shade = (x: HandView): void => made.shade!(x);
  const run: CloudsRun = {
    set(x) { v.props = x; },
    stop() { try { made.stop?.(); } finally { renderer.resetState(); } },
    draw(w) { w.eye.toArray(v.eye); w.rays.toArray(v.rays); hand(w.to, w.face, frame); },
  };
  if (made.shade) run.shade = (to, x, z, side) => { v.x = x; v.z = z; v.side = side; hand(to, 0, shade); };
  return run;
}
