// The cut through the surf: Labadi's real sea bed (the game's own heights along x = 9000), waves shoaling, breaking, running in
// as bores and washing up the sand. Textbook rules, drawn 5 times taller than wide:
//   linear dispersion for the wave's length, energy flux for its growth, breaking where height reaches 0.78 of the depth,
//   Dally, Dean and Dalrymple's decay behind it, and a ballistic wash on the slope.
class Surf {
  constructor(cv) {
    this.cv = cv; this.c = cv.getContext('2d'); this.H = .8; this.T = 12; this.tide = 0; this.mode = 'bed'; this.t = 40; this.near = false; // mode: old (today's game), new (real swell, today's bed), bed (real swell, bed reshaped)
    const y = [-5495, -5480, -5460, -5440, -5420, -5400, -5390, -5380, -5370, -5360, -5350, -5340, -5330, -5320, -5310, -5305, -5300, -5295, -5290, -5285, -5265];
    const z = [-3.70, -3.46, -3.10, -2.74, -2.38, -2.04, -1.87, -1.70, -1.54, -1.39, -1.24, -.93, -.62, -.34, -.04, .2, .48, .76, 1.05, 1.17, 1.17];
    this.N = 461; this.dx = .5; this.bedNow = new Float64Array(this.N); this.bedNew = new Float64Array(this.N);
    for (let i = 0, k = 0; i < this.N; i++) { const Y = -5495 + i * .5; while (k < y.length - 2 && Y > y[k + 1]) k++; this.bedNow[i] = z[k] + (z[k + 1] - z[k]) * (Y - y[k]) / (y[k + 1] - y[k]); }
    // the proposed bed: a steep face, a terrace, a low bar, then today's again from 115 m out
    const s = [-40, -14, -9.5, 0, 9, 14, 24, 35, 50, 115], d = [-1.17, -1.17, -1.02, 0, 1.1, 1.22, 1.9, 1.45, 1.9, 2.44];
    for (let i = 0; i < this.N; i++) { const o = 184 - i * .5; if (o > 115) { this.bedNew[i] = this.bedNow[i]; continue; } let k = 0; while (k < s.length - 2 && o > s[k + 1]) k++; const u = (o - s[k]) / (s[k + 1] - s[k]), v = k > 2 ? u * u * (3 - 2 * u) : u; this.bedNew[i] = -(d[k] + (d[k + 1] - d[k]) * v); }
    this.make();
  }
  make() {
    const bed = this.bed = this.mode === 'bed' ? this.bedNew : this.bedNow, { N, dx } = this, w = 2 * Math.PI / this.T, g = 9.81; this.w = w; this.M = [.45, .6, .75, .9, 1.05, 1.2, 1.35]; this.phi = new Float64Array(N); const cg = new Float64Array(N), d = new Float64Array(N); let P = 0; this.sh = N - 1;
    for (let i = 0; i < N; i++) { const h = this.tide - bed[i]; if (h < .04 && this.sh === N - 1) this.sh = i; d[i] = Math.max(h, .04); let k = w / Math.sqrt(g * d[i]); for (let j = 0; j < 12; j++) { const th = Math.tanh(k * d[i]); k -= (g * k * th - w * w) / (g * th + g * k * d[i] * (1 - th * th)); } P += k * dx; this.phi[i] = P; const kh = k * d[i]; cg[i] = w / k * .5 * (1 + 2 * kh / Math.sinh(2 * kh)); }
    this.d = d; const L0 = g * this.T * this.T / 6.283185, cg0 = g * this.T / 12.56637;
    this.tab = this.M.map((m) => {
      const H = new Float64Array(N), br = new Float64Array(N), z = new Float64Array(N).fill(99), ty = new Float64Array(N), brk = []; let E = (this.H * m) ** 2 * cg0, on = false, at = 0, type = 0, b = 0;
      for (let i = 0; i < N; i++) {
        let h = Math.sqrt(E / cg[i]); const sl = Math.max(.004, (bed[Math.min(N - 1, i + 8)] - bed[Math.max(0, i - 8)]) / 8), xi = sl / Math.sqrt(Math.max(h, .05) / L0), ga = Math.min(1.1, Math.max(.6, 1.06 + .14 * Math.log(xi)));
        if (!on && i < this.sh && h > ga * d[i] && d[i] > .12) { on = true; at = i; const q = Math.min(1, Math.max(0, (xi - .3) / .6)); type = q * q * (3 - 2 * q); brk.push({ i, H: h, d: d[i], xi, type }); }
        if (on) { const st = .4 * d[i]; if (h > st) E -= Math.min(E * .4, .15 / d[i] * (E - st * st * cg[i]) * dx); h = Math.sqrt(E / cg[i]); if (h < .43 * d[i] && d[i] > .3) on = false; }
        b += ((on ? 1 : 0) - b) * (on ? .22 : .05); H[i] = Math.min(h, 1.1 * d[i]); br[i] = b; if (brk.length) z[i] = (i - at) * dx; ty[i] = type;
      } return { H, br, z, ty, brk };
    });
  }
  hash(n) { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); }
  mult(n) { const g = .92 + .28 * Math.sin(n * .9) * Math.sin(n * .37 + 1) + .22 * (this.hash(n) - .5); return Math.max(0, Math.min(5.999, (g - .45) / .15)); }
  /** the surface at sample i, and how much foam rides on it */
  at(i, t) {
    const f0 = (this.w * t - this.phi[i]) / 6.283185 + 100, n = Math.floor(f0), f = f0 - n, m = this.mult(n), a = Math.floor(m), b = m - a, A = this.tab[a], B = this.tab[a + 1], H = A.H[i] * (1 - b) + B.H[i] * b, h = this.d[i], near = b < .5 ? A : B;
    const br = A.br[i] * (1 - b) + B.br[i] * b, st = Math.min(1, H / (.78 * h)), w1 = .5 * (1 - .8 * Math.max(br * .97, st ** 3 * .8)), p = 1 + 2.4 * st, sm = (u) => u * u * (3 - 2 * u);
    let s; if (f < .5) { const u = Math.max(0, (f - .5 + w1) / w1); s = sm(u) ** (1 + st * (1 - br)); } else s = sm(1 - (f - .5) * 2) ** (p * .8 + br * .4);
    const dt = (f - .5) * this.T; return { e: this.tide + H * s - .32 * this.tab[3].H[i], foam: br * (dt >= -.12 ? Math.exp(-Math.max(0, dt) / 2.6) : 0), H, n, f, br, near };
  }
  draw(dt) {
    const cv = this.cv, k = Math.min(devicePixelRatio || 1, 2), W = Math.round(cv.clientWidth * k), Hh = Math.round(cv.clientHeight * k); if (cv.width !== W || cv.height !== Hh) { cv.width = W; cv.height = Hh; } this.t += dt; const t = this.t, c = this.c, N = this.N, narrow = cv.clientWidth < 620, cl = this.near, x0 = cl ? (narrow ? 158 : 134) : narrow ? 110 : 30, x1 = cl ? 206 : 226, X = (x) => (x - x0) / (x1 - x0) * W, vs = W / (x1 - x0) * (cl ? (narrow ? 1.7 : 2.6) : narrow ? 4 : 5), Y = (z) => Hh * (cl ? .56 : .46) - z * vs, fs = 13.5 * k;
    const g = c.createLinearGradient(0, 0, 0, Hh); g.addColorStop(0, '#b9ccd6'); g.addColorStop(1, '#e6e3d6'); c.fillStyle = g; c.fillRect(0, 0, W, Hh);
    const i0 = Math.max(0, Math.floor(x0 / this.dx) - 1), old = this.mode === 'old', S = []; let edge = this.sh;
    for (let i = i0; i < N; i++) { if (i > this.sh) break; if (old) { const f = this.w * 1.6 * t - this.phi[i] * 1.6; S.push({ e: Math.max(this.tide + .16 * Math.sin(f) + .07 * Math.sin(f * 2.3 + 1), this.bed[i]), foam: 0 }); } else { const q = this.at(i, t); q.e = Math.max(q.e, this.bed[i] + .01); S.push(q); } }
    // the wash: thrown up the slope by each bore, then falling back
    let run = 0, foamEdge = 0; if (!old) { const s = this.mode === 'bed' ? .1 : .055, ph = (this.w * t - this.phi[this.sh]) / 6.283185 + 100 - .5; for (let j = 0; j < 3; j++) { const n = Math.floor(ph) - j, ta = (ph - n) * this.T, m = this.mult(n), a = Math.floor(m), i = Math.max(0, this.sh - (this.mode === 'bed' ? 7 : 12)), hb = this.tab[a].H[i] * (1 - m + a) + this.tab[a + 1].H[i] * (m - a), u = 1.75 * Math.sqrt(9.81 * hb), r = u * ta - .5 * 9.81 * s * ta * ta * (ta > u / 9.81 / s ? .8 : 1); if (r > run) { run = r; foamEdge = ta < u / 9.81 / s ? 1 : .45; } } } else run = 1.2 + .7 * Math.sin(t * .5);
    const nr = Math.round(run / this.dx), e0 = S.length ? S[S.length - 1].e : 0; for (let j = 1; j <= nr && this.sh + j < N; j++) { const u = j / (nr + 1), b = this.bed[this.sh + j]; S.push({ e: Math.max(b + .1 * (1 - u) * Math.sqrt(1 - u) * Math.min(1, run / 3), b + (e0 - b) * Math.max(0, 1 - u * 3)), foam: old ? 0 : .5 * foamEdge * u }); } edge = Math.min(N - 1, this.sh + nr);
    // water
    c.beginPath(); c.moveTo(X(i0 * this.dx), Hh); S.forEach((q, j) => c.lineTo(X((i0 + j) * this.dx), Y(q.e))); c.lineTo(X(edge * this.dx), Hh); c.closePath(); const w = c.createLinearGradient(0, Y(1.2), 0, Y(-3.4)); if (old) { w.addColorStop(0, '#5fc3c4'); w.addColorStop(1, '#1f7f93'); } else { w.addColorStop(0, '#8fd2c4'); w.addColorStop(.45, '#4fb0ac'); w.addColorStop(1, '#2a7f8a'); } c.fillStyle = w; c.fill();
    // foam
    if (old) { c.fillStyle = '#fff'; for (let j = 0; j < S.length; j++) { const i = i0 + j, h = this.d[i]; if (h > .35 && h < 1.1 && this.hash(Math.floor(i / 5) + 3) > .45) c.fillRect(X(i * this.dx), Y(S[j].e) - 1.5 * k, X((i + 1) * this.dx) - X(i * this.dx) + 1, 4 * k); } } else for (let j = 0; j < S.length; j++) { const q = S[j]; if (q.foam < .03) continue; const x = X((i0 + j) * this.dx), th = Math.min(.55 * (q.H ?? .1), .5) * q.foam * vs; c.fillStyle = `rgba(255,255,255,${Math.min(1, .25 + q.foam)})`; { const x2 = x + W / (x1 - x0) * this.dx + .6, y2 = Y((S[j + 1] ?? q).e); c.beginPath(); c.moveTo(x, Y(q.e) - th * .12); c.lineTo(x2, y2 - th * .12); c.lineTo(x2, y2 + th * .63 + 2 * k); c.lineTo(x, Y(q.e) + th * .63 + 2 * k); c.fill(); } for (let b = 0; b < 3; b++) { const r = this.hash(j * 7 + b + Math.floor(t * 7) * .13); if (r < q.foam * .8) { c.beginPath(); c.arc(x + r * 4 * k, Y(q.e) - th * (.1 + .5 * r) + th * b * .4, (.8 + 2.4 * r) * k, 0, 7); c.fill(); } } }
    // the lip, while a crest goes over
    let tag = null; if (!old) for (let j = 2; j < S.length - 1; j++) { const q = S[j]; if (q.f === undefined || !(S[j - 1].f >= .5 && q.f < .5 && S[j - 1].n === q.n)) continue; const z = q.near.z[i0 + j], ty = q.near.ty[i0 + j], L = 5.5, x = X((i0 + j) * this.dx), y = Y(q.e), h = q.H * vs; if (q.H > .25 && (z < 22 || q.br > .3)) tag = { x, y, s: z < L + 1 ? (ty > .35 ? 'crashes' : 'spills over') : 'white water' }; if (z > L || h < 6 || ty < .08) continue; const u = Math.min(1, Math.max(0, (z + 1) / (L + 1))), f = h * (.18 + .62 * u) * (.35 + .65 * ty), dr = h * .85 * u * u; c.beginPath(); c.moveTo(x - h * .55, y + h * .06); c.quadraticCurveTo(x - h * .1, y - h * .12, x + f * .55, y - h * .02 + dr * .3); c.quadraticCurveTo(x + f, y + dr * .5, x + f * 1.06, y + dr + h * .1); c.quadraticCurveTo(x + f * .62, y + h * .14 + dr * .35, x + h * .05, y + h * .3); c.closePath(); c.fillStyle = '#b9cdae'; c.fill(); c.lineWidth = 2.4 * k; c.strokeStyle = '#fff'; c.beginPath(); c.moveTo(x + f * .3, y - h * .05); c.quadraticCurveTo(x + f, y + dr * .5, x + f * 1.06, y + dr + h * .1); c.stroke(); if (u > .6) { c.fillStyle = '#fffd'; for (let b = 0; b < 22; b++) { const r = this.hash(b + q.n), r2 = this.hash(b * 3 + q.n + 1), v = (u - .6) * 2.5; c.beginPath(); c.arc(x + f * 1.05 + (r - .35) * h * v * 1.4, y + dr + h * .15 - Math.sin(Math.min(1, v) * 2.6) * r2 * h * .8, (1 + 2.6 * r2) * k, 0, 7); c.fill(); } } }
    // sand
    c.beginPath(); c.moveTo(0, Hh); for (let i = i0; i < N; i++) c.lineTo(X(i * this.dx), Y(this.bed[i])); c.lineTo(W, Hh); c.closePath(); const s = c.createLinearGradient(0, Y(1.2), 0, Hh); s.addColorStop(0, '#d8bc8b'); s.addColorStop(.3, '#b99a6b'); s.addColorStop(1, '#8b7049'); c.fillStyle = s; c.fill();
    c.strokeStyle = '#6b4f2c'; c.lineWidth = 3 * k; c.beginPath(); this.wetTo = Math.max(edge, (this.wetTo ?? edge) - dt * .5); for (let i = this.sh - 4; i <= Math.min(N - 1, this.wetTo); i++) c.lineTo(X(i * this.dx), Y(this.bed[i]) + 1.5 * k); c.stroke();
    // someone 1.7 m tall on the dry sand, for scale
    let ip = this.sh; while (ip < N - 1 && this.bed[ip] < 1.0) ip++; ip = Math.min(N - 1, ip + (cl ? 14 : 16)); const px = X(ip * this.dx), py = Y(this.bed[ip]), ph = 1.7 * vs; c.fillStyle = '#2b2019'; c.beginPath(); c.arc(px, py - ph * .93, ph * .07, 0, 7); c.fill(); c.fillRect(px - ph * .075, py - ph * .84, ph * .15, ph * .4); c.fillRect(px - ph * .06, py - ph * .45, ph * .05, ph * .45); c.fillRect(px + ph * .01, py - ph * .45, ph * .05, ph * .45);
    // words
    c.font = `600 ${fs}px "Hanken Grotesk",system-ui,sans-serif`; c.textAlign = 'center'; c.fillStyle = '#1b2a2b'; const lab = (x, s) => { const w2 = c.measureText(s).width / 2 + 4 * k; c.fillText(s, Math.max(w2, Math.min(W - w2, x)), 24 * k); }; if (old) { c.textAlign = 'left'; c.fillText(narrow ? 'Swell passes through; foam by depth' : 'Swell passes straight through; foam is laid by depth, not by a wave', 12 * k, 24 * k); } else { const b = this.tab[3].brk, ib = b.length ? b[0].i * this.dx : 150; if (ib > x0 + 24) lab(X((x0 + ib) / 2), 'Grows'); lab(X(Math.max(ib, x0 + 4)), b.length > 1 ? 'First break' : 'Breaks'); if (b.length > 1) lab(X(b[b.length - 1].i * this.dx - 3), narrow ? 'Again' : 'Breaks again'); lab(X(this.sh * this.dx + 9), 'Wash'); if (tag && !narrow) { c.fillStyle = '#7b2d00'; c.fillText(tag.s, tag.x, Math.max(44 * k, tag.y - 16 * k)); } }
    c.textAlign = 'left'; c.fillStyle = '#fff'; c.font = `500 ${12.5 * k}px "Hanken Grotesk",system-ui,sans-serif`; for (const m of narrow ? [150, 200] : [50, 100, 150, 200]) { const q = Math.round(this.sh * this.dx) - m; void q; const z = -this.bed[Math.round(m / this.dx)]; if (z > .3) c.fillText(`${(z + this.tide).toFixed(1)} m deep`, X(m), Y(-z) + 18 * k); }
  }
  /** where the middle wave breaks, for the words beside it */
  facts() { return this.tab[3].brk.map((b) => ({ h: b.H, d: b.d, xi: b.xi, type: b.type, out: (this.sh - b.i) * this.dx })); }
}
window.Surf = Surf;
