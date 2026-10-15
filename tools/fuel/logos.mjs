// The fuel stations' logo atlas -> public/textures/fuel-logos.png (1024 x 2048, 4 x 8 cells of 256 px): each drawing
// of src/fuel/atlas.ts drawn into its rectangle, on a clear background. Drawn here as vector art after the signs: GOIL
// after Kobina's photographs (the nautilus swirl, the blade signs' lettering, LED prices), TotalEnergies, Star Oil and
// Shell after Street View (Accra, Aug to Oct 2024), and the generic kit's names. Kobina chose to have the logos on
// (15 Oct 2026).
//   node tools/fuel/logos.mjs
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { DRAWINGS } from '../../src/fuel/atlas.ts';

const ROOT = new URL('../..', import.meta.url).pathname;

const SANS = "'Arial Black', 'Helvetica Neue', Arial, sans-serif";
const ROUND = "'Arial Rounded MT Bold', 'Helvetica Neue', Arial, sans-serif";
const SERIF = "Georgia, 'Times New Roman', serif";

// ---- the marks, each in a viewBox of its aspect (height 100)

/** GOIL's swirl: a nautilus G, a band that starts open at the top, sweeps round the left and the foot and curls into
 *  the middle from the right, outlined, its ribs fanned across it (the gaps between them clear). Centre (cx, cy),
 *  radius R, in `fill`. */
function goilSwirl(cx, cy, R, fill = '#ffffff') {
  const a0 = 78, sweep = 345;
  const s = (a) => Math.pow((a - a0) / sweep, 2.2);
  const ro = (a) => R * (1 - 0.48 * s(a)), ri = (a) => R * (0.4 - 0.3 * s(a));
  const pt = (r, a) => [cx + r * Math.cos((a * Math.PI) / 180), cy - r * Math.sin((a * Math.PI) / 180)];
  const f = (p) => `${p[0].toFixed(2)} ${p[1].toFixed(2)}`;
  let outer = '', inner = '';
  for (let k = 0; k <= 48; k++) {
    const a = a0 + (sweep * k) / 48;
    outer += `${k ? 'L' : 'M'}${f(pt(ro(a), a))} `;
    inner = `L${f(pt(ri(a), a))} ` + inner;
  }
  let ribs = '';
  for (let k = 0; k <= 26; k++) {
    const a = a0 + 4 + ((sweep - 10) * k) / 26;
    const p = pt(ri(a) + 0.02 * R, a), q = pt(ro(a + 9) - 0.03 * R, a + 9), m = pt((ri(a) + ro(a + 9)) / 2, a + 6);
    ribs += `<path d="M${f(p)} Q${f(m)} ${f(q)}" stroke="${fill}" stroke-width="${(0.055 * R * (1 - 0.45 * s(a))).toFixed(2)}" fill="none" stroke-linecap="round"/>`;
  }
  return `<path d="${outer}${inner}Z" fill="none" stroke="${fill}" stroke-width="${(0.06 * R).toFixed(2)}" stroke-linejoin="round"/>${ribs}`;
}

/** GOIL's name in its round bold capitals */
const goilName = (x, y, size, len, fill) =>
  `<text x="${x}" y="${y}" font-family="${ROUND}" font-weight="700" font-size="${size}" fill="${fill}" textLength="${len}" lengthAdjust="spacingAndGlyphs">GOIL</text>`;

/** a blade's stack: the swirl over the name over "Good energy" (viewBox 62.5 x 100) */
const goilStack = (ink) => `${goilSwirl(31.25, 27, 24, '#ffffff')}${goilName(5, 76, 25, 52.5, ink)}
  <text x="31.25" y="93" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="9.5" fill="${ink}" textLength="46" lengthAdjust="spacingAndGlyphs">Good energy</text>`;

/** a word standing up the sign, read from the foot, with the arrow over it (viewBox 20 x 100) */
const upright = (word, len) => `<polygon points="4,4 16,10 4,16" fill="#ffffff"/>
  <text transform="translate(15,${24 + len}) rotate(-90)" font-family="Arial, Helvetica, sans-serif" font-weight="400" font-size="14" fill="#ffffff" textLength="${len}" lengthAdjust="spacingAndGlyphs">${word}</text>`;

const art = {
  // GOIL on the canopy's tube: the swirl and the name in white
  goil: () => `${goilSwirl(48, 50, 44)}${goilName(104, 82, 84, 206, '#ffffff')}`,
  // on the dispensers: the swirl in orange over the name in grey
  'goil-dsp': () => `${goilSwirl(40, 36, 30, '#ee5a24')}${goilName(6, 94, 28, 68, '#7a7a7a')}`,
  // the totem's stack (dark lettering on the orange) and the small signs' (white)
  'goil-blade': () => goilStack('#2b2a2c'),
  'goil-blade-w': () => goilStack('#ffffff'),
  // the totem's LED prices: red figures in black boxes, the product's name beside them in white
  'goil-price': () => [['14.87', 'Super'], ['15.99', 'Super-XP'], ['14.92', 'Diesel']].map(([v, l], k) => {
    const y = 4 + k * 32;
    return `<rect x="0" y="${y}" width="88" height="27" fill="#070707" stroke="#3a3a3a" stroke-width="1"/>
      <text x="4" y="${y + 23}" font-family="'Courier New', monospace" font-weight="700" font-size="27" fill="#ff2a1f" textLength="80" lengthAdjust="spacingAndGlyphs">${v}</text>
      <text x="94" y="${y + 19}" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="15" fill="#ffffff" textLength="${Math.min(64, l.length * 8.5)}" lengthAdjust="spacingAndGlyphs">${l}</text>`;
  }).join(''),
  // the shop and the card under the prices: GO cafe, Service Centre, Goil Advantage Card
  'goil-info': () => `<text x="8" y="30" font-family="${ROUND}" font-weight="700" font-size="34" fill="#ffffff" textLength="52" lengthAdjust="spacingAndGlyphs">GO</text>
    <text x="54" y="33" font-family="'Brush Script MT', 'Segoe Script', cursive" font-style="italic" font-weight="700" font-size="17" fill="#6cc04a" textLength="30" lengthAdjust="spacingAndGlyphs">cafe</text>
    <text x="4" y="54" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="14" fill="#ffffff" textLength="100" lengthAdjust="spacingAndGlyphs">Service Centre</text>
    <text x="4" y="78" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="14" fill="#ffffff" textLength="104" lengthAdjust="spacingAndGlyphs">Goil Advantage</text>
    <text x="4" y="96" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="14" fill="#ffffff" textLength="30" lengthAdjust="spacingAndGlyphs">Card</text>`,
  entry: () => upright('ENTRY', 66),
  exit: () => upright('EXIT', 52),
  // TotalEnergies: the mark (a ring of colour bands with the red sweep through it) and the name, red running to blue
  total: () => `${teMark(0, 0, 100)}<defs><linearGradient id="teg" x1="0" x2="1"><stop offset="0" stop-color="#e8202a"/><stop offset="0.55" stop-color="#d4214f"/><stop offset="1" stop-color="#2d4fa0"/></linearGradient></defs>
    <text x="104" y="66" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="44" fill="url(#teg)" textLength="190" lengthAdjust="spacingAndGlyphs">TotalEnergies</text>`,
  'total-totem': () => `${teMark(22, 2, 56)}<defs><linearGradient id="teg2" x1="0" x2="1"><stop offset="0" stop-color="#e8202a"/><stop offset="0.55" stop-color="#d4214f"/><stop offset="1" stop-color="#2d4fa0"/></linearGradient></defs>
    <text x="5" y="88" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="16" fill="url(#teg2)" textLength="90" lengthAdjust="spacingAndGlyphs">TotalEnergies</text>`,
  // Star Oil: the blue star and the name in blue italic capitals
  star: () => `${starMark(4, 4, 92)}<text x="104" y="76" font-family="${SERIF}" font-style="italic" font-weight="700" font-size="66" fill="#1d58b4" textLength="288" lengthAdjust="spacingAndGlyphs">STAR OIL</text>`,
  'star-totem': () => `${starMark(30, 0, 52)}<text x="5" y="90" font-family="${SERIF}" font-style="italic" font-weight="700" font-size="26" fill="#1d58b4" textLength="100" lengthAdjust="spacingAndGlyphs">STAR OIL</text>`,
  // Shell's pecten: the yellow scallop with its red edge and grooves
  shell: () => pecten(0, 0, 100),
  // LED prices, red figures in black boxes, the product's name beside them
  'price-red': () => priceRows(130, [['SUPER', '14.87'], ['DIESEL', '14.92']], '#ff3b2f', '#141414', '#f2f2f2'),
  'price-white': () => priceRows(100, [['SUPER', '14.90'], ['DIESEL', '14.90'], ['KEROSENE', '16.75']], '#9fc3ff', '#2a2e33', '#ffffff'),
  excellium: () => `<text x="150" y="70" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-style="italic" font-weight="700" font-size="62" fill="#9b1b30">excellium</text>`,
  'star-price': () => {
    let o = '';
    [['SUPER', '14.96'], ['DIESEL', '14.95']].forEach(([l, v], k) => {
      const y = 8 + k * 46;
      o += `<rect x="4" y="${y}" width="38" height="34" rx="3" fill="#1d58b4"/><text x="7" y="${y + 22}" font-family="${SANS}" font-size="10" fill="#ffffff" textLength="32" lengthAdjust="spacingAndGlyphs">${l}</text>
        <rect x="46" y="${y}" width="50" height="34" rx="3" fill="#1d58b4"/><text x="49" y="${y + 26}" font-family="'Courier New', monospace" font-weight="700" font-size="21" fill="#e8f0ff" textLength="44" lengthAdjust="spacingAndGlyphs">${v}</text>`;
    });
    return o;
  },
  mart: () => `<text x="45" y="46" font-family="${SERIF}" font-weight="700" font-size="46" fill="#1d4fa3" textLength="180" lengthAdjust="spacingAndGlyphs">MART</text>
    <text x="45" y="96" font-family="${SERIF}" font-weight="700" font-size="46" fill="#1d4fa3" textLength="180" lengthAdjust="spacingAndGlyphs">LUBE</text>`,
};

/** TotalEnergies' mark: overlapping bands of colour round a ring, the red sweep crossing it (the T) */
function teMark(x, y, s) {
  const k = s / 100;
  const band = (r, a0, a1, c, w) => {
    const p = (a) => [50 + r * Math.cos((a * Math.PI) / 180), 50 - r * Math.sin((a * Math.PI) / 180)];
    const [x0, y0] = p(a0), [x1, y1] = p(a1);
    return `<path d="M${x0.toFixed(1)} ${y0.toFixed(1)} A${r} ${r} 0 ${Math.abs(a1 - a0) > 180 ? 1 : 0} 0 ${x1.toFixed(1)} ${y1.toFixed(1)}" stroke="${c}" stroke-width="${w}" fill="none" stroke-linecap="round"/>`;
  };
  return `<g transform="translate(${x},${y}) scale(${k})">
    ${band(30, 20, 120, '#2d4fa0', 13)}${band(30, -40, 25, '#1aa1d6', 13)}${band(30, -110, -35, '#3fae49', 13)}
    ${band(30, -170, -105, '#ffd200', 13)}${band(30, 165, 215, '#f39200', 13)}
    <path d="M6 56 C 20 40, 52 42, 70 50 C 80 55, 88 60, 96 58" stroke="#e8202a" stroke-width="14" fill="none" stroke-linecap="round"/>
    <path d="M44 48 C 46 66, 44 82, 40 94" stroke="#e8202a" stroke-width="12" fill="none" stroke-linecap="round"/></g>`;
}

/** Star Oil's star: a five-pointed blue star on a white disc, a thin blue ring */
function starMark(x, y, s) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 19 : 46, a = (-90 + i * 36) * (Math.PI / 180);
    pts.push(`${(50 + r * Math.cos(a)).toFixed(1)},${(53 + r * Math.sin(a)).toFixed(1)}`);
  }
  return `<g transform="translate(${x},${y}) scale(${s / 100})"><polygon points="${pts.join(' ')}" fill="#1d58b4"/>
    <circle cx="50" cy="53" r="9" fill="#f2a71b"/></g>`;
}

/** Shell's pecten: a scallop of seven ribs, yellow with a red rim and red grooves, its two ears at the foot */
function pecten(x, y, s) {
  const cx = 50, cy = 88;
  // the scalloped top edge: seven lobes round an arc
  let edge = '';
  const R = 44, n = 7, a0 = 200, a1 = -20;
  for (let i = 0; i <= n; i++) {
    const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
    const px = cx + R * Math.cos(a), py = cy - R * 1.12 * Math.sin(a);
    if (i === 0) edge += `M${px.toFixed(1)} ${py.toFixed(1)} `;
    else {
      const am = ((a0 + ((a1 - a0) * (i - 0.5)) / n) * Math.PI) / 180;
      const qx = cx + (R + 9) * Math.cos(am), qy = cy - (R + 9) * 1.12 * Math.sin(am);
      edge += `Q${qx.toFixed(1)} ${qy.toFixed(1)} ${px.toFixed(1)} ${py.toFixed(1)} `;
    }
  }
  const outline = `${edge} L66 82 L68 96 L32 96 L34 82 Z`;
  let grooves = '';
  for (let i = 1; i < n; i++) {
    const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
    grooves += `<line x1="${cx}" y1="${cy - 2}" x2="${(cx + (R - 4) * Math.cos(a)).toFixed(1)}" y2="${(cy - (R - 4) * 1.12 * Math.sin(a)).toFixed(1)}" stroke="#dd1d21" stroke-width="3.2" stroke-linecap="round"/>`;
  }
  return `<g transform="translate(${x + 4},${y + 1}) scale(${(s / 100) * 0.92})"><path d="${outline}" fill="#fbce07" stroke="#dd1d21" stroke-width="5" stroke-linejoin="round"/>${grooves}
    <path d="M32 96 L68 96" stroke="#dd1d21" stroke-width="5"/></g>`;
}

/** LED price rows: name on the left, figures in a dark box on the right, in a viewBox `w` x 100 */
function priceRows(w, rows, led, box, label) {
  const h = 100 / rows.length;
  return rows.map(([l, v], k) => {
    const y = k * h + 3, bh = h - 6;
    return `<rect x="0" y="${y - 3}" width="${w}" height="${h}" fill="${box}"/>
      <text x="${w * 0.04}" y="${y + bh * 0.64}" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="${Math.min(13, bh * 0.4)}" fill="${label}" textLength="${Math.min(w * 0.44, l.length * 8)}" lengthAdjust="spacingAndGlyphs">${l}</text>
      <rect x="${w * 0.52}" y="${y}" width="${w * 0.46}" height="${bh}" fill="#050505"/>
      <text x="${w * 0.54}" y="${y + bh * 0.8}" font-family="'Courier New', monospace" font-weight="700" font-size="${bh * 0.78}" fill="${led}" textLength="${w * 0.42}" lengthAdjust="spacingAndGlyphs">${v}</text>`;
  }).join('');
}

/** a generic brand's name in white capitals */
const NAMES = { puma: 'PUMA', allied: 'ALLIED', engen: 'engen', frimps: 'FRIMPS', petrosol: 'PETROSOL', goodness: 'GOODNESS', topoil: 'TOP OIL',
  pacific: 'PACIFIC', glory: 'GLORY OIL', fraga: 'FRAGA OIL', zen: 'ZEN', gulf: 'GULF', unionoil: 'UNION OIL', lucky: 'LUCKY OIL',
  benab: 'BENAB', compass: 'COMPASS', agapet: 'AGAPET', infin: 'INFIN', maxxon: 'MAXXON', nasona: 'NASONA' };
const wordmark = (name) => `<text x="200" y="74" text-anchor="middle" font-family="${SANS}" font-weight="900" font-size="70" fill="#ffffff" font-style="italic" textLength="${Math.min(388, 52 * name.length)}" lengthAdjust="spacingAndGlyphs">${name}</text>`;

// ---- the atlas page: each drawing in its rectangle of its cell
let html = '<html><body style="margin:0;background:transparent"><div style="position:relative;width:1024px;height:2048px">';
for (const [id, [cell, x0, y0, x1, y1]] of Object.entries(DRAWINGS)) {
  const w = x1 - x0, h = y1 - y0, a = w / h;
  const left = (cell % 4) * 256 + x0, top = Math.floor(cell / 4) * 256 + y0;
  const body = art[id] ? art[id]() : wordmark(NAMES[id] ?? id.toUpperCase());
  const view = art[id] ? `0 0 ${(100 * a).toFixed(2)} 100` : '0 0 400 100';
  html += `<svg style="position:absolute;left:${left}px;top:${top}px" width="${w}" height="${h}" viewBox="${view}" preserveAspectRatio="xMidYMid meet">${body}</svg>`;
}
html += '</div></body></html>';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1024, height: 2048 }, deviceScaleFactor: 1 });
await page.setContent(html);
await page.waitForTimeout(300);
const png = await page.screenshot({ clip: { x: 0, y: 0, width: 1024, height: 2048 }, omitBackground: true });
await browser.close();
await writeFile(join(ROOT, 'public/textures/fuel-logos.png'), png);
console.log(`${Object.keys(DRAWINGS).length} drawings -> public/textures/fuel-logos.png (${(png.length / 1024).toFixed(0)} KB)`);
