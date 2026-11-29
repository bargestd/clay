import * as THREE from 'three';
import { neckGlsl, swingGlsl } from './swing';

/**
 * The cards view: the hair's geometry as it is built, without its textures. Every card is
 * a plain white polygon with its quads outlined, the head a pale mesh with its own
 * polygons outlined, on a dark backdrop: the way a modelling program shows a set of hair
 * cards. Strands show as plain ribbons, the body of a mass of hair as its mesh.
 */

/** GLSL: the vertex where gravity and the head's turn on the shoulders have put it (hair cards, the body of a mass of hair, and the skin of the neck). */
const swungPosition = /* glsl */ `
#if defined(SWING_CARDS) || defined(SWING_MASS)
${swingGlsl}
#elif defined(SWING_HEAD)
${neckGlsl}
#endif
#ifdef SWING_CARDS
attribute vec4 hSwing;
attribute vec4 hHeld;
attribute vec4 hRide;
attribute float hRest;
#endif
#ifdef SWING_MASS
attribute vec3 aRoot;
#endif
vec3 swungPosition() {
#ifdef SWING_CARDS
  float own, yaw;
  if (swings(hSwing.w)) return swingCard(position, hSwing, hHeld, hRide, hRest, own, yaw);
#endif
#ifdef SWING_MASS
  float share = massSwing(distance(position, aRoot)), yaw;
  if (swings(share)) return swingPoint(position, position - aRoot, uSwing.w * share, share, neckShare(aRoot), yaw);
#endif
#ifdef SWING_HEAD
  float yaw;
  return neckSkin(position, yaw);
#endif
  return position;
}
`;

/** What a material of this view draws, for how it moves, and the uniforms that takes. */
export interface Swung {
  of: 'cards' | 'mass' | 'head';
  uniforms: Record<string, THREE.IUniform>;
}
const SWUNG = { cards: 'SWING_CARDS', mass: 'SWING_MASS', head: 'SWING_HEAD' } as const;

/** Colours of the view (sRGB). */
export const CARD_VIEW = { backdrop: 0x000000, card: 0xf4f4f4, head: 0xc9ccd2, body: 0xdcdde2, line: 0x1c2075 };

/**
 * A plain material lit from the camera, flat per polygon (the normal comes from the
 * surface's own slope on screen, so it needs no normals and works for any mesh). Pushed
 * back a little in depth, so the outlines drawn over it do not flicker. `swing`: the
 * gravity response of what it draws ('cards': hair cards; 'mass': the body of a mass of
 * hair; 'head': the head, whose neck twists as it turns on the shoulders), with the
 * uniforms it reads.
 */
export function createClayMaterial(color: number, side: THREE.Side = THREE.DoubleSide, swing?: Swung): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'Clay',
    uniforms: { ...swing?.uniforms, uColor: { value: new THREE.Color(color) } },
    defines: swing ? { [SWUNG[swing.of]]: '' } : {},
    vertexShader: /* glsl */ `
      ${swungPosition}
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(swungPosition(), 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying vec3 vWorldPos;
      void main() {
        vec3 n = normalize(cross(dFdx(vWorldPos), dFdy(vWorldPos)));
        vec3 v = normalize(cameraPosition - vWorldPos);
        gl_FragColor = vec4(uColor * (0.5 + 0.5 * abs(dot(n, v))), 1.0);
        #include <colorspace_fragment>
      }`,
    side,
    polygonOffset: true,
    polygonOffsetFactor: 1.5,
    polygonOffsetUnits: 2,
  });
}

/** The material of the outlines. `swing`: what they are the outlines of (they move with it: hair cards, or the head). */
export function createLineMaterial(opacity = 1, swing?: Swung): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'Outline',
    uniforms: { ...swing?.uniforms, uColor: { value: new THREE.Color(CARD_VIEW.line) }, uOpacity: { value: opacity } },
    defines: swing ? { [SWUNG[swing.of]]: '' } : {},
    vertexShader: /* glsl */ `
      ${swungPosition}
      void main() {
        gl_Position = projectionMatrix * modelViewMatrix * vec4(swungPosition(), 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      void main() {
        gl_FragColor = vec4(uColor, uOpacity);
        #include <colorspace_fragment>
      }`,
    transparent: opacity < 1,
  });
}

/**
 * The outlines of the quads of a card mesh, as pairs of vertex indices. `index` holds the
 * cards' triangles, two per quad in the order the card builder writes them (a, d, b, b,
 * d, e: a–b across the card at one row, d–e at the next); `count` is how many indices to
 * read. The diagonal of each quad is left out, and an edge two quads share is drawn once.
 */
export function quadEdges(index: ArrayLike<number>, count: number): Uint32Array {
  const quads = Math.floor(count / 6);
  const out = new Uint32Array(quads * 8);
  let n = 0;
  for (let q = 0; q < quads; q++) {
    const i = q * 6;
    const a = index[i], d = index[i + 1], b = index[i + 2], e = index[i + 5];
    out[n++] = a;
    out[n++] = b;
    out[n++] = a;
    out[n++] = d;
    // The next quad across the same row starts at this one's far side: it draws that edge.
    if (!(q + 1 < quads && index[i + 6] === b && index[i + 7] === e)) {
      out[n++] = b;
      out[n++] = e;
    }
    // The quad under this one in the next row (one or two quads on) starts with this one's last row.
    let shared = false;
    for (let k = 1; k <= 2 && q + k < quads; k++) {
      if (index[(q + k) * 6] === d && index[(q + k) * 6 + 2] === e) shared = true;
    }
    if (!shared) {
      out[n++] = d;
      out[n++] = e;
    }
  }
  return out.subarray(0, n);
}

/**
 * The two shorter edges of every triangle of a mesh, as pairs of vertex indices. Where a
 * mesh was made of quads cut in two, the longest edge of each triangle is the cut, so
 * what is left is the outline of the quads.
 */
export function shortEdges(index: ArrayLike<number>, positions: ArrayLike<number>): Uint32Array {
  const out = new Uint32Array((index.length / 3) * 4);
  const len2 = (p: number, q: number) => {
    const x = positions[p * 3] - positions[q * 3], y = positions[p * 3 + 1] - positions[q * 3 + 1], z = positions[p * 3 + 2] - positions[q * 3 + 2];
    return x * x + y * y + z * z;
  };
  let n = 0;
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i], b = index[i + 1], c = index[i + 2];
    const ab = len2(a, b), bc = len2(b, c), ca = len2(c, a);
    if (ab >= bc && ab >= ca) {
      out[n++] = b; out[n++] = c; out[n++] = c; out[n++] = a;
    } else if (bc >= ca) {
      out[n++] = a; out[n++] = b; out[n++] = c; out[n++] = a;
    } else {
      out[n++] = a; out[n++] = b; out[n++] = b; out[n++] = c;
    }
  }
  return out;
}

/** Line segments over the vertices of an existing geometry (with its gravity response, where it has one). */
export function lineGeometry(of: THREE.BufferGeometry, pairs: Uint32Array, sphere: THREE.Sphere | null): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', of.getAttribute('position'));
  for (const name of ['hSwing', 'hHeld', 'hRide', 'hRest']) if (of.hasAttribute(name)) g.setAttribute(name, of.getAttribute(name));
  g.setIndex(new THREE.BufferAttribute(pairs, 1));
  g.boundingSphere = sphere;
  return g;
}
