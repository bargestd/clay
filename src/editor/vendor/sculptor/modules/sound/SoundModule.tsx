// Accra Flight (src/editor): copied from flight-sim's src/sculptor/modules/sound/SoundModule.tsx. Edited where marked:
// the badges and radii are drawn by the game's own module (src/editor/modules/sound.tsx, not React Three Fiber), a
// library card puts its sound where the view looks (Clay: the world's centre), the time of day is the game's sky's,
// and the panel is exported for the game's module to show (Clay's SoundModule object is not registered here).
/**
 * Sound emitters — authored ambience placed in the world.
 *
 * A `sound` entity is a position, a preset id and a falloff. It draws nothing
 * the player will ever see, which makes the viewport side unusual: the gizmo is
 * the *editing surface*, and its job is to make an invisible quantity — how far
 * this emitter carries — something the author can look at while dragging the
 * slider that sets it. Hence the wireframe shell at the outer radius, and a
 * second one at the core whenever the emitter is selected.
 *
 * The library, the falloff maths and the synthesis recipes are in
 * `soundCatalogue.ts` (pure, tested); the Web Audio graph is in
 * `soundPreview.ts`. This file only draws, and turns UI events into store writes.
 */
import { useEffect, useMemo, useState } from 'react';
import { formatClock } from '../../../atmosphere';
import type { EditorModule } from '@sculptor/core/EditorModule';
import type { EntityBase, Vec3 } from '@sculptor/core/types';
import { nextId, useEditor, useSelectedEntities } from '@sculptor/state/store';
import { Btn, CreateGroup, Divider, InfoCard, Section, Select, SelectionGroup, Slider, Toggle } from '@sculptor/ui/controls';
// Accra Flight: the game's own sound module puts a card's sound where the view looks and reads the sky's time
import { placeSoundHere, useSkyTime } from '../../../../modules/sound';
import {
  DEFAULT_SOUND_SOURCE,
  MIN_FALLOFF_SPAN,
  SOUND_CATALOGUE,
  SOUND_CATEGORIES,
  SOUND_LIMITS,
  filterSoundSources,
  isAudibleAt,
  soundGainAt,
  soundParamsFrom,
  soundSourceOrDefault,
  withInnerRadius,
  withOuterRadius,
} from './soundCatalogue';
import type { SoundParams, SoundSourceDef, SoundTimeWindow } from './soundCatalogue';
import { SoundPreview } from './soundPreview';

/** Metres the emitter floats above the ground it was dropped on, so its badge is not buried. */
const SOUND_LIFT = 2;

const SOUND_COLOR = '#5ad2ff';
/** The same yellow the roads and settlements modules outline a selection in. */
const SELECTED_COLOR = '#ffcc00';
/** The inner shell, shown only while selected — a different hue so the two shells never read as one. */
const CORE_COLOR = '#9dff8a';

/** Radii of the two "ripple" rings on the badge, in metres. */
const RIPPLE_RADII = [2.6, 4.2] as const;

/** A quarter of an hour, in the editor's 0..1 clock unit. */
const QUARTER_HOUR = 1 / 96;

/* ------------------------------- entity -------------------------------- */

export function createSound(pos: Vec3, sourceId: string = DEFAULT_SOUND_SOURCE): EntityBase {
  const def = soundSourceOrDefault(sourceId);
  return {
    id: nextId('sound'),
    name: def.name,
    kind: 'sound',
    parentId: null,
    visible: true,
    locked: false,
    position: [pos[0], pos[1] + SOUND_LIFT, pos[2]],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    // The preset's suggestions are *copied in*, not referenced: an emitter the
    // author has tuned must not shift because the catalogue entry was retuned
    // later. The id is kept alongside them so the panel can still say what it
    // started as, and so a future sample library knows what to load.
    data: { sourceId: def.id, ...def.defaults, timeWindow: { ...def.defaults.timeWindow } },
  };
}

/* -------------------------------- scene -------------------------------- */

// Accra Flight: Clay's RadiusShell, SoundGizmo and SoundRenderer (React Three Fiber) are not here: the game's module
// (src/editor/modules/sound.tsx) draws each sound's badge, and the selected one's reach and core rings on the ground.

/* -------------------------------- panel -------------------------------- */

function placeSound(def: SoundSourceDef) {
  // Accra Flight: where the view looks, on the ground (a city of 40 km has no useful centre), selected
  placeSoundHere(def.id);
}

function SoundCard({ def }: Readonly<{ def: SoundSourceDef }>) {
  // A button, not a div: the tile is an action, so it should be reachable by
  // keyboard and announced as one — Enter and Space come for free.
  return (
    <button type="button" className="asset-card" title={def.blurb} onClick={() => placeSound(def)}>
      <span className="asset-icon">{def.icon}</span>
      <span className="asset-name">{def.name}</span>
      <span className="asset-badge">{def.defaults.outerRadius} m</span>
      {def.defaults.timeWindow.enabled && <span className="asset-badge">scheduled</span>}
    </button>
  );
}

function SoundLibrary() {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const categories = useMemo(() => ['All', ...SOUND_CATEGORIES], []);
  const filtered = useMemo(() => filterSoundSources(SOUND_CATALOGUE, category, query), [category, query]);

  return (
    <Section title="Sound Library" wide>
      <input
        className="asset-search"
        placeholder="Search sounds…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className="asset-cats">
        {categories.map((c) => (
          <button
            key={c}
            className={`asset-cat ${category === c ? 'asset-cat-active' : ''}`}
            onClick={() => setCategory(c)}
          >
            {c}
          </button>
        ))}
      </div>
      <div className="asset-grid">
        {filtered.map((def) => (
          <SoundCard key={def.id} def={def} />
        ))}
      </div>
      {filtered.length === 0 && <p className="hint">Nothing matches “{query}”.</p>}
      <p className="hint">
        {/* Accra Flight: where it lands */}
        {filtered.length} of {SOUND_CATALOGUE.length} · click a tile to drop an emitter where the view
        looks (or arm the Sound tool and click the ground), then move it with the transform gizmo. There are
        no audio files in this project yet, so each preset is a named source with a suggested reach — the
        world stores which one plays where.
      </p>
    </Section>
  );
}

function SoundSettings({ entity }: Readonly<{ entity: EntityBase }>) {
  const updateEntity = useEditor((s) => s.updateEntity);
  // Accra Flight: the game's sky's time of day
  const timeOfDay = useSkyTime();
  const params = soundParamsFrom(entity.data);
  const def = soundSourceOrDefault(params.sourceId);

  const set = (patch: Partial<SoundParams>) =>
    updateEntity(entity.id, { data: { ...entity.data, ...patch } });
  const setWindow = (patch: Partial<SoundTimeWindow>) =>
    set({ timeWindow: { ...params.timeWindow, ...patch } });

  const midpoint = (params.innerRadius + params.outerRadius) / 2;
  const audible = isAudibleAt(timeOfDay, params.timeWindow);

  return (
    <Section title={`Sound: ${entity.name}`}>
      <Select
        label="Source"
        value={params.sourceId}
        options={SOUND_CATALOGUE.map((d) => ({ value: d.id, label: `${d.icon} ${d.name}` }))}
        // Changing the source keeps the radii the author tuned — swapping Wind
        // for Ocean is a change of *material*, not a request to throw away the
        // reach they just dialled in. "Reset to preset" below is the other
        // intent, spelled out.
        onChange={(v) => set({ sourceId: v })}
      />
      <Slider
        label="Volume"
        value={params.volume}
        min={SOUND_LIMITS.volume[0]}
        max={SOUND_LIMITS.volume[1]}
        step={0.01}
        onChange={(v) => set({ volume: v })}
      />
      <Slider
        label="Inner radius (m) — full volume"
        value={params.innerRadius}
        min={SOUND_LIMITS.radius[0]}
        max={SOUND_LIMITS.radius[1]}
        step={1}
        onChange={(v) => set(withInnerRadius(params, v))}
      />
      <Slider
        label="Outer radius (m) — silent beyond"
        value={params.outerRadius}
        min={SOUND_LIMITS.radius[0] + MIN_FALLOFF_SPAN}
        max={SOUND_LIMITS.radius[1]}
        step={1}
        onChange={(v) => set(withOuterRadius(params, v))}
      />
      <div className="kv">
        <span>Gain at {Math.round(midpoint)} m (half-way out)</span>
        <b>{Math.round(soundGainAt(midpoint, params) * 100)}%</b>
      </div>
      <Slider
        label={`Pitch — ×${params.pitch.toFixed(2)}`}
        value={params.pitch}
        min={SOUND_LIMITS.pitch[0]}
        max={SOUND_LIMITS.pitch[1]}
        step={0.01}
        onChange={(v) => set({ pitch: v })}
      />
      <Toggle label="Loop" value={params.loop} onChange={(v) => set({ loop: v })} />
      <Toggle
        label="Only during a time of day"
        value={params.timeWindow.enabled}
        onChange={(v) => setWindow({ enabled: v })}
      />
      {params.timeWindow.enabled && (
        <>
          <Slider
            label={`From ${formatClock(params.timeWindow.start)}`}
            value={params.timeWindow.start}
            min={0}
            max={1}
            step={QUARTER_HOUR}
            onChange={(v) => setWindow({ start: v })}
          />
          <Slider
            label={`Until ${formatClock(params.timeWindow.end)}`}
            value={params.timeWindow.end}
            min={0}
            max={1}
            step={QUARTER_HOUR}
            onChange={(v) => setWindow({ end: v })}
          />
          <div className="kv">
            <span>Audible at {formatClock(timeOfDay)} (scene time)</span>
            <b>{audible ? 'yes' : 'no'}</b>
          </div>
          <p className="hint">
            A window that ends before it starts runs through midnight — 19:00 until 05:00 is a night
            sound, not a mistake.
          </p>
        </>
      )}
      <Btn
        onClick={() => set({ ...def.defaults, timeWindow: { ...def.defaults.timeWindow } })}
        title={def.blurb}
      >
        ↺ Reset to {def.name} preset
      </Btn>
      <p className="hint">{def.blurb}</p>
    </Section>
  );
}

function SoundPreviewSection({ entity }: Readonly<{ entity: EntityBase | null }>) {
  // The object is inert until the first Play — constructing it allocates no
  // audio device. See `soundPreview.ts` for why the context cannot be built here.
  const preview = useMemo(() => new SoundPreview(), []);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [failed, setFailed] = useState(false);

  const entityId = entity?.id ?? null;
  const params = useMemo(() => (entity ? soundParamsFrom(entity.data) : null), [entity]);
  const def = params ? soundSourceOrDefault(params.sourceId) : null;
  // Derived rather than stored, so a selection change ends the take without an
  // effect writing state during render.
  const playing = playingId !== null && playingId === entityId;

  useEffect(() => () => preview.dispose(), [preview]);

  // The transport belongs to whatever is selected: leaving it running would play
  // a sound the panel is no longer showing the controls for.
  useEffect(() => {
    preview.stop();
  }, [entityId, preview]);

  // Live edits reach the running graph, so dragging Volume or Pitch is audible
  // immediately instead of after a stop/start round trip.
  useEffect(() => {
    if (playing && params && def) preview.update(params, def);
  }, [playing, params, def, preview]);

  const toggle = () => {
    if (playing) {
      preview.stop();
      setPlayingId(null);
      return;
    }
    if (!entity || !params || !def) return;
    const started = preview.play(params, def, () => setPlayingId(null));
    setPlayingId(started ? entity.id : null);
    setFailed(!started);
  };

  const onMute = (value: boolean) => {
    setMuted(value);
    preview.setMuted(value);
  };

  return (
    <Section title="Preview">
      {entity && def ? (
        <>
          <Btn onClick={toggle} active={playing} title={def.blurb}>
            {playing ? '■ Stop preview' : '▶ Play preview'}
          </Btn>
          <Toggle label="Mute all preview audio" value={muted} onChange={onMute} />
          <p className="hint">
            Synthesised, not sampled — there are no audio files here yet. Filtered noise stands in for
            wind, rain and water, a harmonic stack for machinery, and short whistles for birds and
            crickets. It is a check on reach and balance, not on timbre.
          </p>
          {failed && (
            <p className="hint">
              This browser would not start an audio context. Click inside the page first, or check that
              the tab is not muted.
            </p>
          )}
        </>
      ) : (
        <p className="hint">Select a single sound emitter to audition it.</p>
      )}
    </Section>
  );
}

// Accra Flight: exported, for the game's module (its PanelComponent)
export function SoundPanel() {
  const selected = useSelectedEntities().filter((e) => e.kind === 'sound');
  // Exactly one: the settings below write to a single entity, and a multi-select
  // has no answer for which of them the sliders are showing.
  const one = selected.length === 1 ? selected[0] : null;

  return (
    <div className="panel-body">
      {/* Banded the way the other panels are: the library puts emitters INTO the
          world, everything below it edits the one you picked. Settings and
          Preview share the selection band so a wide panel sets them side by
          side — they are read together, and stacking them put the play button
          a scroll away from the volume it plays at. */}
      <CreateGroup>
        <SoundLibrary />
      </CreateGroup>
      <Divider />
      <SelectionGroup title={one ? one.name : 'Nothing selected'}>
        {one ? (
          <SoundSettings entity={one} />
        ) : (
          <InfoCard tone={selected.length > 1 ? 'warn' : 'info'}>
            {selected.length > 1
              ? `${selected.length} emitters selected — pick one to edit its source, falloff and schedule.`
              : 'No sound emitter selected. Place one from the library above, or click its badge in the viewport.'}
          </InfoCard>
        )}
        <SoundPreviewSection entity={one} />
      </SelectionGroup>
    </div>
  );
}

// Accra Flight: not registered here (src/editor/modules/sound.tsx is the game's module, with this panel); no scene
export const SoundModule: EditorModule = {
  id: 'sound',
  title: 'Sound',
  kind: 'sound',
  tools: [{ id: 'place.sound', label: 'Place', icon: 'place.sound', group: 'place' }],
  PanelComponent: SoundPanel,
  createEntity: (pos) => createSound(pos),
};
