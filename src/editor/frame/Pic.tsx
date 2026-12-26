// An asset's picture on its card and in the preview: the one kept in ./pics (tools/editor/assetpics.mjs: what the city draws or
// builds itself), else one photographed here as its card comes into sight (../assetPics.ts), else its icon.
import { useEffect, useRef, useState } from 'react';
import { Icon } from '@sculptor/ui/icons';

const KEPT = import.meta.glob<string>('./pics/*.webp', { eager: true, query: '?url', import: 'default' });
const kept = (id: string): string | undefined => KEPT[`./pics/${id.replace(/[^a-z0-9-]+/gi, '_')}.webp`];
const taken = new Map<string, string | null>();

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
