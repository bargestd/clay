// tools/swim/withpage.sh node tools/swim/shots.mjs <low|medium|high|ultra> <act:view@s,view@s...> [...] [--waves=0.8] [--out=60] [--along=] [--lagoon] [--name=x] [--qset=] [--limit=] [--balls] [--again]
// The person in the water, shot on playground/shore.html as the page runs (src/playground/shoreSwim.ts): each act's pictures side by side on one
// sheet, docs/screens/look/swim/<name>-<act>.jpg. A view: game (the game's own eye), side, left, front, back, over, near, far, carside, carback, carfront, and with `-` before it from under the
// surface; `@s` seconds after the keys were first pressed.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createServer } from 'vite';
import { ROOT } from '../lib.mjs';
const { chromium } = createRequire(new URL('../../package.json', import.meta.url).pathname)('playwright');
const [Q = 'high', ...rest] = process.argv.slice(2), arg = (k, d) => rest.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const acts = rest.filter((a) => !a.startsWith('--')).map((a) => { const [id, l] = a.split(':'); return { id, shots: (l ?? 'side@2,game@2.4').split(',').map((s) => { const [v, t] = s.split('@'); return { v, t: Number(t ?? 1) }; }) }; });
const dir = new URL('../../docs/screens/look/swim/', import.meta.url).pathname; mkdirSync(dir, { recursive: true });
// (its own server inside it, as swimgame.mjs has: :5403 is up only while another session keeps it)
const vite = await createServer({ root: ROOT, configFile: join(ROOT, 'tools/vite.shore.config.ts'), cacheDir: 'node_modules/.vite-swim-shore', logLevel: 'error', optimizeDeps: { entries: ['playground/shore.html'] }, server: { port: 0, strictPort: false, host: '127.0.0.1', hmr: false, watch: null } });
await vite.listen();
const b = await chromium.launch({ headless: true, channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--enable-features=WebGPU', '--mute-audio', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
const stop = setTimeout(async () => { console.log('out of time'); await b.close(); process.exit(1); }, Number(arg('limit', 110)) * 1000);
let page;
try {
  page = await b.newPage({ viewport: { width: 960, height: 600 } });
  page.on('pageerror', (e) => console.log('page error', e.message.slice(0, 400)));
  page.on('console', (m) => { if (m.type() === 'error') console.log('console', m.text().slice(0, 300)); });
  await page.goto(`http://127.0.0.1:${vite.httpServer.address().port}/playground/shore.html?q=${Q}&life=1&hold=1&ui=0&qset=sounds:0,engineVoices:0,sfxVoices:0${arg('qset', '') ? ',' + arg('qset', '') : ''}`);
  await page.evaluate(() => window.__shore.ready);
  await page.evaluate(async ([waves, balls]) => { const S = window.__shore; if (waves) S.real.waves(waves); if (balls) S.swim.showLevel(true); await Promise.race([Promise.all([S.life.ready, S.play(10)]), S.play(20)]); }, [Number(arg('waves', 0)), rest.includes('--balls')]);
  for (const a of acts) {
    const r = await page.evaluate(async ([a, out, along, lagoon, again]) => {
      const S = window.__shore; S.swim.lagoon = lagoon; const lev = (x, z) => lagoon ? 3.96 : S.real.level(x, z), W = 960, H = 600, n = a.shots.length, cols = Math.min(3, n), c = document.createElement('canvas'), g2 = c.getContext('2d'), said = [];
      c.width = W * cols; c.height = H * Math.ceil(n / cols);
      const running = S.swim.go(a.id, { ...(out ? { out } : {}), ...(along ? { a: along } : {}), press: false });
      let there = false; void running.then((v) => { there = v; });
      const t0 = performance.now(); while (!there && performance.now() - t0 < 9000) await S.play(0.05);
      if (!there) return { said: ['never came'] };
      await S.play(1.2);
      const act = S.swim.all.find((x) => x.id === a.id), from = performance.now();
      // (`--again`: the last keys pressed again till he stands over the water: a wave that takes him off an edge is met as a player meets it)
      let shooting = true, tries = 1; const up = () => S.life.player()[2] > lev(S.life.player()[0], -S.life.player()[1]) + 0.5;
      const pressed = S.swim.press(act.press).then(async () => { while (again && shooting) { const t = performance.now(); while (performance.now() - t < 2500) await new Promise((r) => setTimeout(r, 30)); if (!shooting || up()) break; tries++; await S.swim.press(act.press); } });
      const eye = (v) => {
        const p = S.life.player(), under = v[0] === '-', k = under ? v.slice(1) : v, z = lev(p[0], -p[1]);
        const [round, d, up] = { side: [90, 3.0, 0.75], left: [-90, 3.0, 0.75], front: [15, 2.8, 0.7], back: [180, 3.4, 1.1], over: [170, 1.6, 4], near: [60, 1.5, 0.45], far: [110, 9, 2.2], carside: [85, 8, 1.8], carback: [160, 8.5, 2.6], carfront: [25, 8, 1.6] }[k], h = ((p[3] + round) * Math.PI) / 180;
        const x = p[0] + Math.sin(h) * d, y = p[1] + Math.cos(h) * d, ground = S.ground.heightAt(x, y), body = p[2] ?? z, ez = under ? Math.max(ground + 0.3, Math.min(z - 0.45, body + 0.3)) : Math.max(body, z) + up, aim = under ? body + 0.1 : Math.max(body, z - 0.6) + 0.1;
        S.look(x, y, ez - ground, p[3] + round + 180, (Math.atan2(aim - ez, d) * 180) / Math.PI);
        S.life.game.input.enabled = true; // (the eye elsewhere, the keys still theirs: a Space or an F of the act's own in this time was not heard)
      };
      for (const [i, s] of a.shots.entries()) {
        while (performance.now() - from < s.t * 1000 - 300) await S.play(0.03);
        // (the eye is there 0.3 s before, and the picture is taken once five frames running came as a player's do: the page's sea goes on by 0.1 s a frame
        // at most while the physics goes by the clock, so after a stall they lie as much as a hand's length off the water that is drawn)
        let was = performance.now(), even = 0, asking = false, seen = [], told = []; const paces = [], G = S.life.game;
        while ((performance.now() - from < s.t * 1000 || even < 5) && performance.now() - from < s.t * 1000 + 1500) {
          await new Promise((r) => setTimeout(r, 4)); const t = performance.now(); if (t - was < 15) continue;
          if (s.v !== 'game') eye(s.v);
          S.frame(Math.min(0.1, (t - was) / 1000)); even = t - was < 60 ? even + 1 : 0; paces.push(Math.round(t - was)); was = t;
          // (the water there as it is drawn and as the physics has it, each with its time: laid side by side below)
          const q = S.life.player(); seen.push([G.drawnAt, lev(q[0], -q[1]), q[2]]);
          if (!asking) { asking = true; void G.waterAt([q[0], -q[1]]).then((v) => { told.push([v[0], v[1], v[8], v[7]]); asking = false; }); }
        }
        g2.drawImage(S.life.game.o?.canvas ?? document.getElementById('pg-view'), (i % cols) * W, Math.floor(i / cols) * H, W, H);
        const w = told.map((v) => { const k = seen.findIndex((x) => x[0] >= v[0]); if (k < 1) return null; const [x, y] = [seen[k - 1], seen[k]], f = (v[0] - x[0]) / Math.max(1e-6, y[0] - x[0]); return [v[1], x[1] + (y[1] - x[1]) * f, x[2] + (y[2] - x[2]) * f, v[2], v[3]]; }).filter(Boolean).slice(-4);
        const waters = w.map((x) => `${x[0].toFixed(2)}/${x[1].toFixed(2)} feet ${(x[2] - x[0]).toFixed(2)} surf ${x[3].toFixed(2)} broken ${x[4].toFixed(1)}`).join('; ');
        if (/ski|boat|canoe/.test(a.id)) {
          const { S: H, V, VEH_OFF, VEH_REC, ROLE_BOAT } = await import('/src/game/shared.ts'), n = G.snapshot, c = n && Float32Array.from(n);
          for (let i = 0; c && i < c[H.nVeh]; i++) {
            const o = VEH_OFF + i * VEH_REC; if (c[o + V.role] !== ROLE_BOAT) continue;
            // (her place is told from the physics' own origin: src/game/draw.ts)
            const x = c[o] + c[H.ox], z = c[o + 2] - c[H.oy], v = await G.waterAt([x, z]);
            said.push(`   she lies ${(v[1] - c[o + 1]).toFixed(2)} m deep in the physics' water, ${(lev(x, z) - c[o + 1]).toFixed(2)} in the page's`);
          }
        }
        const h = S.swim.how(), p = S.life.player(); said.push(`${s.v}@${s.t} (taken at ${((performance.now() - from) / 1000).toFixed(2)}, frames of ${paces.slice(-5).join(' ')} ms): ${h.wet ? 'in the water' : 'not in the water'}, breath ${h.breath.toFixed(2)}, at ${p.map((q) => q.toFixed(1)).join(' ')}, level ${lev(p[0], -p[1]).toFixed(2)}, bed ${S.ground.heightAt(p[0], p[1]).toFixed(2)}; water of the physics/drawn: ${waters}`);
        g2.fillStyle = '#0009'; g2.fillRect((i % cols) * W, Math.floor(i / cols) * H, 190, 26); g2.fillStyle = '#fff'; g2.font = '16px system-ui'; g2.fillText(`${a.id} ${s.v} ${s.t} s`, (i % cols) * W + 8, Math.floor(i / cols) * H + 18);
        if (s.v !== 'game') S.five.seat();
      }
      shooting = false; await pressed;
      if (again) said.push(`   pressed ${tries} times, ${up() ? 'stands over the water' : 'still in the water'}`);
      return { said, jpg: c.toDataURL('image/jpeg', 0.9) };
    }, [a, Number(arg('out', 0)), Number(arg('along', 0)), rest.includes('--lagoon'), rest.includes('--again')]);
    console.log(a.id); for (const l of r.said) console.log('  ' + l);
    if (r.jpg) writeFileSync(`${dir}${arg('name', Q)}-${a.id}.jpg`, Buffer.from(r.jpg.split(',')[1], 'base64'));
  }
} catch (e) { console.log('failed', String(e).slice(0, 600)); } finally { clearTimeout(stop); await page?.evaluate(() => location.replace('about:blank')).catch(() => {}); await b.close(); await vite.close(); }
