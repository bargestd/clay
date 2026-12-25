// The main character's hands closed round what they hold: a quad's grips, a jet ski's bars, a paddle, a tiller, a wheel (Kobina, 25 Dec 2026).
// His model came with his hands hanging half open and has no finger bones, so his fingers close in his own vertex shader, before his skinning, from his
// rest pose: each vertex of a hand has its place along the line of his knuckles, down his fingers and out from his palm; his four fingers bend at
// three joints each (the joints' places run from his first finger's to his little one's, which is shorter), his thumb swings over from its root and
// lies on them. Shut (1), a bar 28 mm across goes through the fist where wasm/accra-phys grip.rs has it (FIST, ACROSS: the same hand, the same frame),
// so what he holds is in his hand and not beside it.
//
// Measured on his own model (hero0.bin): his left hand, m, his rest pose's axes; the right one is its mirror (he is symmetric to a millimetre).
// Cost: on each of his vertices one test of a uniform while his hands are open; closed, two dot products more, and on his hands' (7,200 of 51,000 on
// High and Ultra, fewer on Low and Medium) six small turns. No texture, no attribute, no draw.
import * as THREE from 'three';

/** how closed his hands are (x his left, y his right; 0 .. 1 round what he holds, 2 a fist with nothing in it), which the game sets each frame from its snapshot (src/game/draw.ts, layout.rs S_GRIPS) */
export const heroGripUniform = { value: new THREE.Vector2(0, 0) };

/** `heroGrip(P, N, SI, SW)`: a rest pose's point and direction with his hand closed. (A..: along the knuckles from the first finger to the little one,
 *  down the hand, out of the palm; K the middle of the knuckles) */
export const HERO_GRIP_GLSL = /* glsl */ `
        uniform vec2 uHeroGrip;
        vec2 gTurn(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(p.x * c - p.y * s, p.x * s + p.y * c); }
        void heroGrip(inout vec3 P, inout vec3 N, vec4 SI, vec4 SW) {
          if (uHeroGrip.x + uHeroGrip.y <= 0.0) return;
          float l = dot(vec4(equal(floor(SI + 0.5), vec4(7.0))), SW), r = dot(vec4(equal(floor(SI + 0.5), vec4(10.0))), SW);
          float k = l > 0.5 ? uHeroGrip.x : r > 0.5 ? uHeroGrip.y : 0.0;
          if (k <= 0.0) return;
          // (g: nothing in it, the fist shut further, at the knuckles: bent more at the fingers' middle joints his skin tears by the first finger)
          float g = max(k - 1.0, 0.0);
          k = min(k, 1.0); k = k * k * (3.0 - 2.0 * k);
          float m = l > 0.5 ? 1.0 : -1.0;
          const vec3 A = vec3(0.72989, 0.14998, -0.66690), D = vec3(0.11072, -0.98869, -0.10117), O = vec3(-0.67453, 0.0, -0.73824), K = vec3(0.222, 0.852, 0.012);
          vec3 q = vec3(P.x * m, P.yz) - K, h = vec3(N.x * m, N.yz);
          // (p: along the knuckles, down the hand, out of the palm)
          vec3 p = vec3(dot(q, A), dot(q, D), dot(q, O)), n = vec3(dot(h, A), dot(h, D), dot(h, O));
          float u = p.x, s = p.y, t = p.z;
          float thumb = max(smoothstep(0.018, 0.030, -u) * smoothstep(0.010, 0.022, t) * (1.0 - smoothstep(0.036, 0.050, s)), smoothstep(0.034, 0.040, -u));
          // the fingers' joints, the last first, each about its own place
          float little = smoothstep(0.012, 0.045, u), f = (1.0 - thumb) * k;
          vec2 j1 = vec2(0.0, 0.001), j2 = vec2(0.040 - 0.012 * little, 0.018), j3 = vec2(0.061 - 0.019 * little, 0.042 - 0.007 * little);
          float a3 = (0.8 + 0.1 * g) * f * smoothstep(-0.007, 0.007, dot(vec2(s, t) - j3, vec2(0.65, 0.76)));
          float a2 = 1.2 * f * smoothstep(-0.008, 0.008, dot(vec2(s, t) - j2, vec2(0.75, 0.66)));
          float a1 = (0.6 + 0.35 * g) * f * smoothstep(-0.012, 0.012, s);
          p.yz = j3 + gTurn(p.yz - j3, a3); n.yz = gTurn(n.yz, a3);
          p.yz = j2 + gTurn(p.yz - j2, a2); n.yz = gTurn(n.yz, a2);
          p.yz = j1 + gTurn(p.yz - j1, a1); n.yz = gTurn(n.yz, a1);
          // the thumb: its end bent in, then from its root out over them and across
          float b = thumb * k, root = b * smoothstep(-0.065, -0.030, s), tip = 0.5 * b * smoothstep(-0.004, 0.010, s);
          p.yx = vec2(0.002, -0.040) + gTurn(p.yx - vec2(0.002, -0.040), tip); n.yx = gTurn(n.yx, tip);
          p.yz = vec2(-0.05, 0.030) + gTurn(p.yz - vec2(-0.05, 0.030), (0.42 + 0.1 * g) * root); n.yz = gTurn(n.yz, (0.42 + 0.1 * g) * root);
          p.yx = vec2(-0.05, -0.030) + gTurn(p.yx - vec2(-0.05, -0.030), (0.5 + 0.2 * g) * root); n.yx = gTurn(n.yx, (0.5 + 0.2 * g) * root);
          q = K + A * p.x + D * p.y + O * p.z; h = A * n.x + D * n.y + O * n.z;
          P = vec3(q.x * m, q.yz); N = vec3(h.x * m, h.yz);
        }`;
