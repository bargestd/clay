// Passengers through Terminal 3's departures, on the traced plan. Service times are stand-ins chosen here, not measured at the airport.
(() => {
  const W = [[190, -104], [190, -76], [183, -49], [188, -31], [188, -11]], NAMES = ['Check-in', 'Passport control', 'Security'], SERVE = [110, 45, 22], SPEED = 1.3;
  const F = window.Flow = { rate: 625, open: [28, 13, 4], people: [], t: 0, debt: 0, waits: [[], [], []], done: 0 };
  const spot = (k, i) => { // the i-th place in stage k's queue: lanes to and fro, away from the desks
    const per = k === 0 ? 46 : 26, w = k === 0 ? 1.7 : 1.5, row = Math.floor(i / per), q = i % per, half = per / 2 * 1.0;
    return [W[k + 1][0] + (row % 2 ? half - q : q - half), W[k + 1][1] - 6 - row * w];
  };
  F.reset = () => { F.people = []; F.t = 0; F.debt = 0; F.waits = [[], [], []]; F.done = 0; };
  F.step = (dt) => {
    F.t += dt; F.debt += F.rate / 3600 * dt;
    while (F.debt >= 1) { F.debt--; F.people.push({ k: 0, s: W[0][0] + (Math.random() - .5) * 40, d: W[0][1], q: F.t, srv: 0, gate: Math.random() }); }
    for (let k = 0; k < 3; k++) {
      let busy = 0, i = 0; const line = [];
      for (const p of F.people) if (p.k === k) { if (p.srv > 0) { p.srv -= dt; if (p.srv <= 0) { p.k++; p.q = F.t; p.srv = 0; } else busy++; } else line.push(p); }
      for (const p of line) {
        if (busy < F.open[k] && F.t - p.q > 20) { p.srv = SERVE[k] * (.6 + Math.random() * .8); F.waits[k].push([F.t, F.t - p.q]); busy++; p.to = [W[k + 1][0] + (busy / F.open[k] - .5) * (k === 0 ? 90 : 50), W[k + 1][1]]; } else p.to = spot(k, i++);
      }
      while (F.waits[k].length && F.waits[k][0][0] < F.t - 900) F.waits[k].shift();
    }
    for (const p of F.people) {
      if (p.k === 3) p.to = [15 + p.gate * 346, -9 - (p.gate * 997 % 5)];
      const a = p.to[0] - p.s, b = p.to[1] - p.d, l = Math.hypot(a, b), m = Math.min(l, SPEED * dt); if (l > .01) { p.s += a / l * m; p.d += b / l * m; }
      if (p.k === 3 && F.t - p.q > 1500) { p.gone = true; F.done++; }
    }
    F.people = F.people.filter((p) => !p.gone);
  };
  F.say = () => NAMES.map((n, k) => { const w = F.waits[k], q = F.people.filter((p) => p.k === k && !(p.srv > 0)).length, m = w.length ? w.reduce((a, x) => a + x[1], 0) / w.length / 60 : 0; return { n, q, m, limit: Math.round(F.open[k] * 3600 / SERVE[k]) }; });
  F.at = W;
})();
