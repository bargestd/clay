// The options bar's two ends: the tool in hand, by its icon and its proper name, and the grey line that says what to do
// next (Settings can turn it off). Between them are the tool's own options (vendor/sculptor/ui/ToolOptions.tsx).
import { useEditor } from '@sculptor/state/store';
import { Icon } from '@sculptor/ui/icons';
import { useFrame } from './prefs';
import { toolInfo } from './tools';

const CAMERA: Record<string, [string, string]> = {
  orbit: ['Orbit Camera', 'drag to orbit · wheel zooms'], pan: ['Pan Camera', 'drag to pan · wheel zooms'],
  fly: ['Fly Camera', 'drag looks round · W A X D fly · Space and Q up and down · Shift faster'],
};
export function ToolChip() {
  const nav = useEditor((s) => s.navMode), mode = useEditor((s) => s.cameraMode), tool = useEditor((s) => s.activeTool as string);
  const t = nav ? { name: CAMERA[mode][0], icon: mode as string } : toolInfo(tool);
  return <span className="fr-o1"><Icon name={t.icon} /><b>{t.name}</b></span>;
}
export function NextLine() {
  const on = useFrame((s) => s.next);
  const nav = useEditor((s) => s.navMode), mode = useEditor((s) => s.cameraMode), tool = useEditor((s) => s.activeTool as string);
  if (!on) return null;
  const hint = nav ? CAMERA[mode][1] : toolInfo(tool).hint ?? 'click the ground to use it · drag orbits · wheel zooms';
  return <span className="fr-next" title={hint}>{hint}</span>;
}
