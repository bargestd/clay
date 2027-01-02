// The website: every page made from text and code into plain files that any web server can hold.
//   node website/build.mjs [--draft]      into website/out. --draft: a picture that was not taken yet is left out
//   node website/build.mjs --serve[=5480]  built, then served on this machine only, and built again when a page is asked for
// No package is needed: Node alone. Pictures of Clay come from website/pictures (website/tools/shots.mjs), which git ignores; the clay ones are
// website/art, kept in git (how they were made: docs/worklog/clay-pictures-session.md).
import { createServer } from 'node:http';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { colour, esc } from './lib/colour.mjs';
import { markdown } from './lib/markdown.mjs';
import { news } from './lib/news.mjs';
import { zip } from './lib/zip.mjs';
import { DOCS, SITE } from './site.mjs';

const HERE = import.meta.dirname, ROOT = join(HERE, '..'), OUT = join(HERE, 'out'), flag = (k) => process.argv.find((a) => a === `--${k}` || a.startsWith(`--${k}=`)), DRAFT = !!flag('draft');
const read = (f) => readFileSync(join(ROOT, f), 'utf8'), icon = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const I = { find: 'M11 4.5a6.5 6.5 0 1 0 0 13a6.5 6.5 0 0 0 0-13zM15.8 15.8 20 20', light: 'M12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8zM12 2.5V5M12 19v2.5M2.5 12H5M19 12h2.500M5.300 5.300 7 7M17 17l1.700 1.700M18.700 5.300 17 7M7 17l-1.700 1.700', list: 'M4 7H20M4 12H20M4 17H14', down: 'M12 4V15M7.500 11 12 15.500 16.500 11M5 20H19' };
/** the width and height of a JPEG, so that the page keeps its place before the picture is there */
function sizeOf(f) { const b = readFileSync(f); for (let i = 2; i < b.length;) { const k = b[i + 1], n = b.readUInt16BE(i + 2); if (k >= 0xc0 && k <= 0xc3) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]; i += 2 + n; } throw new Error(`${f} is no JPEG`); }

export function build() {
  rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT, { recursive: true });
  const rel = JSON.parse(read('website/releases.json')), find = [], made = new Set(), wanted = [];
  for (const f of ['inter-latin.woff2', 'inter-latin-ext.woff2', 'OFL.txt']) cpSync(join(ROOT, 'src/editor/frame/fonts', f), join(OUT, 'theme', f));
  for (const f of ['site.css', 'site.js']) cpSync(join(HERE, 'theme', f), join(OUT, 'theme', f));
  for (const f of ['icon-32.png', 'icon-192.png', 'apple-touch-icon-180.png']) cpSync(join(ROOT, 'public/icons', f), join(OUT, 'theme', f));
  /** what the docs are of: the code's version, which may not be out yet */
  const now = JSON.parse(read('.release-please-manifest.json'))['.'], early = now === rel.version ? '' : `<p class="early">These pages are about Clay ${now}. The download is still ${rel.version}, so some of what they show may not be in it yet.</p>`;
  const pics = join(HERE, 'pictures'); if (existsSync(pics)) for (const f of readdirSync(pics).filter((f) => f.endsWith('.jpg'))) cpSync(join(pics, f), join(OUT, 'pictures', f));
  cpSync(join(HERE, 'art'), join(OUT, 'art'), { recursive: true });

  /** `at`: the page's folder, '' for the front. Everything is linked from there, so the site works in a folder of a server too */
  const page = (at, { title, about, body, kind = '' }) => {
    const up = '../'.repeat(at ? at.split('/').length : 0) || './', to = (h) => (h.startsWith('/') ? (wanted.push([at, h]), up + h.slice(1)) : h);
    const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(about)}"><link rel="canonical" href="${SITE.address}/${at ? `${at}/` : ''}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(about)}"><meta property="og:image" content="${SITE.address}/pictures/editor.jpg">
<link rel="icon" href="${up}theme/icon-32.png"><link rel="apple-touch-icon" href="${up}theme/apple-touch-icon-180.png"><link rel="stylesheet" href="${up}theme/site.css">
<script>try{const t=localStorage.getItem('clay.site.theme');if(t)document.documentElement.dataset.theme=t}catch{}</script><script type="module" src="${up}theme/site.js"></script></head>
<body class="${kind}" data-up="${up}"><a class="skip" href="#main">Skip to the page</a>
<header class="top"><a class="mark" href="${up}"><img src="${up}theme/icon-192.png" width="24" height="24" alt="">Clay</a>
<nav aria-label="Site"><a href="${up}docs/first-project/"${at.startsWith('docs') ? ' aria-current="true"' : ''}>Docs</a><a href="${up}examples/"${at.startsWith('examples') ? ' aria-current="true"' : ''}>Examples</a><a href="${up}download/"${at === 'download' ? ' aria-current="true"' : ''}>Download</a><a href="${SITE.code}">GitHub</a></nav>
<div class="acts"><button class="find" type="button" data-find><span>${icon(I.find)}<b>Find</b></span><kbd>⌘ K</kbd></button><button class="ib" type="button" data-theme-switch aria-label="Light or dark">${icon(I.light)}</button></div></header>
${body(to, up)}
<dialog class="finder" aria-label="Find in the docs"><form method="dialog"><label>${icon(I.find)}<input type="search" placeholder="Find in the docs" aria-label="Find in the docs" autocomplete="off"></label></form><ul></ul></dialog>
</body></html>`;
    mkdirSync(join(OUT, at), { recursive: true }); writeFileSync(join(OUT, at, 'index.html'), html); made.add(`/${at ? `${at}/` : ''}`);
  };
  const picture = (up, src, alt, eager) => { const f = join(OUT, 'pictures', `${src}.jpg`); if (!existsSync(f)) { if (!DRAFT) throw new Error(`no picture ${src}: node website/tools/shots.mjs`); return ''; } const [w, h] = sizeOf(f); return `<img src="${up}pictures/${src}.jpg" width="${w / 2}" height="${h / 2}" alt="${alt}"${eager ? ' fetchpriority="high"' : ' loading="lazy"'}>`; };
  /** a picture made for the site. It says nothing the words beside it do not, so it is passed over when a page is read aloud */
  const art = (up, name, w, h) => `<img class="art" src="${up}art/${name}.webp" width="${w}" height="${h}" alt="" loading="lazy">`;
  const foot = (up) => `<footer class="foot"><p>Clay is free and open source, under the MIT licence.</p><nav aria-label="More"><a href="${up}docs/first-project/">Docs</a><a href="${up}examples/">Examples</a><a href="${up}download/">Download</a><a href="${up}new/">What is new</a><a href="${SITE.code}">GitHub</a><a href="${SITE.code}/blob/main/LICENSE">Licence</a></nav></footer>`;

  // the docs
  /** a page's first words, for who finds it from outside */
  const first = (t) => (/^#[^\n]*\n+(?![|#`>])([^\n]+)/.exec(t)?.[1] ?? '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[*`]/g, '');
  const ready = DOCS.flatMap((g) => g.pages);
  ready.forEach((p, k) => page(`docs/${p.id}`, { kind: 'docs', title: `${p.title} · Clay`, about: first(p.make ? p.make(read) : read(p.from)) || `${p.title}: Clay's documentation.`, body: (to, up) => {
    const m = markdown(p.make ? p.make(read) : read(p.from), { link: to, picture: (s, a) => `<figure class="pic">${picture(up, s, a)}</figure>` }), before = ready[k - 1], after = ready[k + 1], on = m.heads.filter((h) => h.n === 2);
    let head = ''; find.push({ u: `docs/${p.id}/`, t: p.title, h: '', x: '' });
    for (const part of m.html.split(/(?=<h[23] id=)/)) { const h = /^<h[23] id="([^"]+)">.*?<\/h[23]>/s.exec(part); head = h ? m.heads.find((x) => x.id === h[1]).text : ''; find.push({ u: `docs/${p.id}/${h ? `#${h[1]}` : ''}`, t: p.title, h: head, x: part.slice(h?.[0].length ?? 0).replace(/<\/?(i|b|em|code|a|kbd)\b[^>]*>/g, '').replace(/<[^>]+>/g, ' ').replace(/&(lt|gt|quot|amp);/g, (_, k) => ({ lt: '<', gt: '>', quot: '"', amp: '&' })[k]).replace(/\s+/g, ' ').trim().slice(0, 900) }); }
    const side = DOCS.map((g) => `<section><h2>${g.title}</h2><ul>${g.pages.map((q) => `<li><a href="${up}docs/${q.id}/"${q === p ? ' aria-current="page"' : ''}>${q.title}</a></li>`).join('')}</ul></section>`).join('');
    return `<div class="frame"><details class="side" open><summary>${icon(I.list)}${esc(p.title)}</summary><nav aria-label="Docs">${side}</nav></details><main id="main"><article>${early}${m.html}</article>
<nav class="next" aria-label="Before and after">${before ? `<a href="${up}docs/${before.id}/"><small>Before</small>${before.title}</a>` : '<i></i>'}${after ? `<a href="${up}docs/${after.id}/"><small>Next</small>${after.title}</a>` : ''}</nav>${foot(up)}</main>
<aside class="on">${on.length > 1 ? `<h2>On this page</h2><ul>${on.map((h) => `<li><a href="#${h.id}">${h.text}</a></li>`).join('')}</ul>` : ''}</aside></div>`; } }));

  // the download
  const mb = (n) => `${Math.round(n / 1e6)} MB`, file = (chip, small = '') => { const f = rel.files.find((x) => x.name === `Clay-${rel.version}-mac-${chip}${small}.dmg`); if (!f) throw new Error(`no installer for ${chip}${small}`); return { url: `${SITE.code}/releases/download/v${rel.version}/${f.name}`, mb: mb(f.size) }; };
  const day = new Date(`${rel.at}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  page('download', { title: 'Download Clay', about: `Clay ${rel.version} for the Mac, free.`, kind: 'plain', body: (_to, up) => `<main id="main" class="narrow"><h1>Download Clay</h1><p class="lead">Version ${rel.version}, ${day}. Free, for macOS 13 or later.</p>
${art(up, 'download', 1440, 617)}
<ul class="gets">${[['arm64', 'Mac with an Apple chip', 'M1 and later'], ['x64', 'Mac with an Intel chip', 'Made for it, and not yet tried on a real one']].map(([c, n, s]) => { const f = file(c); return `<li><div><b>${n}</b><span>${s}</span></div><a class="go" href="${f.url}">${icon(I.down)}Download<small>${f.mb}</small></a></li>`; }).join('')}</ul>
<p class="quiet">Not sure which? Apple menu, About This Mac: it says Chip, or Processor.</p>
<h2>The first time you open it</h2><p>Clay is not signed with Apple yet, so your Mac will say it could not check who made it. You do this once:</p>
<ol><li>Drag Clay onto Applications, and open it. Press <b>Done</b> on the warning.</li><li>Open <b>System Settings ▸ Privacy &amp; Security</b> and scroll down to where it speaks of Clay.</li><li>Press <b>Open Anyway</b>.</li></ol>
<p>After that, Clay tells you when there is a newer version. Nothing is fetched until you press Update. <a href="${up}new/">What is new in ${rel.version}</a>.</p>
<h2>Windows and Linux</h2><p>There is no installer for them yet. The code is <a href="${SITE.code}">on GitHub</a>. Games you make with Clay on a Mac can already be exported for Windows.</p>
<p class="then"><a class="go" href="${up}docs/first-project/">Make your first project</a></p></main>${foot(up)}` });

  // what is new: only what can be downloaded
  const told = news(read('CHANGELOG.md'), rel), say = (l) => `<ul>${l.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
  if (now !== rel.version) console.log(`the docs are of ${now}, the download is ${rel.version}: after ${now} is published, node website/tools/releases.mjs`);
  page('new', { title: 'What is new in Clay', about: `What changed in Clay ${rel.version}, and in the versions before it.`, kind: 'plain', body: (_to, up) => `<main id="main" class="narrow news"><h1>What is new</h1><p class="lead">The app tells you when there is a newer version, and fetches it when you press Update.</p>
${told.map((n) => `<section><h2 id="v${n.version}">${n.version}</h2><p class="quiet">${n.day}</p>${n.added.length ? `<h3>New</h3>${say(n.added)}` : ''}${n.mended.length ? `<h3>Mended</h3>${say(n.mended)}` : ''}</section>`).join('')}<p class="then"><a class="go" href="${up}download/">Download Clay ${rel.version}</a></p></main>${foot(up)}` });

  // the examples: each a project to take, as it is in website/examples
  const exs = JSON.parse(read('website/examples/index.json')), dir = (id) => join(HERE, 'examples', id); mkdirSync(join(OUT, 'examples'), { recursive: true });
  for (const e of exs) { e.scripts = existsSync(join(dir(e.id), 'scripts')) ? readdirSync(join(dir(e.id), 'scripts')).sort() : []; e.zip = zip(['clay.project.json', 'world.json', ...e.scripts.map((f) => `scripts/${f}`)].map((f) => [`${e.id}/${f}`, readFileSync(join(dir(e.id), f))])); writeFileSync(join(OUT, 'examples', `${e.id}.zip`), e.zip); }
  const line = (x) => esc(x).replace(/`([^`]+)`/g, '<code>$1</code>');
  page('examples', { title: 'Example projects for Clay', about: 'Small finished projects to open, play and take apart.', kind: 'plain', body: (_to, up) => `<main id="main" class="narrow shows"><h1>Examples</h1><p class="lead">Small projects, finished and free to take apart. Use anything in them in a game of yours.</p>
${exs.map((e) => `<section><h2 id="${e.id}">${e.title}</h2>${picture(up, `example-${e.id}`, `${e.title}, as it plays`).replace(/^(<img.*)$/, '<figure class="pic">$1</figure>')}<p>${line(e.about)}</p><p><b>What to look at.</b> ${line(e.look)}</p><p class="does"><a class="quietgo" href="${up}examples/${e.id}.zip" download>${icon(I.down)}Download ${e.title}<small>${Math.max(1, Math.round(e.zip.length / 1024))} KB</small></a></p>${e.scripts.map((f) => `<details><summary>${f}</summary><figure class="code"><pre tabindex="0"><code>${colour(readFileSync(join(dir(e.id), 'scripts', f), 'utf8').trim(), 'js')}</code></pre></figure></details>`).join('')}</section>`).join('')}
<h2 id="open">To open one</h2><ol><li>Unzip it, and put its folder where you keep your projects.</li><li>In Clay, press <b>File ▸ Open Project…</b> and choose the folder.</li><li>Press <b>Play</b>.</li></ol><p>They were made with Clay ${now}.${now !== rel.version ? ` Collect and Crossing need that version or a later one.` : ''}</p></main>${foot(up)}` });

  // the front
  const packs = [...read('src/data/packs.ts').matchAll(/\{ id: '(\w+)', name: '([^']+)', about: '([^']+)'/g)].map(([, , n, a]) => [n, a.split(/(?<=\.) /)[0]]);
  const door = /```js door\.js\n([\s\S]*?)\n```/.exec(read('public/clay/scripts.md'))?.[1]; if (!door || packs.length < 5) throw new Error('the front page’s script or packs are not where they were');
  page('', { title: 'Clay, a game engine and editor', about: 'Clay is a free game engine with its editor. Build a 3D world, make it do things with short scripts, and put the game on the web.', kind: 'front', body: (_to, up) => `<main id="main">
<section class="hero"><h1>Build a world.<br>Make it a game.</h1><div><p>Clay is a free game engine with its editor. Place things, give them short scripts, press Play, and put the game on the web.</p>
<p class="does"><a class="go" href="${up}download/">Download for Mac</a><a class="quietgo" href="${up}docs/first-project/">Make your first project</a></p></div></section>
<figure class="stage">${picture(up, 'editor', 'The Clay editor: a lake with trees round it and a road with cars, a parasol picked, its settings at the right', true)}<figcaption>Lakeside, one of the <a href="${up}examples/">examples</a>. The cars drive, the water moves, and every part of it can be picked and changed.</figcaption></figure>
<section class="pair"><div><h2>A door that opens when you come near</h2><p>Scripts are plain JavaScript, with nothing to install or build. Save one while the game plays, and it goes on from where it was.</p><p>Start from a ready one: a door, a lamp, a path, a score. For heavy work, write it in Rust, Zig or C++ instead.</p><p><a href="${up}docs/scripts/">How scripts work</a></p></div>
<figure class="code"><figcaption>door.js</figcaption><pre tabindex="0"><code>${colour(door, 'js')}</code></pre></figure></section>
<section class="packs"><h2>Turn on only what your game needs</h2><p class="lead">A new project is a floor, a sky and a sun. The rest comes in packs. One that is off is never fetched, and is not in the game you export.</p>${art(up, 'packs', 1448, 490)}<dl>${packs.map(([n, a]) => `<div><dt>${n}</dt><dd>${esc(a)}</dd></div>`).join('')}</dl></section>
<section class="pair even"><div>${art(up, 'together', 1280, 720)}<h2>Build it together</h2><p>Invite somebody, and you are in the same world at once. Each of you claims the blocks you work on, so nobody undoes anybody else’s work.</p><p>It runs on a machine of yours. There is no account to make and no service to pay for.</p></div>
<div>${art(up, 'tools', 1280, 720)}<h2>Make your own tools</h2><p>A plugin adds tools and panels to the editor for everyone in the project. Each one says what it wants to touch, and can touch nothing else until you allow it.</p><p><a href="${up}docs/plugins/">How plugins work</a></p></div></section>
<section class="runs"><h2>Where it runs</h2><div class="wide"><table><tbody><tr><th>The editor</th><td>Mac, as an app. Windows and Linux have no installer yet.</td></tr><tr><th>Your games</th><td>The web, Mac and Windows. Mac and Windows games are not signed, so the first start may show a warning.</td></tr><tr><th>Not yet</th><td>Phones as apps, Xbox and PlayStation.</td></tr></tbody></table></div></section>
<section class="last"><div>${art(up, 'first', 1560, 668)}<h2>Ten minutes to your first game</h2><p class="does"><a class="go" href="${up}docs/first-project/">Make your first project</a></p></div></section></main>${foot(up)}` });

  writeFileSync(join(OUT, 'find.json'), JSON.stringify(find));
  const lost = wanted.filter(([, h]) => !made.has(h.replace(/#.*/, ''))); if (lost.length) throw new Error(`links to nothing: ${lost.map((l) => l.join(' has ')).join(', ')}`);
  return made.size;
}

const serve = flag('serve');
console.log(`${build()} pages in website/out`);
if (serve) {
  const TYPE = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' }, port = Number(serve.split('=')[1] ?? 5480);
  createServer((q, r) => {
    let f = decodeURIComponent(new URL(q.url, 'http://x').pathname);
    if (f.endsWith('/')) { try { build(); } catch (e) { r.writeHead(500, { 'Content-Type': 'text/plain' }); r.end(e.stack); return; } f += 'index.html'; }
    const at = join(OUT, f); if (!at.startsWith(OUT) || !existsSync(at) || statSync(at).isDirectory()) { r.writeHead(404); r.end('not here'); return; }
    r.writeHead(200, { 'Content-Type': TYPE[extname(at)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(readFileSync(at));
  }).listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}/`));
}
