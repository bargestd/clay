// The shapes of the Sketchfab people's heads (Kobina, 18 Oct 2026: face shapes, head width and height, the nose's shape,
// height and widths, the chin's height, width, protrusion and type, the philtrum, the cupid's bow, the mouth's corners),
// as GLSL that the people's shader (src/npc/materials.ts) and the editor's preview (src/editor/facePreview.ts) both
// include, so the two cannot differ. A face's numbers (src/npc/faces.ts) move each vertex of a head by smooth fields laid
// out from the head's landmarks (tools/npc/people/lowpoly.py landmarks: the man's and the woman's, in people.json), in
// the rest pose and before the skinning, so the face parts, the hair, the beards and a head load go with the skin they
// sit on. The vertex's normal goes through the fields too (their gradient, by differences: four evaluations a vertex).
// What is finer than the mesh, the philtrum's groove and a cleft chin, is a height drawn per pixel instead
// (`headBump`): the close level's vertices are 5 to 7 mm apart there, the groove 10 mm wide.
// Cost: the heads' vertices of the Sketchfab people only (a few hundred to a few thousand a person, at the near, middle
// and close levels), each about 4 x 150 operations; per pixel, the skin between the nose and the chin of those at the
// near and close levels, 3 x 30. Nothing on the CPU.

/** a face's texels in the faces' texture (src/npc/faces.ts: FACE_VEC4 a face, one row each). 0 to 2 are the face
 *  parts' (eyes, brows, lips, beard and make-up, colours); these are the head's */
export const HEAD_TEXEL0 = 3;
/** how many of a face's texels are the head's */
export const HEAD_TEXELS = 10;
/** the numbers a head's fields read: the head's texels, then the face parts' first two (the eyes' and lips' sizes) */
export const HEAD_Q = HEAD_TEXELS + 2;
/** vec4s of landmarks a head has (lowpoly.landmarks) */
export const HEAD_LMS = 8;
const LM = HEAD_LMS;

const f = (x: number) => (Number.isInteger(x) ? x.toFixed(1) : String(x));

/**
 * The GLSL: `faceAt(f, k)` (a face's k-th texel, from `uFaceTex`), `headLoad`, `headMorph` (a rest place's move),
 * `headMorphN` (and its normal's), `headBump` (the pixel's normal with the fine grooves). The landmarks are constants:
 * HEAD_LM[0..5] the man's, [6..11] the woman's.
 */
export function headGlsl(heads: { m: number[]; f: number[] }): string {
  const pad = (a: number[]) => [...a, ...Array(LM * 4).fill(0)].slice(0, LM * 4);
  const lm = [...pad(heads.m), ...pad(heads.f)];
  const vecs: string[] = [];
  for (let i = 0; i < LM * 2; i++) vecs.push(`vec4(${lm.slice(i * 4, i * 4 + 4).map(f).join(', ')})`);
  return /* glsl */ `
    uniform highp sampler2D uFaceTex;
    vec4 faceAt(int fi, int k) { return texelFetch(uFaceTex, ivec2(k, fi), 0); }
    // the heads' landmarks (lowpoly.py landmarks): the man's ${LM}, then the woman's
    const vec4 HEAD_LM[${LM * 2}] = vec4[${LM * 2}](${vecs.join(', ')});
    // the lowest a vertex the fields move can be, the man's and the woman's
    float headLow(bool woman) { return woman ? HEAD_LM[${LM + 5}].y : HEAD_LM[5].y; }
    void headLoad(int fi, bool woman, out vec4 L[${LM}], out vec4 Q[${HEAD_Q}]) {
      int b = woman ? ${LM} : 0;
      for (int i = 0; i < ${LM}; i++) L[i] = HEAD_LM[b + i];
      for (int i = 0; i < ${HEAD_TEXELS}; i++) Q[i] = faceAt(fi, ${HEAD_TEXEL0} + i);
      Q[${HEAD_TEXELS}] = faceAt(fi, 0); Q[${HEAD_TEXELS + 1}] = faceAt(fi, 1);
    }
    // the lower face's outline: a half width from w at its top to c at the chin, t 0 .. 1 down it, n how round
    float headOutline(float t, float w, float c, float n) { return c + (w - c) * pow(max(1.0 - pow(t, n), 0.0), 1.0 / n); }
    float hsq(float v) { return v * v; }
    // Q: (head width, head height, forehead, cheekbones), (jaw, jaw corners, lower face's length, nose length),
    // (nose top width, bottom width, bridge, hump), (tip lift, tip protrusion, chin height, chin width),
    // (chin protrusion mm, pointed (+) or square (-), cleft, double), (fleshy, crooked, philtrum height mm, philtrum
    // width mm), (philtrum depth mm, cupid's bow mm, corners' lift mm, corners' depth mm), (forehead height, slope,
    // brow ridge mm, fullness mm), (the beard's length mm and density, kept for the face library, drawn by nothing since 19 Nov 2026; the
    // temples' width; the lips' protrusion mm), (the temples' fullness mm, three spare), then the
    // face parts': (eye width, eye height, eyes raised m, brow thickness), (brows raised, brow arch, lip width, fullness)
    vec3 headMorph(vec3 p, vec4 L[${LM}], vec4 Q[${HEAD_Q}]) {
      float x = p.x, y = p.y, z = p.z, ax = abs(x);
      float ey = L[0].x, yM = L[0].y, yLt = L[0].z, yLb = L[0].w;
      float mw = L[1].x, zLip = L[1].y, yT = L[1].z, zT = L[1].w;
      float ySn = L[2].x, zSn = L[2].y, yN = L[2].z, yPg = L[2].w;
      float zPg = L[3].x, yS = L[3].y, yMe = L[3].z, zE = L[3].w;
      vec3 G = L[4].xyz; float top = L[4].w, xa = L[5].x;
      vec3 d = vec3(0.0);
      // where the head is: the chin and below fade out to the neck; at the back the head ends higher. The face is in
      // front of the ears and above the jaw line (from the chin back to the jaw's corner): below it is the neck
      float tz = smoothstep(zE - 0.05, zE, z);
      float head = smoothstep(mix(yM - 0.035, yMe - 0.03, tz), mix(yM + 0.005, yMe, tz), y);
      // (both over several centimetres: a change of shape over a narrow band showed as a crease along the jaw and in
      // front of the ear)
      // (the bands fade behind the ears and below the jaw line, so the face in front of them is all moved)
      float front = smoothstep(zE - 0.07, zE, z);
      float jl = yMe + (G.y - yMe) * clamp((zPg - z) / max(zPg - G.z, 1e-3), 0.0, 1.0);
      float face = front * smoothstep(jl - 0.1, jl + 0.004, y);
      // ---- its size: wider from the middle; taller from the chin (above the crown, what it carries goes up with it)
      d.x += (Q[0].x - 1.0) * x * head;
      d.y += (Q[0].y - 1.0) * max(min(y, top) - yMe, 0.0) * head;
      // ---- the forehead: taller above the brows (the crown and what it carries with it), leaning back, a brow ridge,
      // a fuller (bossed) forehead
      float yBr = ey + 0.016;
      d.y += (Q[7].x - 1.0) * clamp(y - yBr, 0.0, top - yBr) * head;
      d.z -= Q[7].y * 0.014 * clamp((y - yBr) / (top - yBr), 0.0, 1.0) * front * head;
      d.z += Q[7].z * 0.001 * exp(-hsq((y - (ey + 0.012)) / 0.008)) * (1.0 - smoothstep(0.045, 0.065, ax)) * front;
      d.z += Q[7].w * 0.001 * exp(-hsq((y - (ey + 0.04)) / 0.018) - hsq(x / 0.035)) * front;
      // ---- the face's shape: its width by height above the jaw's height (forehead, cheekbones, jaw); below it, the
      // outline from the jaw's width down to the chin's, a curve fitted to the head as made (lowpoly.py _outline) bent
      // towards a point or towards square by the jaw's corners, and the lower face's length
      float yF = ey + 0.035, yC = ey - 0.02, yJ = yM - 0.005;
      float s = Q[0].w;
      s += (Q[0].z - s) * smoothstep(yC, yF, y);
      s += (Q[1].x - s) * (1.0 - smoothstep(yJ, yC, y));
      s += (1.0 - s) * smoothstep(yF + 0.01, top, y);
      if (y < yJ + 0.013) {
        // (handed over from the widths above to the outline across 2.6 cm: at once, it showed as a crease across the cheeks.
        // Under the jaw line a point takes the jaw line's scale above it, so the underside stays on the jaw as it moves;
        // the curve is bent a little from the head's own, a square jaw from a V-shaped one would tear the mesh)
        float ye = 0.5 * (y + jl + sqrt(hsq(y - jl) + 0.0001));    // (a smooth max: a kink at the jaw line showed as a crease)
        float t = clamp((yJ - ye) / (yJ - yMe), 0.0, 1.0);
        float n0 = L[7].x, jc = Q[1].y;
        float n1 = jc >= 0.0 ? n0 + 0.9 * jc : max(1.0, n0 - 0.5 * -jc);
        float so = headOutline(t, L[6].z * Q[1].x, L[6].w * Q[3].w, n1) / max(headOutline(t, L[6].z, L[6].w, n0), 1e-3);
        s = mix(clamp(so, 0.75, 1.3), s, smoothstep(yJ - 0.013, yJ + 0.013, y));
      }
      d.x += (s - 1.0) * x * face * head;
      d.y -= (Q[1].z - 1.0) * max(yT - y, 0.0) * front * head;
      // ---- the temples: the sides of the head beside and above the eyes, wider or narrower (behind the eyes' outer
      // corners, so the eyes stay)
      d.x += (Q[8].z - 1.0) * x * exp(-hsq((y - (ey + 0.028)) / 0.024)) * smoothstep(L[5].z + L[6].x + 0.004, L[5].z + L[6].x + 0.028, ax) * front * head;
      // and how full they are: the hollow behind the eye socket's outer rim and above the cheekbone filled out or sunk
      // (along the head's side, a mound about 4 cm across)
      d.x += sign(x) * Q[9].x * 0.001 * exp(-hsq((y - (ey + 0.022)) / 0.02) - hsq((z - (L[5].w - 0.04)) / 0.022))
        * smoothstep(L[5].z + L[6].x, L[5].z + L[6].x + 0.02, ax) * head;
      // ---- the eyes: their width and height about their centres, and raised, the skin round them going with them (a
      // smaller eye left the face's hole for it showing)
      {
        vec4 E = Q[${HEAD_TEXELS}];
        vec2 o = vec2(x - (x >= 0.0 ? L[5].z : -L[5].z), y - ey);
        float we = (1.0 - smoothstep(1.0, 2.3, length(o / L[6].xy))) * smoothstep(L[5].w - 0.03, L[5].w - 0.01, z);
        d.x += (E.x - 1.0) * o.x * we;
        d.y += ((E.y - 1.0) * o.y + E.z) * we;
      }
      // ---- the nose: from its root (the nasion) to its wings and the subnasale, narrower at the root
      float tb = 1.0 - smoothstep(ySn, yN, y);
      float xl = xa + (0.008 - xa) * (1.0 - tb);
      float wN = smoothstep(ySn - 0.015, ySn + 0.001, y) * (1.0 - smoothstep(yN, yN + 0.012, y))
        * (1.0 - smoothstep(xl + 0.002, xl + 0.019, ax)) * smoothstep(zSn - 0.02, zSn - 0.006, z);
      d.y += (Q[1].w - 1.0) * (y - yN) * wN;
      d.x += ((Q[2].x - 1.0) * (1.0 - tb) + (Q[2].y - 1.0) * tb) * x * wN;
      float t = clamp((yN - y) / (yN - yT), 0.0, 1.0);
      float midl = exp(-hsq(x / 0.012));
      d.z += (Q[2].z * 0.016 * t * (1.0 - t) + Q[2].w * 0.0025 * exp(-hsq((t - 0.5) / 0.17))) * midl * wN;
      float wT = exp(-(hsq(y - yT) + 0.6 * x * x + 0.5 * hsq(z - zT)) / (0.011 * 0.011)) * wN;
      d.y += Q[3].x * 0.003 * wT;
      d.z += (Q[3].y * 0.004 - Q[3].x * 0.001) * wT;
      // ---- the chin: below the mentolabial sulcus, in front (its width is the outline's above)
      float wC = (1.0 - smoothstep(yS - 0.012, yS + 0.002, y)) * smoothstep(zPg - 0.05, zPg - 0.015, z) * (1.0 - smoothstep(0.025, 0.05, ax)) * head;
      d.y += (Q[3].z - 1.0) * (y - yS) * wC;
      float bot = 1.0 - smoothstep(yMe, yPg, y);
      d.x -= Q[4].y * 0.15 * bot * x * wC;
      d.z += Q[4].x * 0.001 * wC * smoothstep(yMe - 0.005, yMe + 0.01, y);
      d.y -= Q[4].y * 0.003 * (exp(-hsq(x / 0.012)) - 0.5) * wC * bot;
      d.z += Q[5].x * 0.0025 * exp(-hsq((y - yPg) / 0.014) - hsq(x / 0.02)) * wC;
      float sub = exp(-hsq((y - (yMe - 0.012)) / 0.012)) * smoothstep(zPg - 0.07, zPg - 0.035, z) * (1.0 - smoothstep(zPg - 0.02, zPg, z)) * (1.0 - smoothstep(0.03, 0.06, ax));
      float db = Q[4].w + 0.3 * Q[5].x;
      d.y -= db * 0.008 * sub;
      d.z += db * 0.006 * sub;
      d.x += Q[5].y * 0.006 * wC;
      // ---- the mouth: the philtrum's height moves it, the cupid's bow (its peaks over the philtrum's columns), the corners
      float lat = 1.0 - smoothstep(mw + 0.004, mw + 0.02, ax);
      float fz = smoothstep(zLip - 0.035, zLip - 0.02, z);
      // (the lips' width and fullness about the mouth's middle, the skin round them going with them; fuller, further out)
      {
        vec4 M = Q[${HEAD_TEXELS + 1}];
        vec2 o = vec2(x, y - yM);
        float r = length(o / vec2(mw, 0.5 * (yLt - yLb)));
        float wl = (1.0 - smoothstep(1.0, 2.6, r)) * fz;
        d.x += (M.z - 1.0) * o.x * wl;
        d.y += (M.w - 1.0) * o.y * wl;
        d.z += (M.w - 1.0) * 0.0025 * (1.0 - smoothstep(0.6, 1.05, r)) * fz;
        // (and the mouth forward or back, the skin round it with it)
        d.z += Q[8].w * 0.001 * (1.0 - smoothstep(1.0, 2.6, r)) * fz;
      }
      float wMo = (1.0 - smoothstep(yLt, ySn - 0.001, y)) * smoothstep(yS - 0.002, yLb, y) * lat * fz;
      d.y -= Q[5].z * 0.001 * wMo;
      float h = 0.0005 * Q[5].w;
      float bow = exp(-hsq((ax - h) / 0.0035)) - 0.8 * exp(-hsq(x / 0.0025));
      float wB = (y < yLt ? clamp((y - yM) / (yLt - yM), 0.0, 1.0) : 1.0 - smoothstep(yLt, yLt + 0.003, y)) * lat * fz;
      d.y += Q[6].y * 0.001 * bow * wB;
      float wK = exp(-(hsq(ax - mw) + hsq(y - yM)) / (0.006 * 0.006)) * fz;
      d.y += Q[6].z * 0.001 * wK;
      d.z -= Q[6].w * 0.001 * wK;
      return d;
    }
    // the move, and the normal through it: n - (dD/dp)^T n, the gradient by differences of a millimetre
    vec3 headMorphN(vec3 p, vec3 n, vec4 L[${LM}], vec4 Q[${HEAD_Q}], out vec3 nOut) {
      vec3 d0 = headMorph(p, L, Q);
      vec3 jx = (headMorph(p + vec3(0.001, 0.0, 0.0), L, Q) - d0) * 1000.0;
      vec3 jy = (headMorph(p + vec3(0.0, 0.001, 0.0), L, Q) - d0) * 1000.0;
      vec3 jz = (headMorph(p + vec3(0.0, 0.0, 0.001), L, Q) - d0) * 1000.0;
      vec3 m = n - vec3(dot(jx, n), dot(jy, n), dot(jz, n));
      nOut = dot(m, m) > 1e-12 ? normalize(m) : n;
      return d0;
    }
    // the fine grooves, a height along the face's front (m): the philtrum's (its columns a little raised), a cleft chin
    float headFine(vec3 p, vec4 L[${LM}], vec4 Q[${HEAD_Q}]) {
      float x = p.x, y = p.y, z = p.z, ax = abs(x);
      float yLt = L[0].z, zLip = L[1].y, ySn = L[2].x, yPg = L[2].w, zPg = L[3].x, yS = L[3].y;
      float fz = smoothstep(zLip - 0.035, zLip - 0.02, z);
      float h = 0.0005 * Q[5].w;
      float prof = -exp(-hsq(hsq(x / h))) + 0.45 * exp(-hsq((ax - h) / (0.35 * h)));
      float wPh = smoothstep(yLt - 0.001, yLt + 0.003, y) * (1.0 - smoothstep(ySn - 0.004, ySn, y)) * fz;
      float H = Q[6].x * 0.001 * prof * wPh;
      float wc = (1.0 - smoothstep(yS - 0.012, yS + 0.002, y)) * smoothstep(zPg - 0.03, zPg - 0.01, z);
      H -= Q[4].z * 0.0018 * exp(-hsq(x / 0.0035) - hsq((y - yPg) / 0.011)) * wc;
      return H;
    }
    // a pixel's normal with the grooves (Mikkelsen's bump mapping of an unparametrised surface): rest its rest place,
    // dRx, dRy its screen derivatives, dVx, dVy the view position's (all taken outside any branch)
    vec3 headBump(vec3 n, vec3 rest, vec3 dRx, vec3 dRy, vec3 dVx, vec3 dVy, float faceDir, vec4 L[${LM}], vec4 Q[${HEAD_Q}]) {
      float h0 = headFine(rest, L, Q);
      vec2 g = vec2(headFine(rest + vec3(0.0004, 0.0, 0.0), L, Q) - h0, headFine(rest + vec3(0.0, 0.0004, 0.0), L, Q) - h0) / 0.0004;
      if (dot(g, g) < 1e-8) return n;
      float hx = dot(g, dRx.xy), hy = dot(g, dRy.xy);
      vec3 r1 = cross(dVy, n), r2 = cross(n, dVx);
      float det = dot(dVx, r1) * faceDir;
      vec3 grad = sign(det) * (hx * r1 + hy * r2);
      vec3 m = abs(det) * n - grad;
      return dot(m, m) > 1e-20 ? normalize(m) : n;
    }
    // the box the grooves are in (a quick test before the work)
    bool headFineHere(vec3 p, vec4 L[${LM}]) {
      return abs(p.x) < 0.03 && p.y > L[3].z - 0.01 && p.y < L[2].x + 0.002 && p.z > L[3].x - 0.035;
    }
  `;
}
