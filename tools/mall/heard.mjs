// What comes out of the speakers in the mall's playground: the page's own sound taken off just before the loudspeakers (the browser itself is muted). Looked for: every
// recording begins where the list says (a decoder may add silence in front), every place has its sound, everything that happens is heard once, nothing clips. A walk is
// kept as a .wav to be listened to. About a minute.   node tools/mall/heard.mjs [--q=high] [--wav=<file>] [--base=]
import { writeFileSync } from 'node:fs';
import { launchGpuBrowser } from '../lib.mjs';
const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3), b = await launchGpuBrowser(); let failed = 0;
const check = (ok, what) => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); }, wait = (ms) => new Promise((r) => setTimeout(r, ms)), db = (v) => (20 * Math.log10(v + 1e-9)).toFixed(0);
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); p.on('pageerror', (e) => check(false, `page error ${e.message}`)); p.on('console', (m) => { if (m.type() === 'error') check(false, m.text().slice(0, 200)); });
  await p.route('**/__world**', (r) => r.abort());
  await p.addInitScript(() => {
    // whatever is joined to a context's loudspeakers goes through a tap first
    const join = AudioNode.prototype.connect; window.taps = [];
    AudioNode.prototype.connect = function (to, ...more) {
      if (!(to instanceof AudioDestinationNode) || this.isTap) return join.call(this, to, ...more);
      let t = window.taps.find((q) => q.ctx === this.context);
      if (!t) { const n = this.context.createScriptProcessor(4096, 2, 2); n.isTap = true; t = { ctx: this.context, n, l: [], r: [], on: true }; window.taps.push(t); n.onaudioprocess = (e) => { const L = e.inputBuffer.getChannelData(0), R = e.inputBuffer.getChannelData(1); e.outputBuffer.getChannelData(0).set(L); e.outputBuffer.getChannelData(1).set(R); if (t.on) { t.l.push(L.slice()); t.r.push(R.slice()); } }; join.call(n, this.context.destination); }
      return join.call(this, t.n, ...more);
    };
    window.level = () => { const t = window.taps[0]; let s = 0, k = 0, top = 0; for (const c of [...t.l, ...t.r]) for (const v of c) { s += v * v; k++; top = Math.max(top, Math.abs(v)); } t.l = []; t.r = []; return { rms: Math.sqrt(s / Math.max(1, k)), top, s: k / 2 / t.ctx.sampleRate }; };
  });
  await p.goto(`${arg('base') ?? 'http://localhost:5411'}/playground/mall.html?q=${arg('q') ?? 'high'}&dpr=1&ui=0`); await p.waitForFunction(() => window.__mall?.loose?.ready, null, { timeout: 60000 });
  await p.mouse.click(5, 5); await p.evaluate(() => document.exitPointerLock?.()); await p.waitForFunction(() => __mall.sound()?.ready, null, { timeout: 30000 });
  // ---- the file, as this browser decodes it
  const d = await p.evaluate(() => { const s = __mall.sound(), x = s.buffer.getChannelData(0), r = s.buffer.sampleRate, out = []; for (const [n, l] of s.sets) for (const c of l) { const a = Math.round(c.at * r); let top = 0, pre = 0; for (let i = a; i < a + c.long * r; i++) top = Math.max(top, Math.abs(x[i])); for (let i = a - Math.round(0.03 * r); i < a - Math.round(0.004 * r); i++) pre = Math.max(pre, Math.abs(x[i])); let j = a; while (Math.abs(x[j]) < top * 0.25) j++; out.push({ n, top, pre, lead: (j - a) / r }); } return { long: s.buffer.duration, r, out }; });
  const quick = d.out.filter((c) => /^step|knock_(chair|ball|pot|plastic|trolley|clay|card)|latch/.test(c.n)); check(quick.every((c) => c.lead < 0.02), `${quick.length} hits begin within ${(Math.max(...quick.map((c) => c.lead)) * 1000).toFixed(0)} ms of where the list says (${d.long.toFixed(2)} s at ${d.r} Hz)`);
  check(d.out.every((c) => c.top > 0.1 && c.top <= 1), `${d.out.length} clips, none empty, loudest ${Math.max(...d.out.map((c) => c.top)).toFixed(2)}`);
  // ---- each place: what goes on, and how loud it comes out
  const go = (f) => p.evaluate((f) => { const i = __mall.shops.findIndex((s) => new RegExp(f, 'i').test(s.name + ' ' + s.trade)); if (i >= 0) __mall.enter(i); __mall.state.hour = 18; return __mall.shops[i]?.name; }, f), NAMES = ['people', 'court', 'air', 'cold', 'tills', 'fry', 'popcorn'];
  await p.evaluate(() => { const c = __mall.mall.core, h = c.hear.bind(c); window.told = {}; c.hear = (...a) => { const n = h(...a), at = c.heard_ptr() >> 2, [l, e] = c.heard_sizes(), v = new Float32Array(__mall.mall.wasm.buffer); for (let i = at + (c.heard_loops() ? l : 0); i < at + n; i += e) { const k = `${v[i]}`; (told[k] ??= []).push(v[i + 2]);  } return n; }; });
  for (const f of ['supermarket', 'bank', 'cinema', 'fried|chicken', 'phone|electronics', 'cloth|fashion|wear']) { const name = await go(f); await wait(500); await p.evaluate(() => { level(); }); await wait(2200); const [l, h] = await p.evaluate(() => [level(), [...__mall.sound().heard.loops]]); check(l.top < 0.99 && l.rms > 0.0015, `${(name ?? f).padEnd(24)} ${db(l.rms)} dB, loudest ${db(l.top)} dB   ${NAMES.map((n, i) => [n, h[i]]).filter((q) => q[1] > 0.02).map((q) => `${q[0]} ${q[1].toFixed(2)}`).join(', ')}`); }
  // ---- what happens once: told one after the other, each heard over what goes on
  await p.evaluate(() => { __mall.state.hour = 23; }); await go('bank'); await p.evaluate(() => { __mall.state.hour = 23; }); await wait(1500);
  for (const n of ['lift', 'roll_up', 'roll_down']) { await p.evaluate(() => { level(); }); await wait(600); const before = await p.evaluate(() => level()); await p.evaluate((n) => { const s = __mall.state; __mall.sound().happen(n, s.x + 2, s.y, s.z); }, n); await wait(900); const a = await p.evaluate(() => level()); check(a.rms > before.rms * 1.3 && a.top < 0.99, `${n.padEnd(10)} ${db(before.rms)} -> ${db(a.rms)} dB, loudest ${db(a.top)} dB`); await wait(4800); }
  // (now and then: a quarter of an hour of the core alone, no frames)
  const often = await p.evaluate(() => { const c = __mall.mall.core, s = __mall.state, n = {}; const [l, e] = c.heard_sizes(); for (const f of ['supermarket', 'bank', 'phone']) { __mall.enter(__mall.shops.findIndex((q) => new RegExp(f, 'i').test(q.name + ' ' + q.trade))); for (let k = 0; k < 900 * 60; k++) { const m = Object.getPrototypeOf(c).hear.call(c, 1 / 60, s.x, s.y, s.z, 0, 1), at = c.heard_ptr() >> 2, v = new Float32Array(__mall.mall.wasm.buffer); for (let i = at + (c.heard_loops() ? l : 0); i < at + m; i += e) n[`${f}:${v[i]}`] = (n[`${f}:${v[i]}`] ?? 0) + 1; } } return n; });
  const us = await p.evaluate(() => { const c = __mall.mall.core, h = Object.getPrototypeOf(c).hear, s = __mall.state, t = performance.now(); for (let k = 0; k < 60000; k++) h.call(c, 1 / 60, s.x, s.y, s.z, 0, 1); return (performance.now() - t) / 60; }); check(us < 60, `one frame of hearing: ${us.toFixed(1)} us of the main thread`);
  const WHAT = { 6: 'scanner', 7: 'drawer', 8: 'cash machine', 9: "the bank's bell" }; console.log('     in a quarter of an hour:', Object.entries(often).map(([k, v]) => `${k.split(':')[0]} ${WHAT[k.split(':')[1]] ?? k} ${v}`).join(', '));
  check([8, 9].every((w) => often[`bank:${w}`] > 0) && Object.keys(often).some((k) => k.endsWith(':6')) && Object.keys(often).some((k) => k.endsWith(':7')), 'scanner, drawer, cash machine and bell all come');
  // ---- a walk, kept
  if (arg('wav')) {
    await p.evaluate(() => { level(); }); const walk = async (f, ms) => { await go(f); await p.focus('#pg-view'); await p.keyboard.down('KeyW'); await wait(ms); await p.keyboard.up('KeyW'); await wait(1200); };
    await walk('supermarket', 3500); await walk('bank', 3500); await walk('fried|chicken', 3000); await walk('cloth|fashion|wear', 3000);
    const pcm = await p.evaluate(() => { const t = taps[0], n = t.l.length * 4096, o = new Int16Array(n * 2); t.l.forEach((c, i) => c.forEach((v, j) => { o[(i * 4096 + j) * 2] = Math.max(-1, Math.min(1, v)) * 32767; o[(i * 4096 + j) * 2 + 1] = Math.max(-1, Math.min(1, t.r[i][j])) * 32767; })); let s = ''; const u = new Uint8Array(o.buffer); for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return { r: t.ctx.sampleRate, b: btoa(s) }; });
    const body = Buffer.from(pcm.b, 'base64'), h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + body.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(pcm.r, 24); h.writeUInt32LE(pcm.r * 4, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(body.length, 40); writeFileSync(arg('wav'), Buffer.concat([h, body])); console.log(`     ${(body.length / pcm.r / 4).toFixed(0)} s kept in ${arg('wav')}`);
  }
} catch (e) { check(false, e.message.slice(0, 400)); } finally { await b.close(); }
console.log(failed ? `${failed} FAILED` : 'all ok'); process.exit(failed ? 1 : 0);
