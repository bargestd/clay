// A new script: its name, the language it is written in, and what it starts as. What a name may not have is put right as it is typed.
import { useState } from 'react';
import { Icon } from '@sculptor/ui/icons';
import { FILE, langName } from '../../script/files';
import { iconOf } from '../code/fileIcons';
import { STARTERS } from './starters';
import { BUILT_STARTERS } from './starters/native';

const LANGS = ['js', 'rs', 'zig', 'cpp'] as const, LANG_ABOUT: Record<string, string> = { js: 'Runs at once, and has the most help while you write', rs: 'Built when saved. Fast on many things at once', zig: 'Built when saved. Small and fast', cpp: 'Built when saved. Fast, with C++20’s library' };
const fileOf = (id: string, lang: string): string => (/\.(js|rs|zig|cpp)$/.test(id) ? id : `${id}.${lang}`);

export function NewScript({ files, within = '', make, close }: { files: readonly string[]; /** the folder it is made in, with a stroke at its end */ within?: string; make(file: string, from: string): void; close(): void }) {
  const bare = (f: string): string => f.replace(/\.\w+$/, ''), taken = (id: string): boolean => files.some((f) => bare(f) === within + bare(id)), free = (id: string): string => { let n = 1; while (taken(n > 1 ? `${id}-${n}` : id)) n++; return n > 1 ? `${id}-${n}` : id; };
  const [lang, setLang] = useState<string>('js'), [pick, setPick] = useState('turn'), [v, setV] = useState('');
  const list = lang === 'js' ? STARTERS : BUILT_STARTERS, from = list.find((x) => x.id === pick) ?? list[0], meant = free(from.file), id = v.replace(/[-/]+$/, '') || meant, name = fileOf(id, lang), file = within + name, ext = name.slice(bare(name).length), twice = taken(id), no = twice || !FILE.test(file);
  return (
    <div className="fr-veil clay" onPointerDown={(e) => { if (e.target === e.currentTarget) close(); }} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } }}>
      <form className="fr-mod sc-made" role="dialog" aria-modal="true" aria-label="New script" onSubmit={(e) => { e.preventDefault(); if (!no) { make(file, from.id); close(); } }}>
        <header><h2>New script</h2><button type="button" className="fr-ib" title="Close (Esc)" aria-label="Close" onClick={close}><Icon name="x" /></button></header>
        <label className={`sc-name ${twice ? 'bad' : ''}`}>{within && <em>{within}</em>}<input autoFocus value={v} placeholder={meant} aria-label="Its name" aria-invalid={twice} spellCheck={false} autoComplete="off" onChange={(e) => setV(e.target.value.toLowerCase().replace(/[\s_]+/g, '-').replace(/[^a-z0-9./-]/g, '').replace(/^[-./]+/, '').replace(/\/[-./]+/g, '/').replace(/\.(?!(j|js|r|rs|z|zi|zig|c|cp|cpp)?$)/g, '').slice(0, 60))} />{!/\.\w+$/.test(v) && <span>{ext}</span>}</label>
        {twice && <p className="sc-twice" role="alert">There is one of that name</p>}
        <div className="sc-in" role="radiogroup" aria-label="The language it is written in">{LANGS.map((l) => <label key={l} title={LANG_ABOUT[l]}><input type="radio" name="sc-lang" checked={l === lang} onChange={() => setLang(l)} /><Icon name={iconOf(`x.${l}`)} size={14} />{langName(`x.${l}`)}</label>)}</div>
        <div className="sc-as" role="radiogroup" aria-label="What it starts as">{list.map((x) => <label key={x.id}><input type="radio" name="sc-as" checked={x === from} onChange={() => setPick(x.id)} />{x.name}</label>)}</div>
        <footer><p>{from.about}</p><button type="submit" className="fr-go" disabled={no}>Create</button></footer>
      </form>
    </div>
  );
}
