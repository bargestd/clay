// Play against the editor with the page's own UI showing (the bench and tools/profile.mjs hide it: `harness`), and
// what a piece of that UI costs: each variant opens or shuts the editor, injects CSS (a blur back, a panel hidden) and
// may run a line of script; the median, p90 and frames over a threshold of 300, interleaved rounds. --small=1 draws
// play at the editor's canvas size (1300 x 703), so only what play adds besides pixels is left; --vsync=1 shows pacing.
//   node tools/editor/playprof.mjs --url=http://127.0.0.1:5173/ --small=0 --vsync=1 \
//     '--variants={"play":{"over":20},"play-blur":{"over":20,"css":".panel{backdrop-filter:blur(8px)!important}"},"edit":{"edit":true,"over":20}}'
//   [--rounds=3] [--q=high] [--pose=x,y,agl,heading,pitch]
// (25 Oct 2026: a backdrop-filter over the canvas cost play a third of its frames at 60 Hz: docs/worklog/playmode-session.md)
import { launchGpuBrowser, waitForApp } from '../lib.mjs';

const args = process.argv.slice(2);
const opt = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const url = opt('url', 'http://127.0.0.1:5173/');
const rounds = +opt('rounds', 3);
const small = opt('small', '1') === '1';
const pose = opt('pose', '1452,-7145,150,0,-18').split(',').map(Number);
const variants = JSON.parse(opt('variants', '{"play":{},"edit":{"edit":true}}'));
const browser = await launchGpuBrowser({ uncapped: opt('vsync', '0') !== '1' });
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', (e) => console.log('  page error:', e.message));
  await page.goto(`${url}?q=${opt('q', 'high')}`);
  await waitForApp(page);
  await page.waitForFunction(() => window.__accra.editor !== undefined, null, { timeout: 60000, polling: 250 });
  await page.evaluate((p) => window.__accra.look(...p), pose);
  await page.evaluate(() => window.__accra.idle(90000));
  const res = {};
  for (let round = 0; round < rounds; round++) for (const [name, v] of Object.entries(variants)) {
    const r = await page.evaluate(async ([o, small]) => {
      await window.__accra.editor.setOpen(!!o.edit);
      let st = document.getElementById('ablate-style');
      if (!st) { st = document.createElement('style'); st.id = 'ablate-style'; document.head.appendChild(st); }
      st.textContent = o.css ?? '';
      document.getElementById('c').style.cssText = !o.edit && small ? 'width:1300px;height:703px' : '';
      window.__accra.editor.host.resize();
      if (o.js) (0, eval)(o.js);
      await new Promise((res) => setTimeout(res, 800));
      const dt = [];
      let last = performance.now();
      await new Promise((res) => { let n = 0; const f = () => { const now = performance.now(); dt.push(now - last); last = now; if (++n < 300) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
      const over = dt.filter((x) => x > (o.over ?? 15)).length;
      dt.sort((a, b) => a - b);
      const c = document.getElementById('c');
      return { med: dt[dt.length >> 1], p90: dt[Math.floor(dt.length * 0.9)], over, px: `${c.width}x${c.height}` };
    }, [v, small]);
    (res[name] ??= []).push(r);
  }
  const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
  for (const [name, rs] of Object.entries(res))
    console.log(name.padEnd(14), `med ${med(rs.map((r) => r.med)).toFixed(2)} ms [${rs.map((r) => r.med.toFixed(1)).join(' ')}]`, `p90 ${med(rs.map((r) => r.p90)).toFixed(1)}`, `>15ms ${rs.map((r) => r.over).join('/')} of 300`, rs[0].px);
} finally { await browser.close(); }
