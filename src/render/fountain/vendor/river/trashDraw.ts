// A dirty river's trash, drawn (trash.ts places it, trashSim.ts moves what drifts): a shape for each kind, made here
// once (bottles, jugs and cans turned on a lathe, bags and paper crumpled sheets, a wrapper a pillow, foam and planks
// boxes, a stick a bent rod, a flip-flop's sole and strap, a ball, a tyre), each with its parts (body, accent, label)
// for the piece's own colours. Each river's pieces of a kind are one instanced draw, in the scene with the land: the
// water is drawn after it, so it refracts and tints what is under its surface, mirrors what stands out of it, and its
// edge laps round every piece. A standard material (lit as the rocks are: the sun and its shadow, the sky's light)
// whose vertex shader puts each piece where it is now: a drifting one where its body is (a loose piece its own, a
// heap's member its place in the heap's), on the water as its vertices move it, pointing as its body points, thrown
// over a fall and pulled under at its foot, tumbling; a caught one where it was put. Both bob and rock.
// The river's colour is on it, from the water's own uniforms (so the panel's tint and clarity reach it at once) and
// what other rivers bring in where it is: a film of what the water carries (silt, clay, peat, the olive of what grows
// in clear water), the cloudier the thicker, thickest at its waterline and under it, dried pale on what is stranded;
// and the water's colour sent back up onto its underside.
// A piece too small to see (under a pixel) is drawn smaller and gone; none at a river's ends.
// What is not seen costs little: a piece out of the view or under a pixel is found so from its anchor alone (one fetch)
// and its vertices go where nothing is drawn, the rest of the shader not run; one a few pixels across is not rocked,
// crumpled or bent. What is caught is drawn by reaches: only the run of them from the first in view to the last.
// Cost: its vertices (some 100 a piece) with four fetches each (its body's texels) and one more where another river's
// colour comes in; its pixels lit as the rocks'. On the CPU a frame, a sphere test a reach.
import * as THREE from 'three';
import { TRASH, TRASH_BYTES, TRASH_FLOATS, TRASH_KINDS, type TrashKind, type TrashOut } from './trash';
import type { TrashSimUniforms } from './trashSim';

const TAU = Math.PI * 2;

// ------------------------------------------------------------------------------------------------ the shapes

/** a part per vertex: 0 the body, 1 its accent, 2 its label */
function parts(g: THREE.BufferGeometry, fn: (x: number, y: number, z: number, nx: number, ny: number, nz: number, i: number) => number): THREE.BufferGeometry {
  const p = g.getAttribute('position'), n = g.getAttribute('normal'), a = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) a[i] = fn(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i), i);
  g.setAttribute('aPart', new THREE.BufferAttribute(a, 1));
  return g;
}

/** a shape turned on a lathe about its length: profile points [along (m), radius (m), part]; a point given twice is a
 *  hard edge, or where one part gives way to the next. Along x, or along y (`upright`) */
function lathe(pts: [number, number, number][], segs: number, upright = false): THREE.BufferGeometry {
  const g = new THREE.LatheGeometry(pts.map(([a, r]) => new THREE.Vector2(r, a)), segs);
  const n = g.getAttribute('position').count, part = new Float32Array(n);
  for (let i = 0; i <= segs; i++) for (let j = 0; j < pts.length; j++) part[i * pts.length + j] = pts[j][2];
  g.setAttribute('aPart', new THREE.BufferAttribute(part, 1));
  if (!upright) g.rotateZ(-Math.PI / 2);
  return g;
}

/** shapes joined into one (position, normal, part, index) */
function merge(gs: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], part: number[] = [], idx: number[] = [];
  for (const g of gs) {
    const p = g.getAttribute('position'), n = g.getAttribute('normal'), a = g.getAttribute('aPart'), base = pos.length / 3;
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); part.push(a.getX(i)); }
    const ix = g.getIndex();
    if (ix) for (let i = 0; i < ix.count; i++) idx.push(base + ix.getX(i));
    else for (let i = 0; i < p.count; i++) idx.push(base + i);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1));
  out.setIndex(idx);
  return out;
}

/** a bottle `L` long and `R` round: a rounded base, a label band, shoulders, a neck and its cap */
function bottle(L: number, R: number): THREE.BufferGeometry {
  const a = -L / 2;
  return lathe([
    [a, 0, 0], [a, 0.72 * R, 0], [a + 0.06 * L, R, 0], [a + 0.3 * L, R, 0], [a + 0.3 * L, R, 2], [a + 0.6 * L, R, 2], [a + 0.6 * L, R, 0], [a + 0.68 * L, R, 0],
    [a + 0.82 * L, 0.66 * R, 0], [a + 0.9 * L, 0.38 * R, 0], [a + 0.92 * L, 0.38 * R, 0], [a + 0.92 * L, 0.45 * R, 1], [a + L, 0.42 * R, 1], [a + L, 0, 1],
  ], 8);
}

function shape(kind: TrashKind): THREE.BufferGeometry {
  switch (kind) {
    case 'bottle': return bottle(0.21, 0.033);
    case 'bigBottle': return bottle(0.31, 0.046);
    case 'jug': {
      // turned round, then pushed out toward a square (a jug's faces), flatter one way
      const L = 0.27, R = 0.08, a = -L / 2;
      const g = lathe([
        [a, 0, 0], [a, 0.85 * R, 0], [a + 0.04 * L, R, 0], [a + 0.25 * L, R, 0], [a + 0.25 * L, R, 2], [a + 0.6 * L, R, 2], [a + 0.6 * L, R, 0], [a + 0.72 * L, R, 0],
        [a + 0.86 * L, 0.42 * R, 0], [a + 0.88 * L, 0.32 * R, 0], [a + 0.88 * L, 0.36 * R, 1], [a + L, 0.36 * R, 1], [a + L, 0, 1],
      ], 12);
      const p = g.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i), z = p.getZ(i), t = Math.atan2(z, y), k = 1 / Math.pow(Math.max(Math.abs(Math.cos(t)), Math.abs(Math.sin(t))), 0.7);
        p.setY(i, y * k); p.setZ(i, z * k * 0.81);
      }
      g.computeVertexNormals();
      return g;
    }
    case 'bag': {
      // a sheet: a ragged outline with its two handles out at one end, air caught under its middle, folds; a print on
      // some (the label)
      const rings = 4, sec = 14, Lx = 0.21, Lz = 0.18, pos: number[] = [0, 0.05, 0], part: number[] = [2], idx: number[] = [];
      for (let k = 1; k <= rings; k++) for (let j = 0; j < sec; j++) {
        const th = (j / sec) * TAU, u = k / rings;
        const edge = 1 + 0.12 * Math.sin(3 * th + 1) + 0.08 * Math.sin(5 * th + 2) + 0.35 * Math.exp(-((th - 0.45) ** 2) / 0.02) + 0.35 * Math.exp(-((th - (TAU - 0.45)) ** 2) / 0.02);
        const y = 0.05 * Math.pow(Math.max(0, 1 - u * u), 1.2) * (0.75 + 0.25 * Math.sin(2 * th + 0.5)) + 0.008 * Math.sin(7 * th) * u;
        pos.push(Math.cos(th) * u * edge * Lx, y, Math.sin(th) * u * edge * Lz);
        part.push(u < 0.6 && Math.abs(Math.sin(th)) < 0.6 ? 2 : 0);
      }
      for (let j = 0; j < sec; j++) idx.push(0, 1 + ((j + 1) % sec), 1 + j);
      for (let k = 1; k < rings; k++) for (let j = 0; j < sec; j++) {
        const a = 1 + (k - 1) * sec + j, b = 1 + (k - 1) * sec + ((j + 1) % sec), c = a + sec, d = b + sec;
        idx.push(a, b, c, b, d, c);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    }
    case 'wrapper': {
      // a pillow, crimped flat at its ends (sealed: the accent), a band of print across its middle
      const g = new THREE.SphereGeometry(0.5, 8, 5), p = g.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), crimp = 1 - 0.85 * Math.min(1, Math.max(0, (Math.abs(x) - 0.3) / 0.2));
        p.setXYZ(i, x * 0.14, p.getY(i) * 0.02 * crimp, p.getZ(i) * 0.09);
      }
      g.computeVertexNormals();
      return parts(g, (x) => (Math.abs(x) > 0.055 ? 1 : Math.abs(x) < 0.025 ? 2 : 0));
    }
    case 'cup': {
      // up its outside, over the rim, down its inside (the accent)
      const h = 0.11, r0 = 0.028, r1 = 0.0425, a = -h / 2;
      return lathe([[a, 0, 0], [a, r0, 0], [a, r0, 0], [a + h, r1, 0], [a + h, r1, 1], [a + h, r1 * 0.93, 1], [a + 0.07 * h, r0 * 0.9, 1], [a + 0.07 * h, 0, 1]], 9, true);
    }
    case 'can': {
      // painted, a band of its label; its ends bare metal (the accent), the top's rim
      const L = 0.122, R = 0.033, a = -L / 2;
      return lathe([
        [a, 0, 1], [a, 0.8 * R, 1], [a + 0.012, R, 1], [a + 0.012, R, 0], [a + 0.3 * L, R, 0], [a + 0.3 * L, R, 2], [a + 0.72 * L, R, 2], [a + 0.72 * L, R, 0],
        [a + L - 0.016, R, 0], [a + L - 0.016, R, 1], [a + L, 0.84 * R, 1], [a + L - 0.005, 0.78 * R, 1], [a + L - 0.005, 0, 1],
      ], 10);
    }
    case 'foam': return parts(new THREE.BoxGeometry(0.3, 0.07, 0.2, 2, 1, 2), () => 0);
    // (its end grain the accent)
    case 'plank': return parts(new THREE.BoxGeometry(1, 0.025, 0.11), (_x, _y, _z, nx) => (Math.abs(nx) > 0.5 ? 1 : 0));
    case 'stick': return parts(new THREE.CylinderGeometry(0.019, 0.025, 1, 6, 5).rotateZ(-Math.PI / 2), (_x, _y, _z, nx) => (Math.abs(nx) > 0.5 ? 1 : 0));
    case 'paper': {
      const g = new THREE.PlaneGeometry(0.3, 0.24, 5, 4).rotateX(-Math.PI / 2);
      // (lines of print across it)
      return parts(g, (x, _y, z, _nx, _ny, _nz, i) => (Math.abs(x) < 0.12 && Math.abs(z) < 0.1 && Math.floor(i / 6) % 2 === 1 ? 2 : 0));
    }
    case 'flipflop': {
      // a sole narrower at the heel, its strap an arch across it (the accent)
      const sole = new THREE.CylinderGeometry(0.5, 0.5, 1, 14, 1), p = sole.getAttribute('position');
      for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setXYZ(i, x * 0.26, p.getY(i) * 0.022, p.getZ(i) * 0.1 * (x < 0 ? 0.82 : 1)); }
      sole.computeVertexNormals();
      parts(sole, () => 0);
      const strap = parts(new THREE.TorusGeometry(0.032, 0.005, 4, 10, Math.PI).rotateY(Math.PI / 2).translate(0.035, 0.011, 0), () => 1);
      return merge([sole, strap]);
    }
    case 'ball': {
      // a beach ball's panels
      const g = new THREE.SphereGeometry(0.105, 12, 8);
      return parts(g, (x, _y, z) => (Math.floor(((Math.atan2(z, x) + Math.PI) / TAU) * 6) % 2 === 1 ? 1 : 0));
    }
    case 'tyre': return parts(new THREE.TorusGeometry(0.235, 0.08, 6, 16).rotateX(Math.PI / 2), () => 0);
  }
}

const shapes = new Map<number, THREE.BufferGeometry>();
/** a kind's shape (made once, kept: each river's pieces copy it) */
function shapeOf(k: number): THREE.BufferGeometry {
  let g = shapes.get(k);
  if (!g) {
    g = shape(TRASH_KINDS[k]);
    g.deleteAttribute('uv');
    if (!g.getAttribute('aPart')) parts(g, () => 0);
    shapes.set(k, g);
  }
  return g;
}

// ------------------------------------------------------------------------------------------------ the shader

const VERT = /* glsl */ `
  attribute float aPart;
  // a drifting piece: its body (trashSim.ts: a loose piece's own, a heap's), 0, 0, its own number; a caught one: x, z,
  // its middle's height, its number
  attribute vec4 aA;
  // its place in its heap (along, across, up; a loose one's height over the water), its size; a caught one: where it
  // is on its river's field (along, across), the water's level, its size
  attribute vec4 aB;
  // 0 loose, 1 a drifting heap's, 2 caught; a caught one's turn; how grimed (x the water's film), afloat (bobs)
  attribute vec4 aC;
  // how it lies (a quaternion); its proportions and how crumpled or bent
  attribute vec4 aQ;
  attribute vec4 aS;
  // its colours: the body's and its roughness, the accent's and its metal, the label's and the body's metal
  attribute vec4 aK0;
  attribute vec4 aK1;
  attribute vec4 aK2;
  // its body as the last step left it (trashSim.ts): on the river (s, across, speed), its turn, how faded; where it
  // is in the world, how long it has tumbled; which way it points, how far through a fall, how rough the water, how far
  // across the field
  uniform sampler2D uSimS0, uSimS1, uSimP0, uSimP1;
  uniform int uSimW;
  // ACCRA: how long ago (s) that was (trashSim.ts age): each moved on by its speed and turn for it
  uniform float uSimAge;
  // the river's length (m, as its field is laid)
  uniform float uFieldLen;
  // the kind's size (m), and how its sheets crumple (m) or its sticks bend (x their length)
  // ACCRA: the far stand-in draws every kind at once: each kind's size, and its shape's middle and half its size (m)
  #ifdef TRASH_COARSE
  uniform vec3 uDimsK[14], uMidK[14], uBoxK[14];
  vec3 uDims;
  #else
  uniform vec3 uDims;
  #endif
  uniform vec2 uShape;
  // ACCRA: how many pixels across a piece is drawn as its own shape (more; a box under it, the far stand-in; 0 its
  // own shape however small)
  uniform float uLod;
  int tKind;
  uniform float uTime;
  uniform vec2 uRes;
  // the water's colour (its material's own uniforms, by reference: the panel's tint and clarity at once), and what
  // other rivers of another colour bring into it (their share a channel each, as the water's shader reads them)
  uniform vec3 uAbsorb;
  uniform vec3 uScatter;
  uniform float uClarity;
  uniform vec4 uSurf2;
  uniform sampler2D uField3;
  uniform int uDyeN;
  uniform vec3 uDyeAbs[4], uDyeSca[4];
  varying vec3 vTCol;
  varying vec2 vTMat;
  varying float vTWet;
  varying vec4 vTFilm;
  varying vec4 vTStain;
  varying vec3 vTGlow;
  varying float vTDry;
  mat3 qMat(vec4 q) {
    float x = q.x, y = q.y, z = q.z, w = q.w;
    return mat3(1.0 - 2.0 * (y * y + z * z), 2.0 * (x * y + w * z), 2.0 * (x * z - w * y),
                2.0 * (x * y - w * z), 1.0 - 2.0 * (x * x + z * z), 2.0 * (y * z + w * x),
                2.0 * (x * z + w * y), 2.0 * (y * z - w * x), 1.0 - 2.0 * (x * x + y * y));
  }
  mat3 rotA(vec3 a, float t) {
    float c = cos(t), s = sin(t), k = 1.0 - c;
    return mat3(c + a.x * a.x * k, a.y * a.x * k + a.z * s, a.z * a.x * k - a.y * s,
                a.x * a.y * k - a.z * s, c + a.y * a.y * k, a.z * a.y * k + a.x * s,
                a.x * a.z * k + a.y * s, a.y * a.z * k - a.x * s, c + a.z * a.z * k);
  }
  vec3 tPos, tLoc;
  mat3 tRot;
  float tK, tWater;
  bool tCull, tFine;
  vec2 tGrad;
  // what the river's water does to its colour where it is: what the water carries films whatever floats in it (silt,
  // clay, peat; in clear water what grows there, olive), the more the cloudier the water is; and the water sends its
  // own colour back up onto its underside
  void trashFilm(vec2 fuv) {
    vec3 sca = uScatter, ab = uAbsorb;
    if (uDyeN > 0) {
      vec4 dy = textureLod(uField3, fuv, 0.0) * step(vec4(0.5, 1.5, 2.5, 3.5), vec4(float(uDyeN)));
      float ds = dy.r + dy.g + dy.b + dy.a;
      if (ds > 0.002) {
        float dc = min(ds, 1.0);
        sca = mix(sca, (dy.r * uDyeSca[0] + dy.g * uDyeSca[1] + dy.b * uDyeSca[2] + dy.a * uDyeSca[3]) / ds, dc);
        ab = mix(ab, (dy.r * uDyeAbs[0] + dy.g * uDyeAbs[1] + dy.b * uDyeAbs[2] + dy.a * uDyeAbs[3]) / ds, dc);
      }
    }
    // (how cloudy: as the water's shader takes its light, its tint by its clarity and what is suspended in it)
    float ext = dot(ab, vec3(1.0 / 3.0)) * (2.2 / max(uClarity, 0.2)) + 0.22 * uSurf2.z, cloud = log(1.0 + 2.0 * ext);
    float top = max(max(sca.r, sca.g), max(sca.b, 1e-3)), turbid = smoothstep(0.3, 2.5, ext);
    vec3 hue = sca / top;
    // stained through, in the water's hue (white plastic beige in a muddy river, tea-coloured in a peaty one; in clear
    // water a little olive, what grows there): the cloudier, the more
    vec3 stain = mix(vec3(1.0, 0.86, 0.62), hue, 0.35 + 0.55 * turbid);
    vTStain = vec4(stain / max(max(stain.r, stain.g), stain.b), clamp(0.06 + 0.22 * cloud, 0.0, 0.7) * aC.z);
    // and a deposit of what it carries, laid on at its waterline (a scum line; mud, clay, peat)
    vTFilm = vec4(mix(vec3(0.147, 0.102, 0.058), hue * clamp(0.2 + 0.85 * top, 0.2, 0.6), 0.45 + 0.45 * turbid), clamp(0.2 + 0.25 * cloud, 0.0, 0.85) * aC.z);
    vTGlow = sca * 1.3 + hue * 0.2 * min(uSurf2.z, 2.0);
  }
  // where the piece is now, how it is turned, how large it is drawn. First only where it is: a piece out of the view,
  // or under a pixel, is worked out no further (tCull: its vertices put where nothing is drawn); one a few pixels
  // across is not rocked, crumpled or bent (tFine: a fold or a rock of it would be a tenth of a pixel)
  void trashItem() {
    // ACCRA: (its mode, and its kind with it: the far stand-in's; where its own shape takes over from the box, a
    // little further or nearer piece by piece, so no ring of them changes at once)
    float mode = aC.x - 4.0 * floor(aC.x * 0.25), seed = aA.w;
    tKind = int(aC.x * 0.25);
    #ifdef TRASH_COARSE
    uDims = uDimsK[tKind];
    #endif
    float tBand = uLod * (1.0 + 0.6 * fract(seed * 5.37));
    vec3 anchor;
    float air = 0.0, dive = 0.0, fade = 1.0, tum = 0.0, rough = 0.0, yawW;
    vec2 fuv;
    float reach = 0.5 * length(uDims * aS.xyz) * aB.w;
    ivec2 st;
    if (mode < 1.5) {
      int k = int(aA.x + 0.5);
      st = ivec2(k % uSimW, k / uSimW);
      vec4 P0 = texelFetch(uSimP0, st, 0);
      anchor = P0.xyz; tum = P0.w;
    } else anchor = vec3(aA.x, aA.z, aA.y);
    // (how far from its anchor it can be: a heap's member its place in the heap, spread as it is thrown, and pulled
    // under at a fall's foot; anything its size and its bobbing)
    float spread = mode < 1.5 ? 2.5 * length(aB.xyz) + 1.0 : 0.1, bound = reach + spread;
    vec3 v = (viewMatrix * vec4(anchor, 1.0)).xyz;
    float py = projectionMatrix[1][1], ps = reach * uRes.y * py;
    // ACCRA: (and one the other draw takes: the box under tBand pixels, its own shape over: by its largest and least)
    #ifdef TRASH_COARSE
    tCull = ps / max(length(v) - spread, 0.1) < 0.4 || ps / (length(v) + spread) >= tBand;
    #else
    tCull = ps / max(length(v) - spread, 0.1) < max(0.4, tBand);
    #endif
    // (out of the view: past a side of the frustum by more than its bound; a perspective view's only)
    if (projectionMatrix[2][3] < -0.5) {
      float px = projectionMatrix[0][0];
      tCull = tCull || v.z > bound || (px * abs(v.x) + v.z) * inversesqrt(px * px + 1.0) > bound || (py * abs(v.y) + v.z) * inversesqrt(py * py + 1.0) > bound;
    }
    if (tCull) return;
    if (mode < 1.5) {
      // drifting: its body, as the simulation left it
      vec4 S0 = texelFetch(uSimS0, st, 0), S1 = texelFetch(uSimS1, st, 0), P1 = texelFetch(uSimP1, st, 0);
      yawW = P1.x; air = floor(P1.y) / 255.0; dive = fract(P1.y); rough = P1.z;
      fade = S1.w;
      // ACCRA: moved on from where its last step left it for the time since, by its speed (along its way and across)
      // and its turn: stepped 30 times a second, drawn every frame. Not one in the air over a fall or under at its foot
      {
        float ag = uSimAge * (1.0 - step(1e-3, max(air, dive))), hd = P1.x + S1.x;
        vec2 hv = vec2(cos(hd), sin(hd));
        anchor.xz += (hv * S0.z + vec2(hv.y, -hv.x) * S0.w) * ag;
        yawW -= S1.y * ag;
      }
      fuv = vec2(S0.x / uFieldLen, P1.w);
      tWater = anchor.y;
    } else {
      tWater = aB.z;
      yawW = aC.y;
      fuv = aB.xy;
    }
    // (its place in its heap, spread as it is thrown, and how large it is on the screen there: too small to see,
    // drawn smaller and gone, never a speck that shimmers; none at the river's ends)
    float tb = max(air, dive);
    vec2 h2 = vec2(cos(yawW), sin(yawW));
    mat3 yaw = mat3(vec3(h2.x, 0.0, h2.y), vec3(0.0, 1.0, 0.0), vec3(-h2.y, 0.0, h2.x));
    vec3 off = mode < 1.5 ? vec3(aB.x, aB.z, -aB.y) : vec3(0.0);
    off.xz *= 1.0 + 1.5 * tb;
    tPos = anchor + yaw * off;
    tPos.y -= dive * (0.3 + 0.6 * fract(seed * 7.31));
    float px = ps / max(distance(tPos, cameraPosition), 0.1);
    // ACCRA: (the box or its own shape, as large as it is here)
    #ifdef TRASH_COARSE
    if (px >= tBand) { tCull = true; return; }
    #else
    if (px < tBand) { tCull = true; return; }
    #endif
    tK = aB.w * fade * smoothstep(0.4, 1.0, px);
    if (tK <= 0.0) { tCull = true; return; }
    tFine = px > 3.0;
    #ifdef TRASH_COARSE
    tFine = false;
    #endif
    // bobbing and rocking on the water: more where it is rough, less jammed in a heap that is caught, none stranded
    float bob = aC.w * (mode > 1.5 ? 0.45 : 1.0);
    tPos.y += bob * (0.01 + 0.025 * rough) * sin(uTime * (1.3 + 0.8 * seed) + seed * 23.0);
    mat3 rock = mat3(1.0);
    if (tFine) {
      float ra = bob * (0.05 + 0.09 * rough);
      rock = rotA(vec3(1.0, 0.0, 0.0), ra * sin(uTime * (0.9 + 0.6 * seed) + seed * 37.0)) * rotA(vec3(0.0, 0.0, 1.0), ra * sin(uTime * (1.1 + 0.5 * seed) + seed * 53.0));
    }
    // thrown over a fall and pulled under at its foot: tumbling, by the time it has spent so (never the clock times
    // how much: that spun it wildly as it began), and as it comes up again it turns back to lie as it lay (left at
    // whatever turn it had reached, a plank or a bag stood on end the whole way down the valley)
    mat3 tumble = mat3(1.0);
    if (tb > 0.0) {
      vec3 ax = normalize(vec3(sin(seed * 91.0), cos(seed * 53.0) + 0.3, sin(seed * 17.0 + 1.0)));
      tumble = rotA(ax, tum * (3.0 + 4.0 * fract(seed * 13.7)) * smoothstep(0.0, 1.0, tb));
    }
    // turned as its body is (a drifting one), or as it was laid (a caught one)
    tRot = yaw * rock * tumble * qMat(aQ);
    // its colours and finish by part; the water's film on it
    vTCol = aPart < 0.5 ? aK0.rgb : aPart < 1.5 ? aK1.rgb : aK2.rgb;
    vTMat = vec2(aK0.a, aPart > 0.5 && aPart < 1.5 ? aK1.a : aK2.a);
    trashFilm(fuv);
    vTDry = mode > 1.5 && aC.w < 0.5 ? 1.0 : 0.0;
  }
  // a point of its shape: its proportions; a sheet crumpled (three folds turned its own way), a stick bent
  vec3 trashLocal(vec3 p) {
    vec3 q = p * aS.xyz;
    tGrad = vec2(0.0);
    if (uShape.x > 0.0 && tFine) {
      float sd = aA.w * 97.0, a = aS.w * uShape.x;
      vec2 k1 = vec2(cos(sd), sin(sd)) * 26.0, k2 = vec2(cos(sd * 1.7 + 1.0), sin(sd * 1.7 + 1.0)) * 41.0, k3 = vec2(cos(sd * 2.3 + 2.0), sin(sd * 2.3 + 2.0)) * 63.0;
      float p1 = dot(k1, q.xz) + sd, p2 = dot(k2, q.xz) + sd * 1.3, p3 = dot(k3, q.xz) + sd * 2.1;
      q.y += a * (0.55 * sin(p1) + 0.3 * sin(p2) + 0.15 * sin(p3));
      tGrad = a * (0.55 * cos(p1) * k1 + 0.3 * cos(p2) * k2 + 0.15 * cos(p3) * k3);
    }
    if (uShape.y > 0.0 && tFine) {
      float L = 0.5 * uDims.x * aS.x, u = q.x / max(L, 1e-3);
      q.y += aS.w * uShape.y * L * (1.0 - u * u);
    }
    return q;
  }
  // ACCRA: a point of its shape: the far stand-in's box made the kind's size
  vec3 trashShape(vec3 p) {
    #ifdef TRASH_COARSE
    return uMidK[tKind] + p * uBoxK[tKind];
    #else
    return p;
    #endif
  }
  vec3 trashNormal(vec3 n) {
    vec3 m = normalize(n / aS.xyz);
    if (uShape.x > 0.0 && tFine) m = normalize(m - vec3(tGrad.x, 0.0, tGrad.y) * m.y);
    return tRot * m;
  }
`;

const FRAG = /* glsl */ `
  uniform vec3 uSkyCol;
  uniform vec3 uSunCol;
  uniform vec3 uSunDir;
  varying vec3 vTCol;
  varying vec2 vTMat;
  varying float vTWet;
  varying vec4 vTFilm;
  varying vec4 vTStain;
  varying vec3 vTGlow;
  varying float vTDry;
`;

/** the trash's material for a river's pieces of a kind: a standard one, its vertex shader placing them (VERT).
 *  ACCRA: `coarse` the far stand-in's (every kind at once, a box each) */
function trashMaterial(u: Record<string, THREE.IUniform>, coarse = false): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.5, metalness: 0 });
  if (coarse) m.defines = { TRASH_COARSE: '' };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT}`)
      // (a piece not seen: its vertices beyond the far plane, nothing more of the shader run for them)
      .replace('#include <beginnormal_vertex>', 'trashItem();\n  if (tCull) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }\n  tLoc = trashLocal(trashShape(position));\n  vec3 objectNormal = trashNormal(normal);')
      .replace('#include <begin_vertex>', 'vec3 transformed = tPos + tRot * (tLoc * tK);\n  vTWet = transformed.y - tWater;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG}`)
      // (wet where the water is or has just been: darker and glossier, a band round its waterline; filmed with what
      // the water carries, thickest at its waterline and under it, a crust dried pale on what is stranded)
      .replace('#include <color_fragment>', `#include <color_fragment>
  float tWet = smoothstep(0.035, 0.0, vTWet);
  float tFilm = vTFilm.a * mix(smoothstep(0.1, -0.005, vTWet), 0.7, vTDry);
  vec3 tFilmC = mix(vTFilm.rgb, vec3(dot(vTFilm.rgb, vec3(0.3, 0.5, 0.2))) * 1.6 + 0.04, 0.4 * vTDry);
  diffuseColor.rgb *= mix(vTCol * mix(vec3(1.0), vTStain.rgb, vTStain.a), tFilmC, tFilm) * (1.0 - 0.35 * tWet);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(mix(vTMat.x, vTMat.x * 0.45, tWet), 0.95, 0.6 * tFilm * vTDry);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  metalnessFactor = vTMat.y * (1.0 - tFilm);')
      // (the water's own colour, sent back up out of it onto what faces it near its surface: a muddy river lights the
      // underside of what floats on it brown, a milky one pale)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  {
    vec3 tN = inverseTransformDirection(normal, viewMatrix);
    float tUp = max(0.0, -tN.y) * smoothstep(0.4, 0.0, vTWet);
    totalEmissiveRadiance += diffuseColor.rgb * vTGlow * (uSkyCol + uSunCol * max(uSunDir.y, 0.0) * 0.5) * tUp * 0.9;
  }`);
  };
  m.customProgramCacheKey = () => (coarse ? 'river-trash-coarse' : 'river-trash');
  m.name = coarse ? 'river-trash-far' : 'river-trash';
  return m;
}

/** what the trash shares with the river's water: the clock, the frame's size (what is under a pixel), the sun and the
 *  sky's light (the water's colour sent back up) */
export interface TrashShared { uTime: THREE.IUniform; uRes: THREE.IUniform; uSunDir: THREE.IUniform; uSunCol: THREE.IUniform; uSkyCol: THREE.IUniform;
  /** ACCRA: pixels across from which a piece is drawn as its own shape (a box under: the far stand-in; 0 none) */
  uLod?: THREE.IUniform }

/** ACCRA: the far stand-in's shape: a box, its corners' normals out from its middle (lit as a rounded lump) */
let box: THREE.BufferGeometry | null = null;
function coarseBox(): THREE.BufferGeometry {
  if (box) return box;
  const p: number[] = [], n: number[] = [], r = 1 / Math.sqrt(3);
  for (let i = 0; i < 8; i++) { const x = i & 1 ? 1 : -1, y = i & 2 ? 1 : -1, z = i & 4 ? 1 : -1; p.push(x, y, z); n.push(x * r, y * r, z * r); }
  box = new THREE.BufferGeometry();
  box.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  box.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  box.setAttribute('aPart', new THREE.Float32BufferAttribute(new Float32Array(8), 1));
  box.setIndex([0, 2, 3, 0, 3, 1, 4, 5, 7, 4, 7, 6, 0, 1, 5, 0, 5, 4, 2, 6, 7, 2, 7, 3, 0, 4, 6, 0, 6, 2, 1, 3, 7, 1, 7, 5]);
  return box;
}

/** ACCRA: each kind's shape's middle and its half size (m), the box a little inside it (its corners past a round
 *  shape's edge: a box as large as a bottle's reads larger than it) */
let boxes: { mid: THREE.Vector3[]; half: THREE.Vector3[] } | null = null;
function kindBoxes(): { mid: THREE.Vector3[]; half: THREE.Vector3[] } {
  if (boxes) return boxes;
  const mid: THREE.Vector3[] = [], half: THREE.Vector3[] = [];
  TRASH_KINDS.forEach((_k, i) => {
    const g = shapeOf(i);
    if (!g.boundingBox) g.computeBoundingBox();
    const b = g.boundingBox!;
    mid.push(b.getCenter(new THREE.Vector3()));
    half.push(b.getSize(new THREE.Vector3()).multiplyScalar(0.5 * 0.88));
  });
  return (boxes = { mid, half });
}

/** a river's trash, drawn. `meshes`: all of them, to add to the scene; `drift`: those of what drifts (shown once the
 *  simulation has run); `owned`: its materials and geometries (the caller disposes them with the build); `view`: a
 *  frame's culling of what is caught, reach by reach */
export interface TrashDraw {
  meshes: THREE.Mesh[];
  drift: THREE.Mesh[];
  owned: { dispose(): void }[];
  /** ACCRA: a frame's culling, by distance as well: `cam` where the camera is, `pxs` the frame's height in pixels x
   *  its projection's [1][1] (a piece's size x pxs / distance: how many pixels across it is drawn), `lod` the pixels
   *  across from which a piece is its own shape (a box under: one draw for all), `ready` what drifts has been moved.
   *  Its own shape drawn only by the reaches near enough for it, the box only while any can be seen. Gives how far
   *  the nearest water in view is (m; Infinity: none). Nothing of it drawn, and no reach looked at, with all of it out
   *  of view or further than `far` (m) */
  view(frustum: THREE.Frustum, cam: THREE.Vector3, pxs: number, lod: number, ready: boolean, far?: number): number;
  /** ACCRA: how far off anything drifting can still be seen (m) */
  driftSeen(pxs: number): number;
}

/** a river's trash, drawn: a kind's pieces in two instanced draws, what drifts (all of it: the simulation moves it, so
 *  where it is in the buffer says nothing of where it is on the river) and what is caught (sorted along the river,
 *  only the run of reaches from the first in view to the last: the draw starts at the first, its instances read from
 *  there on). `sim`: where its drifting pieces are (trashSim.ts; null with none drifting); `water`: its water's
 *  uniforms (its colour, by reference, so its tint is the trash's at once) */
export function trashMeshes(t: TrashOut, shared: TrashShared, sim: TrashSimUniforms | null, water: Record<string, THREE.IUniform>): TrashDraw {
  const common: Record<string, THREE.IUniform> = {
    uTime: shared.uTime, uRes: shared.uRes, uSunDir: shared.uSunDir, uSunCol: shared.uSunCol, uSkyCol: shared.uSkyCol, uFieldLen: { value: t.info[4] },
    ...(sim ?? { uSimS0: { value: null }, uSimS1: { value: null }, uSimP0: { value: null }, uSimP1: { value: null }, uSimW: { value: 1 }, uSimAge: { value: 0 } }),
    uAbsorb: water.uAbsorb, uScatter: water.uScatter, uClarity: water.uClarity, uSurf2: water.uSurf2, uField3: water.uField3, uDyeN: water.uDyeN, uDyeAbs: water.uDyeAbs, uDyeSca: water.uDyeSca,
    uLod: shared.uLod ?? { value: 0 }, // ACCRA
  };
  const meshes: THREE.Mesh[] = [], drift: THREE.Mesh[] = [], owned: { dispose(): void }[] = [];
  const sphere = new THREE.Sphere(new THREE.Vector3(t.sphere[0], t.sphere[1], t.sphere[2]), t.sphere[3]);
  const nc = t.chunks.length / 4, spheres: (THREE.Sphere | null)[] = [];
  for (let c = 0; c < nc; c++) spheres.push(t.chunks[c * 4 + 3] < 0 ? null : new THREE.Sphere(new THREE.Vector3(t.chunks[c * 4], t.chunks[c * 4 + 1], t.chunks[c * 4 + 2]), t.chunks[c * 4 + 3]));
  // ACCRA: each reach's water (what drifts), and how near each reach is this frame (m; Infinity out of view)
  const nr = t.reaches.length / 4, waters: (THREE.Sphere | null)[] = [], near = new Float32Array(nc);
  for (let c = 0; c < nr; c++) waters.push(t.reaches[c * 4 + 3] < 0 ? null : new THREE.Sphere(new THREE.Vector3(t.reaches[c * 4], t.reaches[c * 4 + 1], t.reaches[c * 4 + 2]), t.reaches[c * 4 + 3]));
  const caught: { mesh: THREE.Mesh; at: (first: number) => THREE.InstancedBufferGeometry; drift: number; cut: Uint32Array; r: number }[] = [];
  const drifting: { mesh: THREE.Mesh; r: number; sd: number }[] = [];
  // ACCRA: all kinds' pieces in one buffer, one copy on the GPU: each kind's draws read from its own start in it, the
  // far stand-in all of it
  const fb = new THREE.InstancedInterleavedBuffer(t.f, TRASH_FLOATS), cb = new THREE.InstancedInterleavedBuffer(t.c, TRASH_BYTES);
  const pieces = (g: THREE.InstancedBufferGeometry, first: number) => {
    (['aA', 'aB', 'aC', 'aQ', 'aS'] as const).forEach((name, i) => g.setAttribute(name, new THREE.InterleavedBufferAttribute(fb, 4, first * TRASH_FLOATS + i * 4)));
    (['aK0', 'aK1', 'aK2'] as const).forEach((name, i) => g.setAttribute(name, new THREE.InterleavedBufferAttribute(cb, 4, first * TRASH_BYTES + i * 4, true)));
  };
  // ACCRA: (the largest piece of any kind, the largest drifting, how far a drifting one can be from its body: m)
  let seenR = 0, driftR = 0, spread = 0;
  for (const k of t.kinds) {
    const spec = TRASH[TRASH_KINDS[k.kind]];
    const mat = trashMaterial({
      ...common, uDims: { value: new THREE.Vector3(...spec.dims) },
      uShape: { value: new THREE.Vector2(spec.shape === 'sheet' ? 0.012 : 0, spec.shape === 'bend' ? 0.06 : 0) },
    });
    owned.push(mat);
    // (its own copy of the kind's shape, which its draws share, as they share its pieces' buffers: one copy of each on
    // the GPU. A buffer two geometries share is lost to both when one is disposed: all of them go with the build)
    const base = shapeOf(k.kind), index = base.getIndex()!.clone();
    const shape = ['position', 'normal', 'aPart'].map((name) => [name, base.getAttribute(name).clone()] as const);
    // (a geometry whose instances start at the kind's `first` piece: its attributes read that far into the buffers)
    const at = (first: number): THREE.InstancedBufferGeometry => {
      const g = new THREE.InstancedBufferGeometry();
      g.setIndex(index);
      for (const [name, a] of shape) g.setAttribute(name, a);
      pieces(g, k.base + first);
      g.boundingSphere = sphere.clone();
      owned.push(g);
      return g;
    };
    const mesh = (g: THREE.InstancedBufferGeometry, n: number, what: string): THREE.Mesh => {
      g.instanceCount = n;
      const m = new THREE.Mesh(g, mat);
      m.name = `river-trash-${TRASH_KINDS[k.kind]}-${what}`;
      // (it takes the sun's shadow; it casts none: the shadow map is drawn only when the sun moves)
      m.receiveShadow = true;
      m.castShadow = false;
      // (its culling is its own: the drifting's sphere is the river's, the caught's is each reach's, in view())
      m.frustumCulled = what === 'drifting';
      meshes.push(m);
      return m;
    };
    if (k.drift > 0) { const m = mesh(at(0), k.drift, 'drifting'); drift.push(m); drifting.push({ mesh: m, r: k.rd, sd: k.sd }); }
    if (k.n > k.drift) {
      const made = new Map<number, THREE.InstancedBufferGeometry>();
      const from = (first: number) => { let g = made.get(first); if (!g) { g = at(first); made.set(first, g); } return g; };
      caught.push({ mesh: mesh(from(k.drift), k.n - k.drift, 'caught'), at: from, drift: k.drift, cut: k.cut, r: k.rc });
    }
    seenR = Math.max(seenR, k.rc, k.rd);
    if (k.drift > 0) { driftR = Math.max(driftR, k.rd); spread = Math.max(spread, k.sd); }
  }
  // ACCRA: the far stand-in: every kind's pieces as boxes, one draw (its own culling: under tBand pixels, in view)
  const kb = kindBoxes();
  const farMat = trashMaterial({
    ...common, uShape: { value: new THREE.Vector2(0, 0) },
    uDimsK: { value: TRASH_KINDS.map((k) => new THREE.Vector3(...TRASH[k].dims)) }, uMidK: { value: kb.mid }, uBoxK: { value: kb.half },
  }, true);
  const farG = new THREE.InstancedBufferGeometry();
  const cbx = coarseBox();
  farG.setIndex(cbx.getIndex()!.clone());
  for (const name of ['position', 'normal', 'aPart']) farG.setAttribute(name, cbx.getAttribute(name).clone());
  pieces(farG, 0);
  farG.instanceCount = t.count;
  farG.boundingSphere = sphere.clone();
  const far = new THREE.Mesh(farG, farMat);
  far.name = 'river-trash-far';
  far.receiveShadow = true;
  far.castShadow = false;
  meshes.push(far);
  owned.push(farMat, farG);
  return {
    meshes, drift, owned,
    view(frustum: THREE.Frustum, cam: THREE.Vector3, pxs: number, lod: number, ready: boolean, limit = Infinity): number {
      // (all of it out of view or too far: nothing drawn)
      if (!frustum.intersectsSphere(sphere) || sphere.center.distanceTo(cam) - sphere.radius > limit) {
        for (const m of meshes) m.visible = false;
        return Infinity;
      }
      // (how near each reach of water in view is, and each reach of what is caught; the nearest of each)
      let dw = Infinity, dc = Infinity;
      for (let c = 0; c < nr; c++) {
        const sp = waters[c];
        if (sp && frustum.intersectsSphere(sp)) dw = Math.min(dw, Math.max(0, sp.center.distanceTo(cam) - sp.radius));
      }
      for (let c = 0; c < nc; c++) {
        const sp = spheres[c];
        near[c] = sp && frustum.intersectsSphere(sp) ? Math.max(0, sp.center.distanceTo(cam) - sp.radius) : Infinity;
        dc = Math.min(dc, near[c]);
      }
      // (a piece is drawn as its own shape from `lod` pixels across, a little more piece by piece: up to 1.6 x)
      const own = lod > 0 ? lod : 0.4;
      for (const q of drifting) q.mesh.visible = ready && dw < q.r * pxs / own + q.sd;
      for (const q of caught) {
        // (the run of reaches near enough for its largest piece to be its own shape)
        const reach = q.r * pxs / own + 0.2;
        let c0 = -1, c1 = -1;
        for (let c = 0; c < nc; c++) if (near[c] < reach) { if (c0 < 0) c0 = c; c1 = c; }
        const a = c0 < 0 ? 0 : q.cut[c0], b = c0 < 0 ? 0 : q.cut[c1 + 1];
        q.mesh.visible = b > a;
        if (b <= a) continue;
        const g = q.at(q.drift + a);
        if (q.mesh.geometry !== g) q.mesh.geometry = g;
        g.instanceCount = b - a;
      }
      far.visible = lod > 0 && (ready || !sim) && Math.min(dw, dc) < Math.min(limit, seenR * pxs / 0.4 + spread);
      return dw;
    },
    driftSeen(pxs: number): number { return driftR * pxs / 0.4 + spread; },
  };
}
