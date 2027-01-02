// The credits page of the game that ships (public/credits.html), shown in its pause menu's Credits panel too (src/game/screens/credits.screen.json), out of its list
// (src/credits/models.json) and the map data's own lines (public/data/v1/manifest.json). The licences
// ask for the credit to be easy to find in what players get, and the editor is not in that build.
//   node tools/credits.mjs    (npm run build does it)
import { readFileSync, writeFileSync } from 'node:fs';

const at = (p) => new URL(`../${p}`, import.meta.url);
const groups = JSON.parse(readFileSync(at('src/credits/models.json'), 'utf8'));
const data = JSON.parse(readFileSync(at('public/data/v1/manifest.json'), 'utf8')).attribution;
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const link = (href, text) => `<a href="${esc(href)}" rel="noreferrer">${esc(text)}</a>`;

for (const g of groups) for (const r of g.rows) {
  for (const k of ['title', 'by', 'licence', 'use']) if (!r[k]) throw new Error(`credits: "${r.title}" in ${g.group} has no ${k} (write "unknown")`);
  if (r.licence.startsWith('CC BY') && !r.url && !/MakeHuman community/.test(r.use)) throw new Error(`credits: "${r.title}" is ${r.licence} and has no link`);
}
const row = (r) => `<li>${r.url ? link(r.url, r.title) : esc(r.title)} by ${esc(r.by)} <span>${r.licence === 'unknown' ? 'licence unknown' : esc(r.licence)}</span><br>${esc(r.use)}</li>`;
const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Accra Flight: credits</title>
<style>
  body { margin: 0; background: #101418; color: #dfe5e9; font: 15px/1.5 system-ui, sans-serif; }
  main { max-width: 760px; margin: 0 auto; padding: 32px 20px 64px; }
  h1 { font-size: 26px; margin: 0 0 8px; } h2 { font-size: 17px; margin: 32px 0 8px; }
  ul { margin: 0; padding: 0; list-style: none; } li { padding: 8px 0; border-top: 1px solid #263038; overflow-wrap: anywhere; }
  a { color: #c6f07a; } span { color: #a9b3ba; }
</style>
</head>
<body><main>
<h1>Credits</h1>
<p>What Accra Flight is made from, and the licences it is shown under. Most models were changed for the game: resized, repainted, and made lighter.</p>
<h2>The map</h2>
<ul>
${data.map((l) => `<li>${esc(l)}</li>`).join('\n')}
<li>OpenStreetMap data is available under the Open Database Licence: ${link('https://www.openstreetmap.org/copyright', 'openstreetmap.org/copyright')}. The map packs are a derivative database offered under the same licence.</li>
</ul>
${groups.map((g) => `<h2>${esc(g.group)}</h2>\n<ul>\n${g.rows.map(row).join('\n')}\n</ul>`).join('\n')}
<p>CC BY 4.0: ${link('https://creativecommons.org/licenses/by/4.0/', 'creativecommons.org/licenses/by/4.0')}. "Unknown" means the source has not been found yet.</p>
</main></body>
</html>
`;
writeFileSync(at('public/credits.html'), html);
const rows = groups.flatMap((g) => g.rows);
console.log(`credits: ${rows.length} from outside, ${rows.filter((r) => r.by === 'unknown' || r.licence === 'unknown').length} unknown, ${rows.filter((r) => r.licence === 'licence to be settled').length} with a licence to settle; public/credits.html ${(html.length / 1024).toFixed(0)} KB`);
