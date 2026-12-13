// The dirt in the status bar, beside the wet (Kobina, 2 Dec 2026: "let's make clothing and body dirt and stains";
// ADR-0045, src/human/dirt.ts). Its button names how dirty the character is and opens a drop-up with:
// - the presets (DIRT_PRESETS): a dusty road to rolled in mud, the beach, and those with stains (a mechanic, a fight, a
//   wound, spilt coffee, a fall on grass, a painter);
// - the amounts: dust, grime, mud, sand, the sweat's salt, how dried it all is, how much was washed off; the soil;
// - the stains put on by hand: a kind, its size and how far it runs, then a click on the body or the clothes; undo and
//   clear;
// - time: held as set, or drying and ageing at real time or faster.
// One dirt for the skin, the clothes and the hair: the stage's (stage.ts setDirt, its sim).
import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import * as THREE from 'three';
import { Icon } from '@sculptor/ui/icons';
import RangeSlider from '@sculptor/ui/RangeSlider';
import { useDismissOnOutside } from '@sculptor/ui/useDismissOnOutside';
import type { HumanEditor } from './model';
import type { WardrobeDriver } from './wardrobe/driver';
import type { HumanStage, StageTool } from './stage';
import { DIRT_PRESETS, SOILS, STAIN_IDS, STAIN_KINDS, dirtFrom, type DirtPreset, type Stain, type StainKindId, type StainPlace } from '../../human/dirt';

interface DirtAmounts { dust: number; grime: number; mud: number; sand: number; salt: number; dry: number; washed: number }
const NONE: DirtAmounts = { dust: 0, grime: 0, mud: 0, sand: 0, salt: 0, dry: 0, washed: 0 };
interface DirtState extends DirtAmounts {
  soil: string;
  /** the preset's stains, by place, and those put on by hand */
  places: readonly StainPlace[];
  mine: Stain[];
  /** the kind a click puts on (null: not placing), its radius and its run (m), the paint's colour */
  placing: StainKindId | null;
  size: number;
  drip: number;
  paint: string;
  /** times real time (0 held) */
  pace: number;
}
export const useDirt = create<DirtState>(() => ({ ...NONE, soil: 'earth', places: [], mine: [], placing: null, size: 0.03, drip: 0.06, paint: '#e8e6df', pace: 0 }));

/** a preset's amounts and stains */
export const dirtPreset = (p: DirtPreset): Partial<DirtState> => ({ ...NONE, dust: p.dust, grime: p.grime, mud: p.mud, sand: p.sand, salt: p.salt, dry: p.dry ?? 0, places: p.stains ?? [], mine: [], ...(p.soil ? { soil: p.soil } : {}) });

const PACES = [{ v: 0, name: 'Hold' }, { v: 1, name: 'Real time' }, { v: 20, name: '×20' }, { v: 120, name: '×120' }] as const;
const pct = (v: number) => `${Math.round(v * 100)}%`;
const cm = (v: number) => `${(v * 100).toFixed(1)} cm`;

/** the picture's stain tool: a ring the stain's size where the pointer is over the body or a garment, a click puts one
 *  there. A drag off the character turns the view as ever */
class StainTool implements StageTool {
  private readonly ring: THREE.Mesh;
  constructor(private readonly editor: HumanEditor, private readonly stage: HumanStage) {
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 48), new THREE.MeshBasicMaterial({ color: 0xf07b2a, depthTest: false, transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
    this.ring.renderOrder = 40;
    this.ring.visible = false;
    stage.overlay.add(this.ring);
  }

  /** where the ray first meets the character, as drawn and on the rest */
  private at(ray: THREE.Ray): { point: THREE.Vector3; normal: THREE.Vector3; rest: [number, number, number]; restN: [number, number, number] } | null {
    const g = (this.editor.wardrobe as WardrobeDriver | null)?.hitGarment(ray) ?? null, b = this.stage.pickBody(ray);
    if (g && (!b || g.point.distanceToSquared(ray.origin) < b.point.distanceToSquared(ray.origin) + 0.0004))
      return { point: g.point, normal: g.normal, rest: g.rest.toArray(), restN: g.restNormal.toArray() };
    if (!b) return null;
    const r = this.stage.restAt(b.vertex);
    return r ? { point: b.point, normal: this.stage.bodyNormal(b.vertex), rest: r.p, restN: r.n } : null;
  }

  down(e: PointerEvent, ray: THREE.Ray): boolean {
    const h = this.at(ray), s = useDirt.getState();
    if (!h || !s.placing) return false;
    const v = this.stage.nearestRest(h.rest), r = v >= 0 ? this.stage.restAt(v) : null, k = STAIN_KINDS[s.placing];
    useDirt.setState({ mine: [...s.mine, { kind: s.placing, at: h.rest, n: h.restN, r: s.size, drip: k.run > 0 ? s.drip : 0, spatter: Math.min(0.7, k.spatter), from: 'out',
      ...(r ? { by: { v, d: [h.rest[0] - r.p[0], h.rest[1] - r.p[1], h.rest[2] - r.p[2]] as [number, number, number] } } : {}) }] });
    return true;
  }
  move(_e: PointerEvent, _ray: THREE.Ray): void {}
  up(): void {}
  hover(ray: THREE.Ray | null): void {
    const h = ray && this.at(ray), was = this.ring.visible;
    this.ring.visible = !!h;
    if (h) {
      this.ring.position.copy(h.point).addScaledVector(h.normal, 0.002);
      this.ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), h.normal);
      this.ring.scale.setScalar(useDirt.getState().size);
    }
    if (h || was) this.stage.redraw();
  }
  dispose(): void {
    this.stage.overlay.remove(this.ring);
    this.ring.geometry.dispose();
    (this.ring.material as THREE.Material).dispose();
    this.stage.redraw();
  }
}

/** the dirt as set onto the stage (when it is ready and on every change), and the tool while a stain is being placed */
export function useDirtSync(editor: HumanEditor, ready = true): void {
  useEffect(() => {
    if (!ready) return;
    let key: unknown[] = [];
    let tool: StainTool | null = null;
    const put = () => {
      const st = editor.stage, w = useDirt.getState();
      if (!st) return;
      st.dirtPace = w.pace;
      // (the levels again only when they changed: the sim keeps going through a change of its pace)
      const now = [w.dust, w.grime, w.mud, w.sand, w.salt, w.dry, w.washed, w.soil, w.places, w.mine, w.paint];
      if (now.some((x, i) => x !== key[i])) {
        key = now;
        st.dirtSim.soil = SOILS.find((s) => s.id === w.soil) ?? SOILS[0];
        const c = new THREE.Color(w.paint);
        st.dirtSim.paint = [c.r, c.g, c.b];
        st.dirtSim.stainAge = w.dry;
        st.setDirt(dirtFrom(w, st.bodyHeight), w.places, w.mine, w.washed);
      }
      if (w.placing && !tool) { tool = new StainTool(editor, st); st.panelTool = tool; }
      else if (!w.placing && tool) { if (st.panelTool === tool) st.panelTool = null; tool.dispose(); tool = null; }
      st.redraw();
    };
    put();
    const unsub = useDirt.subscribe(put);
    return () => { unsub(); if (tool) { if (editor.stage?.panelTool === tool) editor.stage.panelTool = null; tool.dispose(); } };
  }, [editor, ready]);
}

export function DirtControl() {
  const w = useDirt();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  useDismissOnOutside(open && !w.placing, ref, () => setOpen(false));
  const on = w.dust > 0 || w.grime > 0 || w.mud > 0 || w.sand > 0 || w.salt > 0 || w.places.length > 0 || w.mine.length > 0;
  const preset = DIRT_PRESETS.find((p) => (['dust', 'grime', 'mud', 'sand', 'salt'] as const).every((k) => Math.abs(p[k] - w[k]) < 0.005) && w.places === (p.stains ?? w.places) && (p.stains ? true : w.places.length === 0) && !w.mine.length);
  const name = !on ? 'Clean' : preset?.name ?? (w.mine.length && !w.dust && !w.grime && !w.mud && !w.sand ? 'Stained' : 'Dirty');
  const set = (o: Partial<DirtState>) => useDirt.setState(o);
  return (
    <span className="chm-wet chm-dirt status-tool" ref={ref}>
      {open && (
        <div className="status-dropup chm-wet-pop chm-dirt-pop" role="dialog" aria-label="Dirt and stains">
          <div className="status-dropup-title"><Icon name="chm.dirt" size={14} /> Dirt and stains</div>
          <div className="status-dropup-body chm-wet-body">
            <div className="chm-seg chm-wet-presets">
              {DIRT_PRESETS.map((p) => (
                <button key={p.id} type="button" className={preset?.id === p.id ? 'on' : ''} onClick={() => set(dirtPreset(p))}>{p.name}</button>
              ))}
            </div>
            <RangeSlider label="Dust" value={w.dust} min={0} max={1} step={0.01} format={pct} onChange={(v) => set({ dust: v })} />
            <RangeSlider label="Grime" value={w.grime} min={0} max={1} step={0.01} format={pct} onChange={(v) => set({ grime: v })} />
            <RangeSlider label="Mud" value={w.mud} min={0} max={1} step={0.01} format={pct} onChange={(v) => set({ mud: v })} />
            <RangeSlider label="Sand" value={w.sand} min={0} max={1} step={0.01} format={pct} onChange={(v) => set({ sand: v })} />
            <RangeSlider label="Sweat marks" value={w.salt} min={0} max={1} step={0.01} format={pct} onChange={(v) => set({ salt: v })} />
            <RangeSlider label="Dried" value={w.dry} min={0} max={1} step={0.01} format={pct} onChange={(v) => set({ dry: v })} />
            <RangeSlider label="Washed off" value={w.washed} min={0} max={1} step={0.01} format={pct} onChange={(v) => set({ washed: v })} />
            <div className="chm-wet-dry">
              <span>Soil</span>
              <div className="chm-seg chm-dirt-soil">
                {SOILS.map((s) => {
                  const c = new THREE.Color(...s.rgb);
                  return <button key={s.id} type="button" className={w.soil === s.id ? 'on' : ''} title={s.name} aria-label={s.name} onClick={() => set({ soil: s.id })}><i style={{ background: `#${c.getHexString()}` }} /></button>;
                })}
              </div>
            </div>
            <div className="chm-dirt-sub">Put on a stain</div>
            <div className="chm-seg chm-wet-presets">
              {STAIN_IDS.map((k) => (
                <button key={k} type="button" className={w.placing === k ? 'on' : ''} aria-pressed={w.placing === k} title={w.placing === k ? 'Click the body or the clothes to put it on; click here to stop' : `${STAIN_KINDS[k].name}: then click the body or the clothes`}
                  onClick={() => set({ placing: w.placing === k ? null : k })}>{STAIN_KINDS[k].name}</button>
              ))}
            </div>
            {w.placing && (
              <>
                <RangeSlider label="Size" value={w.size} min={0.004} max={0.12} step={0.001} format={cm} onChange={(v) => set({ size: v })} />
                {STAIN_KINDS[w.placing].run > 0 && <RangeSlider label="Runs down" value={w.drip} min={0} max={0.4} step={0.01} format={cm} onChange={(v) => set({ drip: v })} />}
                {w.placing === 'paint' && <label className="chm-wet-dry"><span>Colour</span><input type="color" value={w.paint} onChange={(e) => set({ paint: e.target.value })} aria-label="Paint colour" /></label>}
              </>
            )}
            <div className="chm-wet-dry">
              <span>Time</span>
              <div className="chm-seg">
                {PACES.map((d) => (
                  <button key={d.v} type="button" className={w.pace === d.v ? 'on' : ''} title={d.v ? `Mud and blood dry and age at ${d.v === 1 ? 'real time' : `${d.v} times real time`}; rain and water wash` : 'Held as set'} onClick={() => set({ pace: d.v })}>{d.name}</button>
                ))}
              </div>
            </div>
            <div className="chm-wind-foot">
              <span>{w.places.length + w.mine.length ? `${w.places.length + w.mine.length} stain${w.places.length + w.mine.length === 1 ? '' : 's'}` : 'No stains'}</span>
              <span>
                <button type="button" className="chm-link" disabled={!w.mine.length} onClick={() => set({ mine: w.mine.slice(0, -1) })}>Undo stain</button>{' '}
                <button type="button" className="chm-link" disabled={!on} onClick={() => set({ ...NONE, places: [], mine: [], placing: null })}>Clean</button>
              </span>
            </div>
          </div>
        </div>
      )}
      <button type="button" className={`chm-wet-btn${open ? ' open' : ''}${on ? ' on' : ''}`} aria-haspopup="dialog" aria-expanded={open}
        title={`Dirt: ${name.toLowerCase()}. Click for dust, mud, sand, grime and stains`} onClick={() => { if (open) set({ placing: null }); setOpen((v) => !v); }}>
        <Icon name="chm.dirt" size={13} /><span>{name}</span>
      </button>
    </span>
  );
}
