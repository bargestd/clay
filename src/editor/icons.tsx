// Glyphs for the game's own nouns and tools, registered into Clay's icon registry (src/editor/vendor/sculptor/ui/
// icons.tsx: lucide by name, `registerIcon` for anything it lacks), so the toolbar, the Layers tree and the dock
// tabs name them the way they name Clay's.
import {
  Box, BrickWall, Flag, Building2, Car, CircleDot, CircleHelp, Copyright, Crosshair, Focus, Gauge, Globe, Grid3x3, Landmark, List, LocateFixed, Lock,
  LockOpen, LogOut, MapPin, Maximize, Moon, MousePointerClick, Pause, Pentagon, PenLine, Plane, Play, Search, Shell, Shrub, Signpost, SquareDashed, SquareParking, Sprout, Tag, TrafficCone, TreePine, Triangle,
  Smile, Video, Move3d, Volume2, VolumeX, WavesArrowDown, X, ZoomIn, ZoomOut,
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
/** a fountain: a jet rising from a bowl and falling either side into a basin, in lucide's manner */
const Fountain = ({ size = 16, color = 'currentColor', strokeWidth = 2, className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M12 15V4" /><path d="M12 4c-3.5 0-5.5 2.5-5.5 7" /><path d="M12 4c3.5 0 5.5 2.5 5.5 7" /><path d="M3 15h18" /><path d="M5 15l1 5h12l1-5" />
  </svg>
);
/** a river (Kobina's drawing, 13 Nov 2026: "change the river icon and cursor to" his SVG): a winding ribbon of water,
 *  filled, his 64-unit drawing fitted into the icons' 3..21 box (one path for the icon and the River tool's cursor:
 *  src/editor/pathCursor.ts) */
export const RIVER_D = 'M3.179 3.159C3 4.638 3.953 5.334 4.415 5.612c.974 .583 2.427 .888 3.06 1.13c0 0 5.374 1.733 5.882 2.487c.145 .184 -3.585 -.135 -3.585 -.135c0 0 -1.452 -.067 -1.907 0c0 0 -1.019 .061 -1.318 .128c-.584 .128 -1.137 .388 -1.688 .716C4 10.45 3.38 11.794 3.247 13.128c-.094 .938 .179 2.051 .542 2.809c.556 1.157 1.272 2.185 2.039 3.031c.241 .266 .464 .564 .705 .83c.234 .26 .503 .513 .635 .917l.17 .126l.175 -.135c.096 -.372 -.031 -.584 -.204 -.84c-.276 -.41 -.606 -.734 -.909 -1.092c-.718 -.853 -1.496 -1.724 -2.052 -2.837c-.12 -.243 -.21 -.496 -.314 -.755c-.219 -.53 -.26 -.895 -.32 -1.487c0 0 .042 -1.02 .164 -1.378c.621 -1.849 1.826 -2.207 3.08 -2.48c1.648 -.31 3.028 -.107 4.603 .08c.597 .032 1.802 .202 2.202 -.222c.167 -.177 .148 -.319 .1 -.452c-.327 -.9 -4.934 -2.762 -5.297 -2.889c-.364 -.125 -2.705 -.791 -4.041 -1.291C3.878 4.82 3.417 4.143 3.415 3.886c.186 .264 .432 .564 1.1 .769c2.161 .658 7.431 2.081 8.167 2.502c.546 .313 1.121 .6 1.593 1.123c.392 .43 1.13 1.22 .989 2.086c-.039 .24 -.196 .398 -.326 .517c-.359 .326 -.798 .407 -1.201 .528c-.466 .14 -.947 .145 -1.416 .249c0 0 -3.158 .335 -3.517 .441c-.537 .16 -1.337 .379 -1.489 1.317c-.027 .17 -.035 .333 0 .497c.031 .149 .08 .283 .141 .405c.219 .44 .59 .7 .922 .897c.639 .384 1.302 .618 1.972 .817c2.344 .7 4.715 1.123 7.077 1.646c.437 .098 1.852 .514 1.852 .514c.415 .123 .915 .292 1.225 .754c.051 .002 .076 .004 .118 .042c.057 -.053 .115 -.064 .161 -.15c.215 -.401 -.257 -.77 -.46 -.885c-.729 -.418 -1.518 -.667 -2.283 -.839c-2.577 -.569 -5.162 -1.018 -7.719 -1.778c-.646 -.192 -1.271 -.45 -1.885 -.821c-.264 -.153 -.524 -.355 -.674 -.725c0 -.505 .213 -.641 .506 -.787C9.238 12.552 9.79 12.552 10.917 12.448l1.258 -.09C13.103 12.276 13.911 12.05 14.149 11.979c.543 -.161 1.301 -.435 1.527 -1.307c.302 -1.169 -.511 -2.309 -1.089 -2.9c-.35 -.363 -1.092 -.901 -1.868 -1.268C11.26 5.813 5.943 4.259 4.766 4.047C4.105 3.925 3.55 3.66 3.179 3.159z';
const River = ({ size = 16, color = 'currentColor', className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={color} stroke="none" className={className}>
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
  registerIcon('furniture', StreetLight);
  registerIcon('gate', Gate);
  registerIcon('place.gate', Gate);
  registerIcon('surface', Paving);
  registerIcon('surface.draw', Surface);
  registerIcon('pavement.draw', Paving);
  registerIcon('drop', Drop);
  registerIcon('place.drop', Drop);
  registerIcon('round-corner', RoundCorner);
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
