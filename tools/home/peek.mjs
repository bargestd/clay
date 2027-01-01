// Any view of the house: node tools/home/peek.mjs <out dir> name:x,y,z>x,y,z@fov ... (the house's own metres; Q=<preset> NIGHT=1)
import { launchGpuBrowser } from '../lib.mjs';
const [,, out, ...v] = process.argv, night = process.env.NIGHT ? '&night=1' : '';
const b = await launchGpuBrowser(), p = await b.newPage({ viewport: { width: 960, height: 600 } }); p.on('pageerror', (e) => console.log('!', e.message));
await p.goto('http://127.0.0.1:5423/playground/house.html?q=' + (process.env.Q ?? 'high') + '&ui=0&hold=1&dpr=1' + night); await p.waitForFunction(() => window.__house); await p.evaluate(() => __house.ready); await p.waitForFunction(() => __house.planted, null, { timeout: 20000 }).catch(() => {});
for (const s of v) { const [n, r] = s.split(':'), [f, t] = r.split('>'), [to, fov] = t.split('@'); await p.evaluate(async ([f, t, fov]) => { __house.look(f, t, fov); for (let i = 0; i < 4; i++) { __house.draw(12, 0.05); await new Promise((d) => setTimeout(d, 10)); } }, [f.split(',').map(Number), to.split(',').map(Number), +(fov ?? 66)]); await p.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 88 }); } await b.close();
