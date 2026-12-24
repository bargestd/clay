// Glyphs for the game's own nouns and tools, registered into Clay's icon registry (src/editor/vendor/sculptor/ui/
// icons.tsx: lucide by name, `registerIcon` for anything it lacks), so the toolbar, the Layers tree and the dock
// tabs name them the way they name Clay's.
import {
  Box, BrickWall, Flag, Building2, Car, CircleDot, CircleHelp, Copyright, Crosshair, Focus, Gauge, Globe, Grid3x3, Landmark, List, LocateFixed, Lock,
  LockOpen, LogOut, MapPin, Maximize, Moon, MousePointerClick, Pause, Pentagon, PenLine, Plane, Play, Search, Shell, Shrub, Signpost, SquareDashed, SquareParking, Sprout, Tag, TrafficCone, TreePine, Triangle,
  Smile, Video, Workflow, PictureInPicture2, PanelBottomOpen, PanelsTopLeft, ArrowRightLeft, Minimize2, Maximize2, Shrink, LayoutDashboard, Move3d, Volume2, VolumeX, WavesArrowDown, X, ZoomIn, ZoomOut, Scissors, Link2, Unlink2, Route, Footprints, CornerUpRight, ArrowLeftRight, Trash2, Store,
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
  registerIcon('place.waterfeature', Fountain);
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
  registerIcon('landmark', Landmark);
  registerIcon('streetlife', Car);
  registerIcon('building', Building2);
  registerIcon('street', (p: IconProps) => <Icon name="road.edit" {...p} />);
  registerIcon('roadedit', (p: IconProps) => <Icon name="road.edit" {...p} />);
  registerIcon('structures', Bridge);
  // the city's own layers (src/editor/modules/cityLayers.tsx) that no kind names
  registerIcon('city.detail', Signpost);
  registerIcon('city.signals', TrafficCone);
}
