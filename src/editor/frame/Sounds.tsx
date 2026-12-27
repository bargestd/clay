// The Sounds window: Clay's catalogue (vendor/sculptor/modules/sound), each to hear, to see and to place. What a placed
// sound is set to is in its Properties (src/editor/panels/sound.tsx).
import { useEffect, useMemo, useState } from 'react';
import { Icon } from '@sculptor/ui/icons';
import { SOUND_CATALOGUE, renderVoiceSamples, type SoundSourceDef } from '@sculptor/modules/sound/soundCatalogue';
import { SoundPreview } from '@sculptor/modules/sound/soundPreview';
import { armTool } from '../toolAvailability';
import { useTools } from '../tools';
import { Browser, type CardProps } from './Browser';
import type { BrowseItem } from './browse';

const BARS = 44, RATE = 4000;
const drawn = new Map<string, string>();
/** the sound's own loudness over its first seconds, as bars (made once each) */
function wave(d: SoundSourceDef): string {
  let path = drawn.get(d.id);
  if (path === undefined) {
    const n = RATE * 3, out = new Float32Array(n), step = Math.floor(n / BARS), v = d.voice, peaks: number[] = [];
    renderVoiceSamples(out, RATE, v, 7);
    for (let i = 0; i < BARS; i++) {
      let sum = 0;
      for (let k = i * step; k < (i + 1) * step; k += 3) sum += out[k] * out[k];
      peaks.push(Math.sqrt(sum) * (1 - v.swellDepth / 2 + (v.swellDepth / 2) * Math.sin(i * (0.35 + v.swellHz))));
    }
    const top = Math.max(...peaks, 1e-6);
    path = peaks.map((p, i) => { const h = Math.max(0.6, (p / top) * 11); return `M${i * 3.5 + 1} ${(12 - h).toFixed(1)}v${(2 * h).toFixed(1)}`; }).join('');
    drawn.set(d.id, path);
  }
  return path;
}
const defOf = (id: string): SoundSourceDef => SOUND_CATALOGUE.find((d) => `sound:${d.id}` === id) ?? SOUND_CATALOGUE[0];

export function SoundsBrowser() {
  const preview = useMemo(() => new SoundPreview(), []), [playing, setPlaying] = useState<string | null>(null), [failed, setFailed] = useState(false);
  const armed = useTools((s) => s.soundId);
  useEffect(() => () => preview.dispose(), [preview]);
  const hear = (d: SoundSourceDef) => {
    if (playing === d.id) { preview.stop(); setPlaying(null); return; }
    const ok = preview.play({ sourceId: d.id, ...d.defaults, timeWindow: { ...d.defaults.timeWindow } }, d, () => setPlaying((p) => (p === d.id ? null : p)));
    setFailed(!ok); setPlaying(ok ? d.id : null);
  };
  const items = useMemo(() => SOUND_CATALOGUE.map((d): BrowseItem => ({
    id: `sound:${d.id}`, name: d.name, cat: d.category, icon: 'place.sound', words: d.tags.join(' '), on: armed === d.id,
    note: `Heard up to ${d.defaults.outerRadius} m away${d.defaults.timeWindow.enabled ? ', at its own time of day' : ''}. ${d.blurb}`,
    place: () => { useTools.getState().set({ soundId: d.id }); return armTool('place.sound', 'Sound Emitter'); },
  })), [armed]);
  const Row = ({ item, picked, attrs, list }: CardProps) => {
    const d = defOf(item.id), on = playing === d.id;
    if (!list) return (
      <div className={`fr-sc ${picked ? 'on' : ''}`}>
        <button {...attrs} className={`asset-card ${picked ? 'on' : ''}`}><span className="as-pic"><svg viewBox={`0 0 ${BARS * 3.5} 24`} preserveAspectRatio="none" aria-hidden="true"><path d={wave(d)} /></svg></span><span className="asset-name">{d.name}</span></button>
        <button type="button" className="fr-pl" aria-label={on ? `Stop ${d.name}` : `Hear ${d.name}`} title={on ? 'Stop' : 'Hear it'} onClick={() => hear(d)}><Icon name={on ? 'fr.stop' : 'fr.play'} size={12} /></button>
      </div>
    );
    return (
      <div className={`fr-so ${picked ? 'on' : ''}`}>
        <button type="button" className="fr-pl" aria-label={on ? `Stop ${d.name}` : `Hear ${d.name}`} title={on ? 'Stop' : 'Hear it'} onClick={() => hear(d)}><Icon name={on ? 'fr.stop' : 'fr.play'} size={12} /></button>
        <button {...attrs} className="asset-card fr-sb"><b>{d.name}</b><svg viewBox={`0 0 ${BARS * 3.5} 24`} preserveAspectRatio="none" aria-hidden="true"><path d={wave(d)} /></svg><small>{d.defaults.outerRadius} m</small></button>
      </div>
    );
  };
  return (
    <Browser id="sound" items={items} draw={Row} foot={() => failed && <p className="fr-t3">This browser would not start any sound. Is the tab muted?</p>} />
  );
}
