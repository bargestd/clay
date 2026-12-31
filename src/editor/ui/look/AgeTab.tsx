// The look panel's Age tab (./LookPanel.tsx): how a surface has aged, set on whatever has concrete, paint or metal
// (Kobina, 10 Dec 2026: "a way to set different kinds of concrete textures and weathering amount and base or body
// algae/moss ... growing upward or downward ... cracks/breakages ... spoilage etc. and concrete gaps", in the one texture
// tab every editor uses). It edits a SurfaceLook (src/surface/look.ts): the record holds only what was set; what is not
// set comes from the object's own default (`base`: drawn from its id, so no two bridges age alike), and every amount not
// set by hand follows the Age slider. Its rows are the look's own field list (CONC_FIELDS, PAINT_FIELDS, METAL_FIELDS),
// the same words and ranges every pane that sets one of them shows.
//
// Concrete: which of the library's concretes (its swatches are the library's own previews, public/textures/conc), its
// age and tone; Weathering (grime, rain runs, leaching, rust bleed, splash); Algae and moss (how much, which, from the
// foot, the top or both, how far); Damage (cracks, spalls, joints). Paint and metal: their amounts.
import { type CSSProperties, type ReactNode } from 'react';
import { Slider } from '../../../vendor/sculptor/ui/controls';
import {
  CONC_FIELDS, CONC_KINDS, CONC_LABEL, GROW_FROM, GROWTHS, METAL_FIELDS, PAINT_FIELDS, YEARS, concreteOf,
  type ConcKind, type ConcreteLook, type GrowFrom, type Growth, type LookField, type MetalLook, type PaintLook, type SurfaceLook,
} from '../../../surface/look';

export interface AgeProps {
  /** what the record sets (only what was changed) */
  look: SurfaceLook;
  /** the object's own concrete with nothing set (its default, from its id); absent: it has no concrete */
  concrete?: ConcreteLook | null;
  /** its paint's and its metal's with nothing set; absent: it has none */
  paint?: PaintLook | null;
  metal?: MetalLook | null;
  /** the new record: `label` the undo list's name for a click's change; null for a drag's steps (`begin` opened its step) */
  onChange: (next: SurfaceLook, label: string | null) => void;
  begin: (label: string) => void;
  /** a line under the heading (what draws it: "On High and Ultra") */
  note?: ReactNode;
}

const GROW_LABEL: Record<GrowFrom, string> = { base: 'From the foot', top: 'From the top', both: 'Both' };
const GROWTH_LABEL: Record<Growth, string> = { algae: 'Algae', moss: 'Moss', mixed: 'Mixed' };
const pct = (f: LookField<string>) => f.unit === '%';

export function AgeTab({ a, history }: { a: AgeProps; history: string }) {
  const set = a.look.concrete ?? {};
  const c = a.concrete ? concreteOf(a.look, a.concrete) : null;
  const putConc = (patch: Partial<ConcreteLook>, label: string | null) => a.onChange({ ...a.look, concrete: { ...set, ...patch } }, label);
  const row = <K extends string>(f: LookField<K>, value: number, put: (v: number) => void, own: boolean) => {
    const k = pct(f) ? 100 : 1;
    return (
      <div key={f.key} className={`look-age-row ${own ? 'own' : ''}`} title={`${f.hint}${own ? '' : '\n(as its age has it: move it to set it by hand)'}`}>
        <Slider label={`${f.label}${f.unit === 'm' ? ' (m)' : pct(f) ? ' (%)' : ''}`} value={+(value * k).toFixed(2)} min={f.min * k} max={f.max * k} step={f.step * k}
          onEditStart={() => a.begin(`${history}: ${f.label.toLowerCase()}`)} onChange={(x) => put(x / k)} />
      </div>
    );
  };
  const seg = <T extends string>(label: string, value: T, options: readonly T[], names: Record<T, string>, put: (v: T) => void) => (
    <div className="look-age-seg-row"><span>{label}</span>
      <div className="look-age-seg" role="radiogroup" aria-label={label}>
        {options.map((o) => <button key={o} type="button" role="radio" aria-checked={value === o} className={value === o ? 'on' : ''} onClick={() => put(o)}>{names[o]}</button>)}
      </div>
    </div>
  );
  return (
    <div className="look-age">
      {a.note && <p className="look-age-note">{a.note}</p>}
      {c && (
        <>
          <div className="look-sub">Concrete</div>
          <div className="look-grid">
            {CONC_KINDS.map((k: ConcKind) => (
              <button key={k} type="button" className={`look-tile ${c.kind === k ? 'on' : ''}`} aria-pressed={c.kind === k} title={CONC_LABEL[k]}
                onClick={() => putConc({ kind: k }, `${history}: ${CONC_LABEL[k].toLowerCase()}`)}>
                <span className="look-conc" style={{ '--conc': `url(/textures/conc/${k}.jpg)` } as CSSProperties} />
                <span>{CONC_LABEL[k]}</span>
              </button>
            ))}
          </div>
          <div className="look-age-rows">
            <div className={`look-age-row ${set.age !== undefined ? 'own' : ''}`} title="How old it is: every amount below not set by hand follows it">
              <Slider label="Age (years)" value={Math.round(c.age * YEARS)} min={0} max={YEARS} step={1}
                onEditStart={() => a.begin(`${history}: age`)} onChange={(x) => putConc({ age: x / YEARS }, null)} />
            </div>
            {row({ key: 'tone', label: 'Tone', hint: 'Darker (-) or lighter (+) than the concrete\'s own', min: -1, max: 1, step: 0.05 }, c.tone, (v) => putConc({ tone: v }, null), set.tone !== undefined)}
          </div>
          <div className="look-sub look-sub-gap">Weathering</div>
          <div className="look-age-rows">{CONC_FIELDS.weather.map((f) => row(f, c[f.key] as number, (v) => putConc({ [f.key]: v }, null), set[f.key] !== undefined))}</div>
          <div className="look-sub look-sub-gap">Algae and moss</div>
          <div className="look-age-rows">
            {row(CONC_FIELDS.growth[0], c.growth, (v) => putConc({ growth: v }, null), set.growth !== undefined)}
            {seg('Which', c.growthKind, GROWTHS, GROWTH_LABEL, (v) => putConc({ growthKind: v }, `${history}: ${GROWTH_LABEL[v].toLowerCase()}`))}
            {seg('Grows', c.growFrom, GROW_FROM, GROW_LABEL, (v) => putConc({ growFrom: v }, `${history}: growth ${GROW_LABEL[v].toLowerCase()}`))}
            {row(CONC_FIELDS.growth[1], c.reach, (v) => putConc({ reach: v }, null), set.reach !== undefined)}
          </div>
          <div className="look-sub look-sub-gap">Damage</div>
          <div className="look-age-rows">{CONC_FIELDS.damage.map((f) => row(f, c[f.key] as number, (v) => putConc({ [f.key]: v }, null), set[f.key] !== undefined))}</div>
          <div className="look-age-buttons">
            <button type="button" className="look-eye" disabled={!Object.keys(set).some((k) => !['kind', 'tone', 'age', 'growthKind', 'growFrom', 'joints'].includes(k))}
              title="The amounts set by hand back to what its age gives (its kind, tone, age, growth and joints stay)"
              onClick={() => a.onChange({ ...a.look, concrete: Object.fromEntries(Object.entries(set).filter(([k]) => ['kind', 'tone', 'age', 'growthKind', 'growFrom', 'joints'].includes(k))) }, `${history}: amounts as its age`)}>Amounts as its age</button>
            <button type="button" className="look-eye" disabled={!a.look.concrete}
              title="Its concrete as it was given: drawn from it, as every bridge is that has no look of its own"
              onClick={() => { const { concrete: _c, ...rest } = a.look; a.onChange(rest, `${history}: concrete as drawn`); }}>As drawn</button>
          </div>
        </>
      )}
      {a.paint && (
        <>
          <div className="look-sub look-sub-gap">Paint</div>
          <div className="look-age-rows">{PAINT_FIELDS.map((f) => {
            const own = a.look.paint?.[f.key];
            return row(f, own ?? a.paint![f.key], (v) => a.onChange({ ...a.look, paint: { ...a.look.paint, [f.key]: v } }, null), own !== undefined);
          })}</div>
        </>
      )}
      {a.metal && (
        <>
          <div className="look-sub look-sub-gap">Metal</div>
          <div className="look-age-rows">{METAL_FIELDS.map((f) => {
            const own = a.look.metal?.[f.key];
            return row(f, own ?? a.metal![f.key], (v) => a.onChange({ ...a.look, metal: { ...a.look.metal, [f.key]: v } }, null), own !== undefined);
          })}</div>
        </>
      )}
    </div>
  );
}
