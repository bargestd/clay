//! What a Windows program says of itself (its icon, its name, its version), put in place of what it said before. They are its resources: a small
//! tree in a section of its own. The new tree goes in a new section at the end of the file and the header is pointed at it, so nothing else moves.
use std::collections::BTreeMap;

const ICON: u32 = 3; const GROUP: u32 = 14; const VERSION: u32 = 16; const ENGLISH: u32 = 0x409;
// (names come before numbers in the tree, each in order: as these are declared)
#[derive(Clone, PartialEq, Eq, PartialOrd, Ord, Debug)]
enum Id { Name(Vec<u16>), Num(u32) }
type Tree = BTreeMap<Id, BTreeMap<Id, BTreeMap<u32, (Vec<u8>, u32)>>>;

fn u16_at(b: &[u8], at: usize) -> Option<u16> { Some(u16::from_le_bytes(b.get(at..at.checked_add(2)?)?.try_into().ok()?)) }
fn u32_at(b: &[u8], at: usize) -> Option<u32> { Some(u32::from_le_bytes(b.get(at..at.checked_add(4)?)?.try_into().ok()?)) }
fn set(b: &mut [u8], at: usize, v: u32) { b[at..at + 4].copy_from_slice(&v.to_le_bytes()); }
fn up(n: usize, to: usize) -> usize { n.div_ceil(to) * to }
fn pad(b: &mut Vec<u8>, to: usize) { b.resize(up(b.len(), to), 0); }

struct Pe { opt: usize, count: usize, table: usize, align: usize, file: usize, head: usize }
fn header(b: &[u8]) -> Option<Pe> {
    let pe = u32_at(b, 0x3c)? as usize;
    // (64-bit programs only: what Electron makes)
    if b.get(..2)? != b"MZ" || b.get(pe..pe + 4)? != b"PE\0\0" || u16_at(b, pe + 24)? != 0x20b { return None; }
    let opt = pe + 24;
    let p = Pe { opt, count: u16_at(b, pe + 6)? as usize, table: opt + u16_at(b, pe + 20)? as usize, align: u32_at(b, opt + 32)? as usize, file: u32_at(b, opt + 36)? as usize, head: u32_at(b, opt + 60)? as usize };
    (u32_at(b, opt + 108)? >= 5 && p.align.is_power_of_two() && p.file.is_power_of_two() && b.len() >= p.table + 40 * p.count).then_some(p)
}
/** where an address of the running program is in the file */
fn place(b: &[u8], p: &Pe, rva: u32) -> Option<usize> {
    (0..p.count).find_map(|i| { let s = p.table + 40 * i; let (at, len, raw) = (u32_at(b, s + 12)?, u32_at(b, s + 16)?, u32_at(b, s + 20)?); (rva >= at && rva - at < len).then(|| (raw + rva - at) as usize) })
}
fn rows(b: &[u8], root: usize, at: usize) -> Option<Vec<(Id, u32)>> {
    let n = u16_at(b, at + 12)? as usize + u16_at(b, at + 14)? as usize;
    (0..n).map(|i| {
        let (name, to) = (u32_at(b, at + 16 + 8 * i)?, u32_at(b, at + 20 + 8 * i)?);
        let id = if name >> 31 == 0 { Id::Num(name) } else { let s = root + (name & 0x7fff_ffff) as usize; Id::Name((0..u16_at(b, s)? as usize).map(|k| u16_at(b, s + 2 + 2 * k)).collect::<Option<_>>()?) };
        Some((id, to))
    }).collect()
}
fn read(b: &[u8], p: &Pe) -> Option<Tree> {
    let root = place(b, p, u32_at(b, p.opt + 128)?)?;
    let mut t = Tree::new();
    let sub = |o: u32| (o >> 31 == 1).then_some(root + (o & 0x7fff_ffff) as usize);
    for (kind, k) in rows(b, root, root)? { for (name, n) in rows(b, root, sub(k)?)? { for (lang, l) in rows(b, root, sub(n)?)? {
        let (Id::Num(lang), None) = (lang, sub(l)) else { return None };
        let e = root + l as usize;
        let (at, len) = (place(b, p, u32_at(b, e)?)?, u32_at(b, e + 4)? as usize);
        t.entry(kind.clone()).or_default().entry(name.clone()).or_default().insert(lang, (b.get(at..at.checked_add(len)?)?.to_vec(), u32_at(b, e + 8)?));
    } } }
    Some(t)
}
/** the tree as a section that begins at `rva` */
fn write(t: &Tree, rva: u32) -> Vec<u8> {
    let (kinds, names): (usize, usize) = (t.len(), t.values().map(BTreeMap::len).sum());
    let leaves: usize = t.values().flat_map(BTreeMap::values).map(BTreeMap::len).sum();
    // folders (the root, the kinds, the names), then what says where each thing is, then the names' letters, then the things
    let (mut dir2, mut dir3) = (16 + 8 * kinds, 16 + 8 * kinds + 16 * kinds + 8 * names);
    let mut leaf = dir3 + 16 * names + 8 * leaves;
    let mut b = vec![0u8; leaf + 16 * leaves];
    let at_name = |b: &mut Vec<u8>, id: &Id| match id { Id::Num(n) => *n, Id::Name(s) => { let o = b.len() as u32; b.extend((s.len() as u16).to_le_bytes()); b.extend(s.iter().flat_map(|c| c.to_le_bytes())); o | 1 << 31 } };
    fn open(b: &mut [u8], at: usize, named: usize, all: usize) { b[at + 12..at + 14].copy_from_slice(&(named as u16).to_le_bytes()); b[at + 14..at + 16].copy_from_slice(&((all - named) as u16).to_le_bytes()); }
    let named = |i: &mut dyn Iterator<Item = &Id>| i.filter(|i| matches!(i, Id::Name(_))).count();
    let mut things = vec![];
    open(&mut b, 0, named(&mut t.keys()), kinds);
    for (i, (kind, of)) in t.iter().enumerate() {
        let id = at_name(&mut b, kind); set(&mut b, 16 + 8 * i, id); set(&mut b, 20 + 8 * i, dir2 as u32 | 1 << 31);
        open(&mut b, dir2, named(&mut of.keys()), of.len());
        for (j, (name, langs)) in of.iter().enumerate() {
            let id = at_name(&mut b, name); set(&mut b, dir2 + 16 + 8 * j, id); set(&mut b, dir2 + 20 + 8 * j, dir3 as u32 | 1 << 31);
            open(&mut b, dir3, 0, langs.len());
            for (k, (lang, thing)) in langs.iter().enumerate() { set(&mut b, dir3 + 16 + 8 * k, *lang); set(&mut b, dir3 + 20 + 8 * k, leaf as u32); things.push((leaf, thing)); leaf += 16; }
            dir3 += 16 + 8 * langs.len();
        }
        dir2 += 16 + 8 * of.len();
    }
    for (leaf, (data, page)) in things { pad(&mut b, 8); let at = rva + b.len() as u32; set(&mut b, leaf, at); set(&mut b, leaf + 4, data.len() as u32); set(&mut b, leaf + 8, *page); b.extend(data); }
    b
}

fn wide(s: &str) -> Vec<u8> { s.encode_utf16().chain([0]).flat_map(u16::to_le_bytes).collect() }
/** one box of a version's: its length, its value's, whether that is text, its name, the value, and the boxes in it */
fn boxed(key: &str, value: &[u8], text: bool, inner: &[Vec<u8>]) -> Vec<u8> {
    let mut b = vec![0, 0]; b.extend((if text { value.len() / 2 } else { value.len() } as u16).to_le_bytes()); b.extend((text as u16).to_le_bytes()); b.extend(wide(key)); pad(&mut b, 4); b.extend(value);
    for i in inner { pad(&mut b, 4); b.extend(i); }
    let n = b.len() as u16; b[..2].copy_from_slice(&n.to_le_bytes()); b
}
fn version(name: &str, file: &str) -> Vec<u8> {
    // (the mark, its own version, then 1.0.0.0 twice, a program for Windows)
    let fixed: Vec<u8> = [0xfeef_04bdu32, 0x1_0000, 0x1_0000, 0, 0x1_0000, 0, 0x3f, 0, 0x4_0004, 1, 0, 0, 0].iter().flat_map(|v| v.to_le_bytes()).collect();
    let said: Vec<_> = [("FileDescription", name), ("ProductName", name), ("InternalName", name), ("OriginalFilename", file), ("FileVersion", "1.0.0.0"), ("ProductVersion", "1.0.0.0")].iter().map(|(k, v)| boxed(k, &wide(v), true, &[])).collect();
    boxed("VS_VERSION_INFO", &fixed, false, &[boxed("StringFileInfo", &[], true, &[boxed("040904b0", &[], true, &said)]), boxed("VarFileInfo", &[], true, &[boxed("Translation", &[0x09, 0x04, 0xb0, 0x04], false, &[])])])
}
/** an .ico file's pictures, and the list of them as a program has it */
fn icons(ico: &[u8]) -> Option<(Vec<Vec<u8>>, Vec<u8>)> {
    if u32_at(ico, 0)? != 0x1_0000 { return None; }
    let (n, mut list, mut l) = (u16_at(ico, 4)? as usize, ico.get(..6)?.to_vec(), vec![]);
    for i in 0..n { let e = 6 + 16 * i; let (len, at) = (u32_at(ico, e + 8)? as usize, u32_at(ico, e + 12)? as usize); l.push(ico.get(at..at.checked_add(len)?)?.to_vec()); list.extend(ico.get(e..e + 12)?); list.extend((i as u16 + 1).to_le_bytes()); }
    Some((l, list))
}

/** `exe` with `name`, and `ico` for its picture. `file`: what it will be called */
pub fn dress(mut b: Vec<u8>, name: &str, file: &str, ico: &[u8]) -> Result<Vec<u8>, String> {
    let p = header(&b).ok_or("this is not a 64-bit Windows program")?;
    let mut t = read(&b, &p).ok_or("what the program says of itself cannot be read")?;
    let (pictures, list) = icons(ico).ok_or("the icon cannot be read")?;
    let one = |d: Vec<u8>| BTreeMap::from([(ENGLISH, (d, 0))]);
    t.insert(Id::Num(ICON), pictures.into_iter().enumerate().map(|(i, d)| (Id::Num(i as u32 + 1), one(d))).collect());
    t.insert(Id::Num(GROUP), BTreeMap::from([(Id::Num(1), one(list))]));
    t.insert(Id::Num(VERSION), BTreeMap::from([(Id::Num(1), one(version(name, file)))]));
    let at = |i: usize| p.table + 40 * i;
    // (a signature would no longer hold, and one more line has to fit in the header)
    if u32_at(&b, p.opt + 112 + 8 * 4 + 4) != Some(0) { return Err("the program is signed: it cannot be changed".into()); }
    if at(p.count + 1) > p.head || b[at(p.count)..at(p.count + 1)].iter().any(|v| *v != 0) { return Err("the program's header has no room".into()); }
    let end = (0..p.count).filter_map(|i| Some(u32_at(&b, at(i) + 12)? as usize + u32_at(&b, at(i) + 8)? as usize)).max().unwrap_or(0);
    let (rva, old) = (up(end, p.align), u32_at(&b, p.opt + 128).unwrap_or(0));
    let new = write(&t, rva as u32);
    pad(&mut b, p.file);
    let raw = b.len();
    b.extend(&new); pad(&mut b, p.file);
    if b.len() > u32::MAX as usize { return Err("the program is too long".into()); }
    let size = b.len() - raw;
    // (the old one keeps its place, under another name)
    for i in 0..p.count { if u32_at(&b, at(i) + 12) == Some(old) { b[at(i)..at(i) + 8].copy_from_slice(b".rsrc0\0\0"); } }
    let s = at(p.count);
    b[s..s + 8].copy_from_slice(b".rsrc\0\0\0");
    for (o, v) in [(8, new.len()), (12, rva), (16, size), (20, raw), (36, 0x4000_0040)] { set(&mut b, s + o, v as u32); }
    let c = p.opt - 18; b[c..c + 2].copy_from_slice(&(p.count as u16 + 1).to_le_bytes());
    let data = u32_at(&b, p.opt + 8).unwrap_or(0);
    for (o, v) in [(8, data + size as u32), (56, up(rva + new.len(), p.align) as u32), (64, 0), (128, rva as u32), (132, new.len() as u32)] { set(&mut b, p.opt + o, v); }
    Ok(b)
}

#[cfg(test)]
mod tests {
    use super::*;
    /** the least that is a program: a header, and one section of resources with a thing under a name and one under a number */
    fn small() -> Vec<u8> {
        let mut t = Tree::new();
        t.entry(Id::Name("AB".encode_utf16().collect())).or_default().insert(Id::Num(7), BTreeMap::from([(0, (b"kept".to_vec(), 5))]));
        t.entry(Id::Num(24)).or_default().insert(Id::Num(1), BTreeMap::from([(ENGLISH, (b"<manifest>".to_vec(), 0))]));
        let r = write(&t, 0x1000);
        let mut b = vec![0; 0x400]; b[..2].copy_from_slice(b"MZ"); set(&mut b, 0x3c, 0x80); b[0x80..0x84].copy_from_slice(b"PE\0\0"); b[0x86] = 1; b[0x94] = 240;
        let o = 0x98; b[o..o + 2].copy_from_slice(&0x20bu16.to_le_bytes());
        for (k, v) in [(32, 0x1000), (36, 0x200), (56, 0x2000), (60, 0x400), (108, 16), (128, 0x1000), (132, r.len() as u32)] { set(&mut b, o + k, v); }
        let s = o + 240; b[s..s + 5].copy_from_slice(b".rsrc"); for (k, v) in [(8, r.len()), (12, 0x1000), (16, 0x200), (20, 0x400)] { set(&mut b, s + k, v as u32); }
        b.extend(r); pad(&mut b, 0x200); b
    }
    #[test]
    fn dressed() {
        let was = small();
        let ico = [&[0u8, 0, 1, 0, 1, 0, 16, 16, 0, 0, 1, 0, 32, 0, 3, 0, 0, 0, 22, 0, 0, 0][..], b"png"].concat();
        let b = dress(was.clone(), "Kɛntɛ", "Kɛntɛ.exe", &ico).unwrap();
        let p = header(&b).unwrap(); assert_eq!(p.count, 2); assert_eq!(b.len() % 0x200, 0);
        let (t, old) = (read(&b, &p).unwrap(), read(&was, &header(&was).unwrap()).unwrap());
        for (k, v) in &old { assert_eq!(&t[k], v); }
        assert_eq!(t[&Id::Num(ICON)][&Id::Num(1)][&ENGLISH].0, b"png");
        let v = &t[&Id::Num(VERSION)][&Id::Num(1)][&ENGLISH].0;
        assert!(v.windows(12).any(|w| w == &wide("Kɛntɛ")[..]) && u16_at(v, 0).unwrap() as usize == v.len());
        // what is no program, or is cut short, is refused and nothing falls over
        assert!(dress(b"MZ".to_vec(), "a", "a.exe", &ico).is_err() && dress(was.clone(), "a", "a.exe", b"no").is_err());
        for n in (0..was.len()).step_by(7) { let _ = dress(was[..n].to_vec(), "a", "a.exe", &ico); }
    }
}
