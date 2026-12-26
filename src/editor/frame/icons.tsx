// The frame's own icons (./glyphs.ts) put into Clay's registry: each under `g:<name>`, and under the tool or the row
// that takes it (Kobina, 26 Dec 2026: an icon of its own for Erosion, the Water tools and the Lake tool swapped, a
// waveform for Sounds).
import { Headphones, VolumeX, ChevronDown, Keyboard, LayoutGrid, Search, Settings2, Sprout, SquarePlus, Waves } from 'lucide-react';
import { registerIcon, type IconProps } from '@sculptor/ui/icons';
import { GLYPHS } from './glyphs';

const glyph = (d: string) => function Glyph({ size = 16, color = 'currentColor', strokeWidth = 1.6, className }: IconProps) {
  return <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
};

export function registerFrameIcons(): void {
  for (const [k, d] of Object.entries(GLYPHS)) registerIcon(`g:${k}`, glyph(d));
  registerIcon('sculpt.erosion', glyph(GLYPHS.erosion));
  registerIcon('place.water', Waves);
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
  registerIcon('fr.mute', VolumeX);
  registerIcon('fr.solo', Headphones);
  registerIcon('fr.menu', ChevronDown);
  registerIcon('fr.keys', Keyboard);
  registerIcon('fr.settings', Settings2);
  registerIcon('fr.search', Search);
  registerIcon('fr.list', LayoutGrid);
  registerIcon('fr.new', SquarePlus);
}
