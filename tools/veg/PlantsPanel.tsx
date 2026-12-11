// The plant playground's panel (tools/veg/plants.ts), in Clay's style: the physics playgrounds' glass panel
// (src/playground/playground.css, the car editor's veh-float) with Clay's controls (src/editor/ui/panel). Kobina, 11 Dec
// 2026: "the play ground is not clay-like. make it so and make the tree specie dropdown not scroll with the other
// settings": the tree is picked in the panel's head, which stays put (Clay's searchable Combobox, the trees in groups:
// Eden Tree's Accra species and EZ-Tree's presets, which are ours to edit; the game's trees as they are, ours from
// before and spiderbench's, to look at), and what is drawn of it (as set, a level of detail, the impostor, the
// billboard, all side by side, or by distance) with it; everything else scrolls under them.
import { useEffect, useMemo, useState } from 'react';
import { TreeDeciduous } from 'lucide-react';
import { Combobox, type ComboOption } from '../../src/editor/ui/Combobox';
import { Panel } from '../../src/editor/ui/panel/Panel';
import { button, buttons, color, group, note, row, select, slider, sub, toggle, type Items } from '../../src/editor/ui/panel/items';
import type { Mode, Opts, api as Api } from './plants';
import '@sculptor/styles.css';
import '../../src/editor/editor.css';
import '../../src/editor/ui/carsLibrary.css';
import '../../src/playground/playground.css';
import './plants.css';

type A = typeof Api;
type PerLevel = Record<string, number>;

/** a preset's name as a person would say it */
const nice = (k: string) => k.replace(/^accra_/, '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

export function PlantsPanel({ api }: { api: A }) {
  const [, bump] = useState(0);
  useEffect(() => api.on(() => bump((n) => n + 1)), [api]);
  const { st } = api;
  const eden = api.isEden();

  // (a species once in the list, its sizes toggled under it, as EZ-Tree's own page has them; Kobina, 11 Dec 2026: "if a
  // tree has size presets, they should show below the selector for toggling them")
  const cur = eden ? api.speciesOf(st.subject.slice(5)) : null;
  const sizesOf = (base: string) => api.SIZES.filter((z) => `${base}_${z}` in api.PRESETS);
  const trees = useMemo<ComboOption[]>(() => {
    const bases = [...new Set(Object.keys(api.PRESETS).map((k) => api.speciesOf(k).base))];
    const opt = (b: string, group: string) => {
      const n = sizesOf(b).length;
      return { value: `eden:${b}`, label: nice(b), group, detail: n ? `ours · ${n} sizes` : 'ours' };
    };
    return [
      ...bases.filter((k) => k.startsWith('accra_')).map((k) => opt(k, 'Eden Tree · Accra')),
      ...bases.filter((k) => !k.startsWith('accra_')).map((k) => opt(k, 'Eden Tree · EZ-Tree presets')),
      ...api.GAME_SLOTS.map((g) => ({ value: `game:1:${g.slot}`, label: g.ours, group: 'Game today (trees.bin)', detail: 'view only' })),
      ...api.GAME_SLOTS.map((g) => ({ value: `game:0:${g.slot}`, label: g.spider, group: 'Spiderbench (models.bin)', detail: 'view only' })),
    ];
  }, [api]);

  const items = useMemo<Items>(() => {
    const o = st.opts, re = () => { api.regrow(); api.emit(); }, tx = () => { api.textures(); };
    const out: Items = [];
    // ---- what is drawn and how it is looked at
    const read = st.read.map((r) => row(r.name, r.note && !r.bark && !r.leaves ? r.note
      : `${(r.bark + r.leaves).toLocaleString()} tris (${r.bark.toLocaleString()} bark, ${r.leaves.toLocaleString()} leaves) · ${r.draws} draw${r.draws > 1 ? 's' : ''}`));
    out.push(group('View', [
      st.mode === 'distance' && row('Drawn now', st.rung || '…'),
      st.mode === 'distance' && note('Zoom in and out: the rung changes where the game would change it, by how tall the tree stands on screen (near over 110 px, mid over 45, far over 10, then the impostor). The mid to far line is the game worker\'s own and moves with its budget.', { inline: true }),
      ...read,
      eden && row('Grown in', `${st.grownMs.toFixed(1)} ms · ${st.bounds[0].toFixed(1)} tall · ${st.bounds[2]} branches · ${st.bounds[3]} leaves`),
      slider('Field', st.field, [0, 20, 1], (v) => api.field(v), { hint: 'Draw an N x N field of the tree as now shown (one rung), for timing it against another (tools/veg/plantcost.mjs); 0 or 1 one tree', suffix: ' a side' }),
      toggle('Wireframe', st.wire, (v) => api.wire(v)),
      toggle('Turn round it', api.autoOn, (v) => api.auto(v)),
      slider('Sun round', st.sunAz, [0, 360, 1], (v) => api.sun(v), { suffix: '°' }),
      buttons(...['tree', 'near', 'bark', 'foot', 'crown', 'top', 'under'].map((v) => button(v[0].toUpperCase() + v.slice(1), () => api.view(v), { title: `The camera on the ${v === 'tree' ? 'whole tree' : v}` }))),
    ], { tone: 'plain', open: true }));
    if (!eden) {
      out.push(note('One of the game\'s trees as the game draws it today (src/render/vegetation.ts, its near rung of cards, High\'s settings). It is looked at here, not edited: Eden Tree replaces these when the bake moves to it.', { inline: true }));
      return out;
    }
    // ---- Eden Tree's options: EZ-Tree's sections, then ours
    const per = (k: keyof Opts['branch'], title: string, from: number, min: number, max: number, step: number) => sub(title,
      [0, 1, 2, 3].filter((l) => l >= from && l <= o.branch.levels).map((l) => slider(`Level ${l}`, (o.branch[k] as PerLevel)[l] ?? 0, [min, max, step], (v) => { (o.branch[k] as PerLevel)[l] = v; re(); })));
    out.push(group('Tree', [
      slider('Seed', o.seed, [0, 65535, 1], (v) => { o.seed = v; re(); }, { scrub: true }),
      buttons(button('Random seed', () => { o.seed = Math.floor(Math.random() * 65536); re(); })),
      // (the clear trunk, in the tree's units: shown as it is now, from EZ-Tree's start for level 1 where none is set)
      slider('Trunk height', o.trunk!.clear > 0 ? o.trunk!.clear : (o.branch.start[1] ?? 0) * (o.branch.length[0] ?? 0),
        [0, Math.max(1, Math.round((o.branch.length[0] ?? 1) * 0.98)), 0.1], (v) => { o.trunk!.clear = Math.max(0.01, v); re(); },
        { hint: 'How high the trunk goes clear before its first branch, along the trunk, in the tree\'s units (it is this tall: see Grown in). Set here, it takes the place of Branches > Start > Level 1', scrub: true }),
      select('Type', o.type, [{ value: 'deciduous', label: 'Deciduous' }, { value: 'evergreen', label: 'Evergreen' }], (v) => { o.type = v as Opts['type']; re(); }),
    ], { tone: 'create', open: true }));
    out.push(group('Bark', [
      select('Texture', st.barkKey, Object.keys(api.BARKS).map((k) => ({ value: k, label: k })), (v) => { st.barkKey = v; tx(); }),
      color('Tint', '#' + o.bark.tint.toString(16).padStart(6, '0'), (v) => { o.bark.tint = parseInt(v.slice(1), 16); tx(); }),
      toggle('Textured', o.bark.textured, (v) => { o.bark.textured = v; tx(); }),
      toggle('Flat shading', o.bark.flatShading, (v) => { o.bark.flatShading = v; tx(); }),
      slider('Tiles round', o.bark.textureScale.x, [0.1, 10, 0.1], (v) => { o.bark.textureScale.x = v; re(); }),
    ], { tone: 'plain', open: false }));
    out.push(group('Branches', [
      slider('Levels', o.branch.levels, [0, 3, 1], (v) => { o.branch.levels = v; re(); }),
      per('angle', 'Angle', 1, 0, 180, 1),
      per('children', 'Children', 0, 0, 100, 1),
      sub('Force', [
        slider('x', o.branch.force.direction.x, [-1, 1, 0.01], (v) => { o.branch.force.direction.x = v; re(); }),
        slider('y', o.branch.force.direction.y, [-1, 1, 0.01], (v) => { o.branch.force.direction.y = v; re(); }),
        slider('z', o.branch.force.direction.z, [-1, 1, 0.01], (v) => { o.branch.force.direction.z = v; re(); }),
        slider('Strength', o.branch.force.strength, [-0.1, 0.1, 0.001], (v) => { o.branch.force.strength = v; re(); }),
      ]),
      per('gnarliness', 'Gnarliness', 0, -0.5, 0.5, 0.01),
      per('length', 'Length', 0, 0.1, 100, 0.01),
      per('radius', 'Radius', 0, 0.1, 5, 0.01),
      per('sections', 'Sections', 0, 1, 20, 1),
      per('segments', 'Segments', 0, 3, 16, 1),
      per('start', 'Start', 1, 0, 1, 0.01),
      per('taper', 'Taper', 0, 0, 1, 0.01),
      per('twist', 'Twist', 0, -0.5, 0.5, 0.01),
    ], { tone: 'plain', open: false }));
    out.push(group('Leaves', [
      select('Texture', st.leafKey, Object.keys(api.LEAVES).map((k) => ({ value: k, label: k })), (v) => { st.leafKey = v; tx(); }),
      color('Tint', '#' + o.leaves.tint.toString(16).padStart(6, '0'), (v) => { o.leaves.tint = parseInt(v.slice(1), 16); tx(); }),
      select('Cards', o.leaves.billboard, [{ value: 'single', label: 'Single' }, { value: 'double', label: 'Double (crossed)' }], (v) => { o.leaves.billboard = v as 'single' | 'double'; re(); }),
      slider('Angle', o.leaves.angle, [0, 100, 1], (v) => { o.leaves.angle = v; re(); }),
      slider('Count', o.leaves.count, [0, 100, 1], (v) => { o.leaves.count = v; re(); }),
      slider('Start', o.leaves.start, [0, 1, 0.01], (v) => { o.leaves.start = v; re(); }),
      slider('Size', o.leaves.size, [0, 10, 0.05], (v) => { o.leaves.size = v; re(); }),
      slider('Size variance', o.leaves.sizeVariance, [0, 1, 0.01], (v) => { o.leaves.sizeVariance = v; re(); }),
      slider('Alpha test', o.leaves.alphaTest, [0, 1, 0.01], (v) => { o.leaves.alphaTest = v; tx(); }),
      toggle('Rounded normals', !!o.leaves.roundedNormals, (v) => { o.leaves.roundedNormals = v; re(); }),
      slider('Light through', o.ours!.through, [0, 3, 0.05], (v) => { o.ours!.through = v; tx(); }),
      slider('Wind', o.ours!.wind, [0, 3, 0.05], (v) => { o.ours!.wind = v; tx(); }),
    ], { tone: 'plain', open: false }));
    const f = o.foot!;
    out.push(group('Root base', [
      slider('Flare', f.flare, [0, 2, 0.01], (v) => { f.flare = v; re(); }, { hint: 'How much wider the trunk is at the ground (0.5: half as wide again)' }),
      slider('Flare height', f.flareH, [0.3, 4, 0.05], (v) => { f.flareH = v; re(); }, { hint: 'Over how far up it narrows to the trunk, in trunk radii' }),
      slider('Lobes', f.lobes, [0, 9, 1], (v) => { f.lobes = v; re(); }, { hint: 'Swellings round the foot: buttresses where they are sharp' }),
      slider('Lobe strength', f.lobeAmp, [0, 4, 0.05], (v) => { f.lobeAmp = v; re(); }, { hint: 'How far each sticks out, in trunk radii' }),
      slider('Lobe sharpness', f.lobeSharp, [0.5, 12, 0.1], (v) => { f.lobeSharp = v; re(); }, { hint: '1: soft swellings; 6 and over: thin buttress fins (the ceiba\'s)' }),
      slider('Surface roots', f.roots, [0, 12, 1], (v) => { f.roots = v; re(); }, { hint: 'Roots running out over the ground from the foot (on the lobes where there are as many)' }),
      slider('Root length', f.rootLen, [0.5, 20, 0.1], (v) => { f.rootLen = v; re(); }, { hint: 'In trunk radii' }),
      slider('Root thickness', f.rootR, [0.05, 1, 0.01], (v) => { f.rootR = v; re(); }, { hint: 'A share of the trunk\'s radius' }),
      buttons(button('Look at it', () => api.view('foot'))),
    ], { tone: 'plain', open: true }));
    out.push(group('Meshing', [
      slider('Half tube below', o.ours!.half, [0, 5, 0.01], (v) => { o.ours!.half = v; re(); }, { hint: 'Branches thinner than this at their base (the tree\'s units) are half tubes turned to the camera; 0: none' }),
      slider('Ring stride', o.ours!.sectionStride, [1, 8, 1], (v) => { o.ours!.sectionStride = v; re(); }),
      slider('Segment share', o.ours!.segmentFactor, [0.2, 1, 0.05], (v) => { o.ours!.segmentFactor = v; re(); }),
      slider('Leaf stride', o.ours!.leafStride, [1, 8, 1], (v) => { o.ours!.leafStride = v; re(); }),
      slider('Leaf scale', o.ours!.leafScale, [0.5, 3, 0.05], (v) => { o.ours!.leafScale = v; re(); }),
      slider('Atlas tiles', o.ours!.tiles, [1, 8, 1], (v) => { o.ours!.tiles = v; re(); }),
    ], { tone: 'plain', open: false }));
    out.push(group('Export', [
      buttons(button('Copy options (JSON)', () => void navigator.clipboard.writeText(JSON.stringify({ ...o, bark: { ...o.bark, set: st.barkKey }, leaves: { ...o.leaves, set: st.leafKey } }, null, 2)))),
    ], { tone: 'plain', open: false }));
    return out;
  });

  return (
    <aside className="clay pg-panel veh-float pl-panel" aria-label="Plant playground">
      <div className="veh-float-head pg-head">
        <span className="pg-title"><TreeDeciduous size={14} /> Plants</span>
        <span className="pl-sub">{eden ? 'Eden Tree' : 'the game\'s own'}</span>
      </div>
      {/* (the tree and what of it is drawn: kept in view while the settings under them scroll) */}
      <div className="pl-pick">
        <Combobox label="Tree" value={cur ? `eden:${cur.base}` : st.subject} options={trees} placeholder="Pick a tree"
          onChange={(v) => {
            if (!v.startsWith('eden:')) return void api.subject(v);
            // (a species with sizes opens at the size shown now, else its large)
            const b = v.slice(5), zs = sizesOf(b);
            void api.subject(zs.length ? `eden:${b}_${zs.includes((cur?.size ?? '') as never) ? cur!.size : zs[0]}` : v);
          }} />
        {cur && sizesOf(cur.base).length > 0 && (
          <label className="field pl-mode">
            <span className="field-label">Size</span>
            <span className="veh-glass veh-tabs pl-modes" role="tablist">
              {sizesOf(cur.base).map((z) => (
                <button key={z} type="button" role="tab" aria-selected={cur.size === z} className={cur.size === z ? 'on' : ''}
                  title={`${nice(cur.base)}, ${z}${api.PRESETS[`${cur.base}_${z}`]?.edited ? ' (saved from here)' : ''}`}
                  onClick={() => void api.subject(`eden:${cur.base}_${z}`)}>{z[0].toUpperCase() + z.slice(1)}</button>
              ))}
            </span>
          </label>
        )}
        <label className="field pl-mode">
          <span className="field-label">Show</span>
          <span className="veh-glass veh-tabs pl-modes" role="tablist">
            {api.MODES.map((m) => (
              <button key={m.value} type="button" role="tab" title={m.hint} aria-selected={st.mode === m.value} className={st.mode === m.value ? 'on' : ''}
                disabled={!eden && m.value !== 'full'} onClick={() => api.mode(m.value as Mode)}>{m.label}</button>
            ))}
          </span>
        </label>
        {eden && (
          <div className="pl-save veh-btns">
            <button type="button" className={`car-btn${api.dirty ? " on" : ""}`} disabled={!api.dirty} title={`Write it to tools/veg/plants/presets/${st.subject.slice(5)}.json`}
              onClick={() => void api.save()}>{api.dirty ? 'Save changes' : 'Saved'}</button>
            <button type="button" className="car-btn" disabled={!api.dirty} title="Back to the preset as last saved" onClick={() => void api.revert()}>Revert</button>
            {cur?.size === 'large' && cur.base.startsWith('accra_') && (
              <button type="button" className="car-btn" disabled={api.dirty} title="Make this species' medium and small again from its large (tools/veg/plantsizes.py); one saved from here is kept"
                onClick={() => void api.remakeSizes()}>Remake medium, small</button>
            )}
            {st.saveNote && <span className="pl-save-note">{st.saveNote}</span>}
          </div>
        )}
      </div>
      <div className="veh-float-body"><Panel body items={items} /></div>
    </aside>
  );
}
