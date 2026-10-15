// The fuel stations' logo atlas -> public/textures/fuel-logos.png (1024 x 2048, 4 x 8 square tiles of 256 px, in the
// order of TILES in src/fuel/brands.ts; each drawing centred at its ASPECT, 8 px in from the tile's edges, on a clear
// background). Drawn here as vector art after the signs in Street View (Accra, Aug to Oct 2024): GOIL, TotalEnergies,
// Star Oil and Shell as on their canopies and totems, LED price panels, and the generic kit's names. Kobina chose to
// have the logos on (15 Oct 2026).
//   node tools/fuel/logos.mjs
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const ROOT = new URL('../..', import.meta.url).pathname;
const src = await readFile(join(ROOT, 'src/fuel/brands.ts'), 'utf8');
const TILES = [...src.match(/export const TILES = \[([\s\S]*?)\] as const/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
const ASP = Object.fromEntries([...src.match(/ASPECT: number\[\] = TILES\.map\(\(t\) => \(\{([\s\S]*?)\}/)[1].matchAll(/'?([\w-]+)'?: ([\d.]+)/g)].map((m) => [m[1], +m[2]]));
const aspect = (t) => ASP[t] ?? 4.0;

const SANS = "'Arial Black', 'Helvetica Neue', Arial, sans-serif";
const SERIF = "Georgia, 'Times New Roman', serif";

// ---- the marks, each in a viewBox of its aspect (height 100)

/** GOIL's G: a thick rounded G, white with a soft grey edge (the raised letter on the totem and the canopy) */
const gMark = (x, y, s, fill = '#ffffff') => `<g transform="translate(${x},${y}) scale(${s / 100})">
  <path d="M78 30 A38 38 0 1 0 86 62 L86 50 L54 50 L54 64 L70 64 A24 24 0 1 1 66 34 Z" fill="${fill}" stroke="#d9d9d9" stroke-width="2"/></g>`;

const art = {
  // GOIL on the canopy fascia: the G and the name in white
  goil: () => `${gMark(6, 6, 88)}<text x="104" y="80" font-family="${SANS}" font-weight="900" font-size="78" fill="#ffffff" textLength="206" lengthAdjust="spacingAndGlyphs">GOIL</text>`,
  // GOIL down the totem's orange edge: the G, then G O I L stacked
  'goil-totem': () => {
    let o = gMark(2, 1, 26);
    ['G', 'O', 'I', 'L'].forEach((c, k) => { o += `<text x="15" y="${46 + k * 17.5}" text-anchor="middle" font-family="${SANS}" font-weight="900" font-size="17" fill="#ffffff">${c}</text>`; });
    return o;
  },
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

// ---- the atlas page
let html = '<html><body style="margin:0;background:transparent"><div style="position:relative;width:1024px;height:2048px">';
TILES.forEach((t, i) => {
  const a = aspect(t), cw = 240, w = a >= 1 ? cw : cw * a, h = a >= 1 ? cw / a : cw;
  const left = (i % 4) * 256 + 8 + (cw - w) / 2, top = Math.floor(i / 4) * 256 + 8 + (cw - h) / 2;
  const vb = `0 0 ${(100 * a).toFixed(1)} 100`;
  const body = art[t] ? art[t]() : wordmark(NAMES[t] ?? t.toUpperCase());
  const view = art[t] ? vb : '0 0 400 100';
  html += `<svg style="position:absolute;left:${left}px;top:${top}px" width="${w}" height="${h}" viewBox="${view}" preserveAspectRatio="xMidYMid meet">${body}</svg>`;
});
html += '</div></body></html>';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1024, height: 2048 }, deviceScaleFactor: 1 });
await page.setContent(html);
await page.waitForTimeout(300);
const png = await page.screenshot({ clip: { x: 0, y: 0, width: 1024, height: 2048 }, omitBackground: true });
await browser.close();
await writeFile(join(ROOT, 'public/textures/fuel-logos.png'), png);
console.log(`${TILES.length} tiles -> public/textures/fuel-logos.png (${(png.length / 1024).toFixed(0)} KB)`);
