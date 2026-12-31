// What a plugin is given: `clay` (docs/research/studio D10; public/clay/plugin.d.ts says what each part does). The same text runs beside a
// trusted plugin in the page and, for any other, inside its worker (./frame.ts), so it stands alone: it imports nothing and knows only
// how to ask (`ask(name, args)`) and how to be asked (`run(id, args)`: a function the plugin handed over, by the number it was given).
export function makeClay(ask, about, bad) {
  // the functions handed over, by what they belong to: those of its last two showings, so that a press on what was just replaced still lands
  const held = new Map();
  let turn = 0;
  const pack = (v, scope) => {
    const fns = [], gen = ++turn, walk = (x) => {
      if (typeof x === 'function') return { $f: `${scope}|${gen}|${fns.push(x) - 1}` };
      if (Array.isArray(x)) return x.map(walk);
      if (x && typeof x === 'object' && !ArrayBuffer.isView(x) && !(x instanceof ArrayBuffer)) return Object.fromEntries(Object.entries(x).map(([k, y]) => [k, walk(y)]));
      return x;
    }, out = walk(v);
    if (fns.length) held.set(scope, [{ gen, fns }, ...(held.get(scope) ?? [])].slice(0, 2));
    return out;
  };
  /** what goes wrong with something asked for and not waited for is still said */
  const tell = (p) => { p.catch((e) => bad(e)); return p; };
  const own = (what, d) => { if (!d || typeof d.id !== 'string') throw new Error(`${what} needs an id`); return pack(d, `${what}/${d.id}`); };
  const heard = new Map();
  const clay = {
    id: about.id, version: about.version,
    tools: { add: (d) => tell(ask('tools.add', [own('a tool', d)])) },
    panels: { add: (d) => tell(ask('panels.add', [own('a panel', d)])), renew: (id) => tell(ask('panels.renew', [id])) },
    importers: { add: (d) => tell(ask('importers.add', [own('an importer', d)])) },
    world: {
      things: (which) => ask('world.things', [which]), thing: async (id) => (await ask('world.things', [{ ids: [id] }]))[0],
      picked: () => ask('world.picked', []), pick: (ids) => tell(ask('world.pick', [ids])),
      height: async (x, y) => (await ask('world.heights', [[[x, y]]]))[0], heights: (l) => ask('world.heights', [l.map((p) => (Array.isArray(p) ? p : [p.x, p.y]))]),
      edit: (label, make) => tell((async () => {
        const ops = [];
        await make({ add: (t) => { ops.push({ add: t }); }, change: (id, t) => { ops.push({ change: id, to: t }); }, remove: (id) => { ops.push({ remove: id }); } });
        return ops.length ? ask('world.edit', [label, ops]) : [];
      })()),
    },
    assets: { list: (words) => ask('assets.list', [words]), add: (name, bytes) => tell(ask('assets.add', [name, bytes])) },
    net: { fetch: async (url, o) => { const r = await ask('net.fetch', [url, o]); return { ...r, text: () => new TextDecoder().decode(r.bytes), json: () => JSON.parse(new TextDecoder().decode(r.bytes)) }; } },
    keep: { get: (k) => ask('keep.get', [k]), set: (k, v) => tell(ask('keep.set', [k, v])) },
    ui: {
      section: (title, items) => ({ type: 'section', title, items }),
      slider: (label, value, o, onChange) => ({ type: 'slider', label, value, ...o, onChange }),
      select: (label, value, options, onChange) => ({ type: 'select', label, value, options, onChange }),
      toggle: (label, value, onChange) => ({ type: 'toggle', label, value, onChange }),
      color: (label, value, onChange) => ({ type: 'color', label, value, onChange }),
      text: (label, value, onChange) => ({ type: 'text', label, value, onChange }),
      button: (label, onClick) => ({ type: 'button', label, onClick }),
      row: (label, value) => ({ type: 'row', label, value: String(value) }),
      note: (text) => ({ type: 'note', text }),
    },
    on: (event, then) => { const l = heard.get(event); if (l) { l.push(then); return Promise.resolve(); } heard.set(event, [then]); return tell(ask('on', [event])); },
    say: (text) => tell(ask('say', [String(text)])),
  };
  return {
    clay,
    /** a function of the plugin's, run: what it gives back, its own functions given numbers in turn */
    async run(id, args) {
      if (id.startsWith('on/')) { for (const f of heard.get(id.slice(3)) ?? []) await f(...args); return undefined; }
      const [scope, gen, i] = id.split('|'), f = held.get(scope)?.find((h) => h.gen === +gen)?.fns[+i];
      return f ? pack(await f(...args), `${scope}/${i}`) : undefined;
    },
  };
}
