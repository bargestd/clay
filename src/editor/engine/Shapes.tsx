// The Debug drop-up's physics shapes: what the physics has where, drawn over the city (src/game/kit/shapes.ts).
import { useEffect, useState } from 'react';
import { Slider, Toggle } from '@sculptor/ui/controls';
import { SHAPE_KINDS } from '../../game/kit/shapes';
import { host } from '../host';

export function ShapesDebug() {
  const kit = host().game()?.kit, [, draw] = useState(0);
  useEffect(() => { const t = setInterval(() => draw((n) => n + 1), 500); return () => clearInterval(t); }, []);
  if (!kit) return <p className="hint">There is no game on this page.</p>;
  const s = kit.shapes, set = (on: boolean, kinds = s.kinds, reach = s.reach) => { kit.showShapes(on, kinds, reach); draw((n) => n + 1); };
  return (
    <>
      <Toggle label="Show what the physics has" value={s.on} onChange={(v) => set(v)} />
      <div className={`kinds ${s.on ? '' : 'off'}`}>
        {SHAPE_KINDS.map((k, i) => (
          <div key={k.name} className="en-kind" style={{ '--k': k.colour } as React.CSSProperties}><Toggle label={k.name} value={!!(s.kinds & (1 << i))} onChange={(v) => set(s.on || v, v ? s.kinds | (1 << i) : s.kinds & ~(1 << i))} /></div>
        ))}
      </div>
      <Slider label="How far round you (m)" value={s.reach} min={10} max={120} step={5} onChange={(v) => set(s.on, s.kinds, v)} />
      <div className="kv"><span>Now</span><b>{!s.on ? 'Off' : !host().game()?.running ? 'Press Play: the physics runs with the game' : `${s.lines.toLocaleString()} lines, ${s.ms.toFixed(1)} ms in the game's worker`}</b></div>
    </>
  );
}
