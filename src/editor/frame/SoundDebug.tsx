// Debug, Sound: the domes that show how far each placed sound carries (Kobina, 26 Dec 2026: "it existed before as a dome
// like experience. let's bring it back"), what they show, and what reaches the listener now, loudest first, each to
// mute or hear alone. The listener is the camera, or a spot in the city (a white ball, dragged along the ground).
import { useEffect, useState } from 'react';
import { useEditor } from '@sculptor/state/store';
import { Select, Toggle } from '@sculptor/ui/controls';
import * as THREE from 'three';
import { Icon } from '@sculptor/ui/icons';
import { host } from '../host';
import { heardHere, type Heard } from '../modules/soundDomes';
import { soundId, useHear, useSoundView, type SoundView } from './soundView';

/** the ground in the middle of the view */
function middle(): { x: number; z: number } {
  const h = host(), r = h.canvas.getBoundingClientRect(), p = h.pick(r.left + r.width / 2, r.top + r.height / 2);
  if (p) return { x: p.x, z: p.z };
  const d = h.camera.getWorldDirection(new THREE.Vector3()), c = h.camera.position;
  return { x: c.x + d.x * 100, z: c.z + d.z * 100 };
}

export function SoundDebug() {
  const v = useSoundView(), hear = useHear();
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
      <Select label="Which" value={v.which} options={[{ value: 'all', label: 'Every sound near' }, { value: 'heard', label: 'What the listener hears' }, { value: 'picked', label: 'The one picked' }]} onChange={(x) => v.put({ which: x as SoundView['which'] })} />
      <Select label="Drawn as" value={v.shape} options={[{ value: 'domes', label: 'Domes' }, { value: 'rings', label: 'Rings on the ground' }]} onChange={(x) => v.put({ shape: x as SoundView['shape'] })} />
      <Select label="Coloured by" value={v.colour} options={[{ value: 'loudness', label: 'How loud it is' }, { value: 'kind', label: 'What it is' }]} onChange={(x) => v.put({ colour: x as SoundView['colour'] })} />
      <Select label="Listen from" value={hear.ear ? 'spot' : 'camera'} options={[{ value: 'camera', label: 'The camera' }, { value: 'spot', label: 'A spot in the city' }]} onChange={(x) => hear.stand(x === 'spot' ? middle() : null)} />
      {hear.ear && <button type="button" className="fr-bt" title="Or drag its white ball along the ground" onClick={() => hear.stand(middle())}>Bring the listener here</button>}
      <div className="kv"><span>{hear.ear ? 'Heard at the listener' : 'Heard at the camera'}</span><b>{list.filter((h) => !h.quiet).length || 'none'}</b></div>
      {list.slice(0, 8).map((h) => {
        const muted = hear.mute.includes(soundId(h.id)), alone = hear.solo.includes(soundId(h.id));
        return (
          <div key={h.id} className={`fr-hrow ${h.quiet ? 'off' : ''}`}>
            <button type="button" className="fr-heard" title={h.entity ? 'Pick it' : 'It belongs to a fishing beach'} disabled={!h.entity} onClick={() => useEditor.getState().select([h.id])}>
              <span>{h.name}</span><i style={{ width: `${Math.round(h.quiet ? 0 : h.level * 40)}px` }} /><small>{Math.round(h.distance)} m · {h.quiet ? 'quiet' : `${Math.round(h.level * 100)}%`}</small>
            </button>
            <button type="button" className={`fr-ib ${muted ? 'on' : ''}`} aria-pressed={muted} title={muted ? 'Hear it again' : 'Mute it'} aria-label={`Mute ${h.name}`} onClick={() => hear.muteIt(h.id)}><Icon name="fr.mute" size={13} /></button>
            <button type="button" className={`fr-ib ${alone ? 'on' : ''}`} aria-pressed={alone} title={alone ? 'Hear the others too' : 'Only this one'} aria-label={`Only ${h.name}`} onClick={() => hear.soloIt(h.id)}><Icon name="fr.solo" size={13} /></button>
          </div>
        );
      })}
      {(hear.mute.length > 0 || hear.solo.length > 0) && <button type="button" className="fr-bt" onClick={hear.all}>Hear everything again</button>}
    </>
  );
}
