/**
 * The modifier readout that sits next to the sculpt brush's sliders.
 *
 * A held modifier changes what the next stamp does; if nothing on screen says
 * so, a doubled brush is indistinguishable from a bug — you press Shift, the
 * hill jumps, and the only available conclusion is that the strength slider
 * lied. So the effective strength is shown as a number, live, alongside which
 * key is doing it.
 *
 * It subscribes to the modifier store directly (`useSyncExternalStore`) rather
 * than to the editor store, because modifiers change on key events between
 * React commits and must not push the whole scene through a render.
 */

import { useSyncExternalStore } from 'react';
import { useEditor } from '@sculptor/state/store';
import type { SculptTool } from './sculpt';
import {
  SCULPT_ALT_INVERSE,
  effectiveStrength,
  flattenOnly,
  getSculptModifiers,
  strengthModifiers,
  strengthMultiplier,
  subscribeSculptModifiers,
} from './sculptModifiers';
import './sculptHud.css';

const TOOL_LABELS: Readonly<Record<SculptTool, string>> = {
  'sculpt.raise': 'raise',
  'sculpt.toRoad': 'raise to road',
  'sculpt.lower': 'lower',
  'sculpt.flatten': 'flatten',
  'sculpt.smooth': 'smooth',
  'sculpt.noise': 'noise',
  'sculpt.erosion': 'erosion',
};

/** What Alt turns this brush into, in the author's words. */
export const altVerb = (tool: SculptTool): string | null => {
  const inverse = SCULPT_ALT_INVERSE[tool];
  if (inverse === null) return null;
  if (inverse.tool !== tool) return TOOL_LABELS[inverse.tool];
  return tool === 'sculpt.smooth' ? 'sharpen' : 'subtract';
};

export const useSculptModifiers = () =>
  useSyncExternalStore(subscribeSculptModifiers, getSculptModifiers, getSculptModifiers);

/**
 * Live "what this stroke will actually do" pill.
 *
 * Declared at module scope (never inside another component's render) —
 * `react-hooks/static-components` is an error in this project, and a component
 * redeclared per render remounts its subscription on every keystroke anyway.
 */
export default function SculptModifierReadout({ tool }: Readonly<{ tool: SculptTool }>) {
  const held = useSculptModifiers();
  const strength = useEditor((s) => s.brush.strength);
  // Accra Flight: for Flatten Shift and Alt are its direction (up only, down only), not a strength or an inverse
  const flatten = tool === 'sculpt.flatten', only = flatten ? flattenOnly(held) : null;
  const modifiers = strengthModifiers(tool, held);
  const multiplier = strengthMultiplier(modifiers);
  const effective = effectiveStrength(strength, modifiers);
  const inverse = modifiers.alt ? SCULPT_ALT_INVERSE[tool] : null;
  const verb = altVerb(tool);

  const tone = multiplier > 1 ? ' sculpt-mods-boosted' : multiplier < 1 ? ' sculpt-mods-damped' : '';

  return (
    <span className={`sculpt-mods${tone}`} title={flatten ? 'Shift: up only · Alt: down only · Ctrl/⌘ ×0.5' : 'Shift ×2 · Ctrl/⌘ ×0.5 · both ×1 · Alt inverts'}>
      <span>strength</span>
      <b className="sculpt-mods-value">{effective.toFixed(2)}</b>
      {multiplier !== 1 && (
        <span className="sculpt-mods-key">{modifiers.shift ? 'Shift' : ''}{modifiers.shift && modifiers.ctrl ? '+' : ''}{modifiers.ctrl ? 'Ctrl' : ''} ×{multiplier}</span>
      )}
      {flatten && only !== null && <span className="sculpt-mods-key sculpt-mods-invert">{only === 'up' ? 'Shift · up only' : 'Alt · down only'}</span>}
      {flatten && only === null && <span className="sculpt-mods-hint">Shift: up only · Alt: down only</span>}
      {!flatten && inverse !== null && <span className="sculpt-mods-key sculpt-mods-invert">Alt · {verb}</span>}
      {!flatten && inverse === null && (
        <span className="sculpt-mods-hint">
          {verb === null ? 'Alt: no inverse' : `Alt → ${verb}`}
        </span>
      )}
    </span>
  );
}
