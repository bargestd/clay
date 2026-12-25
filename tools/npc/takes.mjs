// What a capture needs before it is baked (mixamo_bake.mjs): a stretch of it that goes round without a step.
export const lerped = (a, b, w) => Object.fromEntries(Object.entries(a).map(([k, x]) => [k, { p: x.p.clone().lerp(b[k].p, w), q: x.q.clone().slerp(b[k].q, w) }]));
export const ease = (x) => { const u = Math.min(1, Math.max(0, x)); return u * u * (3 - 2 * u); };

/** a cycle of a take that begins within `from` and is `long` [least, most] frames: where it comes back nearest to itself, its
 *  last frames eased into the ones before its start */
export function cycle(mx, from, long, M = 10) {
  const K = ['LeftHand', 'RightHand', 'LeftForeArm', 'RightForeArm', 'Head', 'Spine2'], n = mx.n - 1, at = (i) => mx.frames[((i % n) + n) % n];
  let best = null;
  for (let i = from[0]; i <= from[1]; i++) for (let l = long[0]; l <= long[1]; l++) {
    let e = 0;
    for (const o of [-3, 0, 3]) for (const k of K) e += at(i + o)[k].p.distanceToSquared(at(i + l + o)[k].p);
    if (!best || e < best.e) best = { e, i, l };
  }
  const { i, l } = best, frames = [];
  for (let k = 0; k < l; k++) frames.push(k < l - M ? at(i + k) : lerped(at(i + k), at(i + k - l), ease((k - (l - M) + 1) / (M + 1))));
  console.log(`  a cycle from ${i}, ${l} frames, off by ${(Math.sqrt(best.e / 3 / K.length) * 0.94).toFixed(1)} cm`);
  return { rest: mx.rest, frames: [...frames, frames[0]], n: l + 1 };
}
