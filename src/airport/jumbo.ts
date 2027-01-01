// The four-engined jet parked at Chale City International, from outside alone ("Airplane Jet lowpoly" by 00amza, Sketchfab, CC BY 4.0; its shell through Kobina's remesher by
// tools/airport/jumbohull.py). Its windows, doors and panes are drawn from a sheet of how far inside them one is, its airline is laid on from the side (livery.ts), its fans are the
// regional jet's own, larger.
//
// Cost (Quality.plane, the regional jet's: its picture's width, and twice its distances, as it is twice as large): 3 draws a jet, one instanced draw more for the eighteen wheels; 4,000 triangles near and 3,000 far, and its fans
// (4 x 1,908, 1,028 or 356); two texture reads and two of the noise a pixel. No inside. Nothing is worked out in a frame but which level.
import * as THREE from 'three';
import { memory, textureBytes } from '../stream/memory';
import { AIRLINES, JUMBO_LONG, JUMBO_TALL, livery, type Airline } from './livery';
import { pack, shellGeometry, type PlaneKit, type PlaneQuality, type PlaneSky } from './plane';
import { thingMaterial, type SheetUniforms } from './planeShader';

interface JumboUniforms { uArt: { value: THREE.Texture | null }; uEngine: { value: THREE.Color }; uLamp: { value: THREE.Color } }
/** where the fans stand (the shell's nacelles) and how much larger than the regional jet's */
const FANS: [number, number, number][] = [[21.727, 3.509, -32.36], [12.2, 2.565, -23.68], [-12.2, 2.565, -23.68], [-21.727, 3.509, -32.36]], FAN = 2.30;
/** and the wheels, one side's (x, aft; the outer of a pair looks out, the inner in): under the wings, under the body, under the nose */
const WHEELS: [number, number, number][] = [27.12, 29.38].flatMap((y): [number, number, number][] => [[5.755, y, 1], [4.325, y, -1]]).concat([30.36, 32.615].flatMap((y): [number, number, number][] => [[2.645, y, 1], [1.215, y, -1]]), [[0.545, 5.875, 1]]), WHEEL = 0.635;

export class JumboKit {
  readonly shells: THREE.BufferGeometry[] = []; sheet!: SheetUniforms['uSheet'];
  private static one: Promise<JumboKit> | null = null;
  /** `plane`: the regional jet's kit, whose fans and small sheet it shares */
  static load(renderer: THREE.WebGLRenderer, aniso: number, plane: PlaneKit): Promise<JumboKit> { return (JumboKit.one ??= new JumboKit(plane).fetch(renderer, aniso)); }
  private constructor(readonly plane: PlaneKit) {}
  private async fetch(renderer: THREE.WebGLRenderer, aniso: number): Promise<JumboKit> {
    const base = `${import.meta.env.BASE_URL}models/planes/`, [shell, sheet] = await Promise.all([pack(`${base}jumbo-shell.bin`), new THREE.TextureLoader().loadAsync(`${base}jumbo-sheet.png`)]);
    sheet.flipY = false; sheet.colorSpace = THREE.NoColorSpace; sheet.anisotropy = aniso; renderer.initTexture(sheet); memory.add('planes', textureBytes(2048, 2048)); this.sheet = { value: sheet };
    for (const l of shell.head.levels) { this.shells.push(shellGeometry(shell, l)); memory.add('planes', l.corners * 20 + l.indices * 2); }
    return this;
  }
}

/** What is seen through its windows (CLAUDE.md, "A room nobody can enter is a fake room"): nobody gets into it, so there is no cabin, only the eye's ray followed in the pane's shader to a
 *  box as wide as the hull: a floor, a ceiling with its two lines of light, the far side with its own windows, and four lines of seats between, each a picture of a seat from the side.
 *  Two decks. Past a few metres' worth of a pixel it is its own average. Costs the panes' pixels alone. */
const CABIN = /* glsl */ `
  vec3 cabin(vec3 p, vec3 d, float px) {
    const vec3 WARM = vec3(1.0, 0.95, 0.87); vec3 even = uLamp * WARM * 0.10; if (px > 0.16) return even;
    bool up = p.y > 7.7; float low = up ? 7.95 : 5.40, high = up ? 10.05 : 7.72, wide = up ? 2.0 : 3.05, s = sign(p.x);
    // across (from the pane in), up from the floor, along
    vec3 o = vec3(0.0, clamp(p.y - low, 0.3, high - low - 0.1), -p.z), v = vec3(max(-d.x * s, 0.02), d.y, -d.z); float tall = high - low, far = 2.0 * wide;
    float ty = v.y > 0.0 ? (tall - o.y) / v.y : o.y / max(-v.y, 1e-4), tx = far / v.x, t = min(tx, ty); vec3 h = o + v * t, c;
    if (t == tx) { float w = abs(fract(h.z / 0.508) - 0.5) * 0.508, e = abs(h.y - 0.92); c = vec3(0.50, 0.49, 0.47) * (0.55 + 0.45 * h.y / tall); c = mix(c, vec3(0.9, 1.0, 1.15), step(w, 0.12) * step(e, 0.17)); c = mix(c, vec3(0.62, 0.61, 0.58), step(1.55, h.y)); }
    else if (v.y > 0.0) { float a = min(abs(h.x - far * 0.32), abs(h.x - far * 0.68)); c = vec3(0.62, 0.60, 0.56) + vec3(3.2) * smoothstep(0.16, 0.08, a); }
    else c = vec3(0.055, 0.060, 0.075);
    for (int i = 3; i >= 0; i--) { float x = up ? (i == 0 ? 0.42 : i == 1 ? 1.05 : i == 2 ? 2.55 : 3.3) : (i == 0 ? 0.45 : i == 1 ? 1.45 : i == 2 ? 2.9 : 4.6), q = x / v.x; if (q > t) continue; vec3 k = o + v * q;
      // a seat from its side: the back leans, its head above it, the cushion before it, the arm
      float at = mod(k.z, 0.82) - 0.50, lean = at - (k.y - 0.45) * 0.20, back = max(abs(lean) - mix(0.075, 0.05, smoothstep(0.5, 1.2, k.y)), abs(k.y - 0.74) - 0.46), base = max(abs(at + 0.22) - 0.25, abs(k.y - 0.42) - 0.07), arm = max(abs(at + 0.20) - 0.20, abs(k.y - 0.66) - 0.022), m = min(min(back, base), arm);
      float on = 1.0 - smoothstep(-px, px, m); vec3 cloth = mix(vec3(0.09, 0.11, 0.19), vec3(0.20, 0.26, 0.46), smoothstep(0.35, 1.2, k.y)); if (k.y > 0.98) cloth = vec3(0.62, 0.61, 0.59); if (m == arm) cloth = vec3(0.20); c = mix(c, cloth * (1.0 - 0.10 * float(i)), on); }
    return mix(uLamp * WARM * 0.50 * c, even, smoothstep(0.05, 0.16, px));
  }`;
function jumboMaterial(u: JumboUniforms, kit: JumboKit): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u, { uSheet: kit.sheet, uNoise: kit.plane.sheet.uNoise });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aSu; attribute float aPart; varying vec3 vP; varying vec2 vSu; varying float vPart; varying vec3 vPn; varying vec3 vRay;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvRay = transpose(mat3(modelViewMatrix)) * mvPosition.xyz;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position; vSu = aSu; vPart = floor(aPart * 127.0 + 0.5); vPn = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uSheet; uniform sampler2D uArt; uniform sampler2D uNoise; uniform vec3 uEngine; uniform vec3 uLamp; varying vec3 vP; varying vec2 vSu; varying float vPart; varying vec3 vPn; varying vec3 vRay;' + CABIN).replace('#include <color_fragment>', /* glsl */ `
      vec3 sheet = texture2D(uSheet, vSu).rgb; float plR = 0.30, plM = 0.0, aft = -vP.z, lum = sheet.r * sheet.r; vec3 plE = vec3(0.0), c;
      // (the sheet's own distances, in its pixels; how many of them a pixel of the screen covers)
      float px = max(length(fwidth(vSu)) * 1448.0, 1e-3), glass = (sheet.g - 0.5) * 12.0, door = (sheet.b - 0.5) * 12.0;
      if (vPart < 1.5) { vec3 art = texture2D(uArt, vec2(aft / ${JUMBO_LONG.toFixed(1)}, (1.0 - clamp(vP.y / ${JUMBO_TALL.toFixed(1)}, 0.0, 1.0)) * 0.5 + (vP.x < 0.0 ? 0.5 : 0.0))).rgb; c = art * smoothstep(0.0, 0.80, lum + 0.05); plR = 0.26; }
      else if (vPart < 2.5) { // the cowls in the airline's colour, their lips and what is within bare
        vec2 mid = abs(vP.x) > 17.0 ? vec2(21.727, 3.509) : vec2(12.2, 2.565); vec2 rad = vec2(abs(vP.x), vP.y) - mid; float r = length(rad), from = aft - (abs(vP.x) > 17.0 ? 31.21 : 22.53), out_ = step(from < 1.6 ? 1.46 : 1.30, r) * smoothstep(0.30, 0.33, from) * (gl_FrontFacing ? 1.0 : 0.0) * step(0.25, dot(rad / r, vec2(vPn.x * sign(vP.x), vPn.y)));
        c = mix(vec3(0.60, 0.61, 0.63) * (0.25 + 0.75 * lum), uEngine * (0.35 + 0.75 * lum), out_); plM = (1.0 - out_) * 0.85; plR = mix(0.30, 0.25, out_); }
      else if (vPart < 3.5) { c = vec3(0.60, 0.615, 0.63) * (0.12 + 0.88 * lum); plR = 0.38; if (abs(vP.x) > 29.95 && vP.y > 6.55) c = uEngine * (0.3 + 0.7 * lum); }
      else { c = vec3(0.94, 0.95, 0.96) * lum; plR = 0.48; }
      { vec4 n = textureLod(uNoise, vec2(aft * 0.031, vP.y * 0.42 + vP.x * 0.27), 0.0), n2 = textureLod(uNoise, vec2(aft * 0.19, vP.y * 1.7 + vP.x), 0.0); float under = smoothstep(0.1, -0.9, vPn.y); c *= 1.0 - (0.03 + 0.08 * under) * smoothstep(0.30, 0.9, n.r * 0.6 + n2.g * 0.4); plR += 0.07 * n2.b * (0.4 + under); }
      // the doors' edges; the ring round each window, its glass
      if (vPart < 0.5 && door > -3.0) c *= 1.0 - 0.72 * clamp((0.75 + px * 0.5 - abs(door)) / px, 0.0, 1.0) * min(1.0, 1.5 / px);
      if (vPart < 0.5 || vPart > 3.5) { bool deck = vPart > 3.5; float ring = clamp((glass + 1.3) / px + 0.5, 0.0, 1.0) * step(-5.5, glass), pane = clamp(glass / px + 0.5, 0.0, 1.0) * step(-5.5, glass);
        c = mix(c, deck ? vec3(0.055, 0.058, 0.062) : vec3(0.40, 0.41, 0.42), ring); c = mix(c, vec3(0.010, 0.013, 0.016), pane); plR = mix(plR, 0.05, pane);
        float lit = sheet.b > 0.5 ? 0.7 : fract(sheet.b * 5.1 + (vP.x < 0.0 ? 0.37 : 0.0)); // (each window's own number: jumbohull.py)
        bool blind = !deck && lit < 0.16; if (blind) { c = mix(c, vec3(0.66, 0.65, 0.62), pane); plR = mix(plR, 0.45, pane); } // (some have their shade down)
        if (pane > 0.0 && !blind) plE = pane * (deck ? uLamp * vec3(0.006) : cabin(vP, normalize(vRay), length(fwidth(vP)))); }
      diffuseColor.rgb = c;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = plR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = plM;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += plE;');
  };
  m.customProgramCacheKey = () => 'plane-jumbo-2'; return m;
}

export class Jumbo {
  readonly group = new THREE.Group(); airline: Airline; level = -1; lamps = 1; private spin = 0;
  private readonly own: JumboUniforms = { uArt: { value: null }, uEngine: { value: new THREE.Color() }, uLamp: { value: new THREE.Color() } };
  private readonly shell: THREE.Mesh; private readonly fans: THREE.InstancedMesh; private readonly wheels: THREE.InstancedMesh; private readonly inverse = new THREE.Matrix4(); private readonly eye = new THREE.Vector3(); private readonly one = new THREE.Matrix4(); private readonly by = new THREE.Vector3(FAN, FAN, FAN);
  constructor(readonly kit: JumboKit, airline: string, private readonly q: PlaneQuality, private readonly aniso: number, at: { east: number; north: number; up: number; /** the way its nose points, degrees clockwise from north */ faces: number }) {
    this.airline = AIRLINES.find((a) => a.id === airline) ?? AIRLINES[0];
    this.group.position.set(at.east, at.up, -at.north); this.group.rotation.y = Math.PI - THREE.MathUtils.degToRad(at.faces); this.group.updateMatrixWorld(true); this.inverse.copy(this.group.matrixWorld).invert();
    this.shell = new THREE.Mesh(kit.shells[0], jumboMaterial(this.own, kit)); this.shell.name = 'jumbo_shell'; this.shell.castShadow = this.shell.receiveShadow = true;
    this.fans = new THREE.InstancedMesh(kit.plane.made.get('fan0')!, thingMaterial(kit.plane.sheet), 4); this.fans.name = 'jumbo_fans'; this.fans.receiveShadow = true; this.turn(0);
    this.wheels = new THREE.InstancedMesh(kit.plane.made.get('wheel0')!, this.fans.material, WHEELS.length * 2); this.wheels.name = 'jumbo_wheels'; this.wheels.castShadow = this.wheels.receiveShadow = true;
    WHEELS.forEach(([x, y, s], i) => { for (const [k, side] of [1, -1].entries()) { this.one.makeRotationY(s * side > 0 ? 0 : Math.PI).scale(this.eye.setScalar(WHEEL)).setPosition(side * (x + s * 0.333), WHEEL, -y); this.wheels.setMatrixAt(i * 2 + k, this.one); } }); this.wheels.computeBoundingSphere(); this.wheels.computeBoundingBox();
    this.group.add(this.shell, this.fans, this.wheels); for (const o of this.group.children) { o.matrixAutoUpdate = false; o.updateMatrixWorld(true); }
    this.paint(this.airline.id);
  }
  /** what is added to the scene */
  get parts(): THREE.Object3D[] { return [this.group]; }
  /** stood somewhere else: its nose, and its turn about up as three has it */
  place(east: number, north: number, up: number, turn: number): void { this.group.position.set(east, up, -north); this.group.rotation.y = turn; this.group.updateMatrixWorld(true); for (const o of this.group.children) o.updateMatrixWorld(true); this.inverse.copy(this.group.matrixWorld).invert(); }
  paint(id: string): void { this.airline = AIRLINES.find((a) => a.id === id) ?? this.airline; this.own.uArt.value?.dispose(); this.own.uArt.value = livery(this.airline, this.q[1], this.aniso, true); this.own.uEngine.value.set(this.airline.engine); }
  /** the fans, turned by so much (rad) */
  turn(by: number): void { this.spin = (this.spin + by) % (Math.PI * 2); for (let i = 0; i < 4; i++) { this.one.makeRotationZ(this.spin + i).scale(this.by).setPosition(FANS[i][0], FANS[i][1], FANS[i][2]); this.fans.setMatrixAt(i, this.one); } this.fans.instanceMatrix.needsUpdate = true; }
  /** once a frame: which level, how its windows are lit */
  update(camera: THREE.Camera, sky: PlaneSky): void {
    const p = this.eye.copy(camera.position).applyMatrix4(this.inverse), far = Math.hypot(Math.max(Math.abs(p.x) - 23, 0), Math.max(p.y - 10, 0), Math.max(-69 - p.z, p.z, 0)), l = far > 2 * this.q[4] ? 2 : far > 2 * this.q[3] ? 1 : 0;
    if (l !== this.level) { this.level = l; this.shell.geometry = this.kit.shells[Math.min(l, this.kit.shells.length - 1)]; this.fans.geometry = this.kit.plane.made.get(`fan${l}`)!; this.wheels.geometry = this.kit.plane.made.get(`wheel${l}`)!; }
    this.own.uLamp.value.setRGB(1, 0.955, 0.88).multiplyScalar(this.lamps * (sky.night ? 1.0 : 2.5));
  }
}
