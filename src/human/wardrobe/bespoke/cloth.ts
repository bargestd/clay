// Bespoke's cloth (ADR-0042): a top's rest drape, the cut let fall from its pins under gravity onto the body as cloth
// with a weight and a stiffness, so it hangs from the shoulders and the chest and lies along the arms. The cut is the
// pattern; this places it.
//
// XPBD in small steps (Macklin et al. 2016): each vertex a third of its triangles' area times the cloth's areal density;
// stretch hard; bending the signed dihedral angle of each pair of triangles toward flat (Bridson, Marino & Fedkiw 2003),
// its stiffness from the cloth's bending length c (Peirce's cantilever: B = c³ρg, each hinge's k = B·3|e|²/A over the
// two triangles' area A, discrete shells). Checked against Peirce's cantilever: a strip held flat droops within 10° of
// the 41.5° it should at twice c, at spacings of 8 and 16 mm. Geodesic tethers and a strain limit out from the pins keep
// it from sagging past its length (drape.rs's), their moves carried by the previous position too so they add no speed;
// the body's tangent planes, once a frame, with friction; the damping rises over the run's last half so it comes to
// rest where its forces balance. In TypeScript, not Rust, until the wasm is free to build (ADR-0042, Follow-ups).

/** the cloth's own numbers */
export interface ClothOptions {
  /** bending length, m (Peirce's: a fine jersey ~1 cm, a shirting ~2, a denim ~3.5) */
  c: number;
  /** areal density, kg/m² */
  rho?: number;
  /** each point at most this far from where the cut put it, m (the drape settles the cut, it doesn't remake it: free, a
   *  long sleeve crept 17 cm up the forearm into a bunch at the elbow) */
  within?: number;
  /** frames of 1/60 s, and steps a frame */
  frames?: number;
  substeps?: number;
  /** how much further off the body the body's panels (a top's front and back) fall than its sleeves, m (finish's) */
  lift?: number;
}

/** the solver's settings (the cloth's own in ClothOptions) */
export const CLOTH = {
  rho: 0.18, frames: 40, substeps: 8, passes: 2, damping: 0.02, friction: 0.6, muS: 0.8, muK: 0.5, slack: 0.01, speed: 1.5,
  anneal: 0.5, settle: 0.1, within: 0.04, g: 9.81,
};

/** the bending length at stiffness 0 and 1 (m): a stiffness s is SOFT·(STIFF/SOFT)^s, so its steps are even ratios
 *  (0.3 a jersey's ~1.5 cm, 0.5 a shirting's ~2.2, 0.75 a denim's ~3.6) */
export const BEND_SOFT = 0.008, BEND_STIFF = 0.06;
export const bendingLength = (stiffness: number) => BEND_SOFT * (BEND_STIFF / BEND_SOFT) ** Math.min(1, Math.max(0, stiffness));

/** the body's tangent planes under each point: hit takes its height and normal, 4 a point, NaN where none */
export type Planes = (x: Float64Array, hit: Float64Array) => void;

/** the cloth `rest` (x y z a point; tris 3 a triangle) let fall from `pinned`, kept `clearAt` off the planes (one for
 *  all, or a point's own); its places.
 *  `mirror`: each point's mirror across x = 0 (itself on the midline, −1 none), when the cut is its own mirror: the
 *  cloth then kept its own mirror each step. (Solved in one order, a tee's back buckled in a diagonal fold over the seat
 *  from one side only, and evened after into a dent at the small of the back) */
export function drapeCloth(rest: Float64Array, tris: ArrayLike<number>, pinned: Uint8Array, planes: Planes, clearAt: number | ArrayLike<number>, o: ClothOptions, mirror?: Int32Array | null): Float64Array {
  const C = { ...CLOTH, ...o };
  const n = rest.length / 3, nt = tris.length / 3;
  const X = rest;
  // masses: a third of each triangle's area, times ρ
  const mass = new Float64Array(n), area = new Float64Array(nt);
  for (let t = 0; t < nt; t++) {
    const a = 3 * tris[3 * t], b = 3 * tris[3 * t + 1], c = 3 * tris[3 * t + 2];
    const ux = X[b] - X[a], uy = X[b + 1] - X[a + 1], uz = X[b + 2] - X[a + 2], vx = X[c] - X[a], vy = X[c + 1] - X[a + 1], vz = X[c + 2] - X[a + 2];
    const A = 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
    area[t] = A;
    mass[a / 3] += A / 3; mass[b / 3] += A / 3; mass[c / 3] += A / 3;
  }
  const w = new Float64Array(n);
  for (let v = 0; v < n; v++) w[v] = pinned[v] ? 0 : 1 / Math.max(1e-9, mass[v] * C.rho);
  // the edges (each once) and the hinges (an edge two triangles share, and their far corners)
  const index = new Map<number, number>(), ea: number[] = [], eb: number[] = [], opp: number[] = [], eA: number[] = [];
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) {
    const a = tris[3 * t + k], b = tris[3 * t + (k + 1) % 3], c = tris[3 * t + (k + 2) % 3];
    const key = a < b ? a * n + b : b * n + a;
    let e = index.get(key);
    if (e === undefined) { e = ea.length; index.set(key, e); ea.push(a); eb.push(b); opp.push(c, -1); eA.push(0); }
    else if (opp[2 * e + 1] < 0) opp[2 * e + 1] = c;
    eA[e] += area[t];
  }
  const ne = ea.length;
  const LA = new Int32Array(ne), LB = new Int32Array(ne), LL = new Float64Array(ne);
  const deg = new Int32Array(n + 1);
  const dist = (a: number, b: number) => Math.hypot(X[3 * a] - X[3 * b], X[3 * a + 1] - X[3 * b + 1], X[3 * a + 2] - X[3 * b + 2]);
  const hinges: number[] = [], comp: number[] = [];
  const B = C.c ** 3 * C.rho * C.g;
  for (let e = 0; e < ne; e++) {
    LA[e] = ea[e]; LB[e] = eb[e]; LL[e] = dist(ea[e], eb[e]);
    deg[ea[e] + 1]++; deg[eb[e] + 1]++;
    if (opp[2 * e + 1] >= 0) { hinges.push(ea[e], eb[e], opp[2 * e], opp[2 * e + 1]); comp.push(Math.max(1e-12, eA[e]) / (B * 3 * LL[e] * LL[e])); }
  }
  const HI = Int32Array.from(hinges), HC = Float64Array.from(comp), nh = HC.length;
  // the neighbours, packed
  for (let v = 0; v < n; v++) deg[v + 1] += deg[v];
  const nbr = new Int32Array(deg[n]), fill = deg.slice(0, n);
  for (let e = 0; e < ne; e++) { nbr[fill[LA[e]]++] = LB[e]; nbr[fill[LB[e]]++] = LA[e]; }
  // geodesic distances out from the pins (Dijkstra), and each point's nearest pin
  const D = new Float64Array(n).fill(Infinity), from = new Int32Array(n).fill(-1);
  const hk = new Float64Array(2 * ne + n), hv = new Int32Array(2 * ne + n);
  let hn = 0;
  const hpush = (d: number, v: number) => {
    let i = hn++;
    while (i > 0) { const p = (i - 1) >> 1; if (hk[p] <= d) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; }
    hk[i] = d; hv[i] = v;
  };
  const hpop = () => {
    const d = hk[--hn], v = hv[hn];
    let i = 0;
    for (;;) { const l = 2 * i + 1, r = l + 1; let m = l; if (l >= hn) break; if (r < hn && hk[r] < hk[l]) m = r; if (hk[m] >= d) break; hk[i] = hk[m]; hv[i] = hv[m]; i = m; }
    hk[i] = d; hv[i] = v;
  };
  for (let v = 0; v < n; v++) if (pinned[v]) { D[v] = 0; from[v] = v; hpush(0, v); }
  while (hn) {
    const d = hk[0], v = hv[0];
    hpop();
    if (d > D[v]) continue;
    for (let i = deg[v]; i < deg[v + 1]; i++) { const u = nbr[i], nd = d + dist(u, v); if (nd < D[u]) { D[u] = nd; from[u] = from[v]; hpush(nd, u); } }
  }
  // the strain limit: each edge toward the pins, nearest the pins first (follow the leader)
  const order: number[] = [];
  for (let v = 0; v < n; v++) if (!pinned[v] && Number.isFinite(D[v])) for (let i = deg[v]; i < deg[v + 1]; i++) if (D[nbr[i]] < D[v]) order.push(v, nbr[i]);
  const lims = Array.from({ length: order.length / 2 }, (_, i) => i).sort((p, q) => D[order[2 * p]] - D[order[2 * q]]);
  const LMv = new Int32Array(lims.length), LMu = new Int32Array(lims.length), LMl = new Float64Array(lims.length);
  lims.forEach((i, k) => { LMv[k] = order[2 * i]; LMu[k] = order[2 * i + 1]; LMl[k] = dist(order[2 * i], order[2 * i + 1]) * (1 + C.slack); });

  const x = Float64Array.from(rest), prev = new Float64Array(3 * n), vel = new Float64Array(3 * n);
  const hit = new Float64Array(4 * n), pl = new Float64Array(6 * n), has = new Uint8Array(n), touch = new Uint8Array(n);
  const h = 1 / (60 * C.substeps), lam = new Float64Array(nh);
  // (a point and its mirror at their mean, across x = 0)
  const even = (q: Float64Array, a: number, b: number) => {
    const mx = a === b ? 0 : (q[a] - q[b]) / 2, my = (q[a + 1] + q[b + 1]) / 2, mz = (q[a + 2] + q[b + 2]) / 2;
    q[a] = mx; q[a + 1] = my; q[a + 2] = mz; q[b] = -mx; q[b + 1] = my; q[b + 2] = mz;
  };
  // (a move to t, carried by prev too: a constraint's correction that is no speed)
  const moveTo = (v: number, tx: number, ty: number, tz: number) => {
    const o3 = 3 * v;
    prev[o3] += tx - x[o3]; prev[o3 + 1] += ty - x[o3 + 1]; prev[o3 + 2] += tz - x[o3 + 2];
    x[o3] = tx; x[o3 + 1] = ty; x[o3 + 2] = tz;
  };
  for (let f = 0; f < C.frames; f++) {
    planes(x, hit);
    for (let v = 0; v < n; v++) {
      const hh = hit[4 * v];
      has[v] = !pinned[v] && Number.isFinite(hh) ? 1 : 0;
      if (!has[v]) continue;
      const nx = hit[4 * v + 1], ny = hit[4 * v + 2], nz = hit[4 * v + 3];
      pl[6 * v] = x[3 * v] - nx * hh; pl[6 * v + 1] = x[3 * v + 1] - ny * hh; pl[6 * v + 2] = x[3 * v + 2] - nz * hh;
      pl[6 * v + 3] = nx; pl[6 * v + 4] = ny; pl[6 * v + 5] = nz;
    }
    // (annealed: the damping rises over the run's last part to `settle`, so the cloth comes to rest where its forces
    // balance. A rest drape keeps the end, not the motion: undamped, half the points still moved at the speed cap)
    const ft = f / Math.max(1, C.frames - 1), damp = C.damping + Math.max(0, (ft - C.anneal) / (1 - C.anneal)) ** 2 * (C.settle - C.damping);
    for (let s = 0; s < C.substeps; s++) {
      for (let v = 0; v < n; v++) {
        if (!w[v]) continue;
        const o3 = 3 * v;
        vel[o3 + 1] -= C.g * h;
        prev[o3] = x[o3]; prev[o3 + 1] = x[o3 + 1]; prev[o3 + 2] = x[o3 + 2];
        x[o3] += vel[o3] * h; x[o3 + 1] += vel[o3 + 1] * h; x[o3 + 2] += vel[o3 + 2] * h;
      }
      // stretch, hard
      for (let pass = 0; pass < C.passes; pass++) for (let e = 0; e < ne; e++) {
        const a = 3 * LA[e], b = 3 * LB[e], wa = w[LA[e]], wb = w[LB[e]];
        if (wa + wb === 0) continue;
        const dx = x[a] - x[b], dy = x[a + 1] - x[b + 1], dz = x[a + 2] - x[b + 2], dl = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (dl < 1e-12) continue;
        const k = (dl - LL[e]) / (wa + wb) / dl;
        x[a] -= dx * wa * k; x[a + 1] -= dy * wa * k; x[a + 2] -= dz * wa * k;
        x[b] += dx * wb * k; x[b + 1] += dy * wb * k; x[b + 2] += dz * wb * k;
      }
      // the strain limit, out from the pins
      for (let k = 0; k < LMv.length; k++) {
        const b = 3 * LMv[k], a = 3 * LMu[k];
        const dx = x[b] - x[a], dy = x[b + 1] - x[a + 1], dz = x[b + 2] - x[a + 2], dl = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (dl > LMl[k]) { const q = LMl[k] / dl; moveTo(LMv[k], x[a] + dx * q, x[a + 1] + dy * q, x[a + 2] + dz * q); }
      }
      // bending: the signed dihedral angle toward flat, XPBD (λ from each step's start)
      lam.fill(0);
      for (let j = 0; j < nh; j++) {
        const i1 = HI[4 * j], i2 = HI[4 * j + 1], i3 = HI[4 * j + 2], i4 = HI[4 * j + 3];
        const w1 = w[i1], w2 = w[i2], w3 = w[i3], w4 = w[i4];
        if (w1 + w2 + w3 + w4 === 0) continue;
        const p1 = 3 * i1, p2 = 3 * i2, p3 = 3 * i3, p4 = 3 * i4;
        const ex = x[p2] - x[p1], ey = x[p2 + 1] - x[p1 + 1], ez = x[p2 + 2] - x[p1 + 2], el = Math.sqrt(ex * ex + ey * ey + ez * ez);
        // N1 = (x1 − x3) × (x2 − x3), N2 = (x2 − x4) × (x1 − x4)
        const ax = x[p1] - x[p3], ay = x[p1 + 1] - x[p3 + 1], az = x[p1 + 2] - x[p3 + 2], bx = x[p2] - x[p3], by = x[p2 + 1] - x[p3 + 1], bz = x[p2 + 2] - x[p3 + 2];
        const N1x = ay * bz - az * by, N1y = az * bx - ax * bz, N1z = ax * by - ay * bx;
        const cx = x[p2] - x[p4], cy = x[p2 + 1] - x[p4 + 1], cz = x[p2 + 2] - x[p4 + 2], dx = x[p1] - x[p4], dy = x[p1 + 1] - x[p4 + 1], dz = x[p1 + 2] - x[p4 + 2];
        const N2x = cy * dz - cz * dy, N2y = cz * dx - cx * dz, N2z = cx * dy - cy * dx;
        const q1 = N1x * N1x + N1y * N1y + N1z * N1z, q2 = N2x * N2x + N2y * N2y + N2z * N2z;
        if (el < 1e-12 || q1 < 1e-24 || q2 < 1e-24) continue;
        const r1 = 1 / Math.sqrt(q1), r2 = 1 / Math.sqrt(q2);
        const n1x = N1x * r1, n1y = N1y * r1, n1z = N1z * r1, n2x = N2x * r2, n2y = N2y * r2, n2z = N2z * r2;
        const sn = ((n1y * n2z - n1z * n2y) * ex + (n1z * n2x - n1x * n2z) * ey + (n1x * n2y - n1y * n2x) * ez) / el;
        const th = Math.atan2(sn, n1x * n2x + n1y * n2y + n1z * n2z);
        // its gradient: g3 = −|e| N1/q1, g4 = −|e| N2/q2, g1 = −(a N1/q1 + b N2/q2), g2 = c N1/q1 + d N2/q2
        const ie = 1 / el;
        const ta = ((x[p3] - x[p2]) * ex + (x[p3 + 1] - x[p2 + 1]) * ey + (x[p3 + 2] - x[p2 + 2]) * ez) * ie;
        const tb = ((x[p4] - x[p2]) * ex + (x[p4 + 1] - x[p2 + 1]) * ey + (x[p4 + 2] - x[p2 + 2]) * ez) * ie;
        const tc = ((x[p3] - x[p1]) * ex + (x[p3 + 1] - x[p1 + 1]) * ey + (x[p3 + 2] - x[p1 + 2]) * ez) * ie;
        const td = ((x[p4] - x[p1]) * ex + (x[p4 + 1] - x[p1 + 1]) * ey + (x[p4 + 2] - x[p1 + 2]) * ez) * ie;
        const m1x = N1x / q1, m1y = N1y / q1, m1z = N1z / q1, m2x = N2x / q2, m2y = N2y / q2, m2z = N2z / q2;
        const g1x = -ta * m1x - tb * m2x, g1y = -ta * m1y - tb * m2y, g1z = -ta * m1z - tb * m2z;
        const g2x = tc * m1x + td * m2x, g2y = tc * m1y + td * m2y, g2z = tc * m1z + td * m2z;
        const g3x = -el * m1x, g3y = -el * m1y, g3z = -el * m1z, g4x = -el * m2x, g4y = -el * m2y, g4z = -el * m2z;
        const alpha = HC[j] / (h * h);
        const den = alpha + w1 * (g1x * g1x + g1y * g1y + g1z * g1z) + w2 * (g2x * g2x + g2y * g2y + g2z * g2z) + w3 * (g3x * g3x + g3y * g3y + g3z * g3z) + w4 * (g4x * g4x + g4y * g4y + g4z * g4z);
        const dl = (-th - alpha * lam[j]) / den;
        lam[j] += dl;
        if (w1) { const k = w1 * dl; x[p1] += k * g1x; x[p1 + 1] += k * g1y; x[p1 + 2] += k * g1z; }
        if (w2) { const k = w2 * dl; x[p2] += k * g2x; x[p2 + 1] += k * g2y; x[p2 + 2] += k * g2z; }
        if (w3) { const k = w3 * dl; x[p3] += k * g3x; x[p3 + 1] += k * g3y; x[p3 + 2] += k * g3z; }
        if (w4) { const k = w4 * dl; x[p4] += k * g4x; x[p4 + 1] += k * g4y; x[p4 + 2] += k * g4z; }
      }
      // the tethers, the bound on the move, and the body
      for (let v = 0; v < n; v++) {
        if (!w[v]) continue;
        const o3 = 3 * v, u = from[v];
        if (u >= 0) {
          const a = 3 * u, dx = x[o3] - x[a], dy = x[o3 + 1] - x[a + 1], dz = x[o3 + 2] - x[a + 2], dl = Math.sqrt(dx * dx + dy * dy + dz * dz), lm = D[v] * (1 + C.slack);
          if (dl > lm) { const q = lm / dl; moveTo(v, x[a] + dx * q, x[a + 1] + dy * q, x[a + 2] + dz * q); }
        }
        if (C.within > 0) {
          const dx = x[o3] - rest[o3], dy = x[o3 + 1] - rest[o3 + 1], dz = x[o3 + 2] - rest[o3 + 2], dl = Math.sqrt(dx * dx + dy * dy + dz * dz);
          if (dl > C.within) { const q = C.within / dl; moveTo(v, rest[o3] + dx * q, rest[o3 + 1] + dy * q, rest[o3 + 2] + dz * q); }
        }
        touch[v] = 0;
        if (!has[v]) continue;
        const o6 = 6 * v, nx = pl[o6 + 3], ny = pl[o6 + 4], nz = pl[o6 + 5];
        const e = (x[o3] - pl[o6]) * nx + (x[o3 + 1] - pl[o6 + 1]) * ny + (x[o3 + 2] - pl[o6 + 2]) * nz;
        const clear = typeof clearAt === 'number' ? clearAt : clearAt[v];
        if (e >= clear) continue;
        // out to the clearance, its slide along the skin since the step's start held by friction (static, then kinetic)
        const depth = clear - e;
        let tx = x[o3] + nx * depth, ty = x[o3 + 1] + ny * depth, tz = x[o3 + 2] + nz * depth;
        const mx = tx - prev[o3], my = ty - prev[o3 + 1], mz = tz - prev[o3 + 2], mn = mx * nx + my * ny + mz * nz;
        const sx = mx - nx * mn, sy = my - ny * mn, sz = mz - nz * mn, sl = Math.sqrt(sx * sx + sy * sy + sz * sz);
        if (sl > 0) { const k = sl < C.muS * depth ? 1 : Math.min(1, (C.muK * depth) / sl); tx -= sx * k; ty -= sy * k; tz -= sz * k; }
        x[o3] = tx; x[o3 + 1] = ty; x[o3 + 2] = tz;
        touch[v] = 1;
      }
      for (let v = 0; v < n; v++) {
        if (!w[v]) continue;
        const o3 = 3 * v, keep = ((1 - damp) * (touch[v] ? C.friction : 1)) / h;
        let vx = (x[o3] - prev[o3]) * keep, vy = (x[o3 + 1] - prev[o3 + 1]) * keep, vz = (x[o3 + 2] - prev[o3 + 2]) * keep;
        const sp = Math.sqrt(vx * vx + vy * vy + vz * vz);
        if (sp > C.speed) { const q = C.speed / sp; vx *= q; vy *= q; vz *= q; }
        vel[o3] = vx; vel[o3 + 1] = vy; vel[o3 + 2] = vz;
      }
      if (mirror) for (let v = 0; v < n; v++) {
        const u = mirror[v];
        if (u < v || !w[v] || !w[u]) continue;
        even(x, 3 * v, 3 * u); even(vel, 3 * v, 3 * u);
      }
    }
  }
  return x;
}
