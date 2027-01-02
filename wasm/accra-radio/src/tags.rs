//! Title, artist and length of a player's own song by its file's own tags: MP3 and AAC (ID3v2.2, 2.3, 2.4, ID3v1), M4A (iTunes' atoms), FLAC, Ogg Vorbis and Opus
//! (Vorbis comments), WAV (LIST INFO or an ID3 chunk). The file is never read whole: the reader says which bytes it wants next (`ask_at`, `ask_len`), is fed them, and
//! starts again from what it holds, so a cover picture or the sound itself is stepped over. What a file does not say comes from its name ("07 Artist - Title.mp3").
use wasm_bindgen::prelude::*;

/// bytes wanted that are not here: where and how many
struct Want(u64, usize);
type Got<T> = Result<T, Want>;
/// read at a time at least; asked for at most, in all and how often
const PIECE: usize = 4096;
const MOST: usize = 4 << 20;
const ASKS: u32 = 64;

#[wasm_bindgen]
pub struct Tags {
    size: u64,
    held: Vec<(u64, Vec<u8>)>,
    bytes: usize,
    asks: u32,
    want: Want,
    title: String,
    artist: String,
    seconds: f64,
    kind: &'static str,
    name: String,
}

#[wasm_bindgen]
impl Tags {
    /// of a file of `size` bytes called `name`; the first bytes are asked for at once
    #[wasm_bindgen(constructor)]
    pub fn new(size: f64, name: &str) -> Tags {
        let size = size.max(0.0) as u64;
        Tags { size, held: Vec::new(), bytes: 0, asks: 0, want: Want(0, (PIECE as u64 * 4).min(size) as usize), title: String::new(), artist: String::new(), seconds: 0.0, kind: "", name: name.into() }
    }
    #[wasm_bindgen(getter)]
    pub fn ask_at(&self) -> f64 {
        self.want.0 as f64
    }
    #[wasm_bindgen(getter)]
    pub fn ask_len(&self) -> usize {
        self.want.1
    }
    /// the bytes asked for; whether more are (never, once all that can be known is)
    pub fn feed(&mut self, bytes: &[u8]) -> bool {
        self.asks += 1;
        self.bytes += bytes.len();
        // (fewer than asked: the file is shorter than it said)
        let short = bytes.len() < self.want.1;
        self.held.push((self.want.0, bytes.to_vec()));
        let more = match self.read() {
            Err(w) if !short && self.asks < ASKS && self.bytes + w.1 <= MOST && w.0 + w.1 as u64 <= self.size => {
                let end = (w.0 + w.1.max(PIECE) as u64).min(self.size);
                self.want = Want(w.0, (end - w.0) as usize);
                true
            }
            _ => false,
        };
        if !more {
            self.held = Vec::new();
            self.named();
        }
        more
    }
    #[wasm_bindgen(getter)]
    pub fn title(&self) -> String {
        self.title.clone()
    }
    #[wasm_bindgen(getter)]
    pub fn artist(&self) -> String {
        self.artist.clone()
    }
    /// its length by the file's own head (s), 0: it does not say
    #[wasm_bindgen(getter)]
    pub fn seconds(&self) -> f64 {
        self.seconds
    }
    /// what the bytes are ("mp3", "m4a", "flac", "ogg", "opus", "wav", "aac"; "": none of them)
    #[wasm_bindgen(getter)]
    pub fn kind(&self) -> String {
        self.kind.into()
    }
}

fn be(b: &[u8]) -> u64 {
    b.iter().fold(0, |a, v| a << 8 | *v as u64)
}
fn le(b: &[u8]) -> u64 {
    b.iter().rev().fold(0, |a, v| a << 8 | *v as u64)
}
fn safe(b: &[u8]) -> u64 {
    b.iter().fold(0, |a, v| a << 7 | (*v & 127) as u64)
}
fn tidy(s: &str) -> String {
    // (several values are kept apart by a nought)
    let mut out = String::new();
    for part in s.split('\0').map(str::trim).filter(|p| !p.is_empty()) {
        if !out.is_empty() { out.push_str(", "); }
        out.extend(part.chars().filter(|c| !c.is_control()));
    }
    out.truncate(out.char_indices().nth(200).map_or(out.len(), |c| c.0));
    out
}
fn wide(b: &[u8], big: bool) -> String {
    let u: Vec<u16> = b.chunks_exact(2).map(|c| if big { be(c) } else { le(c) } as u16).collect();
    String::from_utf16_lossy(&u)
}
/// one byte a letter; where it reads as UTF-8 it is (many writers say one and mean the other)
fn latin(b: &[u8]) -> String {
    match std::str::from_utf8(b) { Ok(s) => s.into(), Err(_) => b.iter().map(|c| *c as char).collect() }
}
/// an ID3 text frame: its first byte says how it is written
fn text(b: &[u8]) -> String {
    let Some((how, t)) = b.split_first() else { return String::new() };
    tidy(&match how {
        1 if t.starts_with(&[0xfe, 0xff]) => wide(&t[2..], true),
        1 if t.starts_with(&[0xff, 0xfe]) => wide(&t[2..], false).replace('\u{feff}', ""),
        1 => wide(t, false),
        2 => wide(t, true),
        3 => String::from_utf8_lossy(t).into_owned(),
        _ => latin(t),
    })
}
/// what an ID3 writer put in after each 0xff taken out again
fn plain(b: &[u8]) -> Vec<u8> {
    let mut out = Vec::with_capacity(b.len());
    let mut was = 0;
    for v in b {
        if !(was == 0xff && *v == 0) { out.push(*v); }
        was = *v;
    }
    out
}

impl Tags {
    fn need(&self, at: u64, len: usize) -> Got<&[u8]> {
        for (o, b) in self.held.iter().rev() {
            if at >= *o && at + len as u64 <= *o + b.len() as u64 {
                let k = (at - o) as usize;
                return Ok(&b[k..k + len]);
            }
        }
        Err(Want(at, len))
    }
    fn set(&mut self, title: String, artist: String) {
        if self.title.is_empty() { self.title = title; }
        if self.artist.is_empty() { self.artist = artist; }
    }

    fn read(&mut self) -> Got<()> {
        if self.size < 16 { return Ok(()); }
        let h: [u8; 12] = self.need(0, 12)?.try_into().unwrap();
        if h.starts_with(b"ID3") {
            self.kind = "mp3";
            let end = self.id3(0)?;
            // (a FLAC or an AAC may have one before it)
            if end + 16 < self.size {
                let n: [u8; 4] = self.need(end, 4)?.try_into().unwrap();
                if &n == b"fLaC" { self.kind = "flac"; return self.flac(end + 4); }
                if n[0] == 0xff && n[1] & 0xf6 == 0xf0 { self.kind = "aac"; }
            }
            return self.tail();
        }
        match &h {
            _ if h.starts_with(b"fLaC") => { self.kind = "flac"; self.flac(4) }
            _ if h.starts_with(b"OggS") => { self.kind = "ogg"; self.ogg() }
            _ if h.starts_with(b"RIFF") && &h[8..] == b"WAVE" => { self.kind = "wav"; self.wav() }
            _ if &h[4..8] == b"ftyp" => { self.kind = "m4a"; let end = self.size; self.atoms(0, end, 0) }
            _ if h[0] == 0xff && h[1] & 0xf6 == 0xf0 => { self.kind = "aac"; self.tail() }
            _ if h[0] == 0xff && h[1] & 0xe0 == 0xe0 => { self.kind = "mp3"; self.tail() }
            _ => Ok(()),
        }
    }

    /// ID3v2 at `at`; where it ends
    fn id3(&mut self, at: u64) -> Got<u64> {
        let h: [u8; 10] = self.need(at, 10)?.try_into().unwrap();
        let (v, flags, size) = (h[3], h[5], safe(&h[6..10]));
        let end = at + 10 + size + if flags & 16 != 0 { 10 } else { 0 };
        // (written so that no byte pair looks like sound: up to 2.3 the whole tag is, and has to be read whole)
        let whole = flags & 128 != 0 && v < 4;
        let store = if whole { plain(self.need(at + 10, (size as usize).min(1 << 20))?) } else { Vec::new() };
        let (mut p, stop) = if whole { (0, store.len() as u64) } else { (at + 10, at + 10 + size) };
        let (head, name) = if v == 2 { (6u64, 3) } else { (10, 4) };
        let (mut title, mut artist, mut band) = (String::new(), String::new(), String::new());
        if flags & 64 != 0 && v > 2 {
            let n = if whole { store.get(0..4).map(|b| b.to_vec()).unwrap_or_default() } else { self.need(p, 4)?.to_vec() };
            p += if v == 3 { be(&n) + 4 } else { safe(&n) };
        }
        while p + head < stop {
            let f: Vec<u8> = if whole { store[p as usize..(p + head) as usize].to_vec() } else { self.need(p, head as usize)?.to_vec() };
            if f[0] == 0 { break; }
            let n = if v == 2 { be(&f[3..6]) } else if v == 3 { be(&f[4..8]) } else { safe(&f[4..8]) };
            if p + head + n > stop { break; }
            let to = match &f[..name] { b"TIT2" | b"TT2" => &mut title, b"TPE1" | b"TP1" => &mut artist, b"TPE2" | b"TP2" => &mut band, _ => { p += head + n; continue } };
            let len = (n as usize).min(4096);
            *to = if whole { text(&store[(p + head) as usize..(p + head) as usize + len]) } else {
                let b = self.need(p + head, len)?;
                let (loose, skip) = (v == 4 && f[9] & 2 != 0, if v == 4 && f[9] & 1 != 0 { 4.min(b.len()) } else { 0 });
                if loose { text(&plain(&b[skip..])) } else { text(&b[skip..]) }
            };
            p += head + n;
            if !title.is_empty() && !artist.is_empty() { break; }
        }
        self.set(title, if artist.is_empty() { band } else { artist });
        Ok(end)
    }

    /// ID3v1: the last 128 bytes
    fn tail(&mut self) -> Got<()> {
        if self.size < 128 || (!self.title.is_empty() && !self.artist.is_empty()) { return Ok(()); }
        let b = self.need(self.size - 128, 128)?;
        if b.starts_with(b"TAG") {
            let field = |r: std::ops::Range<usize>| tidy(latin(&b[r]).split('\0').next().unwrap_or(""));
            let (t, a) = (field(3..33), field(33..63));
            self.set(t, a);
        }
        Ok(())
    }

    fn flac(&mut self, mut p: u64) -> Got<()> {
        for _ in 0..64 {
            let h: [u8; 4] = self.need(p, 4)?.try_into().unwrap();
            let n = be(&h[1..4]);
            match h[0] & 127 {
                0 if n >= 18 => {
                    let b = self.need(p + 4, 18)?;
                    let (rate, total) = (be(&b[10..13]) >> 4, be(&b[13..18]) & 0xf_ffff_ffff);
                    if rate > 0 { self.seconds = total as f64 / rate as f64; }
                }
                4 => { let b = self.need(p + 4, (n as usize).min(1 << 20))?.to_vec(); self.comments(&b); return Ok(()); }
                _ => {}
            }
            if h[0] & 128 != 0 { break; }
            p += 4 + n;
        }
        Ok(())
    }

    /// Vorbis comments: NAME=value, several of a name joined
    fn comments(&mut self, b: &[u8]) {
        let take = |p: &mut usize| -> Option<&[u8]> {
            let n = le(b.get(*p..*p + 4)?) as usize;
            let r = b.get(*p + 4..(*p + 4).checked_add(n)?)?;
            *p += 4 + n;
            Some(r)
        };
        let mut p = 0;
        if take(&mut p).is_none() { return; }
        let n = b.get(p..p + 4).map_or(0, le);
        p += 4;
        let (mut title, mut artist) = (String::new(), String::new());
        for _ in 0..n.min(4096) {
            let Some(c) = take(&mut p) else { break };
            let Some(e) = c.iter().position(|v| *v == b'=') else { continue };
            let to = if c[..e].eq_ignore_ascii_case(b"title") { &mut title } else if c[..e].eq_ignore_ascii_case(b"artist") { &mut artist } else { continue };
            if !to.is_empty() { to.push('\0'); }
            to.push_str(&String::from_utf8_lossy(&c[e + 1..]));
        }
        self.set(tidy(&title), tidy(&artist));
    }

    /// the second packet of the first stream, over as many pages as it takes
    fn ogg(&mut self) -> Got<()> {
        let (mut p, mut packet, mut count, mut of) = (0u64, Vec::new(), 0, None);
        for _ in 0..256 {
            let h: [u8; 27] = self.need(p, 27)?.try_into().unwrap();
            if !h.starts_with(b"OggS") { return Ok(()); }
            let segs = self.need(p + 27, h[26] as usize)?.to_vec();
            let (body, len) = (p + 27 + segs.len() as u64, segs.iter().map(|v| *v as u64).sum::<u64>());
            let serial = le(&h[14..18]);
            p = body + len;
            if *of.get_or_insert(serial) != serial { continue; }
            let mut at = body;
            for s in segs {
                packet.extend_from_slice(self.need(at, s as usize)?);
                at += s as u64;
                if s == 255 { continue; }
                count += 1;
                if count == 1 && packet.starts_with(b"OpusHead") { self.kind = "opus"; }
                if count == 2 {
                    let skip = if packet.starts_with(b"OpusTags") { 8 } else { 7 };
                    if packet.len() > skip { self.comments(&packet[skip..]); }
                    return Ok(());
                }
                packet.clear();
            }
            if packet.len() > 1 << 20 { self.comments(&packet[7.min(packet.len())..]); return Ok(()); }
        }
        Ok(())
    }

    fn wav(&mut self) -> Got<()> {
        let (mut p, mut rate) = (12u64, 0.0f64);
        for _ in 0..256 {
            if p + 8 > self.size { break; }
            let h: [u8; 8] = self.need(p, 8)?.try_into().unwrap();
            let n = le(&h[4..8]);
            match &h[..4] {
                b"fmt " => rate = le(&self.need(p + 8, 12)?[8..12]) as f64,
                b"data" if rate > 0.0 => self.seconds = (n.min(self.size - p - 8)) as f64 / rate,
                b"id3 " | b"ID3 " => { self.id3(p + 8)?; }
                b"LIST" if n >= 4 => {
                    let b = self.need(p + 8, (n as usize).min(1 << 16))?;
                    if b.starts_with(b"INFO") {
                        let (mut q, mut t, mut a) = (4, String::new(), String::new());
                        while q + 8 <= b.len() {
                            let m = le(&b[q + 4..q + 8]) as usize;
                            let v = &b[q + 8..(q + 8 + m).min(b.len())];
                            match &b[q..q + 4] { b"INAM" => t = tidy(&latin(v)), b"IART" => a = tidy(&latin(v)), _ => {} }
                            q += 8 + m + (m & 1);
                        }
                        self.set(t, a);
                    }
                }
                _ => {}
            }
            p += 8 + n + (n & 1);
        }
        Ok(())
    }

    /// MP4's boxes, down to the iTunes list: the sound and the tables of its samples are stepped over
    fn atoms(&mut self, mut p: u64, end: u64, deep: u32) -> Got<()> {
        while p + 8 <= end {
            let h: [u8; 8] = self.need(p, 8)?.try_into().unwrap();
            let (mut n, mut head) = (be(&h[..4]), 8);
            if n == 1 { n = be(self.need(p + 8, 8)?); head = 16; }
            if n == 0 { n = end - p; }
            if n < head || p + n > end { break; }
            let (a, z) = (p + head, p + n);
            match &h[4..8] {
                b"moov" | b"udta" | b"ilst" if deep < 6 => self.atoms(a, z, deep + 1)?,
                // (a full box: four bytes of its own first)
                b"meta" if deep < 6 && z > a + 4 => self.atoms(a + 4, z, deep + 1)?,
                b"mvhd" if z >= a + 20 => {
                    let b = self.need(a, (z - a).min(32) as usize)?;
                    let (scale, long) = if b[0] == 1 && b.len() >= 32 { (be(&b[20..24]), be(&b[24..32])) } else { (be(&b[12..16]), be(&b[16..20])) };
                    if scale > 0 { self.seconds = long as f64 / scale as f64; }
                }
                b"\xa9nam" | b"\xa9ART" | b"aART" if z > a + 16 => {
                    let b = self.need(a, (z - a).min(4096) as usize)?;
                    let m = (be(&b[..4]) as usize).clamp(16, b.len());
                    let v = tidy(&String::from_utf8_lossy(&b[16..m]));
                    if h[5] == b'n' { self.set(v, String::new()); } else if h[4] == 0xa9 { self.artist = v; } else { self.set(String::new(), v); }
                }
                _ => {}
            }
            p += n;
        }
        Ok(())
    }

    /// what the file did not say, by its name: "07. Artist - Title.mp3"
    fn named(&mut self) {
        let base = self.name.rsplit(['/', '\\']).next().unwrap_or("");
        let base = base.rsplit_once('.').filter(|(a, e)| !a.is_empty() && e.len() <= 5).map_or(base, |p| p.0).replace('_', " ");
        // (a track's number before it: "07 ", "7. ", "12 - ", not the 99 of "99 Problems")
        let rest = base.trim_start_matches(|c: char| c.is_ascii_digit());
        let digits = base.len() - rest.len();
        let cut = rest.trim_start_matches([' ', '.', '-', ')']);
        let sep = &rest[..rest.len() - cut.len()];
        let base = if (1..=3).contains(&digits) && !cut.is_empty() && !sep.is_empty() && (base.starts_with('0') || sep.trim() != "") { cut } else { &base };
        let (a, t) = base.split_once(" - ").map_or(("", base), |p| p);
        if self.title.is_empty() {
            self.title = tidy(t);
            if self.artist.is_empty() { self.artist = tidy(a); }
        }
        if self.title.is_empty() { self.title = "A song".into(); }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// feeds a file as the page does; the tags and how many bytes were read
    fn of(b: &[u8], name: &str) -> (Tags, usize) {
        let mut t = Tags::new(b.len() as f64, name);
        let mut n = 0;
        loop {
            let (a, l) = (t.ask_at() as usize, t.ask_len());
            n += l;
            if !t.feed(&b[a.min(b.len())..(a + l).min(b.len())]) { return (t, n); }
        }
    }
    fn sync(n: usize) -> [u8; 4] { [(n >> 21) as u8 & 127, (n >> 14) as u8 & 127, (n >> 7) as u8 & 127, n as u8 & 127] }
    fn frame(v: u8, id: &str, body: &[u8]) -> Vec<u8> {
        let mut f = id.as_bytes().to_vec();
        match v { 2 => f.extend(&(body.len() as u32).to_be_bytes()[1..]), 3 => f.extend((body.len() as u32).to_be_bytes()), _ => f.extend(sync(body.len())) }
        if v > 2 { f.extend([0, 0]); }
        f.extend(body);
        f
    }
    fn id3(v: u8, flags: u8, frames: &[Vec<u8>]) -> Vec<u8> {
        let body = frames.concat();
        let mut b = vec![b'I', b'D', b'3', v, 0, flags];
        b.extend(sync(body.len()));
        b.extend(body);
        b
    }
    fn utf16(s: &str) -> Vec<u8> { [1, 0xff, 0xfe].into_iter().chain(s.encode_utf16().flat_map(|u| u.to_le_bytes())).collect() }

    #[test]
    fn mp3() {
        // a cover of a megabyte before the names is stepped over
        let mut b = id3(3, 0, &[frame(3, "APIC", &vec![7; 1 << 20]), frame(3, "TIT2", &utf16("Ɛyɛ dɛ")), frame(3, "TPE1", b"\0Kofi Ghanaba")]);
        b.extend([0xff, 0xfb, 0x90, 0]); b.extend(vec![0; 400_000]);
        let (t, read) = of(&b, "x.mp3");
        assert_eq!((t.title().as_str(), t.artist().as_str(), t.kind().as_str()), ("Ɛyɛ dɛ", "Kofi Ghanaba", "mp3"));
        assert!(read < 60_000, "{read}");
        let (t, _) = of(&[id3(4, 0, &[frame(4, "TPE1", "\u{3}One\0Two".as_bytes()), frame(4, "TIT2", b"\x03Song")]), vec![0xff, 0xfb, 0, 0], vec![0; 300]].concat(), "x.mp3");
        assert_eq!((t.title().as_str(), t.artist().as_str()), ("Song", "One, Two"));
        let (t, _) = of(&[id3(2, 0, &[frame(2, "TT2", b"\0Old"), frame(2, "TP1", b"\0Band")]), vec![0xff, 0xfb, 0, 0], vec![0; 300]].concat(), "x.mp3");
        assert_eq!((t.title().as_str(), t.artist().as_str()), ("Old", "Band"));
        // written with a nought after each 0xff
        let f = [frame(3, "TIT2", &utf16("Ab")), frame(3, "TPE1", b"\0Me")].concat();
        let mut loose = Vec::new();
        for v in &f { loose.push(*v); if *v == 0xff { loose.push(0); } }
        let (t, _) = of(&[id3(3, 128, &[loose]), vec![0xff, 0xfb, 0, 0], vec![0; 300]].concat(), "x.mp3");
        assert_eq!((t.title().as_str(), t.artist().as_str()), ("Ab", "Me"));
        // the old tag at the end
        let mut b = vec![0xff, 0xfb, 0x90, 0]; b.extend(vec![0; 90_000]);
        let mut v1 = b"TAG".to_vec(); v1.extend(b"Title at the end"); v1.resize(33, 0); v1.extend(b"Somebody"); v1.resize(128, 0); b.extend(v1);
        let (t, _) = of(&b, "x.mp3");
        assert_eq!((t.title().as_str(), t.artist().as_str()), ("Title at the end", "Somebody"));
    }

    #[test]
    fn names() {
        for (name, title, artist) in [("07. Ebo Taylor - Heaven.mp3", "Heaven", "Ebo Taylor"), ("01 - Love_and_Death.flac", "Love and Death", ""), ("99 Problems.mp3", "99 Problems", ""), ("3 - Simigwa.mp3", "Simigwa", ""), ("05 Kyenkyen.mp3", "Kyenkyen", ""), ("1999.mp3", "1999", ""), (".mp3", ".mp3", "")] {
            let (t, _) = of(&[0; 64], name);
            assert_eq!((t.title().as_str(), t.artist().as_str(), t.kind().as_str()), (title, artist, ""));
        }
    }

    fn vorbis(l: &[&str]) -> Vec<u8> {
        let mut b = 4u32.to_le_bytes().to_vec(); b.extend(b"test"); b.extend((l.len() as u32).to_le_bytes());
        for s in l { b.extend((s.len() as u32).to_le_bytes()); b.extend(s.as_bytes()); }
        b
    }

    #[test]
    fn flac_and_ogg() {
        let mut info = vec![0; 34]; info[10..18].copy_from_slice(&((44100u64 << 44 | 1 << 41 | 15 << 36 | 441_000).to_be_bytes()));
        let block = |k: u8, b: &[u8]| [vec![k], (b.len() as u32).to_be_bytes()[1..].to_vec(), b.to_vec()].concat();
        let c = vorbis(&["ARTIST=Osibisa", "title=Sunshine Day", "ALBUM=x", "artist=Guest"]);
        let f = [b"fLaC".to_vec(), block(0, &info), block(6, &vec![1; 200_000]), block(0x84, &c), vec![0; 5000]].concat();
        let (t, read) = of(&f, "x.flac");
        assert_eq!((t.title().as_str(), t.artist().as_str(), t.seconds()), ("Sunshine Day", "Osibisa, Guest", 10.0));
        assert!(read < 40_000);
        // the comments over several pages
        let long = vorbis(&["TITLE=Long", &format!("COVER={}", "q".repeat(70_000)), "ARTIST=After"]);
        let page = |segs: Vec<u8>, body: &[u8]| { let mut p = b"OggS".to_vec(); p.resize(26, 0); p[14] = 9; p.push(segs.len() as u8); p.extend(segs); p.extend(body); p };
        let head = [b"OpusHead".to_vec(), vec![0; 11]].concat();
        let tags = [b"OpusTags".to_vec(), long].concat();
        let mut f = page(vec![19], &head);
        for (k, c) in tags.chunks(255 * 255).enumerate() {
            let last = (k + 1) * 255 * 255 >= tags.len();
            let mut segs = vec![255u8; c.len() / 255]; if last { segs.push((c.len() % 255) as u8); }
            f.extend(page(segs, c));
        }
        f.extend(vec![0; 3000]);
        let (t, _) = of(&f, "x.opus");
        assert_eq!((t.title().as_str(), t.artist().as_str(), t.kind().as_str()), ("Long", "After", "opus"));
    }

    #[test]
    fn m4a_and_wav() {
        let atom = |k: &[u8], b: &[u8]| [(b.len() as u32 + 8).to_be_bytes().to_vec(), k.to_vec(), b.to_vec()].concat();
        let data = |s: &str| atom(b"data", &[vec![0, 0, 0, 1, 0, 0, 0, 0], s.as_bytes().to_vec()].concat());
        let list = atom(b"ilst", &[atom(b"aART", &data("The Band")), atom(b"\xa9nam", &data("Né")), atom(b"covr", &vec![0; 300_000]), atom(b"\xa9ART", &data("Singer"))].concat());
        let mut mv = vec![0; 100]; mv[12..16].copy_from_slice(&600u32.to_be_bytes()); mv[16..20].copy_from_slice(&72_000u32.to_be_bytes());
        let moov = atom(b"moov", &[atom(b"mvhd", &mv), atom(b"trak", &vec![0; 90_000]), atom(b"udta", &atom(b"meta", &[vec![0; 4], list].concat()))].concat());
        // (the sound before what says what it is)
        let f = [atom(b"ftyp", b"M4A \0\0\0\0"), atom(b"mdat", &vec![0; 2 << 20]), moov].concat();
        let (t, read) = of(&f, "x.m4a");
        assert_eq!((t.title().as_str(), t.artist().as_str(), t.seconds()), ("Né", "Singer", 120.0));
        assert!(read < 60_000, "{read}");
        let chunk = |k: &[u8], b: &[u8]| [k.to_vec(), (b.len() as u32).to_le_bytes().to_vec(), b.to_vec()].concat();
        let mut fm = vec![0; 16]; fm[8..12].copy_from_slice(&1000u32.to_le_bytes());
        let body = [b"WAVE".to_vec(), chunk(b"fmt ", &fm), chunk(b"data", &vec![0; 5000]), chunk(b"LIST", &[b"INFO".to_vec(), chunk(b"INAM", b"Wave\0\0"), chunk(b"IART", b"Me\0\0")].concat())].concat();
        let (t, _) = of(&chunk(b"RIFF", &body), "x.wav");
        assert_eq!((t.title().as_str(), t.artist().as_str(), t.seconds()), ("Wave", "Me", 5.0));
    }

    /// cut short, turned to noise or lying about its sizes: an answer, never a fault
    #[test]
    fn broken() {
        let good = [id3(3, 0, &[frame(3, "TIT2", &utf16("Aa")), frame(3, "TPE1", b"\0B")]), vec![0xff, 0xfb, 0, 0], vec![0; 600]].concat();
        let mut s = 77u32;
        for k in 0..20_000u32 {
            let mut b = good.clone();
            for head in [&b"fLaC"[..], b"OggS", b"RIFF\0\0\0\0WAVE", b"\0\0\0\x10ftypM4A \0\0\0\0"] { if k as usize % 5 == head.len() % 5 { b[..head.len()].copy_from_slice(head); } }
            for _ in 0..12 { s = crate::hash32(s.wrapping_add(k)); let at = s as usize % b.len(); b[at] = (s >> 24) as u8; }
            b.truncate(1 + s as usize % b.len());
            let (t, _) = of(&b, "y.mp3");
            assert!(!t.title().is_empty());
        }
    }
}
