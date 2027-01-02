// The frame's own icons (./glyphs.ts) put into Clay's registry: each under `g:<name>`, and under the tool or the row
// that takes it (Kobina, 26 Dec 2026: an icon of its own for Erosion, the Water tools and the Lake tool swapped, a
// waveform for Sounds).
import { Building2, BusFront, Camera, Fuel, House, Landmark, Route, TrainFront, Waypoints, Armchair, Clapperboard, PanelRight, PanelTop, LayoutList, Image as Picture, ArrowLeftRight, CupSoda, Fan, Fence, Fish, Mountain, Package, Star, Trash2, TreeDeciduous, TreePalm, Utensils, Cylinder, Crosshair, Ellipsis, EllipsisVertical, ExternalLink, Headphones, Scan, VolumeX, ChevronDown, Keyboard, Layers, LayoutGrid, Search, Settings2, Sprout, SquarePlus, Waves } from 'lucide-react';
import { registerIcon, type IconProps } from '@sculptor/ui/icons';
import { GLYPHS } from './glyphs';
import { DRAWN, drawn } from './drawn';

export const glyph = (d: string) => function Glyph({ size = 16, color = 'currentColor', strokeWidth = 1.6, className }: IconProps) {
  return <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
};

export function registerFrameIcons(): void {
  for (const [k, d] of Object.entries(GLYPHS)) registerIcon(`g:${k}`, glyph(d));
  for (const [k, l] of Object.entries(DRAWN)) registerIcon(`g:${k}`, drawn(l));
  registerIcon('fr.build', glyph('M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8'));
  // (a picture that shakes)
  registerIcon('shake', glyph('M8 6h8v12H8zM5 9l-2 3 2 3M19 9l2 3-2 3'));
  // (one thing in another: a master and its copy)
  for (const k of ['prefab', 'prefabs']) registerIcon(k, glyph('M4 4h11v11H4zM9 20h11V9M9 15v5'));
  registerIcon('fr.console', glyph('M4 7l5 5-5 5M12 17h8'));
  registerIcon('fr.bar', drawn(['M4 6.500h16v4H4z', 'M4 14.500h16M4 18.500h10']));
  registerIcon('fr.code', glyph('M8 7l-5 5 5 5M16 7l5 5-5 5'));
  registerIcon('fr.plug', glyph('M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4'));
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
  // (the engine's windows: src/editor/engine)
  registerIcon('tables', glyph('M3.5 4.5h17v15h-17zM3.5 9.5h17M3.5 14.5h17M9.5 4.5v15'));
  registerIcon('panels', glyph('M3 4.5h18v15H3zM6 8h7v8.5H6zM8 11h3M8 13.8h3'));
  registerIcon('faults', glyph('M12 3.5 22 20H2zM12 10v4.5M12 17.2v0'));
  registerIcon('en.column', glyph('M9 4h6v16H9zM4 4v16M20 4v16'));
  registerIcon('en.up', glyph('M12 19V5M6 11l6-6 6 6'));
  registerIcon('en.down', glyph('M12 5v14M6 13l6 6 6-6'));
  registerIcon('en.out', glyph('M4 5h8v14H4M9 12h11M16.5 8.5 20 12l-3.5 3.5'));
  registerIcon('en.look', glyph('M12 3.5a8.5 8.5 0 1 0 0 17c1.5 0 2-1 1.6-2.2-.6-1.7.6-2.8 2.4-2.8h2c1.5 0 2.5-1 2.5-3.2 0-4.800-3.800-8.800-8.500-8.800zM7.500 12v0M9.500 8v0M14.500 8v0'));
  registerIcon('sc.line', glyph('M4 12h16'));
  registerIcon('sc.image', glyph('M4 5h16v14H4zM4 16l4.5-4.500 4 4 3-3L20 17M9 9v0'));
  registerIcon('sc.box', glyph('M4 4h16v16H4zM8 8h8M8 12h8M8 16h5'));
  registerIcon('sc.button', glyph('M3 8h18v8.500H3zM8.500 12.300h7'));
  registerIcon('sc.bar', glyph('M3 9.500h18v5H3zM3 12h10'));
  registerIcon('sc.slider', glyph('M3 12h18M14 8.500v7'));
  registerIcon('sc.switch', glyph('M8 7h8a5 5 0 0 1 0 10H8A5 5 0 0 1 8 7zM16 12v0'));
  registerIcon('sc.choice', glyph('M3 7h18v10H3zM14.500 11l2 2 2-2'));
  registerIcon('sc.space', glyph('M4 5h16M4 19h16M12 8.500v7M10 10.500l2-2 2 2M10 13.500l2 2 2-2'));
  registerIcon('sc.list', glyph('M8.5 6.5H20M8.5 12H20M8.5 17.5H20M4.5 6.5v0M4.5 12v0M4.5 17.5v0'));
  registerIcon('sc.scroll', glyph('M4 4h10v16H4zM19 5v14M17 7.5 19 5l2 2.500M17 16.500l2 2.500 2-2.500'));
  registerIcon('sc.tabs', glyph('M3 20V5h6.500l1.500 4H21v11zM12.500 5H17'));
  registerIcon('sc.input', glyph('M3 8h18v8.500H3zM6.500 10.500v3.500'));
  registerIcon('sc.ring', glyph('M6.300 18.200a8.300 8.300 0 1 1 11.400 0M12 12.200l3.600-4.200'));
  registerIcon('sc.piece', glyph('M12 3.500 19.500 7.800v8.400L12 20.500l-7.500-4.300V7.800zM4.500 7.800 12 12l7.500-4.200M12 12v8.500'));
  registerIcon('en.wrap', glyph('M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M9 9h6v6H9z'));
  registerIcon('fr.next', glyph('M5 12h14M13 6l6 6-6 6'));
  registerIcon('gx.watch', glyph('M2 12s3.600-6.500 10-6.500S22 12 22 12s-3.600 6.500-10 6.500S2 12 2 12zM12 9.300a2.700 2.700 0 1 0 0 5.400 2.700 2.700 0 0 0 0-5.400'));
  registerIcon('gx.step', glyph('M5 5.500v13l9-6.500zM18.500 5.500v13'));
  for (const k of ['trigger', 'triggers', 'place.trigger']) registerIcon(k, glyph('M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M12 8.5a1.8 1.8 0 1 0 0 .01M8.5 17v-1.5a3.5 3.5 0 0 1 7 0V17'));
  registerIcon('fr.play', glyph('M7 4.5v15l12-7.5z'));
  registerIcon('fr.stop', glyph('M6 6h12v12H6z'));
  registerIcon('place.sound', glyph(GLYPHS.wave));
  registerIcon('sound', glyph(GLYPHS.wave));
  registerIcon('place.asset', glyph(GLYPHS.assets));
  registerIcon('assets', glyph(GLYPHS.assets));
  registerIcon('place.building', glyph(GLYPHS.house));
  for (const k of ['substation', 'place.substation']) registerIcon(k, glyph(GLYPHS.substation));
  for (const k of ['railline', 'rail.draw', 'place.rail']) registerIcon(k, glyph(GLYPHS.rail));
  registerIcon('railcrossing', glyph(GLYPHS.railcross));
  registerIcon('railthing', glyph(GLYPHS.signal));
  registerIcon('bridgepath', glyph(GLYPHS.road));
  registerIcon('bridge.draw', glyph(GLYPHS.road));
  registerIcon('place.bridge', glyph(GLYPHS.beam));
  registerIcon('place.structure', glyph(GLYPHS.foot));
  registerIcon('place.tunnel', glyph(GLYPHS.tunnel));
  registerIcon('grass', Sprout);
  registerIcon('fr.many', Layers);
  registerIcon('fr.props', drawn(DRAWN.props));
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
