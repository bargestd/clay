// The frame's own icons (./glyphs.ts) put into Clay's registry: each under `g:<name>`, and under the tool or the row
// that takes it (Kobina, 26 Dec 2026: an icon of its own for Erosion, the Water tools and the Lake tool swapped, a
// waveform for Sounds).
import { Building2, BusFront, Camera, Fuel, House, Landmark, Route, TrainFront, Waypoints, Armchair, Clapperboard, PanelRight, PanelTop, LayoutList, Image as Picture, ArrowLeftRight, CupSoda, Fan, Fence, Fish, Mountain, Package, Star, Trash2, TreeDeciduous, TreePalm, Utensils, Cylinder, Crosshair, Ellipsis, EllipsisVertical, ExternalLink, Headphones, Scan, SlidersHorizontal, VolumeX, ChevronDown, Keyboard, Layers, LayoutGrid, Search, Settings2, Sprout, SquarePlus, Waves } from 'lucide-react';
import { registerIcon, type IconProps } from '@sculptor/ui/icons';
import { GLYPHS } from './glyphs';

const glyph = (d: string) => function Glyph({ size = 16, color = 'currentColor', strokeWidth = 1.6, className }: IconProps) {
  return <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
};

export function registerFrameIcons(): void {
  for (const [k, d] of Object.entries(GLYPHS)) registerIcon(`g:${k}`, glyph(d));
  registerIcon('sculpt.erosion', glyph(GLYPHS.erosion));
  registerIcon('place.water', Waves);
  // (the Assets window's: a kind of thing each, where Clay's catalogue has emoji)
  registerIcon('g:sign', glyph('M12 3v18M5 5h11l3.5 3-3.5 3H5z'));
  registerIcon('g:tent', glyph('M12 4 3 20h18zM12 11l-4 9M12 11l4 9'));
  registerIcon('g:mast', glyph('M12 8v13M8.5 21 12 8l3.5 13M10 16h4M7 3.5a6.5 6.5 0 0 0 0 7M17 3.5a6.5 6.5 0 0 1 0 7'));
  registerIcon('g:board', glyph('M3 4h18v10H3zM8 14v6M16 14v6'));
  registerIcon('g:boat', glyph('M3 14h18l-2.5 5h-13zM11 3v11M11 4l6.5 7H11'));
  registerIcon('g:parasol', glyph('M12 4v17M3 12a9 8 0 0 1 18 0z'));
  registerIcon('g:bench', glyph('M3.5 8h17M3.5 12.5h17M6 5v15M18 5v15'));
  registerIcon('g:fish', Fish); registerIcon('g:chair', Armchair); registerIcon('g:bin', Trash2); registerIcon('g:fan', Fan); registerIcon('g:tank', Cylinder);
  registerIcon('g:crate', Package); registerIcon('g:rock', Mountain); registerIcon('g:drink', CupSoda); registerIcon('g:food', Utensils); registerIcon('g:fence', Fence);
  registerIcon('g:tree', TreeDeciduous); registerIcon('g:palm', TreePalm); registerIcon('fr.star', Star); registerIcon('fr.swap', ArrowLeftRight);
  registerIcon('g:scene', Clapperboard); registerIcon('fr.side', PanelRight); registerIcon('fr.top', PanelTop); registerIcon('fr.rows', LayoutList); registerIcon('fr.cells', LayoutGrid); registerIcon('fr.pic', Picture);
  // (what Fly to finds: src/editor/ui/SearchBox.tsx)
  registerIcon('fr.camera', Camera); registerIcon('fr.route', Route); registerIcon('fr.junction', Waypoints); registerIcon('fr.bus', BusFront); registerIcon('fr.fuel', Fuel); registerIcon('fr.train', TrainFront); registerIcon('fr.home', House); registerIcon('fr.landmark', Landmark); registerIcon('fr.block', Building2);
  registerIcon('fr.play', glyph('M7 4.5v15l12-7.5z'));
  registerIcon('fr.stop', glyph('M6 6h12v12H6z'));
  registerIcon('place.sound', glyph(GLYPHS.wave));
  registerIcon('sound', glyph(GLYPHS.wave));
  registerIcon('place.asset', glyph(GLYPHS.assets));
  registerIcon('assets', glyph(GLYPHS.assets));
  registerIcon('place.building', glyph(GLYPHS.house));
  registerIcon('bridgepath', glyph(GLYPHS.road));
  registerIcon('bridge.draw', glyph(GLYPHS.road));
  registerIcon('place.bridge', glyph(GLYPHS.beam));
  registerIcon('place.structure', glyph(GLYPHS.foot));
  registerIcon('place.tunnel', glyph(GLYPHS.tunnel));
  registerIcon('grass', Sprout);
  registerIcon('fr.many', Layers);
  registerIcon('fr.props', SlidersHorizontal);
  registerIcon('fr.frame', Crosshair);
  registerIcon('fr.alone', Scan);
  registerIcon('fr.open', ExternalLink);
  registerIcon('fr.dots', Ellipsis);
  registerIcon('fr.more', EllipsisVertical);
  registerIcon('fr.mute', VolumeX);
  registerIcon('fr.solo', Headphones);
  registerIcon('fr.menu', ChevronDown);
  registerIcon('fr.keys', Keyboard);
  registerIcon('fr.settings', Settings2);
  registerIcon('fr.search', Search);
  registerIcon('fr.list', LayoutGrid);
  registerIcon('fr.new', SquarePlus);
}
