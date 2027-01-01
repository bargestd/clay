// Is a place found by the names people know it by? The real index (src/search/places.ts, wasm/accra-search) over the city's own names, asked what people type, from the middle of the city.
//   node tools/search/searchcheck.mjs                 the questions below
//   node tools/search/searchcheck.mjs "labadi"        what one finds, best first
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const ROOT = fileURLToPath(new URL('../../', import.meta.url)), data = (f) => JSON.parse(readFileSync(`${ROOT}public/data/v1/${f}`, 'utf8'));
const vite = await createServer({ root: ROOT, configFile: false, logLevel: 'error', define: { __EDITOR__: 'true' }, server: { middlewareMode: true, watch: null, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
const load = (p) => vite.ssrLoadModule(p);
(await load('/src/wasm/search/accra_search.js')).initSync({ module: readFileSync(`${ROOT}src/wasm/search/accra_search_bg.wasm`) });
const { SearchIndex } = await load('/src/search/index.ts'), { GROUP } = await load('/src/search/engine.ts'), P = await load('/src/search/places.ts'), { COMPANY, stationName } = await load('/src/fuel/names.ts'), { STATIONS } = await load('/src/fuel/stations.gen.ts');

const X = 0, Y = -3000, index = new SearchIndex();
index.add(P.firstItems(data('places.json'), data('bookmarks.json'), data('landmarks.json'), {}));
index.add(P.moreItems(data('names.json'), {}));
const find = (q, n = 60) => index.search(q, X, Y, n), far = (h) => Math.hypot(h.x - X, h.y - Y), show = (h) => `${h.name}${h.as ? ` (${h.as})` : ''}`;
const ask = process.argv[2];
if (ask) { for (const h of find(ask, 25)) console.log(h.tier, Object.keys(GROUP).find((k) => GROUP[k] === h.group).padEnd(14), (far(h) / 1000).toFixed(1).padStart(5), 'km ', show(h)); await vite.close(); process.exit(0); }

let asked = 0; const wrong = [], is = (what, ok, got) => { asked++; if (!ok) wrong.push(`${what}: ${got}`); };
const list = (hits) => hits.slice(0, 4).map(show).join(' | ') || 'nothing', nearestFirst = (hits) => hits.every((h, i) => !i || far(h) >= far(hits[i - 1]) - 1);
// the kind alone, one or many, lists them by distance; so does a company
for (const k of ['filling station', 'filling stations', 'fuel station', 'fuel stations', 'petrol station', 'gas stations', ...Object.values(COMPANY).filter((c) => c.name && STATIONS.some((s) => COMPANY[s.b] === c)).flatMap((c) => [c.name, `${c.name} filling station`, `${c.name} fuel stations`])]) {
  const hits = find(k).filter((h) => h.tier === 0 || h.group === GROUP.fuel), company = Object.values(COMPANY).find((c) => c.name && k.startsWith(c.name));
  const top = find(k, 5), fuel = top.filter((h) => h.group === GROUP.fuel), all = company ? STATIONS.filter((s) => COMPANY[s.b] === company).length : STATIONS.length;
  is(`"${k}" has the stations first`, fuel.length >= Math.min(4, all) && (!company || fuel.every((h) => h.name.startsWith(company.name))), list(top));
  is(`"${k}" has the nearest first`, nearestFirst(hits.filter((h) => h.group === GROUP.fuel).slice(0, Math.min(30, all))), list(hits));
}
// each area and each station by its name
for (const area of new Set(STATIONS.map((s) => s.n))) for (const k of ['filling station', 'fuel stations']) {
  const n = STATIONS.filter((s) => s.n === area).length, top = find(`${area} ${k}`, n);
  is(`"${area} ${k}"`, top.filter((h) => h.group === GROUP.fuel && h.name.endsWith(` ${area}`)).length >= Math.min(n, 1) && top[0].group === GROUP.fuel, list(top));
}
for (const s of STATIONS) { const top = find(stationName(s), 20); is(stationName(s), top.some((h) => h.fuel === s.id) || top.every((h) => h.name === stationName(s)), list(top)); }
// the train stations, the airport and the mall, by the name they have and the one they had
const first = (q, name, as) => { const h = find(q, 1)[0]; is(`"${q}"`, h?.name === name && (!as || h.as === as), h ? show(h) : 'nothing'); };
const M = 'Chale City Mall', A = 'Chale City International Airport';
first('Chale City Mall', M); first('Accra Mall', M, 'Accra Mall'); first('accra mal', M, 'Accra Mall'); first('mall', M);
first(A, A); first('Kotoka International Airport', A, 'Kotoka International Airport'); first('Accra International Airport', A, 'Accra International Airport'); first('airport', A); first('KIA', A);
first('Kotoka Terminal 3', `${A} Terminal 3`, 'Kotoka Terminal 3');
for (const s of ['Afienya', 'Ashaiman', 'Community 1', 'Tema Harbour', 'Tema', 'Baatsona', 'Odo', 'Accra', 'Asaprochona']) for (const k of ['train station', 'railway station']) first(`${s} ${k}`, `${s} train station`);
for (const k of ['train station', 'train stations', 'railway stations']) is(`"${k}"`, find(k, 5).every((h) => h.group === GROUP.trainStation), list(find(k, 5)));
// a signed place is there once
for (const n of [M, A, 'Afienya train station']) is(`${n} once`, find(n, 20).filter((h) => h.name === n).length === 1, list(find(n, 20).filter((h) => h.name === n)));
console.log(wrong.length ? `${wrong.slice(0, 40).join('\n')}\n${wrong.length} of ${asked} wrong` : `all ${asked} found, in an index of ${index.size}`);
await vite.close(); process.exit(wrong.length ? 1 : 0);
