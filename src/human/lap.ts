// A skirt on the lap of somebody who sits (25 Dec 2026, the seats' session). A skirt is made on a woman who stands: its
// front hangs up to a third of a metre ahead of her thighs, and turned with them as they come up it stood over them like
// a board. Here the cloth is laid down before it is skinned: its front on the thighs, a little sunk between them, and
// gathered at the crease under the belly, its back on the seat, its sides drawn in and its hem over the knees; and each
// side goes with its own thigh from the crease on, the middle between the two: legs together, apart or crossed at the
// ankles carry it. (Not one thigh laid over the other: the upper one came through the middle. Nobody in a skirt is given
// those: tools/npc/seat_bake.mjs `narrow`.)
// Where it lies is in the standing body, whose joints are Adam's women's (2 cm between the shortest and the tallest).
// Worked out on the packs' skirts at the close and the near level; the levels past those have the skirt on the legs
// already. No data and no texture: about forty sums a vertex of a skirt whose wearer sits, one comparison for the rest.

/** GLSL: `lapOf(p, n, k)`: a skirt's vertex `p` and its normal (standing) laid on the lap; gives how much it goes with
 *  (the hips, the left thigh, the right thigh, the shins: the left's share in `n`'s place is `lapLeft`) and in `k` how
 *  far that takes the place of its own weights */
export const LAP_GLSL = /* glsl */ `
        float lapLeft = 0.0;
        vec4 lapOf(inout vec3 p, inout vec3 n, out float k) {
          const vec3 H = vec3(0.098, 0.846, 0.018), K = vec3(0.102, 0.463, 0.029);
          float L = H.y - K.y, t = (H.y - p.y) / L, ax = abs(p.x), z = p.z - H.z;
          k = 0.0;
          if (t < -0.7 || t > 1.8 || ax > 0.45) return vec4(0.0);
          float g = clamp(t, 0.0, 1.0), front = smoothstep(-0.09, 0.07, z), along = (K.z - H.z) * g, zz = z - along;
          lapLeft = smoothstep(-0.07, 0.07, p.x);
          if (t > 0.0) {
            // the lap's top, sunk between the thighs, and the seat's side of it; what is past either is pressed on it, the
            // cloth's two faces kept a hair apart
            float mid = max(1.0 - ax / H.x, 0.0);
            float top = 0.122 - 0.022 * g - 0.03 * mid * mid * g - 0.03 * smoothstep(1.0, 1.15, t), low = 0.1 - 0.045 * g + 0.03 * clamp(t - 1.0, 0.0, 1.0);
            float zf = zz > top ? top + (zz - top) * 0.06 : zz < -low ? (zz + low) * 0.06 - low : zz;
            if (t < 0.45) zf += (max(zf, top) - zf) * front;
            zf += 0.006 * clamp(n.z * 4.0, -1.0, 1.0);
            // (gathered: what hung over the top of the thighs starts where the belly ends)
            if (t < 0.45) p.y = H.y - L * mix(t, 0.36 + 0.2 * t, front);
            // (drawn in to the knee: left as wide as at the hip, its corners stood out past the knees)
            float out_ = ax - H.x, wide = 0.085 - 0.016 * g;
            if (out_ > wide) out_ = wide + (out_ - wide) * (0.28 - 0.22 * smoothstep(0.5, 1.0, t));
            // (its two faces kept apart at the sides too: they crossed there and showed as holes)
            p.x = (p.x < 0.0 ? -1.0 : 1.0) * (H.x + out_) + 0.004 * clamp(n.x * 4.0, -1.0, 1.0);
            p.z = H.z + along + zf;
            n = normalize(vec3(n.xy * (abs(zz) > 0.09 ? 0.4 : 1.0), n.z) + 1e-5);
          } else {
            // (from the waist to the hip joint what flares past the body goes in too, more the lower it is, to meet the lap's own sides and
            // back at the joint: left as it hangs standing, it stood out behind her like a balloon and came to a point at the hip)
            float s = smoothstep(-0.3, -0.04, t), over = max(ax - H.x - 0.085, 0.0), behind = max(-z - 0.1, 0.0);
            p.x -= sign(p.x) * over * 0.72 * s;
            p.z += behind * 0.8 * smoothstep(-0.7, -0.2, t);
            if (z > 0.0) p.y = H.y + max(-t * L, 0.122 * front);
          }
          k = t > -0.05 ? max(front, smoothstep(0.15, 0.45, t)) : 0.0;
          float leg = smoothstep(-0.02, 0.02, t), shin = smoothstep(0.95, 1.05, t);
          return vec4(1.0 - leg, leg * (1.0 - shin) * lapLeft, leg * (1.0 - shin) * (1.0 - lapLeft), leg * shin);
        }
        // a top worn out over what she or he sits in: from the waist down it stands a finger outside it (n: standing). Bent at the
        // hip the two came to one surface, and the trousers showed through the shirt's hem in teeth
        vec3 overLap(vec3 p, vec3 n) { return p + n * 0.012 * smoothstep(1.04, 0.94, p.y); }`;
