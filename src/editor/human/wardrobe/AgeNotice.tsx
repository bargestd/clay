// The outfit at a new age, said over the picture (Kobina, 27 Nov 2026: below 18 the clothes went off and nothing said
// why). When the body's age has a garment of the outfit worn as its band's version, a stand-in, or not at all
// (format/versions.ts, the driver's switches), a note under the age slider says which, for a while; the Wardrobe's
// Outfit says it for as long as it holds. Nothing is taken out of the outfit: the garments chosen come back with the
// age.
import { useEffect, useRef, useState } from 'react';
import { Icon } from '@sculptor/ui/icons';
import { bandOf } from '../../../human/wardrobe/format/registry';
import { plainName } from '../../../human/wardrobe/format/versions';
import { useHuman } from '../model';
import { useWardrobe } from './driver';

/** how long the note stays (ms) unless closed */
const SHOWN_FOR = 9000;

export function AgeNotice() {
  const switches = useWardrobe((s) => s.switches);
  const library = useWardrobe((s) => s.library);
  const age = useHuman((s) => s.dna?.body.age ?? null);
  const sig = JSON.stringify(switches.map((s) => [s.item, s.from, s.to]));
  const [shown, setShown] = useState<string | null>(null);
  const last = useRef('[]');
  useEffect(() => {
    if (sig === last.current) return;
    last.current = sig;
    if (!switches.length) { setShown(null); return; }
    setShown(sig);
    const t = setTimeout(() => setShown((x) => (x === sig ? null : x)), SHOWN_FOR);
    return () => clearTimeout(t);
  }, [sig, switches.length]);
  if (shown === null || shown !== sig || age === null) return null;
  const name = (id: string) => plainName(library?.find((g) => g.id === id)?.name ?? id);
  const versions = switches.filter((s) => s.how === 'version'), others = switches.filter((s) => s.how !== 'version');
  const band = bandOf(age) ?? 'infant';
  return (
    <div className="chm-wd-agenote veh-glass" role="status" onPointerDown={(e) => e.stopPropagation()}>
      <div className="chm-wd-agenote-head">
        <Icon name="chm.wardrobe" size={13} />
        <b>The outfit at {Math.round(age)}</b>
        <button type="button" aria-label="Close" title="Close: the Wardrobe's Outfit says it too" onClick={() => setShown(null)}><Icon name="x" size={12} /></button>
      </div>
      {versions.length > 0 && <p>In their {band} versions: {versions.map((s) => name(s.from)).join(' · ')}</p>}
      {others.map((s) => <p key={s.item} className="warn">{s.message}.</p>)}
      <p className="tip">Kept in the outfit: the garments chosen come back with their age.</p>
    </div>
  );
}
