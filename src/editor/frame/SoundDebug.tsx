// Debug, Sound: the domes that show how far each placed sound carries (Kobina, 26 Dec 2026: "it existed before as a dome
// like experience. let's bring it back"), what they show, and what reaches the camera now, loudest first.
import { useEffect, useState } from 'react';
import { useEditor } from '@sculptor/state/store';
import { Select, Toggle } from '@sculptor/ui/controls';
import { heardHere, type Heard } from '../modules/soundDomes';
import { useSoundView, type SoundView } from './soundView';

export function SoundDebug() {
  const v = useSoundView();
  const [list, setList] = useState<Heard[]>([]);
  // (twice a second while this group is open)
  useEffect(() => {
    const read = () => setList(heardHere());
    read();
    const id = setInterval(read, 500);
    return () => clearInterval(id);
  }, []);
  return (
    <>
      <Toggle label="Show how far sounds carry (⇧L)" value={v.on} onChange={(on) => v.put({ on })} />
      <Select label="Which" value={v.which} options={[{ value: 'all', label: 'Every sound near' }, { value: 'picked', label: 'The one picked' }]} onChange={(x) => v.put({ which: x as SoundView['which'] })} />
      <Select label="Drawn as" value={v.shape} options={[{ value: 'domes', label: 'Domes' }, { value: 'rings', label: 'Rings on the ground' }]} onChange={(x) => v.put({ shape: x as SoundView['shape'] })} />
      <Select label="Coloured by" value={v.colour} options={[{ value: 'loudness', label: 'How loud it is' }, { value: 'kind', label: 'What it is' }]} onChange={(x) => v.put({ colour: x as SoundView['colour'] })} />
      <div className="kv"><span>Heard at the camera</span><b>{list.length ? list.length : 'none'}</b></div>
      {list.slice(0, 8).map((h) => (
        <button key={h.id} type="button" className="fr-heard" title={h.entity ? 'Pick it' : 'It belongs to a fishing beach'} disabled={!h.entity} onClick={() => useEditor.getState().select([h.id])}>
          <span>{h.name}</span><i style={{ width: `${Math.round(h.level * 60)}px` }} /><small>{Math.round(h.distance)} m · {Math.round(h.level * 100)}%</small>
        </button>
      ))}
    </>
  );
}
