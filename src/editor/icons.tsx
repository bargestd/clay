// Glyphs for the game's own nouns and tools, registered into Clay's icon registry (src/editor/vendor/sculptor/ui/
// icons.tsx: lucide by name, `registerIcon` for anything it lacks), so the toolbar, the Layers tree and the dock
// tabs name them the way they name Clay's.
import {
  Box, BrickWall, Flag, Building2, Car, CircleDot, CircleHelp, Copyright, Crosshair, Focus, Gauge, Globe, Grid3x3, Landmark, List, LocateFixed, Lock,
  LockOpen, LogOut, MapPin, Maximize, Moon, MousePointerClick, Pentagon, PenLine, Plane, Search, Shell, Shrub, Signpost, SquareDashed, SquareParking, Sprout, Tag, TrafficCone, TreePine, Triangle,
  Smile, Volume2, VolumeX, WavesArrowDown, X, ZoomIn, ZoomOut,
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
  registerIcon('place.streetlight', StreetLight);
  registerIcon('place.signal', TrafficLight);
  registerIcon('pole', StreetLight);
  registerIcon('pole.signal', TrafficLight);
  registerIcon('place.flag', Flag);
  registerIcon('place.sign', Signpost);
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
  // the status bar's speaker: the game's sound on and off
  registerIcon('sound.on', Volume2);
  registerIcon('sound.off', VolumeX);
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
