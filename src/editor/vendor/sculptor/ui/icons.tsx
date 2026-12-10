/**
 * Icon system. Named icons resolve to lucide-react components by default, and
 * custom SVGs can be registered under any name via `registerIcon`, so plugins
 * can ship their own glyphs. `<Icon name="..."/>` renders either.
 */
import type { JSX } from 'react';
import {
  MousePointer2,
  Move,
  RotateCw,
  Scaling,
  Rotate3d,
  Hand,
  Plane,
  Undo2,
  Redo2,
  Copy,
  Trash2,
  Save,
  FolderOpen,
  Download,
  ChevronsUp,
  ArrowUpToLine,
  ChevronsDown,
  Square,
  Spline,
  Activity,
  Waves,
  Paintbrush,
  SprayCan,
  Trees,
  Building,
  Building2,
  Mountain,
  Droplet,
  Package,
  Palette,
  Fish,
  Sun,
  Cloudy,
  CloudSunRain,
  Stars,
  MoonStar,
  SunSnow,
  Wind,
  Volume2,
  Type,
  Sparkles,
  TriangleAlert,
  Puzzle,
  UtilityPole,
  Folder,
  Eye,
  EyeOff,
  Lock,
  LockOpen,
  GripVertical,
  Globe,
  Road,
  Bug,
  ChevronRight,
  ChevronDown,
  Info,
  Combine,
  Group,
  Ungroup,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Lightbulb,
  type LucideIcon,
} from 'lucide-react';
import { PlanetEarth } from './PlanetEarthIcon';

export interface IconProps {
  size?: number;
  color?: string;
  strokeWidth?: number;
  className?: string;
}

type Renderer = LucideIcon | ((p: IconProps) => JSX.Element);

// Custom inline SVGs, drawn in lucide's visual language (24-grid, currentColor,
// stroke 2), for the nouns lucide ships no glyph for. Power poles were one of
// these until lucide's own `UtilityPole` took over.
const Bridge = ({ size = 16, color = 'currentColor', strokeWidth = 2 }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
    <path d="M2 12h20" />
    <path d="M4 12v6M20 12v6M12 12v6" />
    <path d="M2 12c3-5 17-5 20 0" />
  </svg>
);
const Tunnel = ({ size = 16, color = 'currentColor', strokeWidth = 2 }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 21V11a9 9 0 0 1 18 0v10" />
    <path d="M9 21v-6a3 3 0 0 1 6 0v6" />
  </svg>
);
// faceted rock/boulder glyph
const Rock = ({ size = 16, color = 'currentColor', strokeWidth = 2 }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 17l4-9 6-3 6 6-2 9H5z" />
    <path d="M7 8l4 4 2-7M11 12l-6 8M13 5l6 6" />
  </svg>
);
// freehand "paint road" glyph: a squiggly line
const Squiggle = ({ size = 16, color = 'currentColor', strokeWidth = 2 }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
    <path d="M2 14c2-4 4-4 6 0s4 4 6 0 4-4 6 0" />
  </svg>
);

/**
 * A river, drawn as its two banks rather than as water.
 *
 * `Waves` is already the landmass glyph and `Droplet` the water body's, and a
 * river wearing either would say the wrong thing about itself in a rail of
 * twenty icons. What makes a river a river here is that it is a *channel* — a
 * meander with two independently shapeable edges — which is exactly the thing
 * `modules/river/` exists to let an author draw.
 */
const Meander = ({ size = 16, color = 'currentColor', strokeWidth = 2 }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
    <path d="M8 2c-4 4 4 6 0 10s4 6 0 10" />
    <path d="M16 2c-4 4 4 6 0 10s4 6 0 10" />
  </svg>
);

/** Accra Flight: the toolbar's Play (Kobina, 15 Oct 2026: "a filled green play icon button"): lucide's play, filled */
const PlayFilled = ({ size = 16, color = 'currentColor', className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={color} stroke={color} strokeWidth={2} strokeLinejoin="round" className={className} aria-hidden="true">
    <polygon points="6 3 20 12 6 21 6 3" />
  </svg>
);

const registry: Record<string, Renderer> = {
  play: PlayFilled,
  // transform
  select: MousePointer2,
  move: Move,
  rotate: RotateCw,
  scale: Scaling,
  // camera — `zoom` is registered from `zoomIcon.ts`, through the extension point
  orbit: Rotate3d,
  pan: Hand,
  fly: Plane,
  // util
  undo: Undo2,
  redo: Redo2,
  duplicate: Copy,
  delete: Trash2,
  save: Save,
  load: FolderOpen,
  download: Download,
  // Brushes / tools, keyed by `ToolId` so a toolbox button is `<Icon name={tool}/>`.
  // A tool glyph is deliberately its own key even where it matches the kind it
  // places, so retuning the button never moves the Layers row's icon.
  'sculpt.raise': ChevronsUp,
  'sculpt.toRoad': ArrowUpToLine,
  'sculpt.lower': ChevronsDown,
  'sculpt.flatten': Square,
  'sculpt.smooth': Spline,
  'sculpt.noise': Activity,
  'sculpt.erosion': Waves,
  'paint.texture': Paintbrush,
  // Scatter-painting plants, not a plant: the spray can separates it from
  // "Vegetation Layer" beside it in the same fly-out, which is the tree.
  'paint.vegetation': SprayCan,
  'paint.rock': Rock,
  'place.building': Building,
  'place.vegetation': Trees,
  'place.bridge': Bridge,
  'bridge.draw': Bridge,
  'place.tunnel': Tunnel,
  'place.water': Droplet,
  'place.aquatic': Fish,
  'place.rock': Rock,
  /*
   * The two landmass tools.
   *
   * Registered under their TOOL ids, not merely their kind, because
   * `ui/cursors.ts` bakes the viewport cursor from `Icon(toolId)` — a tool with
   * no icon of its own does not fall back to a pointer, it bakes an EMPTY svg
   * and the cursor disappears over the canvas. Which is exactly what these two
   * did until somebody tried to use them.
   */
  'place.ground': Mountain,
  'shape.ground': Squiggle,
  'place.powerline': UtilityPole,
  'road.edit': Road,
  'spline.road': Squiggle,
  // Registered under their TOOL ids for the reason the landmass pair above
  // gives: `ui/cursors.ts` bakes the viewport cursor from `Icon(toolId)`, and a
  // tool with no icon of its own bakes an EMPTY svg rather than falling back.
  'river.edit': Meander,
  'spline.river': Squiggle,
  'place.sound': Volume2,
  'place.text': Type,
  // Accra Flight: a placed light (src/editor/modules/lights.tsx)
  'place.light': Lightbulb,
  'place.fx': Sparkles,
  // Entity kinds. Every member of `EntityKind` (core/types.ts) needs a key here:
  // the Layers tree falls back to the group folder without one, and a dock tab
  // named after a kind falls back to the ◆ lozenge.
  group: Folder,
  terrain: Mountain,
  // An island, against the Ground row's mountain — they are both terrain and
  // an author needs to tell one row from the other at a glance.
  landmass: Waves,
  water: Droplet,
  // The entity kind *and* the dock tab: `dockTabs.ts` resolves a tab's glyph
  // from the module id first, and this module's id is `river` too.
  river: Meander,
  vegetation: Trees,
  building: Building,
  road: Road,
  settlement: Building2,
  bridge: Bridge,
  tunnel: Tunnel,
  asset: Package,
  aquatic: Fish,
  rock: Rock,
  powerline: UtilityPole,
  light: Sun,
  weather: CloudSunRain,
  sound: Volume2,
  text: Type,
  fx: Sparkles,
  worldpart: Puzzle,
  // Module ids. `dockTabs.ts` glyphs a tab by `module.kind ?? module.id`, so a
  // module owning no entity kind — Materials, today — is looked up by its id,
  // and the plural aliases cover the rest should another drop its kind or a
  // panel name the module directly. A settlement is a cluster of buildings,
  // hence the twin-tower Building2 against the single Building one building gets.
  buildings: Building2,
  roads: Road,
  bridges: Bridge,
  tunnels: Tunnel,
  assets: Package,
  materials: Palette,
  rocks: Rock,
  powerlines: UtilityPole,
  settlements: Building2,
  lighting: Sun,
  clouds: Cloudy,
  worldparts: Puzzle,
  /*
   * The Sky group.
   *
   * Every one of these rows is `kind: 'sky'` (or, for Clouds and Weather,
   * `kind: 'weather'`), because a kind is what a *module* claims and four of
   * these five share one module's worth of subject matter. That left the Layers
   * tree drawing all of them as the same fallback folder, and the rail drawing
   * Clouds and Weather identically. Keying by id here — and declaring the same
   * id as `data.icon` on the row (`state/coreLayers.ts`) — is what gives each of
   * them a glyph of its own in both places at once.
   */
  // A supplied mark rather than one of ours — see `PlanetEarthIcon.tsx` for what
  // had to change about it and what must not.
  sky: PlanetEarth,
  stars: Stars,
  skyBackdrop: SunSnow,
  moon: MoonStar,
  // atmosphere controls that own no entity kind of their own
  wind: Wind,
  // chrome
  eye: Eye,
  eyeOff: EyeOff,
  lock: Lock,
  unlock: LockOpen,
  grip: GripVertical,
  globe: Globe,
  squiggle: Squiggle,
  debug: Bug,
  chevronRight: ChevronRight,
  chevronDown: ChevronDown,
  plus: Plus,
  // the three tones of a hint (`ui/Hint.tsx`): note, caution, aside
  info: Info,
  alert: TriangleAlert,
  sparkle: Sparkles,
  // Layers-panel actions. `groupSelection` rather than `group` because `group`
  // is already the *kind* — the folder a grouped row shows, and `iconFor`'s
  // fallback for any entity with no icon of its own. One name cannot be both the
  // verb and the noun.
  groupSelection: Group,
  ungroup: Ungroup,
  combine: Combine,
  // dock collapse rails — the glyph shows what the click *does*, not the state
  panelLeftClose: PanelLeftClose,
  panelLeftOpen: PanelLeftOpen,
  panelRightClose: PanelRightClose,
  panelRightOpen: PanelRightOpen,
};

/** Register a custom icon (lucide component or a function returning SVG). */
export function registerIcon(name: string, renderer: Renderer) {
  registry[name] = renderer;
}

export function hasIcon(name: string) {
  return name in registry;
}

export function Icon({ name, ...props }: IconProps & { name: string }) {
  const R = registry[name] as ((p: IconProps) => JSX.Element) | undefined;
  if (!R) return <span style={{ fontSize: props.size }}>◆</span>;
  return <R size={16} strokeWidth={2} {...props} />;
}
