{
const $ = (i) => document.getElementById(i), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const press = (btns, on) => btns.forEach((b) => b.setAttribute('aria-pressed', on(b)));
const seen = (el, f) => new IntersectionObserver((e) => f(e[e.length - 1].isIntersecting)).observe(el);

// ---------- the live beach
(async () => {
  const cv = $('bc'), msg = $('bmsg'); let b, vis = true, pause = still, ball = false, last = 0;
  try { b = await Beach.make(cv, 'tex'); } catch (e) { msg.textContent = 'The live beach needs WebGL2 with float textures, which this browser does not offer.'; $('bbar').hidden = true; return; }
  msg.remove(); window.beach = b;
  const warm = () => { for (let i = 0; i < 60; i++) b.tick(1 / 60); b.draw(); }; warm(); warm();
  // someone has been here already
  { const path = (m, z, a, x0, x1) => { b.mode = m; b.walk = null; for (let i = 0; i <= 150; i++) { const x = x0 + (x1 - x0) * i / 150; b.move(x, z + a * Math.sin(x * .6)); if (i % 3 === 0) b.tick(1 / 120); } b.walk = null; }; path('quad', 8.3, .35, 7.8, -7.8); path('hoof', 7.3, .3, -7.8, 7.8); path('foot', 6.7, .35, 7.4, -7.4); b.mode = 'foot'; warm(); }
  const redraw = () => { if (pause) { b.tick(1 / 60); b.draw(); } };
  const at = (e) => { const r = cv.getBoundingClientRect(); return b.pick((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); };
  let down = false;
  cv.addEventListener('pointerdown', (e) => { b.auto.on = false; const [x, z] = at(e); if (ball) { b.drop(x, z); redraw(); return; } down = true; b.walk = null; b.move(x, z); b.step(x, z, b.mode === 'quad' ? -1.57 : 0); try { cv.setPointerCapture(e.pointerId); } catch {} redraw(); });
  cv.addEventListener('pointermove', (e) => { if (down) { b.move(...at(e)); redraw(); } });
  for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) cv.addEventListener(k, () => { down = false; b.walk = null; });
  let kx = 0, kz = 6; cv.addEventListener('keydown', (e) => { const d = { ArrowLeft: [-.3, 0], ArrowRight: [.3, 0], ArrowUp: [0, -.3], ArrowDown: [0, .3] }[e.key]; if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); b.drop(kx, kz); redraw(); } if (!d) return; e.preventDefault(); b.auto.on = false; kx = Math.max(-7, Math.min(7, kx + d[0])); kz = Math.max(1, Math.min(9.5, kz + d[1])); b.move(kx, kz); redraw(); });
  const ms = [...document.querySelectorAll('[data-m]')]; ms.forEach((x) => x.onclick = () => { ball = x.dataset.m === 'ball'; if (!ball) b.mode = x.dataset.m; b.walk = null; press(ms, (y) => y === x); if (ball && !b.ball) { b.drop(-1.2, 3.4); redraw(); } });
  const ks = [...document.querySelectorAll('[data-k]')]; ks.forEach((x) => x.onclick = () => { b.kind = +x.dataset.k; press(ks, (y) => y === x); redraw(); });
  const tog = (id, f) => { const x = $(id); x.onclick = () => { const on = x.getAttribute('aria-pressed') !== 'true'; x.setAttribute('aria-pressed', on); f(on, x); redraw(); }; };
  tog('brain', (on) => { b.rain = on ? 1 : 0; }); let to = 0; tog('bnear', (on) => { to = on ? 1 : 0; if (pause) b.near = to; }); tog('bpause', (on, x) => { pause = on; x.textContent = on ? 'Play' : 'Pause'; });
  if (still) { $('bpause').setAttribute('aria-pressed', 'true'); $('bpause').textContent = 'Play'; }
  $('bsun').oninput = (e) => { b.sun = +e.target.value; redraw(); }; $('bside').oninput = (e) => { b.pan = e.target.value / 100; redraw(); }; $('bsw').oninput = (e) => { b.swell = e.target.value / 100; redraw(); };
  seen(cv, (v) => { vis = v; });
  const loop = (t) => { requestAnimationFrame(loop); const dt = Math.min(.034, (t - last) / 1000); last = t; if (!vis || pause || document.hidden) return; b.near += (to - b.near) * Math.min(1, dt * 4); b.tick(dt); b.draw(); }; requestAnimationFrame(loop);
  new ResizeObserver(() => { if (pause) b.draw(); }).observe(cv);
})();

// ---------- the three close views: foam, water, canoe. Each is made when it comes near the screen and rests when it leaves it
const live = (id, msg, bar, cls, hook) => {
  const cv = $(id); let b, vis = false, pause = still, last = 0, busy = false;
  const start = async () => { if (busy) return; busy = true; try { b = await cls().make(cv, 'tex'); } catch (e) { $(msg).textContent = 'This view needs WebGL2 with float textures, which this browser does not offer.'; $(bar).hidden = true; return; } $(msg).remove(); hook(b, api); if (still) { for (let i = 0; i < 90; i++) b.tick(1 / 60); } b.draw(); };
  const api = { redraw: () => { if (b && pause) { b.tick(1 / 60); b.draw(); } }, get paused() { return pause; }, cv, uv: (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; }, each: null };
  new IntersectionObserver((e) => { if (e[e.length - 1].isIntersecting) start(); }, { rootMargin: '500px' }).observe(cv); seen(cv, (v) => { vis = v; });
  api.pause = (id) => { const x = $(id), set = () => { x.setAttribute('aria-pressed', pause); x.textContent = pause ? 'Play' : 'Pause'; }; x.onclick = () => { pause = !pause; set(); }; set(); };
  const loop = (t) => { requestAnimationFrame(loop); const dt = Math.min(.034, (t - last) / 1000); last = t; if (!b || !vis || pause || document.hidden) return; api.each?.(dt); b.tick(dt); b.draw(); }; requestAnimationFrame(loop);
  new ResizeObserver(() => { if (b && pause) b.draw(); }).observe(cv);
};
const flip = (id, f) => { const x = $(id); x.onclick = () => { const on = x.getAttribute('aria-pressed') !== 'true'; x.setAttribute('aria-pressed', on); f(on); }; };
const nearer = (b, api, id) => { let to = 0; flip(id, (on) => { to = on ? 1 : 0; if (api.paused) { b.near = to; api.redraw(); } }); return (dt) => { b.near += (to - b.near) * Math.min(1, dt * 4); }; };

live('ecv', 'emsg', 'ebar', () => Edge, (b, api) => {
  window.edge = b; api.pause('epause'); api.each = nearer(b, api, 'enear'); const bs = [...document.querySelectorAll('[data-e]')]; bs.forEach((x) => x.onclick = () => { b.flat = +x.dataset.e; press(bs, (y) => y === x); api.redraw(); });
  flip('eslow', (on) => { b.slow = on ? .25 : 1; }); $('estay').oninput = (e) => { b.stay = e.target.value / 100; api.redraw(); }; $('esun').oninput = (e) => { b.sun = +e.target.value; api.redraw(); };
});
live('ccv', 'cmsg', 'cbar', () => Close, (b, api) => {
  window.closeup = b; api.pause('cpause'); api.each = nearer(b, api, 'cnear'); const act = (...p) => { b.demo.on = false; b.act(...p); api.redraw(); };
  api.cv.onclick = (e) => act(...b.pick(...api.uv(e))); api.cv.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(.3, -.1); } }; $('cact').onclick = () => act(.3, -.1);
  flip('cslow', (on) => { b.slow = on ? .2 : 1; }); $('csplit').oninput = (e) => { b.split = e.target.value / 100; api.redraw(); }; $('csun').oninput = (e) => { b.sun = +e.target.value; api.redraw(); };
});
live('tcv', 'tmsg', 'tbar', () => Boat, (b, api) => {
  window.canoe = b; api.pause('tpause'); const cv = api.cv, hole = () => $('thole').value / 200; let d = null, tn = 0;
  const say = () => { const o = b.out, q = Math.round(o.q * 1000), t = (i, v) => { if ($(i).textContent !== v) $(i).textContent = v; }; t('n-s', b.mask ? o.s : 'The sea stands inside'); t('n-q', q < 0 ? `${-q} litres a second, going out` : `${q} litres a second`); t('n-a', `${o.aboard.toFixed(1)} tonnes`); t('n-f', o.free < 0 ? 'Under water' : `${Math.round(o.free * 100)} cm`); };
  api.each = (dt) => { if ((tn -= dt) < 0) { tn = .25; say(); } }; const show = () => { api.redraw(); say(); };
  const punch = (t, a) => { b.demo.on = false; b.punch(t, a, hole()); show(); };
  cv.onpointerdown = (e) => { d = { x: e.clientX, y: e.clientY, far: false }; }; cv.onpointermove = (e) => { if (!d) return; const x = e.clientX - d.x, y = e.clientY - d.y; if (!d.far && Math.hypot(x, y) < 6) return; if (!d.far) try { cv.setPointerCapture(e.pointerId); } catch {} d = { x: e.clientX, y: e.clientY, far: true }; b.yaw -= x * .008; b.pit = Math.max(.08, Math.min(1.35, b.pit + y * .006)); if (api.paused) b.draw(); };
  cv.onpointerup = (e) => { if (d && !d.far) { const k = b.tap(...api.uv(e)); if (k) punch(...k); } d = null; }; cv.onpointercancel = () => { d = null; };
  let nk = 0; cv.onkeydown = (e) => { const k = { ArrowLeft: [-.12, 0], ArrowRight: [.12, 0], ArrowUp: [0, .08], ArrowDown: [0, -.08] }[e.key]; if (k) { e.preventDefault(); b.yaw += k[0]; b.pit = Math.max(.08, Math.min(1.35, b.pit + k[1])); if (api.paused) b.draw(); } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); punch([.6, .35, .5, .72][nk % 4], nk++ & 1 ? .85 : 2.3); } };
  const bs = [...document.querySelectorAll('[data-t]')]; bs.forEach((x) => x.onclick = () => { b.mask = x.dataset.t === '1'; press(bs, (y) => y === x); show(); });
  $('tplug').onclick = () => { b.demo.on = false; b.hs.forEach((h) => { h.plug = true; }); show(); }; flip('tbail', (on) => { b.bail = on; }); flip('tfull', (on) => { b.full = on; show(); }); flip('tfast', (on) => { b.speed = on ? 4 : 1; });
  $('tnew').onclick = () => { b.demo.on = false; b.fresh(); show(); }; $('thole').oninput = () => { $('n-h').textContent = `${$('thole').value} cm wide`; };
});

// ---------- the cut through the surf
{
  const s = new Surf($('surfcv')), ms = [...document.querySelectorAll('[data-v]')]; let vis = false, last = 0; window.surf = s; s.tide = .6;
  const say = () => { if (s.mode === 'old') { $('facts').textContent = 'Nothing grows, steepens or breaks. Waves just fade out over the last 4 m of depth, and foam is placed where the water is a certain depth.'; return; } const f = s.facts(), h = (x) => x.toFixed(1), one = (q) => `${Math.round(q.out)} m out, ${h(q.h)} m high, ${q.type > .35 ? 'and crashes' : 'spilling softly'}`; $('facts').textContent = !f.length ? 'A wave this small never breaks before the sand.' : f.length > 1 ? `Breaks ${one(f[0])}. Breaks again ${one(f[f.length - 1])}.` : `Breaks ${one(f[0])}. ${f[0].type > .35 && f[0].out <= 13 ? 'That is right at the beach.' : 'By the beach only low white water is left.'}`; };
  const up = () => { s.make(); say(); if (still) s.draw(0); };
  ms.forEach((x) => x.onclick = () => { s.mode = x.dataset.v; press(ms, (y) => y === x); up(); }); $('snear').onclick = (e) => { s.near = !s.near; e.target.setAttribute('aria-pressed', s.near); if (still) s.draw(0); };
  $('sh').oninput = (e) => { s.H = e.target.value / 100; up(); }; $('st').oninput = (e) => { s.T = +e.target.value; up(); }; $('stide').oninput = (e) => { s.tide = e.target.value / 100; up(); };
  up(); s.draw(0); seen($('surfcv'), (v) => { vis = v; });
  const loop = (t) => { requestAnimationFrame(loop); const dt = Math.min(.034, (t - last) / 1000); last = t; if (vis && !still && !document.hidden) s.draw(dt); }; requestAnimationFrame(loop);
  new ResizeObserver(() => s.draw(0)).observe($('surfcv'));
}

// ---------- the shots
const SH = [
  ['Knee deep', 'knee', 'Standing in the water at Labadi: flat white shelf of foam, large bright net on the sand', [[72, 44, 'Foam is a flat white shelf. No wave made it, and nothing rises behind it.'], [58, 80, 'The light net has metre-wide cells in shin-deep water.'], [30, 74, 'Foam smeared into streaks instead of lace.'], [60, 35, 'The horizon is flat. No swell is coming in.']]],
  ['Straight down', 'edge_down', 'Looking straight down at the edge of the wash', [[78, 16, 'One flat white with hard edges, like cut paper.'], [18, 66, 'The pattern stretches with the sheet of water, so it tears into streaks.'], [30, 78, 'Bright cells ten times too big for this depth.']]],
  ['From 30 m', 'oblique30', 'Oblique view of the beach from 30 m up', [[73, 58, 'Foam sits in patches by depth. It does not follow a wave front.'], [80, 22, 'No lines of surf. Real waves would bend in and bunch up here.'], [44, 48, 'People walk along the water without a ring, a wake or a wet leg.'], [24, 38, 'The sand has no prints, though hundreds of people cross it.']]],
  ['From 150 m', 'air150', 'The coast from 150 m up: turquoise shallows and a hard line to navy', [[63, 27, 'Lagoon turquoise, then a hard line to navy.'], [57, 12, 'Whitecaps are small dots, evenly spread.'], [50, 80, 'There is no white line of surf at all along the beach.']]],
  ['Close to the water', 'water_close', 'Open sea from close up in the game: long smeared grey streaks', [[24, 42, 'Long combed streaks. They all run the same way.'], [50, 78, 'Right in front of you there is no ripple at all.'], [45, 23, 'Grey smears instead of a mirror of the clouds.']]],
  ['Low over the water', 'water_low', 'Open sea seen from just above the surface in the game', [[57, 91, 'Sun spots are large blobs. They should be many tiny points.'], [30, 71, 'Bright bands with no detail inside them.'], [80, 39, 'Far water is flat and dull.']]],
  ['A canoe afloat', 'canoe_today', 'A canoe floating in the game with the sea inside it', [[33, 62, 'The sea stands inside the canoe.'], [48, 47, 'The nets lie in the sea, inside the boat.'], [73, 27, 'So does the fuel can.'], [72, 53, 'No line of foam or wake where hull meets water.']]],
  ['Dry sand', 'feet_dry', 'Dry sand seen from standing height', [[52, 40, 'Dark smudges instead of hollows. They have no depth.'], [38, 76, 'No grain close up, and no sparkle in the sun.'], [66, 62, 'You can walk here all day and leave nothing.']]],
  ['Wet sand', 'feet_wet', 'Wet sand seen from standing height', [[34, 44, 'Reads as brushed felt. Wet sand should be darker and smooth.'], [88, 42, 'The sun makes a white glare where a mirror of the sky should be.']]],
];
const ODD = [
  ['In heavy rain', 'rain_sea', 'The sea at Labadi in heavy rain, still bright turquoise with a net of sunlight on the sand', [[36, 80, 'A net of sunlight on the sand, in pouring rain.'], [72, 42, 'Holiday turquoise in the rain.'], [16, 57, 'Not one ring where a drop lands.']]],
  ['Tema harbour', 'harbour_top', 'Tema harbour from above, with pale turquoise shallows round every quay', [[36, 21, 'Every bit of land gets its own beach and shallows.'], [44, 63, 'Pale shallows against the quay. Ships berth here in 12 to 17 m.'], [36, 82, 'The basin is lagoon green.'], [83, 12, 'The same white dots everywhere, whatever the wind.']]],
  ['Korle Lagoon', 'korle_low', 'Korle Lagoon in the game, clear emerald green', [[27, 72, 'Clear emerald. The real lagoon is known for its black, polluted water.'], [82, 33, 'A warehouse stands with its wall in the water.']]],
  ['Canoe, no shadow', 'canoe_noshadow', 'A canoe on the sea without any shadow on the water', [[58, 78, 'No shadow under the hull. Nothing shades the sea: not a boat, a pier or a cloud.'], [40, 88, 'No line of foam where wood meets water.']]],
  ['Under water', 'under_shallow', 'Under water near the beach: huge glowing ropes of light on a flat floor', [[31, 66, 'A second net of light, with other code, several times bigger than the one seen from above.'], [70, 45, 'Clear for tens of metres, next to a sandy beach with surf.'], [80, 82, 'Boulders and weed on what should be bare moving sand.']]],
  ['Bottom of the picture', 'mirror_edge', 'The net of light folded like a mirror image along the bottom of the picture', [[32, 88, 'The seabed is folded over like a kaleidoscope along the bottom of the screen.']]],
  ['At night', 'night_sea', 'The sea at night, brightened to show it', [[22, 42, 'Navy blue under a grey sky. The sky is not in the water.'], [44, 87, 'The net of light is still there, faintly, in the dark.'], [93, 38, 'A path of moonlight that no cloud can hide.']]],
];
$('odd').innerHTML = [
  ['The sea ignores the weather', 'It is only told where the sun is and three sky colours. Rain, cloud and wind never reach it.', 'Send it all three. Cloud dims it and takes the sun off it, wind sets chop and whitecaps, rain makes rings.'],
  ['Nothing shades it', 'The sea is drawn by a second graphics system that has no shadow map.', 'Hand it the game’s own shadow map for what is near, and the cloud shade for the rest.'],
  ['Harbours have beaches', 'Depth comes only from the distance to land, so a quay wall gets the same slope as Labadi.', 'Mark quays and breakwaters. Water there goes straight down to a dredged floor.'],
  ['The lagoon is the wrong water', 'It borrows a clear river’s colour.', 'Its own look: dark, murky, almost no waves.'],
  ['Two different seas, above and below', 'What you see under water is separate code with its own light and clearness.', 'One set of numbers for both, with the turquoise you kept. Rocks and weed only where there is reef.'],
  ['The seabed folds at the screen’s edge', 'Bending looks for sand outside the picture and gets a mirrored copy.', 'Bend less near the edge, so it never looks outside.'],
  ['Night is a dim day', 'It has its own moon, unaware of cloud, and its own blue.', 'Take moonlight and sky from the game’s sky. No light net.'],
  ['Whitecaps are confetti', 'The same dots at 2 and at 14 metres a second of wind.', 'None in light wind, more as it rises, drawn out in streaks.'],
  ['Buildings stand in the water', 'Seen at Tema and at Korle. I have not found out yet whether the map or the ground is wrong.', 'Check both places against the real ones before changing anything.'],
].map((r) => `<tr>${r.map((c, i) => `<td${i ? ` data-l="${['', 'Why', 'Fix'][i]}"` : ''}>${i ? c : `<b>${c}</b>`}</td>`).join('')}</tr>`).join('');
{ const bs = [...document.querySelectorAll('[data-n]')], show = (k) => { $('net').innerHTML = `<img src="img/net_${k}.jpg" alt="${k === 'on' ? 'Knee deep at Labadi with a bright net of light on the sand' : 'The same moment without the net: sandy green water and foam'}" width="1280" height="720">`; press(bs, (y) => y.dataset.n === k); }; bs.forEach((x) => x.onclick = () => show(x.dataset.n)); show('on'); new Image().src = 'img/net_off.jpg'; }
const viewer = (tabs, shot, marks, SH) => { const T = $(tabs), show = (i) => { const [n, f, alt, m] = SH[i]; $(shot).innerHTML = `<img src="img/${f}.jpg" alt="${alt}" width="1280" height="720">` + m.map(([x, y], j) => `<i style="left:${x}%;top:${y}%" aria-hidden="true">${j + 1}</i>`).join(''); $(marks).innerHTML = m.map((q) => `<li>${q[2]}</li>`).join(''); press([...T.children], (b) => +b.dataset.i === i); }; T.innerHTML = SH.map((s, i) => `<button class="b" data-i="${i}" aria-pressed="false">${s[0]}</button>`).join(''); T.onclick = (e) => { const b = e.target.closest('button'); if (b) show(+b.dataset.i); }; show(0); };
viewer('tabs', 'shot', 'marks', SH); viewer('tabs2', 'shot2', 'marks2', ODD);

// ---------- tables
const row = (r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`;
$('gm').innerHTML = [
  ['Horizon Forbidden West', 'One animated slice of a breaking wave, swept along wave lines placed in advance. The same slice makes every breaker in the game.', 'This is our breaker, with the wave lines worked out from the coast instead of placed by hand.', 'Its makers, <a href="https://advances.realtimerendering.com/s2022/SIGGRAPH2022-Advances-Water-Malan.pdf">full slides</a>'],
  ['Strand, your anywater link', 'Foam in three layers that move on their own clocks, a raised front, bubbles with a rim and a point of light each', 'The whole idea of the foam. Its licence (MIT) lets us use the code too, with credit.', 'Its code, <a href="https://github.com/apekshik/anywater">read</a>'],
  ['Salmon Run, your second link', 'Three sizes of ripple, calm and rough patches, tiny hot highlights, drops that bend the scene behind them', 'Its code too, with credit, as you said on 22 December: the bending of light, the ripples, the drops and the splash. Not its models, pictures or sounds.', 'The page itself, <a href="https://salmon.petergostev.chatgpt.site/?watch=1">looked at and read</a>'],
  ['Water Pro v4, your third link', 'Boats stay dry inside, sand and rocks wet and dry, things float, water runs down the camera when you surface', 'Dry boats, and water on the lens. It is a paid package ($199) for WebGPU only, so ideas only.', 'Its makers\' <a href="https://threejsroadmap.com/assets/water-pro-v4">product page</a>; the code is not public'],
  ['Killzone 3', 'Wave meshes made in Houdini and played back', 'Not used: tied to one beach, heavy, and it repeats', 'Its makers, <a href="https://www.sidefx.com/community/guerrilla-games-killzone-3/">article</a>'],
  ['Uncharted 3', 'Waves depend only on place and time, so every machine agrees. Foam in two layers that take turns.', 'Both ideas', 'Its makers, <a href="https://www.slideshare.net/slideshow/water-technologyofunchartedgdc2012/12977478">slides</a>'],
  ['Sea of Thieves, its boats', 'Holes flood the lower deck. You bail with a bucket and nail planks over them. More hits make a hole worse.', 'Plug and bail. Its speeds are not published; ours come from the hole.', 'Its players, <a href="https://seaofthieves.wiki.gg/wiki/Ships">wiki</a>'],
  ['Sea of Thieves, its water', 'Light through the wave crest; foam where things cut the water', 'Both, near the camera', 'Its makers, <a href="https://history.siggraph.org/wp-content/uploads/2022/09/2018-Talks-Ang_The-Technical-Art-of-Sea-of-Thieves.pdf">abstract</a>'],
  ['Planet Coaster 2', 'Beach waves on the processor, because guests react to them', 'Our wash stays on the processor for the same reason', 'Its makers, <a href="https://gamedeveloper.com/programming/deep-dive-crafting-detailed-and-dynamic-water-in-planet-coaster-2">article</a>'],
  ['God of War Ragnarök', 'Snow and deep sand share one system: shapes pressed into a height map each frame, real depth only near you', 'The map and the short range', 'Its makers, <a href="https://80.lv/articles/santa-monica-s-senior-programmer-on-how-god-of-war-ragnar-k-s-snow-system-was-made">interview</a>'],
  ['Batman: Arkham Origins', 'Bodies drawn from below into a height map, slowly refilled. Under 1 ms on old consoles.', 'The map. Not the second drawing of every body: we can have 500 people.', 'Its makers, <a href="https://www.slideshare.net/colinbb/gdc2014-deformable-snow-rendering-in-batman-arkham-origins">slides</a>'],
  ['MudRunner', 'Ruts in 12.5 cm squares, fine tread drawn on top; water with foam and mud', 'Coarse map for the rut, fine picture for the tread', 'Its makers, <a href="https://www.gamedeveloper.com/programming/mud-and-water-of-spintires-mudrunner">article</a>'],
  ['The Last of Us Part II', 'A talk covers its curling beach wave and ripples at the edge. Water drips off people in ribbons.', 'The drips', 'Talk exists, <a href="https://www.gdcvault.com/play/1027072">method not public</a>; drips from <a href="https://www.4gamer.net/games/364/G036471/20210722007/">a report</a>'],
].map(row).join('');
$('dsea').innerHTML = [
  ['Swell that arrives in sets', 'Rust works out each wave once: when it starts, how big it is, where it breaks. It reads a baked map of how long a wave takes to reach each spot, so crests bend to the beach by themselves.', 'Instead of simulating the whole surf live. That needs about 1.3 million cells and still cannot throw a lip.'],
  ['One wave shape that really turns over', 'It steepens, throws a lip, closes a tube, splashes up and rolls in as white water. How hard it crashes depends on the bed, so no two stretches look alike.', 'Instead of filmed fluid waves. They repeat along the beach and weigh tens of megabytes (estimate).'],
  ['A bed that makes waves crash', 'Steep face, terrace, low bar with gaps, on sandy coast only.', 'Instead of faking a crash on today\'s gentle slope, which would look wrong from the side.'],
  ['A wash with a real front', 'The white water that arrives pushes the sheet up the sand, up to about 22 m on a big wave, and it runs back into the next one.', 'Instead of today\'s sheet, which follows a smoothed sea level and stops at 13 m.'],
  ['Water that holds up close', 'Three sizes of ripple, real sky in the mirror, small hot points of sun, and roughness in place of what is too small to draw.', 'Instead of one sharper ripple picture. I tried that in the running game: the streaks went near you, but the rest stayed flat.'],
  ['Foam that is born and ages', 'In three layers, each on its own clock, with a raised front. Thick and lit for a second, torn for a few more, then lace, then gone. Fresh foam reflects about 55% of the light and old foam about 20%, so it is grey, not paper white.', 'Instead of placing foam by water depth.'],
  ['The turquoise stays', 'You kept it. The hard line to navy becomes a slow change with depth, and the smearing goes. Harbours and Korle get water of their own.', 'Instead of the sandy green-brown surf I had proposed.'],
  ['Light through the wave, then spray', 'The lip glows when the sun is behind it. Spray hides the instant the tube closes.', 'Both wait until there is room in the frame.'],
].map((r) => `<div><b>${r[0]}</b><p>${r[1]}</p><p>${r[2]}</p></div>`).join('');
$('tt').innerHTML = [
  ['Feet', 'About 5 cm deep, slumped edges, toes deeper than heel', 'Crisp, about two thirds as deep, a pale halo as you press', 'A flick, a ring, foam round the leg, print wiped behind you', 'Rings ahead of you; the leg stays wet'],
  ['Horses, dogs, goats', 'Hoof pits up to 7 cm, sand thrown back', 'Clean hoof shapes, about 4 cm', 'A burst to the knee at a trot', 'A wake that opens behind a horse'],
  ['Quad bikes, cars', 'Soft ruts with raised sides', 'Sharp tread', 'Spray thrown back, curls at the front wheels', 'A narrow wake'],
  ['Something falls', 'A pit and a rim', 'A shallower, sharper pit', 'A low fan of water', 'A crown, then a jet, sized by weight and speed'],
  ['Something comes out', '', 'A dark patch where it drips', 'Drips make small rings', 'A sheet, then drips; the hollow closes'],
  ['Rain', 'Small pits, then darker', 'Shine', 'Rings', 'Rings, and calmer small waves'],
].map(row).join('');

// ---------- the sand, the cost, the calls, the sources: filled from data.js once the sand report is in
const D = window.DATA;
if (D) {
  $('sandtxt').innerHTML = D.sandText; $('sandmore').innerHTML = D.sandMore;
  $('kinds').innerHTML = D.kinds.map((k) => `<figure><div ${k.none ? 'class="no">Not downloaded yet' : `style="background-image:url(tex/${k.tex}_diff.jpg)" data-d="${k.dark}" role="img" aria-label="${k.name}">`}</div><figcaption><b>${k.name}</b>${k.where}<br><small>${k.from}</small></figcaption></figure>`).join('');
  $('wetr').oninput = (e) => { const w = e.target.value / 100; document.querySelectorAll('#kinds div:not(.no)').forEach((d) => { d.style.filter = `brightness(${1 - (1 - d.dataset.d) * w}) saturate(${1 + .35 * w})`; }); };
  $('ct').innerHTML = D.cost.map(row).join('');
  $('src').innerHTML = D.src.map(([t, u, n]) => `<li><a href="${u}">${t}</a>${n ? '. ' + n : ''}</li>`).join(''); $('nov').innerHTML = D.nov.map((t) => `<li>${t}</li>`).join('');
  const cells = (r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`;
  $('decided').innerHTML = D.decided.map(cells).join(''); $('things').innerHTML = D.things.map(cells).join(''); $('places').innerHTML = D.places.map(cells).join('');
}
for (const c of document.querySelectorAll('.stack td:not([data-l])')) { let i = 0, p = c; while (p = p.previousElementSibling) i += p.colSpan; c.dataset.l = c.closest('table').rows[0].cells[i]?.textContent || ''; }
}
