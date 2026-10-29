// The engines, impacts and voices in the page (src/sound/mixer.ts), against the sound session's dev server (:5203), in
// headless Chromium (the Browser pane gets no frames while hidden). It clicks the page (sound starts on a press), taps
// the mixer's output and records each scene into a WAV:
//   street  the camera where --bm puts it: the street's engines (how many sound, how loud)
//   car     a car (the dev key 1): the door and the starter, idle, full throttle through the gears, a lift, again, brakes
//   crash   on until it hits something hard (as tools/physcheck.mjs does)
//   bike    an okada (the dev key 2): away through its gears
//   foot    on foot (the dev key 3), raging (Q) and shoving (X) at whoever is in front
// It prints, per scene, the engines and one-shots sounding, the one-shots the game wrote, and the recording's loudness.
//   node tools/soundcheck.mjs [--url=http://localhost:5203/] [--bm=kwame-nkrumah-interchange] [--q=high]
//     [--only=street,car,crash,bike,foot] [--out=dir]
import { launchGpuBrowser, waitForApp } from './lib.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const opt = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const url = opt('url', 'http://localhost:5203/');
const bm = opt('bm', 'kwame-nkrumah-interchange');
const preset = opt('q', 'high');
const out = opt('out', '');
const only = new Set(opt('only', 'street,car,crash,bike,foot').split(','));
if (out) mkdirSync(out, { recursive: true });

function wav(path, b64, rate) {
  const pcm = Buffer.from(b64, 'base64');
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20);
  h.writeUInt16LE(2, 22); h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 4, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  writeFileSync(path, Buffer.concat([h, pcm]));
}

const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => console.log('  page error:', e.message));
  page.on('console', (m) => { if (m.type() === 'error' || /sound/.test(m.text())) console.log('  console:', m.text()); });
  await page.goto(`${url}?harness=1&q=${preset}&bm=${bm}&view=low&game=1`);
  await waitForApp(page);
  await page.waitForFunction(() => window.__accra.game?.snapshot?.[3] === 1, null, { timeout: 120000, polling: 500 });
  await page.evaluate(() => window.__accra.idle(60000));
  // sound starts on a press
  await page.mouse.click(640, 360);
  await page.waitForFunction(() => window.__accra.mixer?.live === true && window.__accra.mixer.node, null, { timeout: 20000, polling: 200 });
  // (and the recordings in: fetched, decoded, handed to the audio thread)
  await page.waitForFunction(async () => { const m = window.__accra.mixer; m.poll(); await new Promise((r) => setTimeout(r, 100)); return m.bankIn >= 1; }, null, { timeout: 60000, polling: 500 });
  // the tap: a worklet of the page's own, handed every quantum of the mixer's output
  await page.evaluate(async () => {
    const m = window.__accra.mixer, ctx = m.ctx;
    const src = `class Tap extends AudioWorkletProcessor { process(i) { if (i[0] && i[0][0]) this.port.postMessage([i[0][0].slice(), (i[0][1] ?? i[0][0]).slice()]); return true; } } registerProcessor('tap', Tap);`;
    await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    const tap = new AudioWorkletNode(ctx, 'tap', { numberOfOutputs: 0 });
    m.node.connect(tap);
    const T = (window.__tap = { on: false, l: [], r: [], shots0: 0 });
    tap.port.onmessage = (e) => { if (T.on) { T.l.push(e.data[0]); T.r.push(e.data[1]); } };
    window.__keys = (w, a, d, s) => { const k = window.__accra.game.input.keys; for (const [c, on] of [['KeyW', w], ['KeyA', a], ['KeyD', d], ['KeyS', s]]) on ? k.add(c) : k.delete(c); };
    window.__me = () => { const s = window.__accra.game.snapshot; return { v: s[12], mode: s[3], rpm: s[13], gear: s[14] }; };
    window.__stats = async () => { m.poll(); await new Promise((r) => setTimeout(r, 120)); return { engines: m.engines, shots: m.shots, written: new Int32Array(m.sab, 0, 8)[2] }; };
  });
  const begin = () => page.evaluate(() => { window.__tap.on = true; window.__tap.l = []; window.__tap.r = []; });
  const end = async (name) => {
    const r = await page.evaluate(() => {
      const T = window.__tap;
      T.on = false;
      const n = T.l.reduce((a, b) => a + b.length, 0), pcm = new Int16Array(n * 2);
      let k = 0, ss = 0, peak = 0;
      for (let b = 0; b < T.l.length; b++) {
        const l = T.l[b], r = T.r[b];
        for (let i = 0; i < l.length; i++) {
          pcm[k++] = Math.max(-1, Math.min(1, l[i])) * 32767; pcm[k++] = Math.max(-1, Math.min(1, r[i])) * 32767;
          ss += (l[i] * l[i] + r[i] * r[i]) / 2; peak = Math.max(peak, Math.abs(l[i]), Math.abs(r[i]));
        }
      }
      const bytes = new Uint8Array(pcm.buffer);
      let s = '';
      for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
      return { b64: btoa(s), secs: n / window.__accra.mixer.ctx.sampleRate, rate: window.__accra.mixer.ctx.sampleRate, rms: 10 * Math.log10(ss / Math.max(1, n) + 1e-12), peak };
    });
    if (out) wav(`${out}/${name}.wav`, r.b64, r.rate);
    const st = await page.evaluate(() => window.__stats());
    console.log(`${name.padEnd(6)} ${r.secs.toFixed(1)} s recorded, rms ${r.rms.toFixed(1)} dBFS, peak ${r.peak.toFixed(2)}; now ${st.engines} engines, ${st.shots} one-shots sounding; ${st.written} one-shots written so far`);
  };
  const press = async (bits, mode) => {
    await page.evaluate((b) => window.__accra.game.press(b), bits);
    if (mode) await page.waitForFunction((m) => window.__accra.game.snapshot[3] === m, mode, { timeout: 20000, polling: 200 });
  };
  // (the keys pressed again every frame, as tools/physcheck.mjs does: the game's input lets go of them otherwise)
  const hold = (w, a, d, s, ms) => page.evaluate(async ([w, a, d, s, ms]) => {
    const t0 = performance.now();
    while (performance.now() - t0 < ms) { window.__keys(w, a, d, s); await new Promise((r) => requestAnimationFrame(r)); }
  }, [w, a, d, s, ms]);

  if (only.has('street')) {
    // (the camera left where the bookmark put it: a car is made where it looks, and somewhere else it can stand stuck)
    await page.waitForTimeout(2000);
    await begin();
    await page.waitForTimeout(6000);
    await end('street');
  }
  if (only.has('car') || only.has('crash')) {
    await page.evaluate(() => window.__accra.game.setView('game'));
    await begin();
    await press(1024, 2);
    await page.waitForTimeout(2500);
    if (only.has('car')) {
      await hold(true, false, false, false, 7000);
      const me = await page.evaluate(() => window.__me());
      console.log(`  car at ${(me.v * 3.6).toFixed(0)} km/h, ${me.rpm.toFixed(0)} rpm, gear ${me.gear}`);
      await hold(false, false, false, false, 2000);
      await hold(true, false, false, false, 3000);
      await hold(false, false, false, true, 3000);
      await hold(false, false, false, false, 1500);
      await end('car');
      await begin();
    }
    if (only.has('crash')) {
      const r = await page.evaluate(async () => {
        const t0 = performance.now(), m = window.__accra.mixer, w0 = new Int32Array(m.sab, 0, 8)[2];
        let hit = false, fast = false;
        while (performance.now() - t0 < 30000 && !hit) {
          await new Promise((r) => requestAnimationFrame(r));
          const me = window.__me();
          window.__keys(me.v * 3.6 < 55, false, false, false);
          // (a hit: one-shots written while it was going fast and now it is slow)
          fast ||= me.v > 8;
          hit = fast && me.v < 3 && new Int32Array(m.sab, 0, 8)[2] > w0;
        }
        window.__keys(false, false, false, false);
        await new Promise((r) => setTimeout(r, 2500));
        return { hit, secs: (performance.now() - t0) / 1000 };
      });
      console.log(`  crash: ${r.hit ? 'hit' : 'nothing hit'} after ${r.secs.toFixed(1)} s`);
      await end('crash');
    }
  }
  if (only.has('bike')) {
    await page.evaluate(() => window.__accra.game.setView('game'));
    await begin();
    await press(2048, 2);
    await page.waitForTimeout(2000);
    await hold(true, false, false, false, 7000);
    await hold(false, false, false, true, 2500);
    await hold(false, false, false, false, 1000);
    await end('bike');
  }
  if (only.has('foot')) {
    await begin();
    await press(4096);
    await page.waitForTimeout(2500);
    for (let k = 0; k < 3; k++) {
      await press(8192);
      await page.waitForTimeout(2500);
    }
    await press(512);
    await page.waitForTimeout(2500);
    await end('foot');
  }
} finally {
  await browser.close();
}
