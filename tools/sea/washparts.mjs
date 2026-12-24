// node tools/sea/washparts.mjs [high|ultra] [view,view] [moments]: the wash on the sand drawn in its parts, each by the program that has no more than is there
// (wasm/accra-sea lod.rs CUTS, chain.rs dry), against all of it by the whole wash's program, at many moments of the waves: the pictures are to be the same.
// How much of the sheet had the smallest one is said too: with none of it there is nothing to compare.
import { chromium } from 'playwright';
const [Q = 'high', views = 'sea,oblique', N = '24'] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
// (--against=whole: the two compared are the whole program and the smallest with the wash in one, neither with any parts: what two makings of the same shader differ by;
// --against=wet: only the parts free of waves by the smallest)
const HOW = process.argv.find((a) => a.startsWith('--against='))?.slice(10) ?? '';
const b = await chromium.launch({ headless: true, channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--enable-features=WebGPU', '--mute-audio'] });
const stop = setTimeout(async () => { console.log('out of time'); await b.close(); process.exit(1); }, 100000);
let bad = 0;
// (values, three a pixel: now and then a patch of some pixels falls the other side of a threshold in another making of the same shader, --against=whole shows the same ones)
const ROUND = 100;
try {
  const page = await b.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('console', (m) => { if (/WGSL|GPUValid|gpuocean: a program/i.test(m.text())) { bad++; console.log(m.text().slice(0, 300)); } });
  await page.goto(`http://localhost:5401/playground/surf.html?q=${Q}&view=sea&ui=0&hold=1&pane=1&qset=seaWorker:0`);
  await page.evaluate(() => window.__surf.ready);
  for (const view of views.split(',')) {
    const r = await page.evaluate(async ([view, N, HOW]) => {
      const S = window.__surf, c = document.getElementById('pg-view'), P = S.sea.ocean.programs, proto = Object.getPrototypeOf(P), d = S.sea.ocean.sea;
      S.views.away ??= [7000, -5890, 30, 120, -35]; S.views.shore ??= [S.views.sea[0], S.views.sea[1] + 6, 9, 150, -40]; S.look(...S.views[view]);
      const off = document.createElement('canvas'); off.width = c.width; off.height = c.height; const x = off.getContext('2d', { willReadFrequently: true });
      const shot = (one) => { if (HOW === 'whole') { P.off = one; P.take = (o) => proto.take.call(P, o & 3); } else if (HOW === 'wet') P.take = (o) => proto.take.call(P, one && o & 8 ? o & 7 : o); else if (one) P.take = (o) => proto.take.call(P, o & 3); else delete P.take; S.step(0); x.drawImage(c, 0, 0); return x.getImageData(0, 0, off.width, off.height).data; };
      const out = [];
      for (let m = 0; m < N; m++) {
        for (let k = 0; k < 40; k++) { S.step(1 / 60); if (k % 8 === 7) await new Promise((r) => setTimeout(r, 0)); }
        shot(true); shot(false); await P.settled;
        const A = shot(true), B = shot(false), C = shot(true), D = shot(false), at = []; let again = 0; let most = 0, n = 0, own = 0;
        for (let i = 0; i < A.length; i++) { const e = Math.abs(A[i] - B[i]); if (e > most) most = e; if (e > 4) { n++; if (Math.abs(A[i] - D[i]) > 4) again++; if (at.length < 8) at.push(`${(i >> 2) % off.width},${(i >> 2) / off.width | 0}:${A[i]}>${B[i]},${D[i]}`); } if (Math.abs(A[i] - C[i]) > 4) own++; }
        let sheet = 0, dry = 0; for (let k = 0; k < d.draws.length; k += 5) { const t = d.draws[k] * d.draws[k + 1], w = d.draws[k + 3]; if (w & 4) sheet += t; if (w & 8) dry += t; }
        out.push([most, n, own, Math.round(100 * dry / Math.max(sheet, 1)), [...P.made.values()].every(Boolean), again, at]);
      }
      return out;
    }, [view, +N, HOW]);
    const wrong = r.filter((m) => m[1] > m[2] + ROUND || !m[4]).length, dry = r.map((m) => m[3]); bad += wrong;
    if (!dry.some((v) => v > 0)) { bad++; console.log('no part of it was ever free of waves'); }
    console.log(`${Q} ${view}: ${r.length} moments, ${wrong} not the same; most ${Math.max(...r.map((m) => m[0]))}, over 4: ${r.map((m) => m[1])} (twice the same way: ${r.map((m) => m[2])}); free of waves, % of the sheet: ${dry}`);
    for (const [k, m] of r.entries()) if (m[1]) console.log(`   moment ${k}: ${m[1]}, ${m[5]} of them the second time too; x,y:one>parts,parts again ${m[6].join(' ')}`);
  }
  console.log(bad ? `${bad} wrong` : 'the same');
} catch (e) { bad++; console.log('failed', e.message.slice(0, 400)); } finally { clearTimeout(stop); await b.close(); }
process.exit(bad ? 1 : 0);
