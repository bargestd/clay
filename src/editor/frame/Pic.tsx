// An asset's picture on its card and in the preview: the one kept in ./pics (tools/editor/assetpics.mjs: what the city draws or
// builds itself), else one photographed here as its card comes into sight (../assetPics.ts), else its icon.
import { useEffect, useRef, useState } from 'react';
import { Icon } from '@sculptor/ui/icons';

const KEPT = import.meta.glob<string>('./pics/*.webp', { eager: true, query: '?url', import: 'default' });
const kept = (id: string): string | undefined => KEPT[`./pics/${id.replace(/[^a-z0-9-]+/gi, '_')}.webp`];
/** (fetched only when its asset is picked) */
const LARGE = import.meta.glob<string>('./pics/large/*.webp', { eager: true, query: '?url', import: 'default' });
const taken = new Map<string, string | null>();
/** an asset's file changed: its picture is taken again */
export const forgetTaken = (id: string): void => { taken.delete(id); void import('../assetPics').then((m) => m.forgetPic(id.slice(6))); };

export function Pic({ id, icon }: { id: string; icon: string }) {
  const have = kept(id) ?? taken.get(id), [url, setUrl] = useState<string | null | undefined>(have), ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    setUrl(have);
    const el = ref.current;
    if (have !== undefined || !id.startsWith('asset:') || !el) return;
    let off = () => {}, gone = false;
    const eye = new IntersectionObserver((l) => {
      if (!l.some((e) => e.isIntersecting)) { off(); return; }
      void import('../assetPics').then((m) => { if (!gone) off = m.wantPic(id.slice(6), (u) => { taken.set(id, u); eye.disconnect(); if (!gone) setUrl(u); }); });
    });
    eye.observe(el);
    return () => { gone = true; off(); eye.disconnect(); };
  }, [id, have]);
  return <span ref={ref} className="as-shot">{url ? <img src={url} alt="" loading="lazy" decoding="async" draggable={false} /> : <Icon name={icon} />}</span>;
}

/** the preview's: the card's picture at once, then the large one over it as soon as it is there */
export function BigPic({ id, icon }: { id: string; icon: string }) {
  const [big, setBig] = useState<{ id: string; url: string } | null>(null);
  useEffect(() => {
    let gone = false;
    const got = (u: string | null | undefined) => {
      if (!u || gone) return;
      const im = new Image();
      im.src = u;
      im.decode().then(() => { if (!gone) setBig({ id, url: u }); }, () => {});
    };
    const have = LARGE[`./pics/large/${id.replace(/[^a-z0-9-]+/gi, '_')}.webp`];
    // (stepping through the cards with the arrow keys photographs only the one stopped at)
    const t = have ? (got(have), 0) : id.startsWith('asset:') ? window.setTimeout(() => void import('../assetPics').then((m) => (gone ? null : m.bigPic(id.slice(6)))).then(got), 140) : 0;
    return () => { gone = true; clearTimeout(t); };
  }, [id]);
  return big?.id === id ? <span className="as-shot"><img src={big.url} alt="" draggable={false} /></span> : <Pic key={id} id={id} icon={icon} />;
}
