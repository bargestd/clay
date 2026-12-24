// The bus shelters' own posters (Kobina, 16 Dec 2026: "make new posters for the bus shelters"; then "remove the tacky
// red, yellow, green bands ... remove any forced afro-centric crap ... make the artworks better and some
// photorealistic"), laid out here in HTML in the shapes of the shelters' faces (src/render/shelters.ts: the back panel
// 3.55 x 1.25 m, the small side 1.1 x 1.65 m, the large side's strip 0.36 x 1.75 m) and printed to PNG by a headless
// browser, for tools/ads/shelters.py.
// Chale City's own: every brand, show, church, school, number and place made up; the city's marks from public/brand.
// The photographs are generated (Seedream 4.5 through ElevenLabs, 16 Dec 2026, with no text, logo or badge in them;
// one flag badge painted out by hand) and kept in pipeline/cache/ads/shelter/photos (prompts in the worklog).
// The lettering: Plus Jakarta Sans, Space Grotesk, Playfair Display, Noto Serif Display (SIL OFL 1.1: ATTRIBUTION.md).
//   node tools/ads/shelterposters.mjs        -> pipeline/cache/ads/shelter/{wide,tall,strip}_<n>.png
import { chromium } from 'playwright';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = `${ROOT}/pipeline/cache/ads/shelter`;
mkdirSync(OUT, { recursive: true });
const font = (f) => `data:font/ttf;base64,${readFileSync(`${ROOT}/pipeline/cache/fonts/${f}`).toString('base64')}`;
const img = (f) => `data:image/png;base64,${readFileSync(`${ROOT}/public/brand/${f}`).toString('base64')}`;
const photo = (f) => `url(data:image/jpeg;base64,${readFileSync(`${OUT}/photos/${f}.jpg`).toString('base64')})`;
// variable fonts: one face with its weight range
const FONTS = {
  Jakarta: ['PlusJakartaSans-VariableFont_wght.ttf', '200 800', 'normal'],
  Grotesk: ['SpaceGrotesk-VariableFont_wght.ttf', '300 700', 'normal'],
  Playfair: ['PlayfairDisplay-VariableFont_wght.ttf', '400 900', 'normal'],
  SerifIt: ['NotoSerifDisplay-Italic-VariableFont_wdth,wght.ttf', '100 900', 'italic'],
};
const CITY = img('chale-city-white.png'), ZOOM = img('zoomrat.png'), ZOOM_W = img('zoomrat-white.png'), ASS = img('asstv-white.png');

// the faces' shapes in pixels (about 400 px a metre on the back panel)
const SIZE = { wide: [1420, 500], tall: [660, 990], strip: [200, 980] };

const css = `
${Object.entries(FONTS).map(([n, [f, w, st]]) => `@font-face { font-family: ${n}; src: url(${font(f)}); font-weight: ${w}; font-style: ${st}; }`).join('\n')}
* { box-sizing: border-box; margin: 0; padding: 0; }
body { background: #000; }
.p { position: relative; overflow: hidden; color: #fff; font-family: Jakarta; font-weight: 500; }
.abs { position: absolute; }
.bg { position: absolute; inset: 0; background-size: cover; background-repeat: no-repeat; }
.col { display: flex; flex-direction: column; }
.k { font-size: 20px; font-weight: 700; letter-spacing: 4px; text-transform: uppercase; }
`;

// a photograph filling the face, and a shade over the side the words sit on
const bg = (f, pos = 'center', extra = '') => `<div class="bg" style="background-image:${photo(f)};background-position:${pos};${extra}"></div>`;
const shade = (g) => `<div class="abs" style="inset:0;background:${g}"></div>`;

const P = {
  // ---------------------------------------------------------------- the back panel's (2.84 : 1)
  wide: [
    // ChaleTel's data bundle
    `<div class="p">${bg('w_tel', 'center 30%')}
      ${shade('linear-gradient(90deg,rgba(6,22,58,.94) 0,rgba(6,22,58,.82) 34%,rgba(6,22,58,0) 62%)')}
      <div class="abs col" style="left:64px;top:56px;width:640px">
        <div style="font-size:30px;font-weight:800;letter-spacing:-.5px">chaletel<span style="color:#ffcf1a">.</span></div>
        <div style="font-size:92px;font-weight:800;line-height:.98;letter-spacing:-3px;margin-top:26px">10GB for<br>the whole week.</div>
        <div style="font-size:26px;font-weight:500;margin-top:24px;opacity:.9">GO MAX bundle · GH₵ 15 · Dial <b style="color:#ffcf1a">*155#</b></div>
      </div></div>`,
    // TroTroGo, the ride app
    `<div class="p" style="font-family:Grotesk">${bg('w_trotro', 'center 40%')}
      ${shade('linear-gradient(90deg,rgba(5,8,10,.95) 0,rgba(5,8,10,.85) 36%,rgba(5,8,10,0) 64%)')}
      <div class="abs col" style="left:64px;top:54px;width:660px">
        <div style="font-size:34px;font-weight:700;letter-spacing:-.5px">trotrogo<span style="color:#2fe08a">●</span></div>
        <div style="font-size:78px;font-weight:700;line-height:1;letter-spacing:-2.5px;margin-top:28px">Know your seat<br>before the bus arrives.</div>
        <div style="font-size:24px;font-weight:400;margin-top:24px;opacity:.85">Book any trotro in the app, from any station.</div>
      </div></div>`,
    // Auntie Esi's kenkey
    `<div class="p">${bg('w_kenkey', 'center 45%')}
      ${shade('linear-gradient(90deg,rgba(12,11,10,.9) 0,rgba(12,11,10,.55) 38%,rgba(12,11,10,0) 56%)')}
      <div class="abs col" style="left:66px;top:62px;width:620px">
        <div style="font-family:SerifIt;font-size:44px;font-weight:500;color:#e7c27d">Auntie Esi's</div>
        <div style="font-family:Playfair;font-size:84px;font-weight:700;line-height:1.02;margin-top:6px">Kenkey, the way<br>it should be.</div>
        <div style="font-size:22px;font-weight:500;margin-top:26px;letter-spacing:.3px;opacity:.85">Fried fish · fresh pepper · Chorkor Road, from 6 am</div>
      </div></div>`,
    // ZoomRat, the city's waste company
    `<div class="p" style="color:#0b3b22">${bg('w_bin', 'center 60%')}
      ${shade('linear-gradient(90deg,rgba(250,248,240,.96) 0,rgba(250,248,240,.88) 36%,rgba(250,248,240,0) 62%)')}
      <div class="abs col" style="left:64px;top:52px;width:640px">
        <img src="${ZOOM}" style="width:250px">
        <div style="font-size:100px;font-weight:800;line-height:.95;letter-spacing:-3.5px;margin-top:26px">Out by 7.<br>Gone by 9.</div>
        <div style="font-size:24px;font-weight:600;margin-top:24px">Bins collected every Tuesday and Friday · 0555 010 101</div>
      </div></div>`,
    // ASS TV, a drama series
    `<div class="p" style="font-family:Grotesk">${bg('w_drama', 'center 35%')}
      ${shade('linear-gradient(90deg,rgba(0,0,0,.92) 0,rgba(0,0,0,.6) 34%,rgba(0,0,0,0) 56%)')}
      <div class="abs col" style="left:66px;top:60px;width:640px">
        <img src="${ASS}" style="width:150px;opacity:.95">
        <div style="font-size:112px;font-weight:700;line-height:1;letter-spacing:14px;margin-top:64px">AFTER<br>DARK</div>
        <div style="font-size:22px;font-weight:500;letter-spacing:5px;margin-top:26px;color:#ff7ac8">NEW SERIES · FRIDAYS 9 PM</div>
      </div></div>`,
    // the city's own: buses (the photograph's left third has the generator's stray lettering in its sky: kept off)
    `<div class="p" style="background:#f4f1ea;color:#10231c">
      <div class="abs" style="right:0;top:0;bottom:0;width:880px;background-image:${photo('w_bus')};background-size:1354px 762px;background-position:right -170px"></div>
      ${shade('linear-gradient(90deg,#f4f1ea 0,#f4f1ea 37%,rgba(244,241,234,0) 52%)')}
      <div class="abs col" style="left:64px;top:56px;width:560px">
        <div class="k" style="color:#0f6e4f">Chale City Metro</div>
        <div style="font-size:96px;font-weight:800;line-height:.96;letter-spacing:-3.5px;margin-top:22px">One card.<br>Every bus.</div>
        <div style="font-size:24px;font-weight:600;margin-top:26px">Tap your Chale Card · GH₵ 4 a ride</div>
      </div></div>`,
  ],
  // ---------------------------------------------------------------- the small side's (2 : 3)
  tall: [
    // a crusade
    `<div class="p">${bg('t_crusade', 'center 60%')}
      ${shade('linear-gradient(180deg,rgba(4,10,30,.85) 0,rgba(4,10,30,.2) 38%,rgba(0,0,0,0) 55%,rgba(0,0,0,.85) 88%)')}
      <div class="abs col" style="left:0;right:0;top:58px;align-items:center;text-align:center">
        <div class="k" style="opacity:.85">Glory Tabernacle</div>
        <div style="font-family:Playfair;font-size:80px;font-weight:700;line-height:1;margin-top:18px">Three Nights<br>of Thunder</div>
      </div>
      <div class="abs col" style="left:0;right:0;bottom:56px;align-items:center;text-align:center">
        <div style="font-size:28px;font-weight:700">Labadi Park · 12 to 14 March · 6 pm</div>
        <div style="font-size:21px;font-weight:500;margin-top:10px;opacity:.8">with Bishop K. Asante · Free entry</div>
      </div></div>`,
    // the derby
    `<div class="p" style="font-family:Grotesk">${bg('t_derby', 'center 70%')}
      ${shade('linear-gradient(180deg,rgba(0,0,0,.8) 0,rgba(0,0,0,.15) 34%,rgba(0,0,0,0) 60%,rgba(0,0,0,.85) 92%)')}
      <div class="abs col" style="left:52px;right:52px;top:56px">
        <div class="k" style="font-family:Grotesk;color:#ff7b70;font-size:22px">The Derby</div>
        <div style="font-size:68px;font-weight:700;line-height:.98;letter-spacing:-1.5px;margin-top:14px">Lagoon Stars<br><span style="opacity:.6">v</span> Hilltop United</div>
      </div>
      <div class="abs col" style="left:52px;right:52px;bottom:52px">
        <div style="font-size:28px;font-weight:700">Sunday 3 pm · Chale City Stadium</div>
        <div style="font-size:21px;font-weight:400;margin-top:8px;opacity:.85">Tickets GH₵ 20 at the gate</div>
      </div></div>`,
    // a school
    `<div class="p" style="color:#0d2a55">${bg('t_school', 'center 80%', 'top:150px')}
      <div class="abs" style="left:0;right:0;top:0;height:330px;background:linear-gradient(180deg,#fbf8f1 0,#fbf8f1 62%,rgba(251,248,241,0))"></div>
      <div class="abs col" style="left:52px;right:52px;top:52px">
        <div style="font-size:24px;font-weight:700">Bright Future Academy</div>
        <div style="font-size:62px;font-weight:800;line-height:1;letter-spacing:-2px;margin-top:16px">Admissions open<br>for September.</div>
      </div>
      <div class="abs" style="left:0;right:0;bottom:0;padding:26px 52px;background:#0d2a55;color:#fff">
        <div style="font-size:22px;font-weight:600">Crèche · Primary · JHS</div>
        <div style="font-size:30px;font-weight:800;margin-top:4px">0555 020 202</div>
      </div></div>`,
    // a phone repairer
    `<div class="p" style="font-family:Grotesk">${bg('t_repair', 'center 70%')}
      ${shade('linear-gradient(180deg,rgba(8,8,10,.9) 0,rgba(8,8,10,.55) 30%,rgba(8,8,10,0) 50%,rgba(8,8,10,.8) 90%)')}
      <div class="abs col" style="left:52px;right:52px;top:56px">
        <div style="font-size:24px;font-weight:700;color:#5ee6a8">Kofi Fix Am Fast</div>
        <div style="font-size:66px;font-weight:700;line-height:1;letter-spacing:-1.5px;margin-top:16px">Cracked screen?<br>Back in an hour.</div>
      </div>
      <div class="abs col" style="left:52px;right:52px;bottom:50px">
        <div style="font-size:24px;font-weight:600">Phones · laptops · tablets</div>
        <div style="font-size:20px;font-weight:400;margin-top:8px;opacity:.85">Opp. Circle Overhead · 0555 030 303</div>
      </div></div>`,
    // a wedding fair
    `<div class="p">${bg('t_wedding', 'center 75%')}
      ${shade('linear-gradient(180deg,rgba(20,12,8,.55) 0,rgba(20,12,8,0) 34%,rgba(20,12,8,0) 62%,rgba(20,12,8,.75) 92%)')}
      <div class="abs col" style="left:0;right:0;top:54px;align-items:center;text-align:center">
        <div style="font-family:SerifIt;font-size:84px;font-weight:400;line-height:1">The Big Day</div>
        <div class="k" style="font-size:22px;letter-spacing:9px;margin-top:12px">Wedding Fair</div>
      </div>
      <div class="abs col" style="left:0;right:0;bottom:52px;align-items:center;text-align:center">
        <div style="font-size:22px;font-weight:500;opacity:.9">Venues · fashion · cakes · photography</div>
        <div style="font-size:27px;font-weight:700;margin-top:8px">Saturday 14 June · Airport Hills Hall</div>
      </div></div>`,
    // the city's own: clean-up day
    `<div class="p" style="background:#0f3d2c">
      <div class="abs" style="left:0;right:0;bottom:0;height:560px;background-image:${photo('w_bin')};background-size:auto 560px;background-position:72% 0"></div>
      ${shade('linear-gradient(180deg,#0f3d2c 0,#0f3d2c 44%,rgba(15,61,44,0) 68%,rgba(15,61,44,.0) 80%,rgba(10,40,29,.92) 100%)')}
      <div class="abs col" style="left:52px;right:52px;top:60px">
        <div class="k" style="color:#8fe0b6">First Saturday, every month</div>
        <div style="font-size:96px;font-weight:800;line-height:.92;letter-spacing:-4px;margin-top:26px">Clean-up<br>Saturday.</div>
        <div style="font-size:28px;font-weight:500;line-height:1.35;margin-top:34px;opacity:.9">Bring gloves, bring a neighbour.<br>7 to 10 am, on your street.</div>
      </div>
      <div class="abs" style="left:52px;bottom:56px;display:flex;align-items:center;gap:26px">
        <img src="${CITY}" style="height:64px"><img src="${ZOOM_W}" style="height:34px;opacity:.9">
      </div></div>`,
  ],
  // ---------------------------------------------------------------- the large side's strip (1 : 4.9)
  strip: [
    // ChaleTel: the words read up the strip
    `<div class="p" style="background:#06163a">
      <div class="abs" style="left:28px;top:30px;font-size:24px;font-weight:800">chaletel<span style="color:#ffcf1a">.</span></div>
      <div class="abs" style="left:100px;top:540px;transform:translate(-50%,-50%) rotate(-90deg);white-space:nowrap;font-size:84px;font-weight:800;letter-spacing:-2.5px">10GB · GH₵ 15</div>
      <div class="abs" style="left:28px;bottom:32px;font-size:30px;font-weight:800;color:#ffcf1a">*155#</div></div>`,
    // TroTroGo: the rider, the name below
    `<div class="p" style="background:#05080a;font-family:Grotesk">
      <div class="abs" style="left:0;right:0;top:0;height:720px;background-image:${photo('w_trotro')};background-size:auto 1100px;background-position:62% 30%"></div>
      ${shade('linear-gradient(180deg,rgba(5,8,10,0) 50%,#05080a 74%)')}
      <div class="abs col" style="left:24px;right:24px;bottom:40px">
        <div style="font-size:31px;font-weight:700;letter-spacing:-.5px">trotrogo<span style="color:#2fe08a">●</span></div>
        <div style="font-size:19px;font-weight:400;margin-top:10px;line-height:1.3;opacity:.85">Book your seat in the app.</div>
      </div></div>`,
    // the city's own: keep it clean
    `<div class="p" style="background:#0f3d2c">
      <div class="abs" style="left:100px;top:470px;transform:translate(-50%,-50%) rotate(-90deg);white-space:nowrap;font-size:88px;font-weight:800;letter-spacing:-3.5px">Keep it clean.</div>
      <div class="abs" style="left:0;right:0;bottom:44px;display:flex;justify-content:center"><img src="${CITY}" style="width:120px"></div></div>`,
    // ASS TV: the lead, the title below
    `<div class="p" style="background:#000;font-family:Grotesk">
      <div class="abs" style="left:0;right:0;top:0;height:700px;background-image:${photo('w_drama')};background-size:auto 1000px;background-position:61% 20%"></div>
      ${shade('linear-gradient(180deg,rgba(0,0,0,0) 50%,#000 72%)')}
      <div class="abs col" style="left:22px;right:22px;bottom:40px">
        <img src="${ASS}" style="width:92px">
        <div style="font-size:42px;font-weight:700;line-height:1;letter-spacing:6px;margin-top:22px">AFTER<br>DARK</div>
        <div style="font-size:16px;font-weight:500;letter-spacing:3px;margin-top:14px;color:#ff7ac8">FRIDAYS 9 PM</div>
      </div></div>`,
  ],
};

const browser = await chromium.launch({ headless: true, channel: 'chromium' });
try {
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  for (const [shape, list] of Object.entries(P)) {
    const [w, h] = SIZE[shape];
    for (let i = 0; i < list.length; i++) {
      await page.setViewportSize({ width: w, height: h });
      await page.setContent(`<!doctype html><style>${css} .p{width:${w}px;height:${h}px}</style>${list[i]}`);
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(150);
      await page.screenshot({ path: `${OUT}/${shape}_${i}.png`, clip: { x: 0, y: 0, width: w, height: h } });
    }
    console.log(`${shape}: ${list.length}`);
  }
} finally {
  await browser.close();
}
