// The Sea in six parts, as its rows in Entities will work: an eye hides a part, Inspect shows it alone. A drawing of the
// behaviour, not the game's look.
(() => {
  const el = (id) => document.getElementById(id), svg = el('pcut'), tree = el('ptree');
  if (!svg || !tree) return;
  let sd = 7; const rnd = (a = 1, b = 0) => { sd = (sd * 16807) % 2147483647; return b + (a - b) * (sd / 2147483647); };
  const W = 960, H = 540, L = 150;                                        // L: the water's level
  const bed = (x) => 470 - 330 * Math.pow(Math.max(0, (x - 560) / 400), 1.35) - 34 * Math.exp(-(((x - 610) / 48) ** 2)) + 7 * Math.sin(x / 41);      // out to sea on the left, a bar, the beach
  const line = (f, a, b, s = 8) => { let d = ''; for (let x = a; x <= b; x += s) d += `${d ? 'L' : 'M'}${x} ${f(x).toFixed(1)}`; return d; };
  const wave = (x) => L - 13 * Math.pow(Math.max(0, Math.sin(x / 47 + .6)), 3) * (.5 + x / 1100) + 3 * Math.sin(x / 23);
  let shore = 640; while (bed(shore) > wave(shore) + 1) shore += 2;        // where the water meets the sand
  const fish = (x, y, s, c, dir = 1) => `<path transform="translate(${x.toFixed(0)} ${y.toFixed(0)}) scale(${s * dir} ${s})" fill="${c}" d="M20 0C12-8-6-8-14-1L-24-8-21 0-24 8-14 1C-6 8 12 8 20 0z"/>`;
  const shark = `<g transform="translate(205 338)" fill="#3f5560"><path d="M88 2C60-15 5-19-40-6L-84-30-74 0-88 22-42 6C0 18 56 14 88 2z"/><path d="M8-14 24-46 38-11z"/><path d="M22 9 2 34 44 11z"/><path d="M84-15 96-17 98 20 86 18z"/></g>`;
  let shoal = ''; for (let i = 0; i < 34; i++) shoal += fish(430 + rnd(75, -75), 250 + rnd(34, -34), rnd(.42, .3), i % 3 ? '#e6f1f2' : '#c3d9dd');
  let pandora = ''; for (let i = 0; i < 6; i++) pandora += fish(590 + rnd(60, -50), 372 + rnd(18, -18), rnd(.8, .62), '#d3705c', i % 2 ? 1 : -1);
  const blade = (x, h, c) => { const y = bed(x) + 3, k = rnd(12, -4); return `<path d="M${x.toFixed(0)} ${y.toFixed(0)}q${(k / 2).toFixed(0)} ${(-h / 2).toFixed(0)} ${k.toFixed(0)} ${(-h).toFixed(0)}" stroke="${c}" stroke-width="3" fill="none" stroke-linecap="round"/>`; };
  let grass = ''; for (let i = 0; i < 90; i++) { const x = rnd(640, 470); grass += blade(x, rnd(34, 16), i % 2 ? '#5d8a32' : '#7ba03a'); }
  const fan = (x, s, c) => { const y = bed(x) + 2; let d = ''; for (let a = -60; a <= 60; a += 15) { const r = (a * Math.PI) / 180; d += `M${x} ${y - 6}Q${x + Math.sin(r) * 18 * s} ${y - 30 * s} ${x + Math.sin(r) * 38 * s} ${y - Math.cos(r) * 62 * s}`; } return `<path d="${d}" stroke="${c}" stroke-width="3.4" fill="none" stroke-linecap="round"/>`; };
  let weed = ''; for (let i = 0; i < 16; i++) weed += blade(rnd(330, 285), rnd(66, 34), '#8a6424');
  const rock = (x, w, h, c, d = 0) => { const y = bed(x) + 16 + d; return `<path fill="${c}" d="M${x - w} ${y}L${x - w * .82} ${y - h * .55}L${x - w * .35} ${y - h}L${x + w * .2} ${y - h * .86}L${x + w * .62} ${y - h * .97}L${x + w} ${y - h * .3}L${x + w * 1.05} ${y}z"/><path fill="#0002" d="M${x - w * .35} ${y - h}L${x + w * .2} ${y - h * .86}L${x + w * .1} ${y}L${x - w * .5} ${y}z"/>`; };
  let specks = ''; for (let i = 0; i < 70; i++) { const x = rnd(780, 10), y = rnd(bed(x) - 12, L + 18); specks += `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${rnd(1.8, .7).toFixed(1)}" fill="#fff" opacity=".55"/>`; }
  let shafts = ''; for (const x of [90, 190, 330, 480, 560]) shafts += `<path d="M${x} ${L}L${x + 34} ${L}L${x - 60} 460L${x - 130} 460z" fill="url(#gsh)"/>`;
  let foam = ''; for (let i = 0; i < 60; i++) { const x = rnd(shore - 4, 745); foam += `<ellipse cx="${x.toFixed(0)}" cy="${(wave(x) + rnd(3, -3)).toFixed(1)}" rx="${rnd(11, 3).toFixed(1)}" ry="${rnd(4.5, 1.6).toFixed(1)}" fill="#fff"/>`; }
  const water = `${line(wave, 0, shore)}${line(bed, 0, shore).replace('M', 'L')}`;
  const body = `M0 ${H}${line(bed, 0, W).replace('M', 'L')}L${W} ${H}z`;
  let wd = line(wave, 0, shore); for (let x = shore; x >= 0; x -= 8) wd += `L${x} ${Math.max(wave(x), bed(x)).toFixed(1)}`;
  wd += `L0 ${bed(0).toFixed(1)}`;
  // [id, name, what is in it, the drawing, the box Inspect frames]
  const PARTS = [
    ['top', 'Surface', 'Water, Foam, Reflections, Spray. Your drawn Surf, Rip currents and Water looks sit here too.',
      `<path d="${line(wave, 0, shore)}" stroke="#0f7f86" stroke-width="6" fill="none"/><path d="${line((x) => wave(x) - 2, 0, shore)}" stroke="#e9fbf7" stroke-width="2" fill="none" stroke-dasharray="46 22 12 30"/>${foam}`, [420, 60, 480, 270]],
    ['in', 'Underwater', 'Haze and colour, Sun shafts, Drifting specks. Hide it and the water is clear when you dive.', `<path d="${wd}z" fill="url(#gwa)"/>${shafts}${specks}`, [0, 100, 800, 420]],
    ['fish', 'Sea animals', 'A row for each kind by its own name: Round sardinella, Red pandora, Scalloped hammerhead, tuna, marlin and the rest. Hunts too.', shoal + pandora + shark, [90, 170, 600, 280]],
    ['weed', 'Sea plants', 'A row for each kind: Seagrass, Sargassum, Sea lettuce, Sea fan, Sea whip, sponges, Tape grass.', grass + weed + fan(398, 1, '#8a2f70') + fan(442, .75, '#d8742a'), [250, 330, 420, 200]],
    ['rock', 'Sea bed items', 'Reef rocks, Rock outcrops, Rock ledges, Boulder piles, and anything you put down there, like a wreck or an anchor.', rock(120, 88, 74, '#857c6c') + rock(215, 34, 30, '#948a7a') + rock(372, 40, 34, '#7e776a') + rock(700, 26, 24, '#8a8474') + rock(738, 18, 15, '#948a7a'), [10, 320, 480, 210]],
    ['bed', 'Sea bed', 'The bed’s shape and its sand, Beach beds, Sandbars, Rock shelves, Harbour floors.', `<path d="${body}" fill="url(#gbe)"/>`, [390, 100, 570, 430]],
  ];
  const ORDER = ['bed', 'in', 'rock', 'weed', 'fish', 'top'];             // drawn back to front
  svg.innerHTML = `<defs><linearGradient id="gwa" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4fc9bd" stop-opacity=".55"/><stop offset="1" stop-color="#0d5c74" stop-opacity=".66"/></linearGradient>
<linearGradient id="gsh" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".34"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
<linearGradient id="gbe" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#a58d68"/><stop offset=".85" stop-color="#cdb48a"/><stop offset="1" stop-color="#ecd9b0"/></linearGradient></defs>` + ORDER.map((id) => `<g data-p="${id}">${PARTS.find((p) => p[0] === id)[3]}</g>`).join('');
  const EYE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>';
  tree.innerHTML = PARTS.map(([id, n, w]) => `<div class="part" data-p="${id}"><button class="eye" data-e="${id}" aria-pressed="true" aria-label="Show ${n}" title="Hide or show">${EYE}<path class="sl" d="M4 4l16 16" hidden/></svg></button><b>${n}</b><button class="b" data-i="${id}">Inspect</button><small>${w}</small></div>`).join('');
  const hidden = new Set(); let solo = null;
  const draw = () => {
    for (const g of svg.querySelectorAll('g[data-p]')) g.style.display = (solo ? g.dataset.p === solo : !hidden.has(g.dataset.p)) ? '' : 'none';
    for (const r of tree.querySelectorAll('.part')) {
      const off = hidden.has(r.dataset.p), b = r.querySelector('.eye');
      r.classList.toggle('off', off); b.setAttribute('aria-pressed', String(!off)); b.querySelector('.sl').toggleAttribute('hidden', !off); b.querySelector('.sl').style.display = off ? '' : 'none';
    }
    const p = PARTS.find((q) => q[0] === solo);
    svg.setAttribute('viewBox', p ? p[4].join(' ') : `0 0 ${W} ${H}`); svg.style.aspectRatio = `${W} / ${H}`;
    el('pbar').hidden = !p; if (p) el('pname').textContent = `Inspecting ${p[1]}`;
    const gone = PARTS.filter((q) => hidden.has(q[0])).map((q) => q[1]);
    el('pwhat').textContent = p ? `In it: ${p[2]} Its Properties would show how many are drawn, and what they cost.` : gone.length ? `Hidden: ${gone.join(', ')}. A hidden part costs nothing.` : 'Everything is showing.';
  };
  const step = (k) => { solo = PARTS[(PARTS.findIndex((p) => p[0] === solo) + k + PARTS.length) % PARTS.length][0]; draw(); };
  tree.onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.e) { if (!hidden.delete(b.dataset.e)) hidden.add(b.dataset.e); } else solo = b.dataset.i;
    draw();
  };
  el('pprev').onclick = () => step(-1); el('pnext').onclick = () => step(1); el('pdone').onclick = () => { solo = null; draw(); };
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && solo) { solo = null; draw(); } });
  draw();
})();
