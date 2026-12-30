// The kinds of a tool that makes several things, each with its own icon, as the toolbox, the options bar, the panes
// and Find any tool show them (Kobina, 26 Dec 2026: the bridge tools were fewer than the drawing's): `<tool>=<kind>`.
// Which kind a tool makes next is the tool's own setting (src/editor/tools.ts); taking a kind sets it and arms the tool.
import { THINGS } from '../../rail/book';
import { useEditor } from '@sculptor/state/store';
import { CATEGORIES } from '../../gen/place/kinds';
import { TOWERS, type TowerKind } from '../../render/grid/doc';
import { DESIGNS } from '../../roads/footbridge';
import type { FootbridgeStyle } from '../../roads/types';
import { hasIcon } from '@sculptor/ui/icons';
import { useTools, type ToolSettings } from '../tools';

export interface Kind { value: string; name: string; /** beside other tools' kinds, where its own name says too little */ long?: string; icon: string; hint?: string }
interface Kinds { /** what is being chosen */ label: string; list: Kind[]; key: 'bridgeDeck' | 'clayBridge' | 'bridgeStyle' | 'interForm' | 'buildingCategory' | 'lineKind' | 'yardKind' | 'railKind'; /** a press makes one, with no click on the ground */ act?: () => void }

const FOOT: Record<FootbridgeStyle, string> = { arch: 'g:farch', truss: 'g:ftruss', steel: 'g:fsteel', girder: 'g:fgirder', slim: 'g:fslim', box: 'g:fbox' };

const TOWER: Record<TowerKind, string> = { three: 'g:pylon', triangle: 'g:pylonslim', delta: 'g:pylonwide', multi: 'g:pylontall', low: 'g:pylonlow', terminal: 'g:pyloncable', cable: 'g:pyloncable' };

/** the interchange chosen, where the view looks */
export function addInterchangeHere(): void {
  const t = useTools.getState();
  void Promise.all([import('@sculptor/modules/bridges/bridgeEditing'), import('../modules/drawnRoads')]).then(([b, r]) => {
    const [id] = b.addInterchange(t.interForm), s = useEditor.getState(), e = s.entities[id], c = r.viewCentre();
    if (e) s.updateEntity(id, { position: [c.x, e.position[1], c.z] });
    s.setTool('select');
    s.setStatus(`${e?.name ?? 'Interchange'} added where the view looks: move it with the gizmo`);
  });
}

export const KINDS: Readonly<Record<string, Kinds>> = {
  'bridge.draw': { label: 'Deck', key: 'bridgeDeck', list: [
    { value: 'box', name: 'Box girder', long: 'Box girder bridge', icon: 'g:box' },
    { value: 'girders', name: 'I-girders', long: 'I-girder bridge', icon: 'g:igirder' },
    { value: 'slab', name: 'Flat slab', long: 'Flat slab bridge', icon: 'g:slab' }] },
  'place.bridge': { label: 'Type', key: 'clayBridge', list: [
    { value: 'beam', name: 'Beam', long: 'Beam bridge', icon: 'g:beam' }, { value: 'arch', name: 'Arch', long: 'Arch bridge', icon: 'g:arch' },
    { value: 'truss', name: 'Truss', long: 'Truss bridge', icon: 'g:truss' }, { value: 'suspension', name: 'Suspension', long: 'Suspension bridge', icon: 'g:suspension' },
    { value: 'cable-stayed', name: 'Cable-stayed', long: 'Cable-stayed bridge', icon: 'g:stayed' }] },
  'place.structure': { label: 'Design', key: 'bridgeStyle', list: (Object.keys(DESIGNS) as FootbridgeStyle[]).map((k) => ({
    value: k, name: DESIGNS[k].label, long: `${DESIGNS[k].label} footbridge`, icon: FOOT[k], hint: `as at ${DESIGNS[k].where}` })) },
  interchange: { label: 'Form', key: 'interForm', act: addInterchangeHere, list: [
    { value: 'diamond', name: 'Diamond', long: 'Diamond interchange', icon: 'g:diamond' }, { value: 'trumpet', name: 'Trumpet', long: 'Trumpet interchange', icon: 'g:trumpet' },
    { value: 'cloverleaf', name: 'Cloverleaf', long: 'Cloverleaf interchange', icon: 'g:clover' }].map((k) => ({ ...k, hint: 'a whole interchange, put where the view looks' })) },
  'place.powerline': { label: 'Line', key: 'lineKind', list: [{ value: 'poles', name: 'Street poles', long: 'Street power line', icon: 'place.powerline', hint: 'timber poles along a street, 40 m apart; Properties has concrete and the rest' },
    ...(Object.keys(TOWERS) as TowerKind[]).map((k) => ({ value: k, name: TOWERS[k].label, long: `Steel towers: ${TOWERS[k].label.toLowerCase()}`, icon: TOWER[k],
      hint: `${TOWERS[k].height_m} m steel towers, up to ${TOWERS[k].span_m} m apart, ${TOWERS[k].wires}` }))] },
  'place.rail': { label: 'What', key: 'railKind', list: [
    { value: 'crossing', name: 'Vehicle crossing', long: 'Railway crossing', icon: 'g:railcross', hint: 'where a road crosses the track: its panels, barriers or booms, lights, signs and lines, worked by the trains' },
    ...Object.entries(THINGS).map(([value, t]) => ({ value, name: t.label, long: `Railway: ${t.label.toLowerCase()}`, icon: value === 'station' || value === 'platform' || value === 'stop' ? 'g:station' : 'g:signal', hint: t.is }))] },
  'place.substation': { label: 'Kind', key: 'yardKind', list: [
    { value: 'open', name: 'Open, 161 kV', long: 'Substation, 161 kV', icon: 'g:substation', hint: 'big transformers, tall gantries lines come in over, a mesh fence' },
    { value: 'street', name: 'Neighbourhood, 33 kV', long: 'Substation, 33 kV', icon: 'g:substation', hint: 'small transformers, lines by cable, a block wall' },
    { value: 'sides', name: 'Two-sided, 33 kV', long: 'Substation, 33 kV, bays both sides', icon: 'g:substation', hint: 'bays on both sides of the busbars, the transformers apart: as Tabora No. 2' }] },
  'place.building': { label: 'Kind', key: 'buildingCategory', list: Object.entries(CATEGORIES).map(([value, c]) => ({ value, name: c.label, icon: `g:${value}` })) },
};

/** the tool a kind belongs to ('place.bridge=arch': place.bridge); a tool's own id is itself */
export const baseOf = (id: string): string => id.split('=')[0];
export const kindsOf = (tool: string): string[] => KINDS[tool]?.list.map((k) => `${tool}=${k.value}`) ?? [];
export function kindInfo(id: string): Kind | undefined {
  const [tool, v] = id.split('='), k = v === undefined ? undefined : KINDS[tool]?.list.find((x) => x.value === v);
  return k && (hasIcon(k.icon) ? k : { ...k, icon: tool });
}
export const kindNow = (tool: string, t: ToolSettings = useTools.getState()): string => (KINDS[tool] ? String(t[KINDS[tool].key]) : '');
export const setKind = (tool: string, value: string): void => useTools.getState().set({ [KINDS[tool].key]: value });
