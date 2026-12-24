// The Adam people's eyes on the street (6 Dec 2026). The pack gives an eye only two classes, per vertex: the front of
// the ball within 32 degrees of straight ahead dark, the rest white (Adam street_pack.mjs), and on Adam's
// eyeballs (81 vertices at the near level) that read as a glassy blue-grey disc in a white ring, no iris, no pupil.
// Here the iris is drawn per pixel round each eyeball's centre, as Adam's own eyes are (Adam src/human/eyes.ts,
// the same sizes and colours, without the texture, the refraction and the clearcoat): the eyeball's centre and radius per
// body (humans/index.json `eyes`, tools/npc/people/scalpfit.py eyes), the gaze straight ahead.
//
// Cost (perf-gate): a vertex of an Adam person at the near and middle levels one uniform read and a compare (the eyes'
// vertices a subtraction more); a pixel of an eye about forty operations (no texture, no loop), every other pixel one
// compare. Nothing on the CPU, no memory but sixteen uniforms.
import * as THREE from 'three';

/** skeletons the eyes are held for (as src/hair/scalp.ts SKEL_FITS: the rig's, the Sketchfab people's, Adam's) */
export const EYE_SKELS = 16;
/** each skeleton's left eyeball (x > 0; the right one mirrored): centre and radius; radius 0 where it has none */
export const skelEyes = { value: Array.from({ length: EYE_SKELS }, () => new THREE.Vector4()) };
export function setSkelEyes(bodies: Record<string, { skel: number; eyes?: number[] }>): void {
  for (const b of Object.values(bodies)) if (b.eyes?.length === 4 && b.skel > 0 && b.skel < EYE_SKELS) skelEyes.value[b.skel].fromArray(b.eyes);
}
export function eyesUniforms(): Record<string, { value: unknown }> {
  return { uSkelEye: skelEyes };
}

/** In the vertex shader: whether a vertex of skeleton s at its rest place p is within k radii of an eyeball's centre
 *  (1.1: on the ball; the lashes lie further out, within 2), and its place from the centre, x away from the nose, y up, z
 *  the gaze; w 0 where not */
export const EYE_VERTEX_GLSL = /* glsl */ `
  uniform vec4 uSkelEye[${EYE_SKELS}];
  vec4 dmEye(vec3 p, int s, float k) {
    vec4 e = uSkelEye[s];
    vec3 d = vec3(abs(p.x) - e.x, p.y - e.y, p.z - e.z);
    return dot(d, d) < e.w * e.w * k * k ? vec4(d, 1.0) : vec4(0.0);
  }`;

/** In the fragment shader: an eye's colour at e (dmEye's place, interpolated: on the flat triangles of the ball, its
 *  direction from the centre is exact), the metres a pixel covers, the vertex's shade; out: the iris's share and the
 *  occlusion, for the roughness and the shine. Adam's: the iris 5.85 mm across the eyeball's front from the gaze, dark
 *  brown with radial fibres (gone before they are finer than a pixel), the collarette's warmer zone, the limbal ring, the
 *  pupil a third of it; the sclera a soft white, the occlusion under the upper lid and toward the corners */
export const EYE_FRAGMENT_GLSL = /* glsl */ `
  vec3 dmEyeColour(vec3 e, float foot, float shade, out float iris, out float ao) {
    vec3 n = normalize(e);
    float r = (e.z > 0.0 ? length(e.xy) : length(e)) / 0.00585;
    float w = max(0.04, foot / 0.00585);
    float a = atan(n.y, n.x);
    float fib = (sin(a * 41.0 + 2.0 * sin(a * 7.0)) + sin(a * 97.0 + 3.0 * sin(a * 13.0))) * (1.0 - smoothstep(0.0002, 0.0006, foot));
    vec3 ir = vec3(0.022, 0.0086, 0.004) * (1.0 + 0.18 * fib);
    ir = mix(ir, vec3(0.05, 0.022, 0.007), 0.6 * (1.0 - smoothstep(0.42, 0.56, r)));
    ir *= 1.0 - 0.7 * smoothstep(0.78, 1.0, r);
    ir = mix(ir, vec3(0.004), 1.0 - smoothstep(0.32 - w, 0.32 + w, r));
    iris = 1.0 - smoothstep(1.0 - w, 1.0 + w, r);
    vec3 scl = vec3(0.42, 0.39, 0.35) * (1.0 - 0.25 * smoothstep(0.3, 0.8, length(n.xy)));
    // (the lids cast no shadow this small: the ball's top under the upper lid, its bottom over the lower and its corners
    // darker, and shining less, or the lower lid's edge of the ball is a white line where it is seen at a grazing angle)
    ao = (1.0 - 0.5 * (1.0 - smoothstep(0.5, 0.86, n.z))) * (1.0 - 0.5 * smoothstep(0.1, 0.45, n.y)) * (1.0 - 0.45 * smoothstep(0.15, 0.45, -n.y));
    return mix(scl, ir, iris) * ao * shade;
  }`;
