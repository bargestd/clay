// A tree of somebody's own (its module: src/editor/modules/ownTrees.tsx): Eden Tree's settings, as the plant playground has them
// (tools/veg/PlantsPanel.tsx), on the tree as it stands in the world. Each change grows it again.
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { cameTo, plantedOf, newTree, isOwnTree, treeOf } from '../modules/ownTrees';
import { setData, setDataStep } from '../ui/props';
import { button, buttons, color, group, note, row, section, select, slider, sub, type Items } from '../ui/panel/items';
import { VEG_TREE_KINDS } from '../../veg/eden.gen';
import { READY } from '../../veg/own';
import { fill, type PerLevel, type TreeOpts } from '../../veg/treeOpts';

const LIKES = READY.filter((p) => p.tree).map((p) => ({ value: p.tree!, label: p.name }));
export function ownTreePanel(e: EntityBase): Items {
  if (!isOwnTree(e)) return [group('My trees', [section('New', [
    note('A tree you make here is grown from a ready one and changed as you like. Place it as you place any plant; change it, and every one of it changes.'),
    buttons(...['neem', 'oak', 'pine', 'bush1'].map((k) => button(`From ${VEG_TREE_KINDS.find((t) => t.id === k)!.label.toLowerCase()}`, () => void newTree(k)))),
  ])], { tone: 'selection', key: 'trees' })];
  const t = treeOf(e), o = fill(structuredClone(t.opts)), f = o.foot!, came = cameTo(t.id), n = plantedOf(e);
  // (a drag of a slider is one undo step; the options are one thing, replaced whole)
  const put = (ch: (x: TreeOpts) => void) => (): void => { const cur = useEditor.getState().entities[e.id]; if (!cur) return; const x = fill(structuredClone((cur.data as unknown as { opts: TreeOpts }).opts)); ch(x); setData(e.id, 'opts', x); };
  const num = (label: string, v: number, r: [number, number, number], ch: (x: TreeOpts, v: number) => void, hint?: string) => slider(label, v, r, (to) => put((x) => ch(x, to))(), { history: `Tree: ${label}`, key: label, ...(hint && { hint }) });
  const step = (label: string, ch: (x: TreeOpts) => void): void => { useEditor.getState().pushHistory(`Tree: ${label}`); put(ch)(); };
  const per = (k: Exclude<keyof TreeOpts['branch'], 'levels' | 'force'>, title: string, from: number, min: number, max: number, st: number) => sub(title,
    [0, 1, 2, 3].filter((l) => l >= from && l <= o.branch.levels).map((l) => slider(`Level ${l}`, (o.branch[k] as PerLevel)[l] ?? 0, [min, max, st], (v) => put((x) => { (x.branch[k] as PerLevel)[l] = v; })(), { history: `Tree: ${title}`, key: `${k}${l}` })));
  return [group(e.name, [
    section('Tree', [
      slider('Height', t.metres, [0.5, 40, 0.1], (v) => setData(e.id, 'metres', +v.toFixed(2)), { history: 'Tree: height', suffix: ' m' }),
      num('Seed', o.seed, [0, 65535, 1], (x, v) => { x.seed = Math.round(v); }),
      num('Trunk height', o.trunk!.clear > 0 ? o.trunk!.clear : (o.branch.start[1] ?? 0) * (o.branch.length[0] ?? 0), [0, Math.max(1, Math.round((o.branch.length[0] ?? 1) * 0.98)), 0.1], (x, v) => { x.trunk!.clear = Math.max(0.01, v); }, 'How far up the trunk its first branch comes, in the tree\'s own units'),
      select('Type', o.type, [{ value: 'deciduous', label: 'Deciduous' }, { value: 'evergreen', label: 'Evergreen' }], (v) => step('type', (x) => { x.type = v as TreeOpts['type']; })),
      select('Leaves and bark of', t.like, LIKES, (v) => setDataStep(e.id, 'like', v, 'Tree: leaves and bark')),
      color('Leaf tint', t.leaf ?? '#ffffff', (v) => setData(e.id, 'leaf', v)), color('Bark tint', t.bark ?? '#ffffff', (v) => setData(e.id, 'bark', v)),
      buttons(button('Random seed', () => step('seed', (x) => { x.seed = Math.floor(Math.random() * 65536); })), button('Delete', () => useEditor.getState().removeEntities([e.id]))),
      row('Planted', n ? String(n) : 'none yet: it is in Assets, under Plants'),
      came && row('Close up', `${came.tris.toLocaleString('en')} triangles, grown in ${came.ms.toFixed(0)} ms`),
    ]),
    section('Branches', [
      num('Levels', o.branch.levels, [0, 3, 1], (x, v) => { x.branch.levels = Math.round(v); }),
      per('angle', 'Angle', 1, 0, 180, 1), per('children', 'Children', 0, 0, 100, 1),
      sub('Force', [
        ...(['x', 'y', 'z'] as const).map((a) => num(a, o.branch.force.direction[a], [-1, 1, 0.01], (x, v) => { x.branch.force.direction[a] = v; })),
        num('Strength', o.branch.force.strength, [-0.1, 0.1, 0.001], (x, v) => { x.branch.force.strength = v; }),
      ]),
      per('gnarliness', 'Gnarliness', 0, -0.5, 0.5, 0.01), per('length', 'Length', 0, 0.1, 100, 0.01), per('radius', 'Radius', 0, 0.1, 5, 0.01), per('sections', 'Sections', 0, 1, 20, 1),
      per('segments', 'Segments', 0, 3, 16, 1), per('start', 'Start', 1, 0, 1, 0.01), per('taper', 'Taper', 0, 0, 1, 0.01), per('twist', 'Twist', 0, -0.5, 0.5, 0.01),
    ], { open: false }),
    section('Leaves', [
      num('Twig angle', o.leaves.angle, [0, 100, 1], (x, v) => { x.leaves.angle = v; }), num('Twigs a branch', o.leaves.count, [0, 100, 1], (x, v) => { x.leaves.count = Math.round(v); }),
      num('First twig', o.leaves.start, [0, 1, 0.01], (x, v) => { x.leaves.start = v; }), num('Leaf size', o.leaves.size, [0, 10, 0.05], (x, v) => { x.leaves.size = v; }), num('Size variance', o.leaves.sizeVariance, [0, 1, 0.01], (x, v) => { x.leaves.sizeVariance = v; }),
    ], { open: false }),
    section('Root base', [
      num('Flare', f.flare, [0, 2, 0.01], (x, v) => { x.foot!.flare = v; }, 'How much wider the trunk is at the ground (0.5: half as wide again)'), num('Flare height', f.flareH, [0.3, 4, 0.05], (x, v) => { x.foot!.flareH = v; }, 'In trunk radii'),
      num('Lobes', f.lobes, [0, 9, 1], (x, v) => { x.foot!.lobes = Math.round(v); }, 'Swellings round the foot: buttresses where they are sharp'), num('Lobe strength', f.lobeAmp, [0, 4, 0.05], (x, v) => { x.foot!.lobeAmp = v; }),
      num('Lobe sharpness', f.lobeSharp, [0.5, 12, 0.1], (x, v) => { x.foot!.lobeSharp = v; }, '1: soft swellings; 6 and over: thin fins'), num('Surface roots', f.roots, [0, 12, 1], (x, v) => { x.foot!.roots = Math.round(v); }),
      num('Root length', f.rootLen, [0.5, 20, 0.1], (x, v) => { x.foot!.rootLen = v; }, 'In trunk radii'), num('Root thickness', f.rootR, [0.05, 1, 0.01], (x, v) => { x.foot!.rootR = v; }, 'A share of the trunk\'s radius'),
    ], { open: false }),
  ], { tone: 'selection', key: 'tree' })];
}
