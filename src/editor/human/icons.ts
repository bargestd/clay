// Adam's icons, registered by name in Clay's icon table at run time (no Clay file changes): Clay's own
// 'streetlife' is a car, and the model editor's icons are its own (registered when it loads).
import {
  Blend, CircleHelp, CopyPlus, Eye, Focus, Gauge, House, IdCard, Lamp, Laugh, Layers, LayoutGrid, Package,
  Move3d, PersonStanding, Ruler, ScanFace, Shirt, SlidersHorizontal, Smile, Sun, Timer, Users, Waypoints, Zap, Play, Pause, Activity, Repeat,
  Pipette, Droplets, Fingerprint, CircleDot, Brush, Dices, ImagePlus, Eraser, Aperture, ScanEye, Scissors, Ear, Baby,
  FileUp, Flame, CircleDashed, Lock, EyeOff, Box, ArrowDownToLine, Target, Grid2x2, ClipboardCheck, Paintbrush, Spool,
  Pin, PinOff, Droplet, Footprints, Gem, Shield, BookUser,
} from 'lucide-react';
import { registerIcon } from '@sculptor/ui/icons';
import { DRAWN, drawn } from '../frame/drawn';
import { BodyHairGlyph, FaceBlendGlyph, HairGlyph, HumanFaceGlyph, SkinGlyph, StyleHairGlyph, TalkGlyph } from '../ui/glyphs';
import { ResetIcon } from '../ui/ResetIcon';

for (const [k, v] of Object.entries({
  human: PersonStanding, people: Users, presets: LayoutGrid, body: SlidersHorizontal, card: IdCard, help: CircleHelp, frame: Focus,
  home: House, mesh: drawn(DRAWN.mesh), parameters: SlidersHorizontal, measurements: Ruler, blend: Blend, head: HumanFaceGlyph, skin: SkinGlyph, eyes: Eye,
  hair: HairGlyph, bodyHair: BodyHairGlyph, wardrobe: Shirt, rig: drawn(DRAWN.rig), pose: drawn(DRAWN.pose), hand: drawn(DRAWN.hand), foot: drawn(DRAWN.foot), poses: BookUser, anim: drawn(DRAWN.motion), expr: Laugh, levels: Layers, export: Package,
  faceBlend: FaceBlendGlyph, transform: Move3d, sculpt: Waypoints, mouth: ScanFace,
  play: Play, pause: Pause, idle: Activity, cycle: Repeat, talk: TalkGlyph, duplicate: CopyPlus, reset: ResetIcon, studio: Lamp, game: Sun, bake: Timer, live: Zap, drag: Gauge,
  tone: Droplets, detail: Fingerprint, marks: CircleDot, makeup: Brush, pick: Pipette, picture: ImagePlus, seed: Dices, clear: Eraser,
  iris: Aperture, lookEyes: ScanEye, cut: Scissors, styleHair: StyleHairGlyph, faceHair: Smile, hairline: Ear, age: Baby,
  // (the Wardrobe's: the importer, the overlays, the minors' lock, the tuck, the rings, the try-on grid, the QA, the packing)
  importer: FileUp, strain: Flame, dots: CircleDashed, lock: Lock, hidden: EyeOff, rigid: Box, tuck: ArrowDownToLine, rings: Target,
  tryOn: Grid2x2, pack: drawn(DRAWN.packpreview), qa: ClipboardCheck, paint: Paintbrush,
  // (the Garment tab: the garment in hand or the one worn, with room, ADR-0039)
  garment: Spool,
  // (the Physics tab's pin tool: pins by hand on the live cloth)
  pin: Pin, unpin: PinOff,
  // (the status bar's wet: sweat, rain, the water)
  wet: Droplet,
  // (its dirt: dust, mud, sand, grime and stains)
  dirt: Footprints,
  // (the Wardrobe's Jewellery)
  jewellery: Gem,
  // (the Wardrobe's Uniforms: a service's or a trade's outfits)
  uniform: Shield,
})) registerIcon(`chm.${k}`, v);
