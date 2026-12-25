// The craft that are ridden, in the FULL game at Labadi with the city, silent to the ears, in a browser without a window (tools/shore/ridegame.ts does it in the page).
//   tools/look/turn.sh run ride node tools/shore/ridegame.mjs [--q=high] [--night] [--limit=280] [--sound] <job> [<job>...]
//   look:<ski|paddle|canoe|large|largest|boat|quad>[:view+view]   still, under way, far, from over it, turning (views: bow right stern left over)
//   out:<m>        how far off the beach those after it are put (0: each its own)
//   rest:<id>:<m off>, go:<id>:<m off>  left alone, or W held, twelve seconds, twice: how she lies ten times a second, and the sea's waves
//   first          how long each kind called is not to be seen yet, the first time
//   keys           4 to 8 pressed as a player would, each a picture with the game's own line of text
//   pad            a gamepad's trigger and stick on the ski
//   placed[:<asset>[:<m up the sand>]]  one laid on the beach (in the page's memory only): walked to, F, pushed off by hand, ridden; is it gone from where it lay, and there again where it was left
//   board:<asset>:<her length>  getting into one on the beach by her bow, over her side close to, then from further off
//   walk:<asset>:<her length>   the same, the eye going along with them: each foot on her thwarts and her side
//   hands:<id>     hands, back and what they hold, close to: still, under way, the helm over either way; the paddle through whole strokes
//   wash:<id>      what she throws up, sixteen pictures under way; onoff:<id>  off her by F and on again, on the water
//   sand:<id>[:<m off>]  straight at the beach and up it (W let go so many metres off), then as thrown:<id>  on land: off her by F, on again, knocked off her till they stand
//   ear:<id>       (with --sound) the engine at rest, full, let go: how loud, its strongest note, what else sounded; <pre><id>.wav in $OUT
//   --stuck        with any of them: whenever the page stands still for over a second, where it stands and what the GPU was asked for
// Pictures: docs/screens/look/ride/<preset>_*.jpg (git-ignored).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { createServer } from 'vite';
import { ROOT } from '../lib.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const args = process.argv.slice(2), arg = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, has = (k) => args.includes(`--${k}`);
if (process.env.ACCRA_TURN !== '1') { console.error('no page opened: run it in a turn, tools/look/turn.sh run ride <command...>'); process.exit(75); }
const Q = arg('q', 'high'), NIGHT = has('night'), SOUND = has('sound'), JOBS = args.filter((a) => !a.startsWith('--')), PRE = `${Q}${NIGHT ? 'n' : ''}_`, WAVS = process.env.OUT;
mkdirSync(join(ROOT, 'docs/screens/look/ride'), { recursive: true });
const stop = setTimeout(() => { console.log('out of time'); process.exit(1); }, +arg('limit', 280) * 1000);
const vite = await createServer({ root: ROOT, configFile: join(ROOT, 'tools/vite.look.config.ts'), cacheDir: 'node_modules/.vite-ride-game', logLevel: 'error', server: { port: 0, strictPort: false, host: '127.0.0.1', hmr: false, watch: null } });
await vite.listen();
const browser = await chromium.launch({ headless: true, channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
let bad = 0;
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } }), t0 = Date.now(), secs = () => ((Date.now() - t0) / 1000).toFixed(0);
  // (--who: whoever asks after a program that is no more, with the way there)
  if (has('who')) await page.addInitScript(() => {
    const P = WebGL2RenderingContext.prototype, was = P.getProgramParameter, said = new Set();
    P.getProgramParameter = function (p, k) { if (p && !this.isProgram(p)) { const w = new Error().stack.split('\n').slice(2, 9).map((l) => l.trim().replace(/http:..[^/]*/, '')).join(' < '); if (!said.has(w)) { said.add(w); console.error('no program:', w); } } return was.call(this, p, k); };
  });
  // (--stuck: whenever the page answers nobody or draws no frame for over a second, where it stands and what was asked of the GPU just before)
  let watch = null;
  if (has('stuck')) {
    await page.addInitScript(() => {
      const made = (window.__made = []), way = () => new Error().stack.split('\n').slice(3, 10).map((l) => l.trim().replace(/^at /, '').replace(/http:..[^/]*/, '').replace(/\?[^:)]*/, '')).join(' < ');
      const wrap = (P, k) => { const was = P?.[k]; if (was) P[k] = function (...a) { made.push([window.__frames, `${k} ${a[0]?.label ?? ''}`, way()]); return was.apply(this, a); }; };
      // (a program by its shader's name and by what sets it apart: its switches, and the names the game gives its uniforms)
      const link = WebGL2RenderingContext.prototype.linkProgram;
      WebGL2RenderingContext.prototype.linkProgram = function (p) {
        const src = this.getAttachedShaders(p).map((q) => this.getShaderSource(q)), all = src.join('\n');
        const seen = (re) => [...new Set([...all.matchAll(re)].map((m) => m[1]))].join(' ');
        made.push([window.__frames, `program ${seen(/#define SHADER_NAME (\S+)/g)} ${all.length}`, seen(/^#define (USE_\w+|NUM_\w+ [1-9]\d*|[A-Z]+_[A-Z_]+)$/gm).slice(0, 260), seen(/uniform (?:highp |lowp |mediump )?\w+ (u[A-Z]\w*)/g).slice(0, 300), way().split(' < ').filter((l) => !/three\.module/.test(l)).join(' < ')]);
        return link.call(this, p);
      };
      for (const k of ['createRenderPipeline', 'createComputePipeline', 'createRenderPipelineAsync', 'createComputePipelineAsync']) wrap(window.GPUDevice?.prototype, k);
      window.__frames = 0;
      const tick = () => { window.__frames++; requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Debugger.enable');
    cdp.on('Debugger.paused', (e) => { console.log('  stands in', e.callFrames.slice(0, 14).map((f) => `${f.functionName || '-'}@${f.url.split('/').pop().split('?')[0]}:${f.location.lineNumber + 1}`).join(' < ')); void cdp.send('Debugger.resume').catch(() => {}); });
    let was = -1, told = 0, held = 0;
    watch = async () => {
      for (;;) {
        await new Promise((r) => setTimeout(r, 400));
        const got = await Promise.race([cdp.send('Runtime.evaluate', { expression: '[__frames, __made.length]', returnByValue: true }).then((v) => v.result.value).catch(() => 'over'), new Promise((r) => setTimeout(r, 1000, null))]);
        if (got === 'over') return;
        if (!got) { held++; await cdp.send('Debugger.pause').catch(() => {}); continue; }
        if (got[0] === was) { held++; console.log('  answers, but draws no frame', was); }
        if (held && got[0] !== was) {
          const list = await cdp.send('Runtime.evaluate', { expression: `__made.slice(${told}).map((m) => m.join(' | '))`, returnByValue: true }).then((v) => v.result.value).catch(() => []);
          console.log(`  goes again at frame ${got[0]} (was ${was}); made since the last time: ${list.length}`); for (const l of list.slice(-24)) console.log('   ', l.slice(0, 900));
          held = 0;
        }
        if (!held) told = got[1];
        was = got[0];
      }
    };
  }
  page.on('pageerror', (e) => { bad++; console.log('page error', e.message.slice(0, 400)); });
  page.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning' && /shader|program|GL_|craft/i.test(m.text()))) { if (++bad < 10) console.log('page:', m.text().slice(0, 1100)); } });
  await page.goto(`http://127.0.0.1:${vite.httpServer.address().port}/?q=${Q}&game=1&ui=0${SOUND ? '' : '&qset=sounds:0,engineVoices:0,sfxVoices:0'}#@5.5570,-0.1410,40,165,-20`, { timeout: 60000 });
  await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 150000, polling: 250 });
  await page.evaluate(async () => { window.G = await import('/tools/shore/ridegame.ts'); await G.ready(); });
  if (NIGHT) await page.evaluate(async () => { __accra.setNight(true); await G.wait(4); });
  console.log(`${Q}${NIGHT ? ' at night' : ''}: ready in ${secs()} s`);
  if (SOUND) {
    await page.mouse.click(640, 400);
    await page.waitForFunction(() => __accra.mixer?.live === true && __accra.mixer.node, null, { timeout: 30000, polling: 200 });
    await page.waitForFunction(async () => { const m = __accra.mixer; m.poll(); await new Promise((r) => setTimeout(r, 100)); return m.bankIn >= 1; }, null, { timeout: 60000, polling: 500 });
    await page.evaluate(() => G.tap());
  }
  if (watch) void watch();
  let out = 0;
  for (const job of JOBS) {
    const [how, a, b] = job.split(':');
    if (how === 'out') { out = +a; continue; }
    let say = '';
    if (how === 'look') say = await page.evaluate(([p, id, v, out]) => G.look(p, id, v, out), [PRE + (out ? `${out}_` : ''), a, b?.split('+'), out]);
    else if (how === 'rest' || how === 'go') say = await page.evaluate(([id, out, go]) => G.rest(id, out, 12, go), [a, b ? +b : 600, how === 'go']);
    else if (['hands', 'wash', 'sand', 'onoff', 'thrown'].includes(how)) say = await page.evaluate(([f, p, id, b]) => (b === null ? G[f](p, id) : G[f](p, id, b)), [how, PRE, a, b && how === 'sand' ? +b : null]);
    else if (how === 'first') say = await page.evaluate(() => G.first());
    else if (how === 'keys') {
      say = [];
      for (const [n, id] of [[4, 'quad'], [5, 'ski'], [6, 'paddle'], [7, 'canoe'], [8, 'boat']].filter(([n]) => !a || a.includes(String(n)))) {
        // (the key puts the player in at once; F would let them out again. The quad on the sand between the bars)
        await page.evaluate((id) => G.stand(id === 'quad' ? 6 : 1, id === 'quad' ? 60 : 0), id);
        await page.keyboard.press(`Digit${n}`); await page.waitForTimeout(3500);
        await page.screenshot({ path: join(ROOT, `docs/screens/look/ride/${PRE}key${n}.jpg`), type: 'jpeg', quality: 88 });
        say.push([n, await page.evaluate(() => [G.now()?.mode ?? 0, G.near()])]);
      }
    } else if (how === 'pad') say = await page.evaluate(() => G.pad());
    else if (how === 'placed') {
      await page.evaluate(([id, up]) => G.putDown(id, up), [a ?? 'accra/canoe#18', b ? +b : 5]);
      say = [await page.evaluate(() => G.besidePlaced())];
      const pic = (n) => page.screenshot({ path: join(ROOT, `docs/screens/look/ride/${PRE}placed_${(a ?? 'canoe').replace(/\W/g, '')}${n}.jpg`), type: 'jpeg', quality: 88 });
      await pic(0);
      await page.keyboard.press('KeyF'); await page.waitForTimeout(10000); await pic(1);
      say.push(await page.evaluate(() => G.takenPlaced()));
      await page.keyboard.down('KeyW'); await page.waitForTimeout(7000); await pic(2); await page.keyboard.up('KeyW');
      say.push(await page.evaluate(() => G.leftPlaced())); await pic(3);
    } else if (how === 'board' || how === 'walk') {
      await page.evaluate(([id, up]) => G.putDown(id, up), [a ?? 'accra/canoe#18', 5]);
      say = [await page.evaluate(() => G.besidePlaced())];
      say.push(await page.evaluate(([p, long, walk]) => (walk ? G.walkPlaced : G.boardPlaced)(p, long), [`${PRE}${how}_${(a ?? 'canoe').replace(/\W/g, '')}_`, b ? +b : 14, how === 'walk']));
    } else if (how === 'ear') {
      const r = await page.evaluate((id) => G.ear(id), a);
      say = r.said;
      if (WAVS && r.b64) { const pcm = Buffer.from(r.b64, 'base64'), h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(r.rate, 24); h.writeUInt32LE(r.rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40); writeFileSync(join(WAVS, `${PRE}${a}.wav`), Buffer.concat([h, pcm])); }
    }
    console.log(`${secs()} s ${job}`, JSON.stringify(say));
  }
} catch (e) { bad++; console.log('failed', String(e.message ?? e).slice(0, 900)); } finally {
  clearTimeout(stop);
  for (const p of browser.contexts().flatMap((c) => c.pages())) await p.evaluate(() => location.replace('about:blank')).catch(() => {});
  await browser.close(); await vite.close();
}
process.exit(bad ? 1 : 0);
