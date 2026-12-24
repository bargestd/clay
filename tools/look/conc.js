// The concrete look's checks in the game page (tools/look/ring.ts beside it): loaded in the page with
// `await import('/tools/look/conc.js')`, then window.K. Nothing is saved: the edits stay in the page.
const L = await import('/tools/look/ring.ts');
const A = window.__accra, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = (p, ms) => Promise.race([p, sleep(ms)]);
const st = () => A.editor.store.getState();
/** a frame that is not black (a hidden pane hands some over empty) */
const grab = async () => {
  const c = document.getElementById('c'), t = document.createElement('canvas'); t.width = 16; t.height = 10;
  const x = t.getContext('2d', { willReadFrequently: true });
  for (let i = 0; i < 60; i++) {
    const r = await new Promise((res) => requestAnimationFrame(() => {
      x.drawImage(c, 0, 0, 16, 10); const d = x.getImageData(0, 0, 16, 10).data; let s = 0;
      for (let k = 0; k < d.length; k += 4) s += d[k] + d[k + 1] + d[k + 2];
      res(s > 900 ? c.toDataURL('image/jpeg', 0.9) : null);
    }));
    if (r) return r;
  }
  return null;
};
const K = { L, sleep, grab, st,
  cam(v) { A.setFov?.(v.fov ?? 56.8);
    if (!A.game) { A.look(v.x, v.y, v.z - L.ground(v.x, v.y), v.hd, v.p); return; }
    A.game.o.free[0].set({ x: v.x, y: v.z, z: -v.y, yaw: -v.hd * Math.PI / 180, pitch: v.p * Math.PI / 180 }); },
  async settle(ms = 12000) { await sleep(500); await until(A.idle(ms), ms); await sleep(900); },
  async shoot(name, views, ms) {
    const done = [];
    for (const v of views) {
      K.cam(v); await K.settle(done.length ? Math.min(ms ?? 12000, 5000) : ms);
      const u = await grab();
      if (u) await fetch(`/__shot/${name}/${v.id}.jpg`, { method: 'POST', body: u });
      done.push(v.id + (u ? '' : ':black'));
    }
    A.setFov?.(); return done;
  },
  /** from (dx, dy, dz over the ground) to the point, `h` up */
  from(id, x, y, dx, dy, dz, h, fov) { const g = L.ground(x, y); return { ...L.toward(id, x + dx, y + dy, g + dz, x, y, g + h), fov }; },
  /** views of a footbridge in its own axes: [id, from u, v, height over the ground, to u, v, height over the ground, fov] */
  async fb(id, list) {
    const { FOOTBRIDGE_SITES } = await import('/src/roads/footbridges.gen.ts');
    const p = FOOTBRIDGE_SITES.find((q) => q.id === id), c = Math.cos(p.heading), s = Math.sin(p.heading);
    const at = (u, v) => [p.x + u * c - v * s, p.y + u * s + v * c];
    return list.map(([n, u, v, h, tu, tv, th, fov]) => {
      const [x, y] = at(u, v), [tx, ty] = at(tu, tv);
      return { ...L.toward(`${id.slice(3)}-${n}`, x, y, L.ground(x, y) + h, tx, ty, L.ground(tx, ty) + th), fov };
    });
  },
  /** the views every footbridge is looked at from: the air, each side, under and on the deck, every way up at its foot,
   *  from its side and along it, and the last support of each */
  async fbAll(id, deck = 6.4) {
    const { FOOTBRIDGE_SITES } = await import('/src/roads/footbridges.gen.ts');
    const p = FOOTBRIDGE_SITES.find((q) => q.id === id), [a, b] = p.main, m = (a + b) / 2, o = [];
    o.push(['air_top', m, 0.1, 85, m, 0, 0], ['air_l', m, 60, 40, m, 0, 3], ['air_r', m, -60, 40, m, 0, 3], ['air_a', a - 60, 25, 35, m, 0, 3], ['air_b', b + 60, -25, 35, m, 0, 3],
      ['far_l', m + 8, 150, 3, m, 0, 5], ['far_r', m - 8, -150, 3, m, 0, 5], ['road_l', m - 6, 32, 1.4, m, 0, deck], ['road_r', m + 6, -32, 1.4, m, 0, deck],
      ['under_a', m, 4, 1.8, a, 0, deck - 1], ['under_b', m, -4, 1.8, b, 0, deck - 1], ['under_up', m + 2, 0, 1.8, m + 9, 0, deck],
      ['deck_a', a + 1, 0, deck + 1.7, b, 0, deck + 0.8], ['deck_b', b - 1, 0.4, deck + 1.7, a, 0, deck + 0.8], ['rail', m, 4.5, deck + 1.6, m + 4, 0, deck + 0.3]);
    p.ways.forEach((w, k) => {
      const l = w.line, e = l[l.length - 1], f = l[l.length - 2], s = l[0], n = Math.hypot(e[0] - f[0], e[1] - f[1]) || 1, d = [(e[0] - f[0]) / n, (e[1] - f[1]) / n], q = `${w.kind}${k}`;
      const c = l[Math.floor(l.length / 2)], out = w.end ? 1 : -1;
      o.push([`${q}_foot`, e[0] + d[0] * 6 + d[1] * 2, e[1] + d[1] * 6 - d[0] * 2, 1.8, f[0], f[1], 3], [`${q}_out`, c[0] + out * 14, c[1], 2.2, c[0], c[1], 3], [`${q}_in`, c[0] - out * 13, c[1], 1.8, c[0], c[1], 3.5],
        [`${q}_top`, s[0] - d[0] * 3 - out * 3, s[1] - d[1] * 3, deck + 4, (s[0] + c[0]) / 2, (s[1] + c[1]) / 2, deck - 2]);
    });
    return K.fb(id, o);
  },
  /** a city building picked in the editor */
  async pick(key, i) {
    const m = await import('/src/editor/modules/buildings.tsx'), b = await import('/src/editor/blockData.ts');
    await b.blockBuildings(key); m.materialiseBuilding({ subject: { key, i } });
    const e = Object.values(st().entities).find((q) => q.kind === 'building' && q.data.block === key && q.data.i === i);
    st().select([e.id]); return e.id;
  },
  async set(id, data) { const s = st(); s.pushHistory('look check'); s.updateEntity(id, { data: { ...s.entities[id].data, ...data } }); await K.settle(); },
};
window.K = K;
export default K;
