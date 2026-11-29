// CompactTabbedView on its own page (dev server only: /src/editor/ui/demo/compact-tabs.html): the view in containers
// of several sizes, one of them resizable by its corner and by the width buttons, in the editor's own theme.
import { useState, type CSSProperties, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { Car, Droplets, Lamp, Leaf, Route, Users } from 'lucide-react';
import '@sculptor/styles.css';
import { CompactTabbedView, type CompactTab } from '../CompactTabbedView';

const lines = (name: string, n: number): ReactNode => (
  <div style={{ padding: '6px 10px', fontSize: 12, lineHeight: '20px' }}>
    {Array.from({ length: n }, (_, i) => (
      <div key={i}>
        {name}, row {i + 1}
      </div>
    ))}
  </div>
);

/** a pane drawn edge to edge, to show the pane is exactly the room under the row */
const fill = (
  <div
    style={{
      boxSizing: 'border-box', height: '100%', border: '1px dashed #f06808', display: 'grid', placeItems: 'center',
      fontSize: 12, color: '#8f8f8d',
    }}
  >
    this pane is 100% of the room under the row
  </div>
);

const MANY: CompactTab[] = [
  { id: 'fill', label: 'Fill', content: fill },
  { id: 'roads', label: 'Roads', icon: <Route />, content: lines('Roads', 40) },
  { id: 'pavements', label: 'Pavements', content: lines('Pavements', 8) },
  { id: 'kerbs', label: 'Kerbs and drains', content: lines('Kerbs and drains', 12) },
  { id: 'furniture', label: 'Street furniture', content: lines('Street furniture', 6) },
  { id: 'signals', label: 'Signals', content: lines('Signals', 20) },
  { id: 'lights', label: 'Street lights', icon: <Lamp />, content: lines('Street lights', 5) },
  { id: 'walls', label: 'Walls', content: lines('Walls', 30) },
  { id: 'gates', label: 'Gates', disabled: true, content: lines('Gates', 3) },
  { id: 'trees', label: 'Vegetation', icon: <Leaf />, content: lines('Vegetation', 9) },
  { id: 'water', label: 'Water', icon: <Droplets />, content: lines('Water', 4) },
  { id: 'people', label: 'People', icon: <Users />, content: lines('People', 15) },
  { id: 'cars', label: 'Vehicles', icon: <Car />, content: lines('Vehicles', 11) },
  {
    id: 'long',
    label: 'A tab with a very long name that is cut short at the head',
    content: lines('The long one', 7),
  },
  { id: 'sound', label: 'Sound', content: lines('Sound', 3) },
];

const FEW: CompactTab[] = MANY.slice(1, 4);

function Frame({ title, children, style }: { title: string; children: ReactNode; style: CSSProperties }) {
  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <h2 style={{ margin: 0, fontSize: 12, fontWeight: 600, color: '#8f8f8d' }}>{title}</h2>
      <div data-frame={title} style={{ border: '1px solid #3c3c3c', boxSizing: 'content-box', ...style }}>
        {children}
      </div>
    </section>
  );
}

function Demo() {
  const [width, setWidth] = useState(520);
  const [active, setActive] = useState('roads');
  return (
    <div className="clay" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 22, minHeight: '100vh', boxSizing: 'border-box' }}>
      <h1 style={{ margin: 0, fontSize: 15, color: '#f2f2f0' }}>CompactTabbedView</h1>

      <div style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 12 }}>
        <span style={{ color: '#8f8f8d' }}>width of the first</span>
        {[160, 240, 360, 520, 900, 1400].map((w) => (
          <button key={w} type="button" data-width={w} onClick={() => setWidth(w)} style={{ font: 'inherit', fontSize: 11 }}>
            {w}
          </button>
        ))}
        <span style={{ color: '#8f8f8d' }}>
          showing <b style={{ color: '#f2f2f0' }}>{active}</b>
        </span>
      </div>

      <Frame title="Many tabs, controlled, resizable by its corner" style={{ width, height: 240, resize: 'both', overflow: 'hidden' }}>
        <CompactTabbedView tabs={MANY} activeId={active} onActiveChange={setActive} ariaLabel="Layers" />
      </Frame>

      <div style={{ display: 'flex', gap: 22, flexWrap: 'wrap', alignItems: 'flex-start' }}>
        <Frame title="A narrow dock" style={{ width: 230, height: 300 }}>
          <CompactTabbedView tabs={MANY} defaultActiveId="sound" keepMounted />
        </Frame>
        <Frame title="Few tabs that fit" style={{ width: 420, height: 160 }}>
          <CompactTabbedView tabs={FEW} />
        </Frame>
        <Frame title="In a flex column, under a header" style={{ width: 300, height: 220, display: 'flex', flexDirection: 'column' }}>
          <div style={{ flex: 'none', height: 30, display: 'flex', alignItems: 'center', padding: '0 8px', fontSize: 12, background: '#333' }}>
            a header the view sits under
          </div>
          <div style={{ flex: 1, minHeight: 0 }}>
            <CompactTabbedView tabs={MANY.slice(3, 11)} />
          </div>
        </Frame>
      </div>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<Demo />);
