// Accra Flight (src/editor): copied from flight-sim's src/sculptor/ui/DebugPanel.tsx. Clay's render-on-demand and
// heightfield sections are gone (the game draws every frame at its quality preset). In their place: the labels, one
// switch and the kinds it shows (Kobina, 14 Oct 2026: "a single label toggle should be in the debug dropup and also
// label kind options list with it"), the overlays, the terrain's debug controls (the old `?debug` panel) and the
// city's layers, each switched on the live page; the world's switches (the trees) and the copyright link (a modal) are
// here too (Kobina, 15 Oct 2026: moved off the status bar). The render scale that holds the screen's rate has its switch
// here, with what it is doing beside it (Kobina, 4 Dec 2026: "make it togglable and toggle available in debug panel").
import { useEffect, useState } from 'react';
import { useEditor } from '@sculptor/state/store';
import { Section, Toggle, Slider, Select } from './controls';
import { host } from '../../../host';
import { LABEL_KINDS } from '../../../../ui/labels';
import { debugSectionList, statusControlList } from '../../../extensions';
import { useTools } from '../../../tools';
import type { TerrainMode } from '../../../../render/terrain';

/** the city's layers by scene-object name prefix (main.ts setTerrain `layers`) */
const LAYERS: { prefix: string; label: string }[] = [
  { prefix: 'chunk_', label: 'Buildings' },
  { prefix: 'roads_', label: 'Roads' },
  { prefix: 'decals_', label: 'Road markings' },
  { prefix: 'detail_', label: 'Street detail' },
  { prefix: 'props', label: 'Props' },
  { prefix: 'cables_', label: 'Overhead cables' },
];

/** Labels, overlays, terrain debug, layers and the editor's keys. */
export default function DebugPanel() {
  const h = host();
  const debug = useEditor((s) => s.debug);
  const setDebug = useEditor((s) => s.setDebug);
  const entityCount = useEditor((s) => Object.keys(s.entities).length);
  const [labelsOn, setLabelsOn] = useState(h.labelsOn());
  const [kinds, setKinds] = useState(h.labels.kinds);
  const [perf, setPerf] = useState(h.perf.visible);
  const [exag, setExag] = useState(1);
  const [curve, setCurve] = useState(new URLSearchParams(location.search).get('curve') === '1');
  const [mode, setMode] = useState<TerrainMode>(h.terrainR()?.modeName === 'clipmap' ? 'clipmap' : 'cdlod');
  const [wire, setWire] = useState(false);
  const [layers, setLayers] = useState<Record<string, boolean>>(() => Object.fromEntries(LAYERS.map((l) => [l.prefix, true])));
  const [life, setLife] = useState(true);
  const [hold, setHold] = useState(h.frameHold.enabled);
  // (what the render scale is doing, read twice a second while the panel is open)
  const [holdNote, setHoldNote] = useState(() => h.frameHold.status().note);
  useEffect(() => {
    const id = setInterval(() => { setHold(h.frameHold.enabled); setHoldNote(h.frameHold.status().note); }, 500);
    return () => clearInterval(id);
  }, [h]);

  const setLabels = (on: boolean, k = kinds) => {
    h.setLabels(on, k);
    setLabelsOn(on);
    setKinds(k);
  };

  return (
    <div className="panel-body">
      <p className="debug-credits">
        <button type="button" className="link" onClick={() => useTools.getState().set({ creditsOpen: true })}>© Copyright and map data</button>
      </p>
      {/* (the switches extensions add: the trees) */}
      {statusControlList().length > 0 && (
        <Section title="World">
          <div className="debug-switches">{statusControlList().map((C, i) => <C key={i} />)}</div>
        </Section>
      )}
      <Section title="Labels">
        <Toggle label="Labels (L)" value={labelsOn} onChange={(v) => setLabels(v)} />
        <div className={`kinds ${labelsOn ? '' : 'off'}`}>
          {LABEL_KINDS.map((k) => (
            <Toggle
              key={k.id}
              label={k.name}
              value={(kinds & k.bits) === k.bits}
              onChange={(v) => setLabels(labelsOn || v, v ? kinds | k.bits : kinds & ~k.bits)}
            />
          ))}
        </div>
      </Section>
      <Section title="Frame rate">
        <Toggle label="Hold the screen's rate (render scale)" value={hold} onChange={(v) => { h.frameHold.setEnabled(v); setHold(v); setHoldNote(h.frameHold.status().note); }} />
        <div className="kv"><span>Now</span><b>{holdNote}</b></div>
      </Section>
      <Section title="Overlays">
        <Toggle label="Performance overlay (P)" value={perf} onChange={(v) => { if (v !== h.perf.visible) h.perf.toggle(); setPerf(v); }} />
        <Toggle label="Block grid (while editing)" value={debug.showGrid} onChange={(v) => setDebug({ showGrid: v })} />
        <Toggle label="Street life" value={life} onChange={(v) => { h.life()?.setEnabled(v); setLife(v); }} />
      </Section>
      {/* (the sections modules add: Street paths' layers) */}
      {debugSectionList().map((d) => (
        <Section key={d.title} title={d.title} defaultOpen={d.open ?? true}><d.Component /></Section>
      ))}
      <Section title="Terrain" defaultOpen={false}>
        <Slider label="Relief × (roads and buildings keep true heights)" value={exag} min={1} max={6} step={0.5} onChange={(v) => { h.setTerrain({ exag: v }); setExag(v); }} />
        <Toggle label="Earth curvature" value={curve} onChange={(v) => { h.setTerrain({ curve: v }); setCurve(v); }} />
        <Toggle label="Wireframe" value={wire} onChange={(v) => { h.setTerrain({ wire: v }); setWire(v); }} />
        <Select
          label="Terrain LOD"
          value={mode}
          options={[{ value: 'cdlod', label: 'CDLOD' }, { value: 'clipmap', label: 'Clipmap' }]}
          onChange={(v) => { h.setTerrain({ mode: v as TerrainMode }); setMode(v as TerrainMode); }}
        />
      </Section>
      <Section title="City layers" defaultOpen={false}>
        {LAYERS.map((l) => (
          <Toggle
            key={l.prefix}
            label={l.label}
            value={layers[l.prefix]}
            onChange={(v) => { h.setTerrain({ layers: { [l.prefix]: v } }); setLayers({ ...layers, [l.prefix]: v }); }}
          />
        ))}
      </Section>
      <Section title="Scene Info" defaultOpen={false}>
        <div className="kv"><span>Preset</span><b>{h.q.preset}</b></div>
        <div className="kv"><span>Editor entities</span><b>{entityCount}</b></div>
      </Section>
      <Section title="Keyboard Shortcuts" defaultOpen={false}>
        <div className="kv"><span>W A S D · Q E</span><b>fly · down / up (editing: W A X D · Q Space)</b></div>
        <div className="kv"><span>Shift · + / −</span><b>boost · speed</b></div>
        <div className="kv"><span>N · P · L · T</span><b>night · perf · labels · editor</b></div>
        <div className="kv"><span>/</span><b>Fly-to search</b></div>
        <div className="kv"><span>V / M / R / S</span><b>select / move / turn / stretch</b></div>
        <div className="kv"><span>P · L · F · E · B</span><b>raise · lower · flatten · smooth · paint</b></div>
        <div className="kv"><span>G · I · Ctrl/⌘+Shift+0</span><b>blocks · isolate · frame the selection</b></div>
        <div className="kv"><span>Ctrl+Z / Ctrl+Y</span><b>undo / redo</b></div>
        <div className="kv"><span>Ctrl+D / Ctrl+S</span><b>duplicate / save</b></div>
        <div className="kv"><span>Del / Esc</span><b>delete / deselect</b></div>
      </Section>
    </div>
  );
}
