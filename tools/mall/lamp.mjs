// A light placed inside the mall in the city still lights it (its materials ask the lamps only while one stands there: src/mall/place.ts `lamps`), and taking it away goes back.
//   node tools/mall/lamp.mjs [--q=medium] [--shots=DIR]
import { launchGpuBrowser, waitForApp } from '../lib.mjs';
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, b = await launchGpuBrowser(), A = [5178.9, 1337.8], G = 43.294; let bad = 0; const check = (ok, w) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${w}`); };
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); await p.route('**/__world**', (r) => (r.request().method() === 'GET' ? r.continue() : r.abort())); p.on('pageerror', (e) => check(false, e.message.slice(0, 200)));
  await p.goto(`http://127.0.0.1:5271/?harness=1&q=${arg('q', 'medium')}&qset=sounds:0,engineVoices:0,sfxVoices:0`); await waitForApp(p);
  const look = () => p.evaluate(([x, y, z]) => { const V = window.__accra; V.look(x, y, z - V.groundAt(x, y), 40, -25); }, [A[0] + 20, A[1] - 5, G + 2]);
  await look(); await p.evaluate(() => window.__accra.idle(60000)); await p.waitForFunction(() => window.__accra.mall?.()?.stats().state === 'ready', null, { timeout: 60000 }); await look(); await p.waitForTimeout(3000);
  const seen = async (n) => { const c = await p.screenshot({ type: 'png', ...(arg('shots', '') ? { path: `${arg('shots', '')}/${n}.png` } : {}) }); return p.evaluate(async (d) => { const i = await createImageBitmap(await (await fetch(`data:image/png;base64,${d}`)).blob()), o = new OffscreenCanvas(64, 36), g = o.getContext('2d'); g.drawImage(i, 0, 0, 64, 36); const q = g.getImageData(0, 0, 64, 36).data; let r = 0, u = 0; for (let k = 0; k < q.length; k += 4) { r += q[k]; u += q[k + 2]; } return [r / 2304, u / 2304]; }, c.toString('base64')); };
  const none = () => p.evaluate(() => { let n = 0, all = 0; window.__accra.mall().mall.materials().forEach((m) => { if (m.isMeshStandardMaterial) { all++; if (m.defines && 'LL_NONE' in m.defines) n++; } }); return [n, all]; });
  const was = await seen('before'), a = await none(); check(a[0] === a[1] && a[1] > 0, `no lamp in here: ${a[0]} of ${a[1]} materials leave the lamps out`);
  const ids = await p.evaluate(([x, y, z]) => window.__accra.lights.place([{ type: 'point', at_m: [x, y, z], lumens: 60000, colour: '#2040ff', lit: 'always', reach_m: 14 }]), [A[0] + 22, A[1] - 2, G + 2.2]); console.log('    ', JSON.stringify(ids).slice(0, 160));
  await p.waitForTimeout(6000); const lit = await seen('lit'), c = await none(); check(c[0] === 0, `with one placed: ${c[0]} leave them out`); check(lit[1] - was[1] > 4, `the walls are lit blue by it (blue ${was[1].toFixed(1)} to ${lit[1].toFixed(1)}, red ${was[0].toFixed(1)} to ${lit[0].toFixed(1)})`);
  await p.evaluate((i) => window.__accra.lights.remove(i.ids), ids); await p.waitForTimeout(6000); const back = await seen('back'), e = await none(); check(e[0] === e[1], 'taken away: left out again'); check(Math.abs(back[1] - was[1]) < 1.5, `and the picture is as it was (blue ${back[1].toFixed(1)})`);
  console.log(bad ? `${bad} FAILED` : 'all ok');
} finally { await b.close(); }
