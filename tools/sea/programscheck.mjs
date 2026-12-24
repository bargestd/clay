// node tools/sea/programscheck.mjs [high|ultra] [out folder] [--base=http://localhost:5401]: one held frame of the surf playground drawn by the sea's small programs
// and by the whole one (src/render/gpuocean/programs.ts), over views and over all that switches a part of the program on: the pictures are to be the same.
// (whole twice, small, whole again: what differs between two wholes is the page's own, from one draw to the next too: it has two of some buffers and takes them in turn.)
import { chromium } from 'playwright';
import { writeFileSync, mkdirSync } from 'node:fs';
const args = process.argv.slice(2).filter((a) => !a.startsWith('--')), Q = args[0] ?? 'high', out = args[1], base = process.argv.find((a) => a.startsWith('--base='))?.slice(7) ?? 'http://localhost:5401';
const CASES = [['sea'], ['edge'], ['oblique'], ['air600'], ['offshore'], ['away'], ['under'], ['sea', 'rain'], ['oblique', 'rain'], ['oblique', 'deck'], ['oblique', 'nofoam'], ['oblique', 'nobed'], ['oblique', 'nowater'], ['sea', 'night']];
const b = await chromium.launch({ headless: true, channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--enable-features=WebGPU', '--mute-audio'] });
const stop = setTimeout(async () => { console.log('out of time'); await b.close(); process.exit(1); }, 110000);
let bad = 0;
try {
  const page = await b.newPage({ viewport: { width: 1600, height: 900 } });
  page.on('pageerror', (e) => { bad++; console.log('page error', e.message.slice(0, 200)); });
  page.on('console', (m) => { if (/WGSL|GPUValid|gpuocean: a program/i.test(m.text())) { bad++; console.log(m.text().slice(0, 300)); } });
  await page.goto(`${base}/playground/surf.html?q=${Q}&view=sea&ui=0&hold=1&pane=1&qset=seaWorker:0`);
  await page.evaluate(() => window.__surf.ready);
  const ONLY = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',');
  for (const [view, how] of CASES.filter((c) => !ONLY || ONLY.includes(c.join(' ')))) {
    const r = await page.evaluate(async ([view, how, keep]) => {
      const S = window.__surf, c = document.getElementById('pg-view'), P = S.sea.ocean.programs, was = S.params.cloudShadow, cover = S.params.cloudCover;
      S.views.offshore ??= [9040, S.views.sea[1] - 900, 3, 165, -3];
      S.views.away ??= [7000, -5890, 30, 120, -35]; // (a coast with no bed drawn in the editor on the map: programs.ts own)
      if (how === 'rain') S.sky(0.9, 0.8); if (how === 'deck') { S.params.cloudShadow = 0.7; S.params.cloudCover = 0.6; } if (how === 'night') S.night(true);
      if (how?.startsWith('no')) S.show[how.slice(2)] = false;
      S.look(...S.views[view]);
      for (let k = 0; k < 40; k++) { S.step(1 / 60); if (k % 4 === 3) await new Promise((r) => setTimeout(r, 0)); }
      for (let k = 0; k < 400 && view === 'away' && S.sea.ocean.sea.own; k++) { S.step(1 / 60); if (k % 4 === 3) await new Promise((r) => setTimeout(r, 0)); }
      await P.settled;
      const off = document.createElement('canvas'); off.width = c.width; off.height = c.height; const x = off.getContext('2d', { willReadFrequently: true });
      const shot = (whole) => { P.off = whole; S.step(0); x.drawImage(c, 0, 0); return x.getImageData(0, 0, off.width, off.height).data; };
      shot(true);
      // (till all that these draws ask for are made: one still on its way is drawn by the whole one, and nothing would be compared)
      const there = () => [...P.made.values()].every(Boolean); for (let k = 0, held = 0; k < 40 && held < 3; k++) { shot(k % 2 === 1); shot(false); const had = there(); await P.settled; held = had ? held + 1 : 0; }
      const Z = shot(true), A = shot(true), B = shot(false), url = keep ? off.toDataURL('image/png') : '', C = shot(true);
      const ready = [...P.made.values()].every(Boolean);
      const than = (a, b) => { const at = []; let most = 0, n = 0; for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] - b[i]); if (d > most) most = d; if (d > 4) { n++; if (at.length < 12) at.push([(i >> 2) % off.width, ((i >> 2) / off.width) | 0, a[i], b[i]].join(' ')); } } return [most, n, at.join(', ')]; };
      P.off = false; S.params.cloudShadow = was; S.params.cloudCover = cover;
      if (how === 'rain') S.sky(0.3, 0); if (how === 'night') S.night(false); if (how?.startsWith('no')) S.show[how.slice(2)] = true;
      const d = S.sea.ocean.sea, all = d.draws.length / 5; const theirs = [0, 0, 0, 0]; for (let k = 0; k < all; k++) theirs[d.draws[k * 5 + 3] & 3] += d.draws[k * 5 + 1];
      return { drawn: S.sea.ocean.sea.own, small: than(A, B), own: [than(A, C), than(Z, A)].sort((a, b) => b[1] - a[1])[0], ready, theirs, url };
    }, [view, how, !!out]);
    const no = (view === 'away' && r.drawn) || !r.ready || r.small[1] > r.own[1] + 20; if (no) bad++;
    console.log(`${no ? 'NOT THE SAME ' : ''}${view}${how ? ` ${how}` : ''}`.padEnd(18), `small against whole: most ${r.small[0]}, ${r.small[1]} values over 4`.padEnd(54), `(whole twice: ${r.own[0]}, ${r.own[1]})`, `pieces: clear ${r.theirs[0]}, boat ${r.theirs[1]}, wake ${r.theirs[2]}, both ${r.theirs[3]}`);
    if (no && (!r.ready || (view === 'away' && r.drawn))) console.log(`   ${r.ready ? '' : 'a program was not ready; '}${view === 'away' && r.drawn ? 'the drawn bed was still on the map' : ''}`);
    if (process.argv.includes('--where') && r.small[1]) console.log('   x y whole small:', r.small[2]);
    if (out) { mkdirSync(out, { recursive: true }); writeFileSync(`${out}/${Q}-${view}${how ? '-' + how : ''}.png`, Buffer.from(r.url.slice(22), 'base64')); }
  }
  console.log(bad ? `${bad} wrong` : 'the same');
} catch (e) { bad++; console.log('failed', e.message.slice(0, 400)); } finally { clearTimeout(stop); await b.close(); }
process.exit(bad ? 1 : 0);
