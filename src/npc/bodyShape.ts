// Body types: spiderbench's bodyShape, as it is (src/world/npc/crowd.js, skinningGLSL): the rest pose reshaped before
// skinning, per bone group, so a heavy person is wider and deeper in the torso with a belly, thicker in the neck, arms
// and legs, and keeps the head's size. It reads the build from `iM.z` (girth = 0.8 + floor(iM.z) / 100) and the
// bones from `aSI` / `aSW`: the people's shader (src/npc/materials.ts) gives it those names.
// Copied by tools/npc/copy_bodyshape.py; do not edit here.
export const BODY_SHAPE = /* glsl */ `
    vec3 bodyShape(vec3 p) {
      float d = floor(iM.z) * 0.01 - 0.2;
      if (abs(d) < 0.004) return p;
      float wT = 0.0, wN = 0.0, wA = 0.0, wL = 0.0, wF = 0.0;
      for (int k = 0; k < 4; k++) {
        float w = aSW[k]; int b = int(aSI[k] + 0.5);
        if (b <= 2) wT += w; else if (b == 3) wN += w; else if (b >= 5 && b <= 10) wA += w;
        else if (b == 11 || b == 12 || b == 14 || b == 15) wL += w; else if (b == 13 || b == 16) wF += w;
      }
      float sx = p.x < 0.0 ? -1.0 : 1.0;
      float bz = p.z + 0.005, belly = exp(-pow((p.y - 1.04) / 0.13, 2.0)) * step(0.0, d);
      vec3 t = vec3(p.x * (1.0 + d), p.y, -0.005 + bz * (1.0 + d * (bz > 0.0 ? 1.0 + 1.4 * belly : 0.6)));
      vec3 n = vec3(p.x * (1.0 + 0.6 * d), p.y, p.z * (1.0 + 0.6 * d));
      vec3 a = vec3(sx * (0.2 + 0.16 * d) + (p.x - sx * 0.2) * (1.0 + 0.45 * d), p.y, p.z * (1.0 + 0.45 * d));
      float kl = smoothstep(0.12, 0.65, p.y);
      vec3 l = vec3(sx * (0.097 + 0.075 * d) + (p.x - sx * 0.097) * (1.0 + 0.85 * d * kl), p.y, p.z * (1.0 + 0.85 * d * kl));
      vec3 f = vec3(p.x + sx * 0.075 * d, p.y, p.z);
      return t * wT + n * wN + a * wA + l * wL + f * wF + p * max(0.0, 1.0 - wT - wN - wA - wL - wF);
    }
`;
