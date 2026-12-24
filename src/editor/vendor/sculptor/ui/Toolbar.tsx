// Accra Flight (src/editor): copied from flight-sim's src/sculptor/ui/Toolbar.tsx. The groups are the game's: the
// transform tools (scale is S; the camera flies back on X while editing), the ground selection's marquees with the
// terrain brushes, the grid's blocks and isolation, the place tools for what the
// game can place (with Clay's own Road and Paint Road), Clay's terrain brushes, and Save into the world data instead of
// Clay's project file and GLB export. A tool this page cannot use is greyed out with the reason (toolAvailability.ts),
// and so are undo, redo, duplicate, delete and save when there is nothing for them to do. Every button's tooltip is the
// toolbox's (src/editor/ui/ToolTip.tsx, mounted here): its name, its key (src/editor/toolKeys.ts, the same table the keys
// work from), how it is used, and why it cannot be used here (Kobina, 6 Nov 2026).
import { useRef, useState } from 'react';
import { useEditor } from '@sculptor/state/store';
import type { ToolId } from '@sculptor/core/types';
import { Icon } from './icons';
import ToolGroupButton, { type GroupTool } from './ToolGroupButton';
import { ZOOM_ICON } from './zoomIcon';
import { useDismissOnOutside } from './useDismissOnOutside';
import { saveAll, downloadAll, exportGlb, openWorld } from '../../../actions';
import { toolButtonList } from '../../../extensions';
import { reloadCanvas, useReloading } from '../../../reloadCanvas';
import { toolBlocked } from '../../../toolAvailability';
import { UndoRedo } from '../../../ui/HistoryMenu';
import { CAMERA_TOOLS, TRANSFORM_TOOLS } from '../../../gizmo';
import { host } from '../../../host';
import { labelParts, MOD } from '../../../toolKeys';
import ToolTips, { tipAttrs } from '../../../ui/ToolTip';
import { openAdam } from '../../../human/clay';

// Accra Flight: the transform tools are shared with the vehicles' viewer (src/editor/gizmo.ts)
const TRANSFORM = TRANSFORM_TOOLS;

// terrain brushes shown as individual buttons (Clay's, with Clay's keys: P raise, L lower; [ and ] the radius)
const SCULPT: { id: ToolId; label: string }[] = [
  { id: 'sculpt.raise', label: 'Raise' },
  // Accra Flight: the ground raised under a road that stands above it, up to the road and no further (Kobina, 29 Oct 2026)
  { id: 'sculpt.toRoad', label: 'Raise to Road: raises the ground under a road above it until it meets the road' },
  { id: 'sculpt.lower', label: 'Lower' },
  { id: 'sculpt.flatten', label: 'Flatten: levels the ground to the height where the stroke began' },
  { id: 'sculpt.smooth', label: 'Smooth' },
  { id: 'sculpt.noise', label: 'Noise' },
  { id: 'sculpt.erosion', label: 'Erosion' },
];

// related tools housed in fly-out group buttons
/** Accra Flight: the ground selection the brushes keep to (src/editor/selection.tsx; Kobina, 16 Oct 2026) */
const SELECT_GROUP: GroupTool[] = [
  { id: 'mask.rect', label: 'Rectangular Select', icon: 'marquee.rect', hint: 'drag on the ground · Ctrl/⌘ as you start adds, Alt takes away · Shift: a square, Alt while dragging: from the middle' },
  { id: 'mask.ellipse', label: 'Elliptical Select', icon: 'marquee.ellipse', hint: 'drag on the ground · Ctrl/⌘ as you start adds, Alt takes away · Shift: a circle, Alt while dragging: from the middle' },
  { id: 'mask.poly', label: 'Polygonal Select', icon: 'marquee.poly', hint: 'click its corners, a double-click closes it' },
];
const ROAD_GROUP: GroupTool[] = [
  { id: 'road.edit', label: 'Road', icon: 'road.edit' },
  { id: 'spline.road', label: 'Paint Road', icon: 'spline.road' },
  // Accra Flight: a car park drawn by its corners (src/editor/modules/carParks.ts; Kobina, 17 Oct 2026)
  { id: 'carpark.draw', label: 'Car Park', icon: 'carpark.draw', hint: 'click its corners on the ground · Enter or a double-click closes it · its bays are laid out inside' },
  // Accra Flight: drains with the roads (Kobina, 17 Oct 2026)
  { id: 'drain.draw', label: 'Drain', icon: 'drain.draw', hint: 'click along the ground, Enter or a double-click ends it; an open U or V drain, a storm drain or a covered one' },
  // Accra Flight: kerbs drawn as walls are (src/editor/modules/kerbs.tsx; Kobina, 24 Oct 2026)
  { id: 'kerb.draw', label: 'Kerb', icon: 'kerb.draw', hint: 'click along the road\'s edge (a point snaps to a kerb\'s corner), Enter or a double-click ends it · the carriageway is on the left of the way you draw (Properties turns it round)' },
  // Accra Flight: road markings drawn on the road (src/editor/modules/markings.tsx; Kobina, 3 Dec 2026)
  { id: 'marking.draw', label: 'Marking', icon: 'marking.draw', hint: 'its style and colour in the bar at the top · click along the road, Enter or a double-click ends it (a point snaps to a marking\'s node) · a hatched area: click round it, Enter or a double-click closes it · its width, wear and dashes in Properties' },
  // Accra Flight: pavements, surfaces and dropped kerbs (src/editor/modules/surfaces.tsx, drops.tsx; Kobina, 25 Oct 2026)
  { id: 'pavement.draw', label: 'Pavement', icon: 'pavement.draw', hint: 'click its corners on the ground (a corner snaps to a pavement\'s or a kerb\'s within 1 m), Enter or a double-click closes it · a raised pavement of block paving; its paving in Properties' },
  { id: 'surface.draw', label: 'Surface', icon: 'surface.draw', hint: 'click its corners, Enter or a double-click closes it · a flat surface (asphalt to start with: laterite, gravel, concrete, paving, grass in Properties) that takes the city\'s away under it' },
  { id: 'place.drop', label: 'Dropped Kerb', icon: 'place.drop', hint: 'click on a kerb: it is lowered to the road there, the pavement ramping down to it, with blister paving · its length, tapers, ramp and paving in Properties' },
  { id: 'place.structure', label: 'Footbridge', icon: 'place.structure' },
  { id: 'road.surface', label: 'Road surface', icon: 'road.surface' },
  // Accra Flight: street lights and traffic lights, one at a time (Kobina, 21 Oct 2026; src/editor/modules/poles.tsx)
  { id: 'place.streetlight', label: 'Street Light', icon: 'place.streetlight', hint: 'click beside the road; turn it so its arm reaches over the road · its bracket, arms, lamp colour and solar panel in Properties' },
  { id: 'place.sign', label: 'Road Sign', icon: 'place.sign', hint: 'click beside the road; it faces the traffic on that side · stop, give way, a speed limit, no entry, bus stop, a street name, a direction board on posts or over the road, and its lettering, in Properties' },
  { id: 'place.signal', label: 'Traffic Light', icon: 'place.signal', hint: 'click at a junction or a crossing; turn it to face the traffic · it joins the signals there (or signals the junction), and vehicles stop for it · over the road or a corner post, and its heads, in Properties' },
  // Accra Flight: the paths the street life follows (src/editor/modules/streetPaths.tsx; Kobina, 9 Dec 2026)
  { id: 'streetpath.draw', label: 'Street Path', icon: 'streetpath.draw', hint: 'click along the road from one end to the other, Enter or a double-click ends it · an end on a junction joins it, an end on a road joins it there · vehicles drive it (two ways, one lane each: its lanes, standing and sidewalks in Properties) · the street paths show while Street life ▸ Street paths\' eye is open' },
  { id: 'walkpath.draw', label: 'Walking Path', icon: 'walkpath.draw', hint: 'click along the ground, Enter or a double-click ends it · people walk it, no vehicle drives it · its ends join a junction or a road as a street path\'s do' },
  { id: 'walkspot.draw', label: 'Walking Spots', icon: 'walkspot.draw', hint: 'click spots away from the roads where people go (a market, a yard), Enter or a double-click ends · each is linked to the one before; a click on a spot that is there links to it · their kind in Properties' },
];
const INFRA_GROUP: GroupTool[] = [
  // Accra Flight: bridges as paths of nodes, each node its deck's height and its pier (src/editor/modules/bridgePaths.tsx;
  // Kobina, 12 Nov 2026); Clay's own bridge after it
  { id: 'bridge.draw', label: 'Bridge', icon: 'place.bridge', hint: 'click along the ground from one end to the other, Enter or a double-click ends it · each node is a pier and its deck\'s height; an end on a road or another bridge takes its height · Alt-drag a node up or down; piers, walls, rails in Properties' },
  { id: 'place.bridge', label: 'Clay Bridge', icon: 'place.bridge' },
  { id: 'place.tunnel', label: 'Tunnel', icon: 'place.tunnel' },
];
/**
 * Authored media, as opposed to terrain and structures — a sound emitter and a
 * text label are placed the same way and are read together.
 * (Clay's MEDIA_GROUP, as it is: Accra Flight's Effect tool, which works, keeps its own button beside it)
 */
/** Accra Flight: the game's place tools in groups (Kobina, 17 Oct 2026: plant area, place plant, hedge and paint plants;
 *  wall and place building; drain with the roads; lake, river and fishing beach), and the rest one button each (greyed
 *  out where the quality leaves their work out: src/editor/toolAvailability.ts). Place Plant and Paint Plants are the
 *  plants extension's (src/editor/ext/plants): in the group when it has added them */
const PLANT_GROUP: GroupTool[] = [
  { id: 'place.vegetation', label: 'Plant Area', icon: 'vegetation', hint: 'click round it, Enter or a double-click closes it; trees and shrubs scattered inside (kept off water, buildings and roads)' },
  { id: 'place.plant', label: 'Place Plant', icon: 'place.plant', hint: 'click the ground: the species armed in Assets' },
  { id: 'hedge.draw', label: 'Hedge', icon: 'hedge.draw', hint: 'click along the ground, Enter or a double-click ends it; its plant, shape, height and how neatly it is clipped in Properties' },
  { id: 'paint.plant', label: 'Paint Plants', icon: 'paint.plant', hint: 'drag on the ground, Shift-drag takes them out' },
];
const BUILD_GROUP: GroupTool[] = [
  { id: 'wall.draw', label: 'Wall/Fence', icon: 'wall.draw', hint: 'a wall or a fence (its type in the options): click along the ground (a point snaps to a wall\'s corner), Enter or a double-click ends it' },
  // Accra Flight: gates as walls are (src/editor/modules/gates.tsx; Kobina, 24 Oct 2026)
  { id: 'place.gate', label: 'Gate', icon: 'place.gate', hint: 'click on a wall: the gate stands in it, facing out of the compound, and cuts its opening · its style, width, height and colour in Properties' },
  { id: 'place.building', label: 'Place Building', icon: 'place.building', hint: 'the Buildings panel\'s kinds, Clay\'s and Accra\'s; click the ground' },
];
const WATER_GROUP: GroupTool[] = [
  { id: 'place.water', label: 'Lake', icon: 'place.water', hint: 'click round its shore, Enter or a double-click closes it (a lake, a pond, a lagoon)' },
  { id: 'spline.river', label: 'River', icon: 'spline.river', hint: 'click along its course from its source, Enter or a double-click ends it (a river, a stream): Kobina\'s fountain project\'s river, its banks carved into the ground' },
  { id: 'place.aquatic', label: 'Fishing Beach', icon: 'place.aquatic', hint: 'click round the beach and the water off it, Enter or a double-click closes it; canoes drawn up and afloat, fish smokers, umbrellas' },
  // Accra Flight: a patch of the beach's sand (src/editor/modules/sand.tsx)
  { id: 'sand.draw', label: 'Sand Patch', icon: 'sand.draw', hint: 'click round it on the beach, Enter or a double-click closes it; its kind of sand, dampness, ripples, sparkle and edge in Properties' },
  // Accra Flight: what a tide left along the beach, and prints laid by hand (src/editor/modules/shoreLines.tsx)
  { id: 'wrack.draw', label: 'Wrack Line', icon: 'wrack.draw', hint: 'click along the beach, Enter or a double-click ends it: weed, shells and rubbish left by the tide; how much of each in Properties' },
  { id: 'track.draw', label: 'Track', icon: 'track.draw', hint: 'click along the way they went, Enter or a double-click ends it: prints in the sand that stay; whose, how many and how old in Properties' },
  // Accra Flight: a place that throws water up (src/editor/modules/splashPoints.tsx)
  { id: 'place.splash', label: 'Splash Point', icon: 'place.splash', hint: 'click the rock, the wall or the water it comes from: spray thrown up there over and over, or with the surf; how high and how often in Properties' },
  // Accra Flight: a hole in a placed canoe (src/editor/modules/hullHoles.tsx)
  { id: 'place.hullhole', label: 'Hull Hole', icon: 'place.hullhole', hint: 'click the side of a canoe: a hole there, that lets the sea in; its size, its place and boards over it in Properties, her load and age in the boat\'s own' },
  // Accra Flight: the sea's things (src/editor/modules/seaObjects.tsx)
  { id: 'surf.draw', label: 'Surf', icon: 'surf.draw', hint: 'click along the shore, Enter or a double-click ends it: the waves that come in there; their height, their sets and how they break in Properties' },
  { id: 'rip.draw', label: 'Rip Current', icon: 'rip.draw', hint: 'click from the shore out to sea, Enter or a double-click ends it: water running back out, a dark smooth lane; its width and strength in Properties' },
  { id: 'boatrun.draw', label: 'Boat Run', icon: 'boatrun.draw', hint: 'click along the way they go, Enter or a double-click ends it: boats out along its right side and back on the other, or round it where it ends near its start; canoes or jet skis, how many, their speed and their wakes in Properties' },
  { id: 'waterlook.draw', label: 'Water Look', icon: 'waterlook.draw', hint: 'click round it, Enter or a double-click closes it: water of its own colour, clearness, foam and calm' },
  { id: 'seabar.draw', label: 'Sandbar', icon: 'seabar.draw', hint: 'click along it, about 35 m off the shore, Enter or a double-click ends it: where the bigger waves break first; break its line where a rip runs out' },
  { id: 'seabed.draw', label: 'Beach Bed', icon: 'seabed.draw', hint: 'click round a stretch of beach from the sand to past the bar, Enter or a double-click closes it: the slope and the terrace under the water\'s edge, cusps' },
  { id: 'rockshelf.draw', label: 'Rock Shelf', icon: 'rockshelf.draw', hint: 'click round it at the water\'s edge, Enter or a double-click closes it: a flat of rock with cracks and pools' },
  { id: 'harbour.draw', label: 'Harbour Water', icon: 'harbour.draw', hint: 'click round it along the quays, Enter or a double-click closes it: a dredged floor and no surf' },
  // Accra Flight: Kobina's fountain system (src/editor/modules/waterFeatures.tsx; 12 Nov 2026): its kinds in the options bar
  { id: 'place.waterfeature', label: 'Water Feature', icon: 'place.waterfeature', hint: 'its kinds in the bar at the top: Tiered, Floating Pond and Dry Deck are placed with a click; a Wall is drawn along its foot (Enter or a double-click ends it)' },
  { id: 'place.sealife', label: 'Sea Life', icon: 'place.sealife', hint: 'click round it over the water, Enter or a double-click closes it; plants on the bed (seagrass, sargassum, sea fans, sponges…) and shoals of fish over it' },
];
/** the tools in a group above that an extension adds: grouped when it has added them, not as buttons of their own */
const GROUPED = new Set<string>(['place.plant', 'paint.plant']);
const added = (t: GroupTool) => !GROUPED.has(t.id) || toolButtonList().some((b) => b.id === t.id);
const PLACE: { id: ToolId; label: string; icon?: string }[] = [
  { id: 'paint.texture', label: 'Paint Ground: the ground classes (Clay\'s Paint Texture); Shift erases' },
  { id: 'place.settlement', label: 'Settlement: click round it, Enter or a double-click closes it; lanes and plots laid out in one of the city\'s patterns, built like its own buildings', icon: 'settlement' },
  { id: 'place.powerline', label: 'Power Line: a run of the city\'s utility poles and cables; click the ground' },
  { id: 'place.fx', label: 'Effect: smoke, fire, dust, a fountain\'s spray or steam; click the ground' },
  // Accra Flight: a flag on its pole (Kobina, 22 Oct 2026; src/editor/modules/flags.tsx)
  { id: 'place.flag', label: 'Flag: a flagpole and its flag, flying with the wind; click the ground · its design, pole and size in Properties' },
  // Accra Flight: a light of any kind (Kobina, 10 Dec 2026; src/editor/modules/lights.tsx)
  { id: 'place.light', label: 'Light: a bulb, a lamp, a flood, a fire, neon; click the ground (it goes 3 m up) · its kind, colour, strength, reach, beam and height in Properties' },
];

const MEDIA_GROUP: GroupTool[] = [
  { id: 'place.sound', label: 'Sound Emitter', icon: 'place.sound' },
  { id: 'place.text', label: 'Text Label', icon: 'place.text' },
];

/** Accra Flight: the edit files (Clay's project Save/Load and its GLB export, as one menu) */
function FilesMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useDismissOnOutside(open, ref, () => setOpen(false));
  const item = (label: string, title: string, run: () => void) => (
    <button type="button" className="ctx-item" {...tipAttrs({ name: label, hint: title })} onClick={() => { setOpen(false); run(); }}>{label}</button>
  );
  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button className={`tool wide ${open ? 'tool-active' : ''}`} {...tipAttrs({ name: 'Files', hint: 'The edit files: download, open, export GLB' })} onClick={() => setOpen(!open)}><Icon name="download" /> Files</button>
      {open && (
        <div className="status-dropup" style={{ top: 'calc(100% + 6px)', bottom: 'auto', width: 250, padding: 4 }}>
          {item('Download edit files', 'world.json and city-edits.json, as downloads', downloadAll)}
          {item('Open world file…', 'A world.json from disk replaces the world edits (saved as Save saves them), and the page loads again', openWorld)}
          {item('Export GLB', 'The isolated blocks (or the block in the middle of the view) as shapes and colours, for Blender; imported back (Assets → Import), it stands where it came from', exportGlb)}
          {/* Accra Flight: the model editor's models of the asset library (src/editor/model/assetModel.ts) */}
          {item('New model', 'An empty model in the model editor, alone in its studio; Save adds it to the assets', () => void import('../../../model/assetModel').then((m) => m.newModel('window')))}
          {item('New model in the game', 'An empty model in the model editor, at the ground in the middle of the view with its blocks round it; Save adds it to the assets and places it there', () => void import('../../../model/assetModel').then((m) => m.newModel('world')))}
          {item('Open a model file…', 'A .glb from disk opened in the model editor; Save adds it to the assets', () => void import('../../../model/assetModel').then((m) => m.openModelFile('window')))}
        </div>
      )}
    </div>
  );
}

export default function Toolbar() {
  const activeTool = useEditor((s) => s.activeTool);
  const navMode = useEditor((s) => s.navMode);
  const setTool = useEditor((s) => s.setTool);
  const cameraMode = useEditor((s) => s.cameraMode);
  const setCameraMode = useEditor((s) => s.setCameraMode);
  const duplicate = useEditor((s) => s.duplicateEntities);
  const remove = useEditor((s) => s.removeEntities);
  const selectedIds = useEditor((s) => s.selectedIds);
  const editActive = (id: string) => !navMode && activeTool === id;

  const dirty = useEditor((s) => s.dirty);
  const setEditing = useEditor((s) => s.setEditing);
  const { reloading } = useReloading();
  /** a tool's button: greyed out, with the reason, where this page cannot use it (src/editor/toolAvailability.ts) */
  const tool = (id: ToolId, label: string, icon: string = id) => {
    const why = toolBlocked(id);
    return (
      <button key={id} className={`tool ${editActive(id) ? 'tool-active' : ''} ${why ? 'tool-off' : ''}`} {...tipAttrs({ ...labelParts(label, id), off: why || undefined })}
        aria-disabled={!!why} onClick={() => { if (!why) setTool(id); }}>
        <Icon name={icon} />
      </button>
    );
  };

  return (
    <div className="toolbar">
      <ToolTips />
      {/* Accra Flight: the editor is Clay, with Clay's icon (public/icons; Kobina, 15 Oct 2026) */}
      <span className="brand"><img src={`${import.meta.env.BASE_URL}icons/icon-32.png`} width={18} height={18} alt="" style={{ borderRadius: 4 }} /> Clay</span>

      <div className="tool-group">
        {TRANSFORM.map((t) => tool(t.id, t.label))}
      </div>

      <div className="tool-group">
        <ToolGroupButton tools={SELECT_GROUP} defaultToolId="mask.rect" title="Selection" />
        {SCULPT.map((t) => tool(t.id, t.label))}
      </div>

      <div className="tool-group">
        {/* Accra Flight: the plants (the extension's Place Plant and Paint Plants among them, when it has added them),
            walls and buildings, and water in groups; what extensions add otherwise, one button each */}
        <ToolGroupButton tools={PLANT_GROUP.filter(added)} defaultToolId="place.vegetation" title="Plants" />
        <ToolGroupButton tools={BUILD_GROUP} defaultToolId="wall.draw" title="Walls and buildings" />
        {toolButtonList().filter((b) => !GROUPED.has(b.id)).map((b) => tool(b.id, b.label, b.icon))}
        {PLACE.slice(0, 1).map((t) => tool(t.id, t.label, t.icon))}
        <ToolGroupButton tools={WATER_GROUP} defaultToolId="place.water" title="Water" />
        {PLACE.slice(1).map((t) => tool(t.id, t.label, t.icon))}
        <ToolGroupButton tools={MEDIA_GROUP} defaultToolId="place.sound" title="Sound & Text" />
        {tool('place.asset', 'Place Asset: the asset armed in the Assets panel (Clay\'s library); click the ground')}
        <ToolGroupButton tools={ROAD_GROUP} defaultToolId="road.edit" title="Roads" />
        <ToolGroupButton tools={INFRA_GROUP} defaultToolId="bridge.draw" title="Bridges" />
        {tool('area.draw', 'Name an area: click its corners, Enter or double-click to close it')}
        {/* Accra Flight: Adam's window, every person and character of the game made there (Kobina, 6 Dec 2026: "add a
            human tool to the toolbox for bringing up the [Adam] window"); a window, not a tool for the view */}
        <button className="tool" {...tipAttrs({ name: 'Human', hint: 'Adam: the game\'s people and characters, made and edited in a window of their own' })}
          onClick={openAdam}><Icon name="chm.human" /></button>
      </div>

      <div className="tool-group">
        {/* Accra Flight: greyed out when there is nothing to undo, redo, copy, delete (Kobina, 16 Oct 2026); undo and redo
            each with a cyan chevron opening its list of changes, to go back or forward several at once (17 Oct 2026:
            src/editor/ui/HistoryMenu.tsx) */}
        <UndoRedo />
        <button className={`tool${selectedIds.length ? '' : ' tool-off'}`} {...tipAttrs({ name: 'Duplicate', key: `${MOD}D`, hint: selectedIds.length ? undefined : 'Select something first' })}
          aria-disabled={!selectedIds.length} onClick={() => { if (selectedIds.length) duplicate(selectedIds); }}><Icon name="duplicate" /></button>
        <button className={`tool${selectedIds.length ? '' : ' tool-off'}`} {...tipAttrs({ name: 'Delete', key: 'Del', hint: selectedIds.length ? undefined : 'Select something first' })}
          aria-disabled={!selectedIds.length} onClick={() => { if (selectedIds.length) remove(selectedIds); }}><Icon name="delete" /></button>
      </div>

      <div className="tool-group">
        {CAMERA_TOOLS.map((t) => (
          <button key={t.id} className={`tool ${navMode && cameraMode === t.id ? 'tool-active' : ''}`} {...tipAttrs(labelParts(t.label))} onClick={() => setCameraMode(t.id)}><Icon name={t.id} /></button>
        ))}
        <button className={`tool ${navMode && cameraMode === 'fly' ? 'tool-active' : ''}`} {...tipAttrs(labelParts('Fly Camera: drag looks round, W A X D fly, Space and Q up and down'))} onClick={() => setCameraMode('fly')}><Icon name="fly" /></button>
        {/* Zoom sits with orbit/pan/fly because that is where a user looks for it, but it is
            a `setTool` and not a `setCameraMode`: it owns its own drag. */}
        <button className={`tool ${editActive('zoom') ? 'tool-active' : ''}`} {...tipAttrs(labelParts('Zoom: drag right or up to zoom in · click to step in · ⌥click to step out', 'zoom'))} onClick={() => setTool('zoom')}>
          <Icon name={ZOOM_ICON} />
        </button>
      </div>

      <div className="tool-group push-right">
        <button className={`tool wide ${dirty ? 'tool-active' : 'tool-off'}`} {...tipAttrs({ name: dirty ? 'Save' : 'Saved', key: `${MOD}S`, hint: dirty ? 'Into the world data' : 'Nothing new to save' })}
          aria-disabled={!dirty} onClick={() => { if (dirty) void saveAll(); }}>
          <Icon name="save" /> {dirty ? 'Save' : 'Saved'}
        </button>
        <FilesMenu />
        {/* Accra Flight: the city reloaded from the data files, not the page (src/editor/reloadCanvas.tsx; Kobina, 16 Oct 2026) */}
        <button className="tool" {...tipAttrs(labelParts('Reload the city: every chunk made again from the data files as they are now (after a bake, say), without reloading the page; the editor, its selection and the view stay'))} disabled={reloading} onClick={() => void reloadCanvas()}><Icon name="reload" /></button>
        {/* Accra Flight: Play is a filled green play glyph, no fill or border round it (Kobina, 15 Oct 2026); it closes
            Clay and starts the game, you on foot where the camera looks (25 Oct: "when I press play, I expect to be taken
            to character that can take a car and drive"). T only closes Clay: the edit checks fly on after it */}
        <button className="tool tool-play" {...tipAttrs({ name: 'Play', hint: 'Close Clay and play, on foot where the camera looks (T closes Clay and flies)' })}
          onClick={() => { setEditing(false); host().play(); }}><Icon name="play" size={18} /></button>
      </div>
    </div>
  );
}
