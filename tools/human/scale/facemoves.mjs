// How far a person's face moves on the screen at each of Adam's levels (Adam at scale, open item 1, 14 Dec 2026): the
// expressions' moves (expressions.json's shapes as each person's carry has them: per vertex a list of shape and move,
// figure.ts EXPR_GLSL) weighed by what a face is asked (each preset at 1, each viseme at 1, the blink, idle life's
// looks and breath, every ARKit shape alone at 1: spawn.ts faceTick's shapeWeights), against the face at rest (Neutral,
// what a held face falls back to), over the vertices each level draws (the pack's levels' `render`), and the eyeballs'
// turn by the looks (aEye's vertices about their centre). The largest move (mm) then in pixels at the tallest a person
// stands at that level on the screen (ladder.ts lines, the room either side) and at the tallest seen in a 60-person
// High crowd (the caps can push people down a level).
//   node tools/human/scale/facemoves.mjs [--people=8] [--port=4581] [--crowd=60] [--out=.cache/human-scale/facemoves.json]
import { writeFileSync, mkdirSync } from 'node:fs';
const ROOT = new URL('../../../', import.meta.url).pathname;
const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const people = Number(opt('people', '8')), port = Number(opt('port', '4581')), crowd = Number(opt('crowd', '60'));
const OUT = opt('out', ROOT + '.cache/human-scale/facemoves.json');
mkdirSync(OUT.replace(/\/[^/]*$/, ''), { recursive: true });
const { launchGpuBrowser } = await import(ROOT + 'tools/human/lib.mjs');
const { createServer } = await import(ROOT + 'node_modules/vite/dist/node/index.js');
process.env.HMR = '0';
const server = await createServer({ configFile: ROOT + 'tools/vite.human.config.ts', configLoader: 'native', logLevel: 'warn', server: { port, host: '127.0.0.1', strictPort: true, hmr: false } });
await server.listen();
const browser = await launchGpuBrowser({ uncapped: true });
const ready = async (page, n) => { for (;;) { const ok = await page.evaluate((n) => { const s = window.__street; return s && s.state.ready && s.people.length >= n; }, n).catch(() => false); if (ok) return; await page.waitForTimeout(500); } };
const result = { people: [], levels: {}, crowd: null };
try {
  // (1) the moves: people at a fixed level (not the ladder), so each keeps its expressions' table on the page
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => console.log('pageerror', String(e)));
  await page.goto(`http://127.0.0.1:${port}/street-life.html?panel=0&people=${people}&seed=7&sounds=0&pool=4&sharedfar=0&level=near`, { timeout: 900000 });
  await ready(page, people);
  await page.waitForTimeout(3000);
  const moves = await page.evaluate(async (R) => {
    const s = window.__street, X = await import('/src/human/expressions.ts').catch(() => import(`/@fs${R}src/human/expressions.ts`));
    const info = s.kit.topology.expressions, levels = s.kit.topology.levels ?? [];
    const names = info.shapes.map((x) => x.name);
    const sets = [];
    for (const p of Object.keys(info.presets)) sets.push([`preset ${p}`, X.askedWeights(info, { preset: p, intensity: 1, viseme: null, strength: 1, arkit: {}, clip: 'none' })]);
    for (const v of Object.keys(info.visemes)) sets.push([`viseme ${v}`, X.askedWeights(info, { preset: null, intensity: 1, viseme: v, strength: 1, arkit: {}, clip: 'talk' })]);
    sets.push(['blink', { eyeBlinkLeft: 1, eyeBlinkRight: 1 }]);
    sets.push(['breath', { breathe: 1, nostrilFlare: 0.3 }]);
    for (const n of names) if (info.shapes[names.indexOf(n)].kind === 'arkit') sets.push([`shape ${n}`, { [n]: 1 }]);
    const out = [];
    for (const p of s.people) {
      const f = p.h.figure, E = f.expr, g = f.geo, tex = E.uExprTex.value, data = tex.image?.data;
      if (!g || !data || data.length < 8) { out.push({ name: p.h.dna?.name ?? p.h.dna?.id, skipped: 'no table' }); continue; }
      const off = g.attributes.aExpr.array, pos = g.attributes.position.array, eye = g.attributes.aEye?.array;
      const nv = off.length / 2, age = p.h.dna?.body?.age ?? 30, stature = p.h.statureM ?? 1.7;
      const base = X.shapeWeights(info, X.askedWeights(info, { preset: null, intensity: 1, viseme: null, strength: 1, arkit: {}, clip: 'none' }), age);
      // (each level's drawn vertices)
      const drawn = { editor: null };
      for (const l of levels) { const m = new Uint8Array(nv); for (const r of l.render) m[r] = 1; drawn[l.name] = m; }
      const move = (w) => {
        const res = {};
        for (const lv of Object.keys(drawn)) res[lv] = { mm: 0, v: -1 };
        for (let v = 0; v < nv; v++) {
          const e0 = Math.round(off[2 * v]), en = Math.round(off[2 * v + 1]);
          if (!en) continue;
          let x = 0, y = 0, z = 0;
          for (let i = 0; i < en; i++) {
            const t = 8 * (e0 + i), sh = Math.round(data[t + 3]), k = w[sh] - base[sh];
            if (!k) continue;
            x += k * data[t]; y += k * data[t + 1]; z += k * data[t + 2];
          }
          const mm = 1000 * Math.hypot(x, y, z);
          for (const lv of Object.keys(drawn)) if ((!drawn[lv] || drawn[lv][v]) && mm > res[lv].mm) res[lv] = { mm, v };
        }
        return res;
      };
      const person = { name: p.h.dna?.name ?? p.h.dna?.id ?? null, age, stature, sets: {} };
      for (const [name, asked] of sets) person.sets[name] = move(X.shapeWeights(info, asked, age));
      // (the eyeballs: a look's turn at 1 about the eyeball's centre, its farthest vertex's move)
      if (eye) {
        let rMax = [0, 0];
        for (const sd of [0, 1]) {
          let cx = 0, cy = 0, cz = 0, n = 0;
          for (let v = 0; v < nv; v++) if (Math.round(eye[v]) === sd + 1) { cx += pos[3 * v]; cy += pos[3 * v + 1]; cz += pos[3 * v + 2]; n++; }
          if (!n) continue;
          cx /= n; cy /= n; cz /= n;
          for (let v = 0; v < nv; v++) if (Math.round(eye[v]) === sd + 1) rMax[sd] = Math.max(rMax[sd], Math.hypot(pos[3 * v] - cx, pos[3 * v + 1] - cy, pos[3 * v + 2] - cz));
        }
        const r = Math.max(...rMax);
        const deg = Math.max(...info.looks.map((l) => Math.abs(l.yawDeg) + Math.abs(l.pitchDeg)));
        person.eye = { radiusMm: 1000 * r, lookDegAt1: deg, lookMoveMm: 1000 * 2 * r * Math.sin((deg * Math.PI) / 360), saccadeMoveMm: 1000 * 2 * r * Math.sin((1.8 * Math.PI) / 360) };
        // (an eye vertex drawn at a level: the eyes' parts at each)
        person.eyeAt = {};
        for (const lv of Object.keys(drawn)) { let any = false; if (drawn[lv]) for (let v = 0; v < nv && !any; v++) if (eye[v] > 0.5 && drawn[lv][v]) any = true; else if (!drawn[lv]) any = true; person.eyeAt[lv] = drawn[lv] ? any : true; }
      }
      out.push(person);
    }
    return { out, levelNames: levels.map((l) => l.name) };
  }, ROOT);
  result.people = moves.out;
  await page.close();
  // (2) the heights each level's people stand at in a High crowd of `crowd` walking round the camera
  if (crowd > 0) {
    const pg = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
    await pg.goto(`http://127.0.0.1:${port}/street-life.html?panel=0&people=${crowd}&level=ladder&seed=7&sounds=0&pool=4&q=high`, { timeout: 900000 });
    await ready(pg, crowd);
    const seen = {};
    for (let i = 0; i < 60; i++) {
      await pg.waitForTimeout(1000);
      const snap = await pg.evaluate(() => {
        const s = window.__street, L = s.ladder, out = [];
        s.people.forEach((p, i) => { const px = L.px?.[s.people.indexOf(p)] ?? null; out.push([p.h.ladderLevel, p.h.ladderLow ? 1 : 0, px]); });
        return out;
      });
      for (const [lv, low, px] of snap) {
        if (px == null) continue;
        const k = `L${lv}${low ? ' low' : ''}`;
        const e = (seen[k] ??= { n: 0, min: Infinity, max: 0, all: [] });
        e.n++; e.min = Math.min(e.min, px); e.max = Math.max(e.max, px); e.all.push(px);
      }
    }
    for (const e of Object.values(seen)) { e.all.sort((a, b) => a - b); e.p50 = e.all[e.all.length >> 1]; e.p99 = e.all[Math.floor(0.99 * (e.all.length - 1))]; delete e.all; }
    result.crowd = seen;
    await pg.close();
  }
} finally {
  writeFileSync(OUT, JSON.stringify(result, null, 1));
  await browser.close();
  await server.close();
}
// (the summary: each level's worst move over the people, by what was asked, and in pixels)
const LINES = { near: [110 * 0.9, 200 * 1.12], middle: [35 * 0.9, 110 * 1.12], 'middle low': [35 * 0.9, 60 * 1.12], far: [8 * 0.9, 35 * 1.12] };
const lv = ['editor', 'close', 'near', 'middle', 'far'];
const worst = {};
for (const p of result.people) {
  if (!p.sets) continue;
  for (const [set, byLv] of Object.entries(p.sets)) for (const l of lv) {
    if (!byLv[l]) continue;
    const kind = set.split(' ')[0];
    const k = `${l}|${kind}`;
    const mmPerPx = (p.stature * 1000);
    if (!worst[k] || byLv[l].mm / p.stature > worst[k].rel) worst[k] = { rel: byLv[l].mm / p.stature, mm: byLv[l].mm, set, who: p.name ?? p.key, stature: p.stature, mmPerPx };
  }
}
console.log('largest face move a level (vs Neutral), and in pixels at the level\'s tallest (lines with room) / at the tallest seen in the crowd:');
for (const k of Object.keys(worst).sort()) {
  const [l] = k.split('|'), w = worst[k];
  const lines = l === 'middle' ? [LINES.middle, LINES['middle low']] : LINES[l] ? [LINES[l]] : [];
  const seen = result.crowd ? { near: result.crowd.L2, middle: result.crowd.L3, far: result.crowd.L4 }[l] : null;
  const px = (h) => ((w.mm / 1000) / w.stature) * h;
  console.log(`${k.padEnd(18)} ${w.mm.toFixed(2).padStart(6)} mm (${w.set}, ${w.who}, ${w.stature.toFixed(2)} m)  ` + lines.map((r) => `${px(r[1]).toFixed(2)} px at ${r[1].toFixed(0)}`).join(' / ') + (seen ? `  | crowd max ${seen.max.toFixed(0)} px: ${px(seen.max).toFixed(2)} px, p99 ${seen.p99.toFixed(0)}: ${px(seen.p99).toFixed(2)}` : ''));
}
const eyes = result.people.filter((p) => p.eye);
if (eyes.length) {
  const e = eyes.reduce((a, b) => (b.eye.lookMoveMm > a.eye.lookMoveMm ? b : a));
  console.log(`eyes: radius ${e.eye.radiusMm.toFixed(1)} mm, a look at 1 (${e.eye.lookDegAt1.toFixed(0)} deg) ${e.eye.lookMoveMm.toFixed(2)} mm, idle saccade (1.8 deg) ${e.eye.saccadeMoveMm.toFixed(2)} mm; drawn at: ${JSON.stringify(e.eyeAt)}`);
}
console.log('crowd heights (px) by level:', JSON.stringify(result.crowd));
