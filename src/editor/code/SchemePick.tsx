// The colours code is drawn in, picked under it; the rest of how code looks is in Settings, Code.
import { useOpenNow } from '../frame/prefs';
import { schemeNow, schemes, setCode, useCodeSet } from './prefs';

export function SchemePick() {
  const s = useCodeSet();
  return (
    <select className="ck-scheme" aria-label="Colour scheme" value={schemeNow(s).name} onChange={(e) => { if (e.target.value) setCode({ scheme: e.target.value }); else useOpenNow.setState({ modal: 'settings', page: 'code' }); }}>
      {schemes(s).map((x) => <option key={x.name}>{x.name}</option>)}
      <option value="">More, or bring one in…</option>
    </select>
  );
}
