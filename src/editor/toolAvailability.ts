// Which of the editor's tools can be used, and why not (Kobina, 16 Oct 2026: "ensure tools are enabled and disabled
// appropriately"). A tool whose work this quality setting does not build or draw is greyed out in the toolbar, the
// reason in its tooltip, and arming it some other way says why in the status line instead. Everything else is always
// there: a transform tool picks what it is clicked on, a brush works on any ground, and a click outside isolated
// blocks says they are locked. The toolbar's undo, redo, duplicate, delete and save are greyed out by the editor's own
// state (src/editor/vendor/sculptor/ui/Toolbar.tsx).
import type { ToolId } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { host } from './host';
import { simPaths } from '../traffic/simPaths';

/** why `tool` cannot be used on this page ('' when it can) */
export function toolBlocked(tool: ToolId | string): string {
  const q = host().q;
  switch (tool) {
    case 'wall.draw': return q.m5 ? '' : 'walls and fences are built with the detailed buildings, on High and Ultra quality';
    case 'place.gate': return q.m5 ? '' : 'gates are built with the walls, on High and Ultra quality';
    case 'place.plant': case 'paint.plant': case 'place.vegetation': return q.veg ? '' : 'the trees are off (Debug ▸ Trees turns them on)';
    case 'place.fx': return q.fx > 0 ? '' : 'effects are off at this quality';
    case 'place.flag': return q.flags > 0 ? '' : 'flags are drawn on High and Ultra quality';
    case 'place.sign': return q.roadSigns > 0 ? '' : 'road signs and boards are drawn on High and Ultra quality';
    case 'place.light': return q.lights > 0 ? '' : 'lights are drawn on Medium and above (Low has no local lights)';
    case 'place.sound': return q.sounds > 0 ? '' : 'sound emitters are off at this quality';
    case 'place.powerline': return q.powerLines > 0 ? '' : 'power lines are off at this quality';
    case 'place.substation': return q.powerLines > 0 && q.gridFar > 0 ? '' : 'the high-voltage grid is off at this quality';
    case 'place.rail': return q.trains > 0 || q.railSide[1] > 0 || q.station > 0 ? '' : 'the railway is off at this quality';
    case 'rail.draw': return q.track || q.ballast ? '' : 'the railway is off at this quality';
    case 'drain.draw': return q.drains > 0 ? '' : 'drains are off at this quality';
    case 'bridge.draw': return q.bridgePaths ? '' : 'bridges are off at this quality';
    case 'hedge.draw': return q.hedges > 0 ? '' : 'hedges are off at this quality';
    case 'streetpath.draw': case 'walkpath.draw': case 'walkspot.draw': return simPaths.ready ? '' : 'the street life is off or still loading (its simulation lays the paths)';
    case 'place.tunnel': return q.tunnels ? '' : 'tunnels are off at this quality';
    case 'place.asset': return q.placedAssets > 0 ? '' : 'placed assets are off at this quality';
    case 'place.waterfeature': return q.fountains > 0 ? '' : 'water features are drawn on High and Ultra quality (Low and Medium draw the scene straight to the screen, with no frame for the water to read)';
    case 'track.draw': return q.sandKinds > 0 && q.shorePrints > 0 ? '' : 'prints in the sand are not switched on yet (Quality.shorePrints)';
    case 'place.splash': return q.sandKinds > 0 && q.shoreSplash > 0 ? '' : 'splashes are not switched on yet (Quality.shoreSplash)';
    case 'place.hullhole': return q.floodBodies > 0 ? '' : 'boats that take on water are not switched on yet (Quality.floodBodies)';
    // (it has two switches: the one that is off is the one named)
    case 'boatrun.draw': return !(q.surf > 0) ? 'the new sea is not switched on yet (Quality.surf)' : q.wakes > 0 ? '' : 'boats under way are not switched on yet (Quality.wakes)';
    case 'surf.draw': case 'rip.draw': case 'waterlook.draw': case 'seabar.draw': case 'seabed.draw': case 'rockshelf.draw':
    case 'harbour.draw': return q.surf > 0 ? '' : 'the new sea is not switched on yet (Quality.surf)';
    case 'wrack.draw':
    case 'sand.draw': return q.sandKinds > 0 ? '' : 'the new beach sand is not switched on yet (Quality.sandKinds)';
    case 'place.sealife': return q.seaLife > 0 ? '' : 'sea life is not drawn on this quality';
    case 'road.edit': case 'spline.road': case 'carpark.draw': case 'place.bridge': return q.drawnRoads > 0 ? '' : 'drawn roads and bridges are off at this quality';
    default: return '';
  }
}

/** arm `tool`, or say in the status line why it cannot be; whether it was armed */
export function armTool(tool: ToolId, label: string = tool): boolean {
  const why = toolBlocked(tool), s = useEditor.getState();
  if (why) { s.setStatus(`${label}: ${why}`); return false; }
  s.setTool(tool);
  return true;
}
