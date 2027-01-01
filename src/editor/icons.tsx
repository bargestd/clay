// Glyphs for the game's own nouns and tools, registered into Clay's icon registry (src/vendor/sculptor/ui/
// icons.tsx: lucide by name, `registerIcon` for anything it lacks), so the toolbar, the Layers tree and the dock
// tabs name them the way they name Clay's.
import {
  Box, BrickWall, Flag, Building2, Car, CircleDot, CircleHelp, Copyright, Crosshair, Focus, Gauge, Globe, Grid3x3, Landmark, List, LocateFixed, Lock,
  LockOpen, LogOut, MapPin, Maximize, Moon, MousePointerClick, Pause, Pentagon, PenLine, Plane, Play, Search, Shell, Shrub, Signpost, SquareDashed, SquareParking, Sprout, Tag, TrafficCone, TreePine, Triangle,
  Bubbles, CloudFog, Fish, Mountain, ScanSearch, Sparkles, Sun, Swords, Waves, WavesHorizontal, ChevronLeft,
  Smile, Video, Workflow, PictureInPicture2, PanelBottomOpen, PanelsTopLeft, ArrowRightLeft, Minimize2, Maximize2, Shrink, LayoutDashboard, Move3d, Volume2, VolumeX, WavesArrowDown, X, ZoomIn, ZoomOut, Scissors, Link2, Unlink2, Route, Footprints, CornerUpRight, ArrowLeftRight, Trash2, Store, PersonStanding,
} from 'lucide-react';
import { Icon, registerIcon, type IconProps } from '@sculptor/ui/icons';

/** Clay's own bridge glyph, under the game's names for a footbridge */
const Bridge = (p: IconProps) => <Icon name="place.bridge" {...p} />;

/** a street light (a pole, a curved arm, its head), in lucide's manner: lucide has none */
const StreetLight = ({ size = 16, color = 'currentColor', strokeWidth = 2, className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M8 22V7a3 3 0 0 1 3-3h5" /><path d="M14 4h6l-1 2.5h-4z" /><path d="M5 22h6" />
  </svg>
);
/** a traffic light (a housing, three lenses), in lucide's manner */
const TrafficLight = ({ size = 16, color = 'currentColor', strokeWidth = 2, className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className}>
    <rect x="8" y="2" width="8" height="16" rx="2" /><circle cx="12" cy="6" r="1.2" /><circle cx="12" cy="10" r="1.2" /><circle cx="12" cy="14" r="1.2" /><path d="M12 18v4" />
  </svg>
);

/** a kerb (its section: the road, the battered face, the top, the back), in lucide's manner */
const Kerb = ({ size = 16, color = 'currentColor', strokeWidth = 2, className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M2 17h7l1.5-6H19v9" /><path d="M2 21h20" /><path d="M14 11v9" />
  </svg>
);
/** a road marking (a road's two edges, its dashed centre line), in lucide's manner */
const Marking = ({ size = 16, color = 'currentColor', strokeWidth = 2, className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M5 3 3 21" /><path d="M19 3l2 18" /><path d="M12 3v3" /><path d="M12 10v4" /><path d="M12 18v3" />
  </svg>
);
/** sand: a patch's outline on the beach, its ripples and a few grains, in lucide's manner */
const Sand = ({ size = 16, color = 'currentColor', strokeWidth = 2, className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M4 9c3-6 13-7 16-1 2 5-1 12-8 12S1.5 14 4 9z" /><path d="M8 11c1.5-1.5 3-1.5 4 0s2.5 1.5 4 0" /><path d="M9 15.5h.01" /><path d="M12.5 16h.01" /><path d="M15.5 15h.01" />
  </svg>
);
/** a wrack line: a tide's line along the beach with weed and a shell caught in it, in lucide's manner */
const Wrack = ({ size = 16, color = 'currentColor', strokeWidth = 2, className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M2 14c3-3 5-3 8-1s6 2 12-3" /><path d="M7 11.5C6 9 7 7 6 5" /><path d="M10 13c1-2 .5-4 2-6" /><path d="M16 17.5a2.5 2.5 0 0 1 5 0z" /><path d="M5 19h.01" /><path d="M10 18h.01" />
  </svg>
);
/** water thrown up off a rock, in lucide's manner */
const Splash = ({ size = 16, color = 'currentColor', strokeWidth = 2, className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M3 20c2-1.6 4-1.6 6 0s4 1.6 6 0 4-1.6 6 0" /><path d="M12 15V9" /><path d="M8 14C7.5 11 6.500 9.500 5 8.500" /><path d="M16 14c.5-3 1.500-4.500 3-5.500" /><path d="M12 4v.01" /><path d="M7.500 4.500v.01" /><path d="M16.500 4.500v.01" />
  </svg>
);
/** a boat with a hole in her side and water at it, in lucide's manner */
const HullHole = ({ size = 16, color = 'currentColor', strokeWidth = 2, className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M2 8h20c-1.500 5-4 8-7 8H9c-3 0-5.500-3-7-8z" /><path d="M10.500 11.500l1.500-1 1.700.8-.4 1.700-1.800.5z" /><path d="M3 20.500c2-1.300 4-1.300 6 0s4 1.300 6 0 4-1.300 6 0" />
  </svg>
);
/** a fountain: a jet rising from a bowl and falling either side into a basin, in lucide's manner */
const Fountain = ({ size = 16, color = 'currentColor', strokeWidth = 2, className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M12 15V4" /><path d="M12 4c-3.5 0-5.5 2.5-5.5 7" /><path d="M12 4c3.5 0 5.5 2.5 5.5 7" /><path d="M3 15h18" /><path d="M5 15l1 5h12l1-5" />
  </svg>
);
/** a river (Kobina's drawings, 13 Nov 2026: "change the river icon and cursor to" his SVG, then "update the river icon and
 *  cursor to" a second one): a river's winding course as one line, his 64-unit drawing fitted by its curves' bounds into
 *  the icons' 3..21 box. Drawn at three quarters of the toolbar's stroke: his bends sit closer than lucide's lines, and
 *  at a full 2 the top hairpin closes into a blob at 16 px. The River tool's cursor draws this icon too
 *  (src/editor/pathCursor.ts) */
const RIVER_D = 'M7.183 20.95C7.183 20.372 3.335 16.438 3.153 14.013C2.996 11.904 3.87 10.644 5.744 9.678C7.963 8.533 13.561 10.228 13.803 9.388C14.199 8.013 6.895 6.209 4.881 5.342C2.866 4.475 3.002 3.05 3.002 3.05C3.497 3.51 8.845 4.578 9.923 4.913C11.791 5.494 14.004 6.148 14.868 7.015C15.731 7.882 16.426 9.099 16.045 10.264C15.178 12.922 13.062 11.19 8.591 12.418C8.047 12.568 6.407 13.656 8.163 14.855C10.417 16.393 17.795 17.431 19.596 18.06C21.099 18.585 20.999 19.216 20.999 19.216';
const River = ({ size = 16, color = 'currentColor', strokeWidth = 2, className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth * 0.75} strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d={RIVER_D} />
  </svg>
);
/** a compound gate (two piers with caps, a double gate of bars between them), in lucide's manner */
const Gate = ({ size = 16, color = 'currentColor', strokeWidth = 2, className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M3 21V5" /><path d="M21 21V5" /><path d="M2 5h2" /><path d="M20 5h2" /><path d="M3 9h18" /><path d="M3 20h18" /><path d="M12 9v11" /><path d="M7.5 9v11" /><path d="M16.5 9v11" />
  </svg>
);

/** a stretch of block paving (a pavement's edge, its blocks), in lucide's manner */
const Paving = ({ size = 16, color = 'currentColor', strokeWidth = 2, className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className}>
    <rect x="3" y="4" width="18" height="16" rx="1.5" /><path d="M3 9.5h18" /><path d="M3 15h18" /><path d="M9 4v5.5" /><path d="M15 4v5.5" /><path d="M6 9.5V15" /><path d="M12 9.5V15" /><path d="M18 9.5V15" /><path d="M9 15v5" /><path d="M15 15v5" />
  </svg>
);
/** a surface drawn on the ground (an outline, a corner node), in lucide's manner */
const Surface = ({ size = 16, color = 'currentColor', strokeWidth = 2, className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M4 18 8 6l9 2 3 9z" /><path d="M7 14h.01" /><path d="M11 11h.01" /><path d="M15 14h.01" /><path d="M12 16h.01" />
  </svg>
);
/** a dropped kerb (the kerb's top coming down to the road and back up), in lucide's manner */
const Drop = ({ size = 16, color = 'currentColor', strokeWidth = 2, className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M2 9h4l3.5 6h5L18 9h4" /><path d="M2 19h20" /><path d="M10.5 17h.01" /><path d="M13.5 17h.01" />
  </svg>
);
/** a corner rounded (a square whose corner is an arc), in lucide's manner */
const RoundCorner = ({ size = 16, color = 'currentColor', strokeWidth = 2, className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M4 20V12a8 8 0 0 1 8-8h8" /><path d="M4 4h.01" />
  </svg>
);

/** specks hanging in the water (grains of three sizes), in lucide's manner */
const SeaSpecks = ({ size = 16, color = 'currentColor', className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={color} className={className} aria-hidden>
    <circle cx="6" cy="6" r="1.6" /><circle cx="15" cy="4.5" r="1" /><circle cx="19" cy="10" r="1.7" /><circle cx="10.5" cy="11.5" r="1.2" /><circle cx="4.5" cy="15" r="1" />
    <circle cx="14.5" cy="16.5" r="1.8" /><circle cx="8" cy="20" r="1.3" /><circle cx="20" cy="19.5" r="1" />
  </svg>
);

/** the sea's things, in lucide's manner: a breaking wave, water running out through a gap, a small boat with her wake behind her, a
 *  drop in an outline, a bar under the water, a beach's profile, rock with a pool, a quay and an anchor, waves with a name */
const SEA_GLYPHS: Record<string, readonly string[]> = {
  surf: ['M2 20c4 0 5-3 6-7 1.2-5 5-8 9-7 3 .8 4 3.6 2.6 5.4-1.200 1.500-3.600 1.200-4-.6', 'M11 20c2-1.500 4-1.500 6 0s4 1.500 5 0'],
  rip: ['M2 18h6', 'M16 18h6', 'M12 21V5', 'M8 9l4-4 4 4', 'M4 13c1.500 0 2.500 1 4 1', 'M20 13c-1.500 0-2.500 1-4 1'],
  boatrun: ['M9 11h13c-.4 4.2-2.7 7-6.5 7H12c-1.7 0-3-1.3-3-3z', 'M13 11V6h3l3 5', 'M2 13h3', 'M2 18h4.5'],
  waterlook: ['M4 8c3-6 13-6 16 0s0 13-8 13S1 14 4 8z', 'M12 8c2 2.600 3 4 3 5.400a3 3 0 0 1-6 0C9 12 10 10.600 12 8z'],
  seabar: ['M2 7c2-2 4-2 6 0s4 2 6 0 4-2 8 0', 'M2 19c5 0 6-6 10-6s5 6 10 6'],
  seabed: ['M2 5h5l6 9h4l5 4', 'M10 5c1.500-1 2.500-1 4 0s2.500 1 4 0 2.500-1 4 0'],
  rockshelf: ['M2 19l3-8 5-2 3 2 5-1 4 9z', 'M9 15c1.500 1 4.500 1 6 0'],
  harbour: ['M12 8v13', 'M5 14c0 4 3 7 7 7s7-3 7-7', 'M8.500 11h7', 'M12 8a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z'],
  wavestyle: ['M2 9c2-2 4-2 6 0s4 2 6 0 4-2 8 0', 'M2 15c2-2 4-2 6 0s4 2 6 0', 'M18 14v6', 'M15 17h6'],
};
const SeaGlyph = ({ d, size = 16, color = 'currentColor', strokeWidth = 2, className }: IconProps & { d: readonly string[] }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className}>
    {d.map((p) => <path key={p} d={p} />)}
  </svg>
);

let done = false;

export function registerAccraIcons(): void {
  if (done) return;
  done = true;
  // tools
  registerIcon('blocks', Grid3x3);
  // (the game's graphs' dock tab: src/editor/ui/GraphEditor.tsx)
  registerIcon('graphs', Workflow);
  // (the dock tabs' menu: src/editor/ui/dockFloat.tsx)
  registerIcon('popOut', PictureInPicture2);
  registerIcon('dockBack', PanelBottomOpen);
  registerIcon('dockMove', ArrowRightLeft);
  registerIcon('dockMinimise', Minimize2);
  registerIcon('fillArea', Maximize2);
  registerIcon('restoreSize', Shrink);
  registerIcon('centre', PanelsTopLeft);
  registerIcon('dockReset', LayoutDashboard);
  registerIcon('isolate', Focus);
  registerIcon('place.plant', Sprout);
  registerIcon('paint.plant', (p: IconProps) => <Icon name="paint.vegetation" {...p} />);
  registerIcon('place.structure', Bridge);
  registerIcon('place.asset', (p: IconProps) => <Icon name="asset" {...p} />);
  registerIcon('wall', BrickWall);
  registerIcon('wall.draw', BrickWall);
  registerIcon('drain', WavesArrowDown);
  registerIcon('drain.draw', WavesArrowDown);
  registerIcon('place.sealife', Shell);
  registerIcon('sand.draw', Sand);
  registerIcon('sandpatch', Sand);
  registerIcon('sandkind', Sand);
  for (const n of ['wrack', 'wrack.draw'] as const) registerIcon(n, Wrack);
  // (the sea's things: src/editor/modules/seaObjects.tsx)
  for (const [k, g] of Object.entries(SEA_GLYPHS)) for (const n of [k, `${k}.draw`]) registerIcon(n, (p: IconProps) => <SeaGlyph d={g} {...p} />);
  for (const n of ['track', 'track.draw', 'printshape'] as const) registerIcon(n, Footprints);
  registerIcon('place.waterfeature', Fountain);
  for (const n of ['splashpoint', 'place.splash'] as const) registerIcon(n, Splash);
  for (const n of ['hullhole', 'place.hullhole'] as const) registerIcon(n, HullHole);
  registerIcon('waterfeature', Fountain);
  registerIcon('river', River);
  registerIcon('spline.river', River);
  registerIcon('place.streetlight', StreetLight);
  registerIcon('place.signal', TrafficLight);
  registerIcon('pole', StreetLight);
  registerIcon('pole.signal', TrafficLight);
  registerIcon('place.flag', Flag);
  registerIcon('place.sign', Signpost);
  registerIcon('kerb', Kerb);
  registerIcon('kerb.draw', Kerb);
  // (the street paths vehicles and people follow: src/editor/modules/streetPaths.tsx)
  registerIcon('streetpath', Route);
  registerIcon('streetpath.draw', Route);
  registerIcon('carroad.draw', Route);
  registerIcon('car', Car);
  registerIcon('place.car', Car);
  registerIcon('person', PersonStanding);
  registerIcon('place.person', PersonStanding);
  registerIcon('peoplepath', Footprints);
  registerIcon('peoplepath.draw', Footprints);
  registerIcon('walkpath.draw', Footprints);
  registerIcon('walkspot.draw', MapPin);
  registerIcon('streetspot', MapPin);
  registerIcon('streetnode', CircleDot);
  registerIcon('streetlane', Route);
  registerIcon('streetturn', CornerUpRight);
  registerIcon('streetwalk', Footprints);
  registerIcon('streetcross', ArrowLeftRight);
  registerIcon('marking', Marking);
  registerIcon('marking.draw', Marking);
  registerIcon('furniture', StreetLight);
  registerIcon('citybin', Trash2);
  registerIcon('citystand', Store);
  registerIcon('gate', Gate);
  registerIcon('place.gate', Gate);
  registerIcon('surface', Paving);
  registerIcon('surface.draw', Surface);
  registerIcon('pavement.draw', Paving);
  registerIcon('drop', Drop);
  registerIcon('place.drop', Drop);
  registerIcon('round-corner', RoundCorner);
  registerIcon('break-apart', Scissors);
  // (a path in parts: joined across a gap, a part broken away as an entity of its own)
  registerIcon('join', Link2);
  registerIcon('break-away', Unlink2);
  registerIcon('sign', Signpost);
  registerIcon('flag', Flag);
  registerIcon('sealife', Shell);
  // (the Sea's parts: src/render/water/seaParts.ts; and Inspect, src/editor/inspect.tsx)
  registerIcon('sea.foam', Bubbles);
  registerIcon('sea.reflections', Sparkles);
  registerIcon('sea.under', Waves);
  registerIcon('sea.haze', CloudFog);
  registerIcon('sea.shafts', Sun);
  registerIcon('sea.specks', SeaSpecks);
  registerIcon('sea.fish', Fish);
  registerIcon('sea.hunts', Swords);
  registerIcon('sea.plant', Sprout);
  registerIcon('sea.rock', Mountain);
  registerIcon('sea.bed', WavesHorizontal);
  registerIcon('inspect', ScanSearch);
  registerIcon('chevronLeft', ChevronLeft);
  registerIcon('hedge', Shrub);
  registerIcon('hedge.draw', Shrub);
  registerIcon('carpark.draw', SquareParking);
  registerIcon('paint', (p: IconProps) => <Icon name="paint.texture" {...p} />);
  registerIcon('area.draw', Pentagon);
  registerIcon('road.surface', Crosshair);
  registerIcon('close', LogOut);
  registerIcon('search', Search);
  registerIcon('face', Smile);
  registerIcon('credits', Copyright);
  registerIcon('labels', Tag);
  registerIcon('night', Moon);
  registerIcon('whitebox', Box);
  // the status bar's readouts: frames a second, the history's steps (a delta), edits not saved, where you are
  registerIcon('fps', Gauge);
  registerIcon('delta', Triangle);
  registerIcon('unsaved', CircleDot);
  registerIcon('pin', MapPin);
  // the status bar's camera: the game's (it follows you: a car) or the editor's (it flies free)
  registerIcon('camera', Video);
  registerIcon('cam.game', Car);
  registerIcon('cam.editor', Move3d);
  // the status bar's speaker: the game's sound on and off
  registerIcon('sound.on', Volume2);
  registerIcon('sound.off', VolumeX);
  // and the freeze frame beside it: pause to freeze, play to let it move again
  registerIcon('freeze.off', Pause);
  registerIcon('freeze.on', Play);
  // the Blocks window: its close, its help, and its toolbox
  registerIcon('x', X);
  registerIcon('help', CircleHelp);
  registerIcon('bm.follow', LocateFixed);
  registerIcon('bm.city', Maximize);
  registerIcon('bm.here', MapPin);
  registerIcon('bm.zoomIn', ZoomIn);
  registerIcon('bm.zoomOut', ZoomOut);
  registerIcon('bm.name', PenLine);
  registerIcon('bm.lock', Lock);
  registerIcon('bm.unlock', LockOpen);
  registerIcon('bm.fly', Plane);
  registerIcon('bm.clear', SquareDashed);
  registerIcon('bm.all', Globe);
  registerIcon('bm.view', MousePointerClick);
  registerIcon('bm.lists', List);
  // Layers: scroll to the selected layer
  registerIcon('scrollToSelected', LocateFixed);
  // kinds (Layers rows) and the panels named after them
  registerIcon('block', Grid3x3);
  registerIcon('structure', Bridge);
  registerIcon('area', MapPin);
  registerIcon('plant', TreePine);
  registerIcon('tree', TreePine);
  registerIcon('landmark', Landmark);
  registerIcon('mallshop', Store);
  registerIcon('jet', Plane);
  registerIcon('home', Building2);
  registerIcon('streetlife', Car);
  registerIcon('building', Building2);
  registerIcon('street', (p: IconProps) => <Icon name="road.edit" {...p} />);
  registerIcon('roadedit', (p: IconProps) => <Icon name="road.edit" {...p} />);
  registerIcon('structures', Bridge);
  // the city's own layers (src/editor/modules/cityLayers.tsx) that no kind names
  registerIcon('city.detail', Signpost);
  registerIcon('city.signals', TrafficCone);
}
