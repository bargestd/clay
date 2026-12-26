// A placed sound's Properties (its module: src/editor/modules/sound.tsx): Clay's SoundSettings and its preview, a
// section each in the sound's band. The Sound settings row ('ambience') is not a placed sound and has a pane of its own.
import { useEffect, useMemo, useState } from 'react';
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import {
  MIN_FALLOFF_SPAN, SOUND_CATALOGUE, SOUND_LIMITS, isAudibleAt, soundGainAt, soundParamsFrom, soundSourceOrDefault,
  withInnerRadius, withOuterRadius, type SoundParams, type SoundTimeWindow,
} from '@sculptor/modules/sound/soundCatalogue';
import { SoundPreview } from '@sculptor/modules/sound/soundPreview';
import { formatClock } from '../vendor/atmosphere';
import { host } from '../host';
import { button, group, note, row, section, select, slider, toggle, type Items } from '../ui/panel/items';
import { timeOfDayFromSun } from '../../sound/ambience';
import { isSound } from '../modules/sound';
import { soundId, useHear } from '../frame/soundView';

const QUARTER_HOUR = 1 / 96;

// ------------------------------------------------------------------ properties: Clay's SoundSettings and its preview
const SOURCE_OPTIONS = SOUND_CATALOGUE.map((d) => ({ value: d.id, label: `${d.icon} ${d.name}` }));

/** Clay's SoundPreviewSection: its SoundPreview, one per pane, stopped when the selection changes (a hook: call it once,
 *  unconditionally, where the pane draws) */
function useSoundPreview(e: EntityBase) {
  const preview = useMemo(() => new SoundPreview(), []);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const params = soundParamsFrom(e.data), def = soundSourceOrDefault(params.sourceId);
  useEffect(() => () => preview.dispose(), [preview]);
  useEffect(() => { preview.stop(); setPlaying(false); }, [e.id, preview]);
  useEffect(() => { if (playing) preview.update(params, def); });
  const playStop = () => {
    if (playing) { preview.stop(); setPlaying(false); return; }
    const ok = preview.play(params, def, () => setPlaying(false));
    setPlaying(ok);
    setFailed(!ok);
  };
  return { playing, failed, playStop };
}

/** a sound's pane: the sound, its reach, its hours, its preview (none for the sounds' group or the Sound settings) */
export function soundPanel(e: EntityBase): Items {
  if (!isSound(e)) return [];
  const pv = useSoundPreview(e), hear = useHear();
  const s = useEditor.getState();
  const params = soundParamsFrom(e.data), def = soundSourceOrDefault(params.sourceId);
  const set = (patch: Partial<SoundParams>) => { const cur = useEditor.getState().entities[e.id]; useEditor.getState().updateEntity(e.id, { data: { ...cur.data, ...patch } }); };
  const step = (label: string, patch: Partial<SoundParams>) => { s.pushHistory(label); set(patch); };
  const setWindow = (patch: Partial<SoundTimeWindow>) => set({ timeWindow: { ...params.timeWindow, ...patch } });
  const sd = (host().lighting?.sun ?? host().sky.sun).position, now = timeOfDayFromSun(sd.x, sd.y, sd.z, host().night());
  const mid = (params.innerRadius + params.outerRadius) / 2, tw = params.timeWindow;
  // (a label that shows its value keeps a key of its own, or a drag would draw a new slider under the pointer)
  return [group(e.name, [
    section('Sound', [
      select('Source', params.sourceId, SOURCE_OPTIONS, (v) => step('Sound source', { sourceId: v })),
      slider('Volume', params.volume, [SOUND_LIMITS.volume[0], SOUND_LIMITS.volume[1], 0.01], (v) => set({ volume: v })),
      slider(`Pitch: x${params.pitch.toFixed(2)}`, params.pitch, [SOUND_LIMITS.pitch[0], SOUND_LIMITS.pitch[1], 0.01], (v) => set({ pitch: v }), { history: 'Pitch', key: 'pitch' }),
      toggle('Loop (off: now and then)', params.loop, (v) => step('Loop', { loop: v })),
      button(`Reset to ${def.name}`, () => step(`Reset to ${def.name}`, { ...def.defaults, timeWindow: { ...def.defaults.timeWindow } }), { title: def.blurb, key: 'reset' }),
      note(`${def.blurb} The loudest ${host().q.sounds} are heard at once; synthesised, as Clay's library is.`),
    ]),
    section('Reach', [
      slider('Inner radius (m): full volume', params.innerRadius, [SOUND_LIMITS.radius[0], SOUND_LIMITS.radius[1], 1], (v) => set(withInnerRadius(params, v)), { history: 'Inner radius' }),
      slider('Outer radius (m): silent beyond', params.outerRadius, [SOUND_LIMITS.radius[0] + MIN_FALLOFF_SPAN, SOUND_LIMITS.radius[1], 1], (v) => set(withOuterRadius(params, v)), { history: 'Outer radius' }),
      row(`Gain at ${Math.round(mid)} m (half-way out)`, `${Math.round(soundGainAt(mid, params) * 100)}%`, { key: 'gain' }),
      note('Heard in play within the outer radius (the yellow ring), at full volume inside the inner (green).'),
    ]),
    section('Time of day', [
      toggle('Only during a time of day', tw.enabled, (v) => { s.pushHistory('Time window'); setWindow({ enabled: v }); }),
      tw.enabled && slider(`From ${formatClock(tw.start)}`, tw.start, [0, 1, QUARTER_HOUR], (v) => setWindow({ start: v }), { history: 'Time window', key: 'from' }),
      tw.enabled && slider(`Until ${formatClock(tw.end)}`, tw.end, [0, 1, QUARTER_HOUR], (v) => setWindow({ end: v }), { history: 'Time window', key: 'until' }),
      tw.enabled && row(`Heard at ${formatClock(now)} (the sky's time)`, isAudibleAt(now, tw) ? 'yes' : 'no', { key: 'heard' }),
    ]),
    section('Preview', [
      toggle('Muted while editing', hear.mute.includes(soundId(e.id)), () => hear.muteIt(e.id), { key: 'mute' }),
      toggle('Only this one', hear.solo.includes(soundId(e.id)), () => hear.soloIt(e.id), { key: 'solo' }),
      button(pv.playing ? '■ Stop preview' : '▶ Play preview', pv.playStop, { active: pv.playing, title: def.blurb, key: 'play' }),
      pv.failed && note('This browser would not start an audio context: click in the page first, or check the tab is not muted.', { inline: true }),
    ]),
  ], { tone: 'selection', key: 'sound' })];
}
