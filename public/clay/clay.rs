//! What a script written in Rust uses: `use clay::*;`. Clay builds the script to WebAssembly when it is saved, and it runs beside those in
//! JavaScript, put on things in the same way. Worth it where a script works on many things at once, or has a lot to work out.
//!
//! What crosses between Clay and a script is below, under "the boundary": numbers, and places in the script's own memory. Nothing in it is of
//! the web, so that the same script can be built for another platform.
#![allow(clippy::missing_safety_doc, static_mut_refs)]

/** where something is, and how. Read before `update`, and shown after it */
#[repr(C)]
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Place {
    /** metres east and north of the world's middle */
    pub x: f64,
    pub y: f64,
    /** metres above the ground */
    pub z: f64,
    /** which way it is turned: degrees, against the clock */
    pub turn: f64,
    /** 1 is the size it was placed at */
    pub size: f64,
    /** 1 when it is shown, 0 when it is not */
    pub shown: f64,
}
impl Place {
    /** metres along the ground */
    pub fn distance_to(&self, o: &Place) -> f64 { (self.x - o.x).hypot(self.y - o.y) }
}

/** many things at once. `read` them, work on `at`, `write` them back: two crossings, however many there are */
pub struct Things { ids: Vec<u32>, pub at: Vec<Place> }
impl Things {
    pub fn len(&self) -> usize { self.ids.len() }
    pub fn is_empty(&self) -> bool { self.ids.is_empty() }
    pub fn read(&mut self) { unsafe { raw::read(self.ids.as_ptr(), self.ids.len(), self.at.as_mut_ptr()) } }
    pub fn write(&self) { unsafe { raw::write(self.ids.as_ptr(), self.ids.len(), self.at.as_ptr()) } }
}
impl std::fmt::Debug for Things { fn fmt(&self, f: &mut std::fmt::Formatter) -> std::fmt::Result { write!(f, "{} things", self.len()) } }

/** the block or the area a script is on, for one that ends in `block!` or `area!`: its middle, and how wide it is, in metres */
#[repr(C)]
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Block { pub x: f64, pub y: f64, pub side: f64 }

/** what a script is given: the thing it is on, what was set for it, and the world */
pub struct Me {
    /** the thing it is on */
    pub thing: Place,
    /** or the block, or the area */
    pub block: Block,
    on_block: bool,
    was: Place,
    id: u32,
    set: Vec<(String, Value)>,
}
enum Value { Number(f64), Text(String) }
impl Me {
    /** a number set under Properties (a yes is 1) */
    pub fn number(&self, name: &str) -> f64 { match self.value(name) { Value::Number(n) => *n, _ => panic!("“{name}” is not a number") } }
    pub fn yes(&self, name: &str) -> bool { self.number(name) != 0.0 }
    /** a text, a colour or a choice */
    pub fn text(&self, name: &str) -> &str { match self.value(name) { Value::Text(t) => t, _ => panic!("“{name}” is not a text") } }
    fn value(&self, name: &str) -> &Value { match self.set.iter().find(|p| p.0 == name) { Some(p) => &p.1, None => panic!("nothing called “{name}” is in props()") } }

    /** all things of that name, or everything (""), as they stand */
    pub fn find(&self, name: &str) -> Things { Self::those(|to, room| unsafe { raw::find(name.as_ptr(), name.len(), to, room) }) }
    /** those of them that stand in the block or the area this is on */
    pub fn inside(&self, name: &str) -> Things { assert!(self.on_block, "only a script for a block or an area has an inside"); Self::those(|to, room| unsafe { raw::inside(self.id, name.as_ptr(), name.len(), to, room) }) }
    fn those(ask: impl Fn(*mut u32, usize) -> usize) -> Things {
        let mut ids = vec![0; ask(std::ptr::null_mut(), 0)];
        let n = ask(ids.as_mut_ptr(), ids.len());
        ids.truncate(n);
        let mut t = Things { at: vec![Place::default(); ids.len()], ids };
        t.read();
        t
    }
    /** seconds since Play was pressed */
    pub fn time(&self) -> f64 { now()[0] }
    /** the hour of the day, 0 to 24 */
    pub fn hour(&self) -> f64 { now()[1] }
    /** whoever plays: where they look from */
    pub fn player(&self) -> Place { let n = now(); Place { x: n[2], y: n[3], z: n[4], size: 1.0, shown: 1.0, turn: 0.0 } }
    /** the picture shakes, and the gamepad with it: 0.3 is a knock, 1 a blast */
    pub fn shake(&self, strength: f64) { unsafe { raw::shake(strength) } }
    /** a line on the screen */
    pub fn say(&self, text: &str, seconds: f64) { unsafe { raw::say(text.as_ptr(), text.len(), seconds) } }
    /** to every script that hears `event`, with a number */
    pub fn send(&self, event: &str, data: f64) { unsafe { raw::send(event.as_ptr(), event.len(), data) } }
    /** a light by its name: 1 is as bright as it was made, 0 is off */
    pub fn light(&self, name: &str, power: f64) { unsafe { raw::light(name.as_ptr(), name.len(), power) } }

    fn look(&mut self) { if self.on_block { return; } unsafe { raw::read(&self.id, 1, &mut self.thing) } self.was = self.thing; }
    fn show(&mut self) { if self.thing != self.was { unsafe { raw::write(&self.id, 1, &self.thing) } self.was = self.thing; } }
}
fn now() -> [f64; 5] { let mut n = [0.0; 5]; unsafe { raw::now(n.as_mut_ptr()) } n }

/** a script, for a thing or for a block. Only `start` has to be written. With `#[derive(Debug)]` over its struct, what it holds shows in Clay
 *  while it plays */
pub trait Script: Sized {
    /** what can be set under Properties */
    fn props() -> Vec<Prop> { vec![] }
    /** the events it hears: "bell"; and "near 3", when the player comes within 3 metres and when they go: "player:near", "player:far" */
    fn hears() -> Vec<&'static str> { vec![] }
    /** once, when Play is pressed */
    fn start(me: &mut Me) -> Self;
    /** before every picture; `dt` is the seconds since the last one */
    fn update(&mut self, _me: &mut Me, _dt: f64) {}
    /** something it hears was sent. One for an area hears "enter" and "leave" without asking: 1 is whoever plays, 0 anybody else it notices */
    fn heard(&mut self, _me: &mut Me, _event: &str, _data: f64) {}
    /** when Play ends, or it is taken off */
    fn stop(&mut self, _me: &mut Me) {}
    /** what it holds, kept while a new version takes its place, */
    fn save(&self) -> Vec<f64> { vec![] }
    /** and given to the new one, after its `start`. Not called where nothing was saved */
    fn load(&mut self, _kept: &[f64]) {}
}

pub struct Prop { name: &'static str, kind: &'static str, start: String, more: String }
pub fn number(name: &'static str, start: f64) -> Prop { Prop { name, kind: "number", start: num(start), more: String::new() } }
pub fn text(name: &'static str, start: &str) -> Prop { Prop { name, kind: "text", start: quote(start), more: String::new() } }
pub fn yes(name: &'static str, start: bool) -> Prop { Prop { name, kind: "yes", start: start.to_string(), more: String::new() } }
/** "#rrggbb" */
pub fn color(name: &'static str, start: &str) -> Prop { Prop { name, kind: "color", start: quote(start), more: String::new() } }
pub fn choice(name: &'static str, start: &str, of: &[&str]) -> Prop { Prop { name, kind: "choice", start: quote(start), more: format!(",\"list\":[{}]", of.iter().map(|t| quote(t)).collect::<Vec<_>>().join(",")) } }
impl Prop {
    fn with(mut self, k: &str, v: String) -> Prop { self.more.push_str(&format!(",\"{k}\":{v}")); self }
    pub fn range(self, min: f64, max: f64) -> Prop { self.with("min", num(min)).with("max", num(max)) }
    pub fn step(self, by: f64) -> Prop { self.with("step", num(by)) }
    pub fn unit(self, t: &str) -> Prop { self.with("unit", quote(t)) }
    pub fn label(self, t: &str) -> Prop { self.with("label", quote(t)) }
    pub fn hint(self, t: &str) -> Prop { self.with("hint", quote(t)) }
}
fn num(v: f64) -> String { if v.is_finite() { v.to_string() } else { "0".into() } }
fn quote(t: &str) -> String {
    let mut o = String::from('"');
    for c in t.chars() { match c { '"' | '\\' => { o.push('\\'); o.push(c); } c if (c as u32) < 32 => o.push_str(&format!("\\u{:04x}", c as u32)), c => o.push(c) } }
    o + "\""
}

/** a line in the Console, written as println! is */
#[macro_export]
macro_rules! log { ($($a:tt)*) => { $crate::log_line(&format!($($a)*), line!()) }; }
pub fn log_line(t: &str, line: u32) { unsafe { raw::log(t.as_ptr(), t.len(), line) } }

// ---- the boundary, version 1 ----
// Asked of Clay:
mod raw {
    use super::Place;
    #[cfg_attr(target_family = "wasm", link(wasm_import_module = "clay"))]
    extern "C" {
        #[link_name = "clay_shake"] pub fn shake(strength: f64);
        #[link_name = "clay_say"] pub fn say(t: *const u8, n: usize, seconds: f64);
        #[link_name = "clay_log"] pub fn log(t: *const u8, n: usize, line: u32);
        /** the script is about to stop for this */
        #[link_name = "clay_fail"] pub fn fail(t: *const u8, n: usize, line: u32);
        /** how many things of that name there are; the first `room` of them are written */
        #[link_name = "clay_find"] pub fn find(t: *const u8, n: usize, to: *mut u32, room: usize) -> usize;
        #[link_name = "clay_read"] pub fn read(ids: *const u32, n: usize, to: *mut Place);
        #[link_name = "clay_write"] pub fn write(ids: *const u32, n: usize, from: *const Place);
        /** time, hour, and the player's x, y and z */
        #[link_name = "clay_now"] pub fn now(to: *mut f64);
        #[link_name = "clay_send"] pub fn send(t: *const u8, n: usize, data: f64);
        #[link_name = "clay_light"] pub fn light(t: *const u8, n: usize, power: f64);
        /** of a block, for those on one: its middle and its side; and as clay_find, those that stand in it */
        #[link_name = "clay_ground"] pub fn ground(block: u32, to: *mut super::Block);
        #[link_name = "clay_inside"] pub fn inside(block: u32, t: *const u8, n: usize, to: *mut u32, room: usize) -> usize;
    }
}
/** a place in the script's memory and how much is there */
#[repr(C)]
pub struct Span { at: *const u8, n: usize }
static mut SPAN: Span = Span { at: std::ptr::null(), n: 0 };
static mut KEPT: Vec<u8> = Vec::new();
static mut ROOM: Vec<f64> = Vec::new();
fn give(b: Vec<u8>) -> *const Span { unsafe { KEPT = b; SPAN = Span { at: KEPT.as_ptr(), n: KEPT.len() }; &raw const SPAN } }

/** what it holds, in words: each field's name and what is in it, parted as what is set is. From its Debug, if it has one */
pub struct Look<'a, T>(pub &'a T);
pub trait Told { fn told(&self) -> String; }
pub trait Untold { fn told(&self) -> String; }
impl<T> Untold for &Look<'_, T> { fn told(&self) -> String { String::new() } }
impl<T: std::fmt::Debug> Told for Look<'_, T> {
    fn told(&self) -> String {
        // (a long list is not written to its end)
        struct Some_(String);
        impl std::fmt::Write for Some_ { fn write_str(&mut self, t: &str) -> std::fmt::Result { self.0.push_str(t); if self.0.len() > 1 << 16 { Err(std::fmt::Error) } else { Ok(()) } } }
        let mut all = Some_(String::new()); let _ = std::fmt::Write::write_fmt(&mut all, format_args!("{:?}", self.0));
        fields(&all.0).iter().map(|(k, v)| format!("{k}\u{1f}{v}")).collect::<Vec<_>>().join("\u{1e}")
    }
}
/** `Name { a: 1, b: [2, 3] }` or `Name(1, 2)`: its parts, each cut short */
fn fields(t: &str) -> Vec<(String, String)> {
    let Some(at) = t.find(['{', '(']) else { return vec![] };
    let (named, mut out, mut now, mut deep, mut quoted, mut last) = (t.as_bytes()[at] == b'{', vec![], String::new(), 0, None, ' ');
    let mut end = |now: &mut String| { let p = now.trim(); if !p.is_empty() { let (k, v) = if named { p.split_once(": ").unwrap_or((p, "")) } else { ("", p) }; out.push((if named { k.to_string() } else { out.len().to_string() }, if v.chars().count() > 80 { v.chars().take(80).collect::<String>() + "…" } else { v.into() })); } now.clear(); };
    for c in t[at + 1..].chars() {
        match (quoted, c) {
            (Some(q), _) => { if c == q && last != '\\' { quoted = None; } last = if last == '\\' { ' ' } else { c }; }
            (None, '"' | '\'') => { quoted = Some(c); last = ' '; }
            (None, '{' | '[' | '(') => deep += 1,
            (None, '}' | ']' | ')') => { deep -= 1; if deep < 0 { break; } }
            (None, ',') if deep == 0 => { end(&mut now); continue; }
            _ => {}
        }
        now.push(c);
    }
    end(&mut now);
    out
}

/** what `script!`, `block!`, `area!` and `game!` make the exports of (ON: 0 to 3, what it is put on). One script of a file runs on each thing it is on, all in one memory */
pub struct All<T, const ON: u8>(pub Vec<Option<(Me, T)>>);
#[doc(hidden)]
impl<T: Script, const ON: u8> All<T, ON> {
    pub fn room(n: usize) -> *mut f64 { unsafe { if ROOM.len() < n.div_ceil(8) { ROOM.resize(n.div_ceil(8), 0.0); } ROOM.as_mut_ptr() } }
    fn told(n: usize) -> String { unsafe { String::from_utf8_lossy(std::slice::from_raw_parts(ROOM.as_ptr() as *const u8, n)).into_owned() } }
    pub fn about(name: &str) -> *const Span {
        std::panic::set_hook(Box::new(|p| {
            let t = p.payload().downcast_ref::<&str>().map(|s| s.to_string()).or_else(|| p.payload().downcast_ref::<String>().cloned()).unwrap_or("it stopped".into());
            // (a line of the script's own, not of this file or of Rust's)
            let line = p.location().filter(|l| l.file() != "clay.rs" && !l.file().contains('/')).map_or(0, |l| l.line());
            unsafe { raw::fail(t.as_ptr(), t.len(), line) }
        }));
        let p = T::props().iter().map(|p| format!("{}:{{\"type\":\"{}\",\"start\":{}{}}}", quote(p.name), p.kind, p.start, p.more)).collect::<Vec<_>>().join(",");
        // (NightMarket is put on a block as nightMarket)
        let mut n = name.chars(); let block = if ON > 0 { format!(",\"block\":{}{}", quote(&n.next().into_iter().flat_map(char::to_lowercase).chain(n).collect::<String>()), ["", "", ",\"for\":\"area\"", ",\"for\":\"game\""][ON as usize]) } else { String::new() };
        give(format!("{{\"props\":{{{p}}},\"hears\":[{}]{block}}}", T::hears().iter().map(|t| quote(t)).collect::<Vec<_>>().join(",")).into_bytes())
    }
    /** what is set was put in the room first: name, kind (n or t) and value, parted by 0x1f, one from the next by 0x1e */
    pub fn start(&mut self, id: u32, n: usize) -> u32 {
        let set = Self::told(n).split('\u{1e}').filter_map(|l| { let mut p = l.splitn(3, '\u{1f}'); let (k, t, v) = (p.next()?, p.next()?, p.next()?); Some((k.to_string(), if t == "n" { Value::Number(v.parse().unwrap_or(0.0)) } else { Value::Text(v.into()) })) }).collect();
        let mut me = Me { thing: Place::default(), block: Block::default(), on_block: ON > 0, was: Place::default(), id, set };
        if ON > 0 { unsafe { raw::ground(id, &mut me.block) } }
        me.look();
        let it = T::start(&mut me);
        me.show();
        let at = self.0.iter().position(Option::is_none).unwrap_or(self.0.len());
        if at == self.0.len() { self.0.push(None); }
        self.0[at] = Some((me, it));
        at as u32
    }
    fn with(&mut self, at: u32, f: impl FnOnce(&mut Me, &mut T)) { if let Some(Some((me, it))) = self.0.get_mut(at as usize) { me.look(); f(me, it); me.show(); } }
    pub fn update(&mut self, at: u32, dt: f64) { self.with(at, |me, it| it.update(me, dt)); }
    pub fn heard(&mut self, at: u32, n: usize, data: f64) { let e = Self::told(n); self.with(at, |me, it| it.heard(me, &e, data)); }
    pub fn stop(&mut self, at: u32) { self.with(at, |me, it| it.stop(me)); if let Some(x) = self.0.get_mut(at as usize) { *x = None; } }
    pub fn save(&self, at: u32) -> *const Span { give(self.0.get(at as usize).and_then(Option::as_ref).map_or(vec![], |x| x.1.save().iter().flat_map(|v| v.to_le_bytes()).collect())) }
    pub fn load(&mut self, at: u32, n: usize) { let l = unsafe { ROOM[..n].to_vec() }; self.with(at, |_, it| it.load(&l)); }
    pub fn values(&self, at: u32, f: fn(&T) -> String) -> *const Span { give(self.0.get(at as usize).and_then(Option::as_ref).map_or(vec![], |x| f(&x.1).into_bytes())) }
}
/** at the end of the file: `script!(Spin);` */
#[macro_export]
macro_rules! script { ($t:ty) => { $crate::clay_gives!($t, 0); }; }
/** or, for a script that is put on a block: `block!(NightMarket);` */
#[macro_export]
macro_rules! block { ($t:ty) => { $crate::clay_gives!($t, 1); }; }
/** or on an area, which is told who comes in and who goes out: `area!(Welcome);` */
#[macro_export]
macro_rules! area { ($t:ty) => { $crate::clay_gives!($t, 2); }; }
/** or on the whole game: `game!(Rules);` */
#[macro_export]
macro_rules! game { ($t:ty) => { $crate::clay_gives!($t, 3); }; }
#[doc(hidden)]
#[macro_export]
macro_rules! clay_gives {
    ($t:ty, $on:literal) => {
        static mut CLAY_ALL: $crate::All<$t, $on> = $crate::All(Vec::new());
        #[allow(static_mut_refs)]
        mod clay_exports {
            use super::*;
            #[no_mangle] pub extern "C" fn clay_version() -> u32 { 1 }
            #[no_mangle] pub extern "C" fn clay_room(n: usize) -> *mut f64 { $crate::All::<$t, $on>::room(n) }
            #[no_mangle] pub extern "C" fn clay_about() -> *const $crate::Span { $crate::All::<$t, $on>::about(stringify!($t)) }
            #[no_mangle] pub extern "C" fn clay_start(id: u32, n: usize) -> u32 { unsafe { CLAY_ALL.start(id, n) } }
            #[no_mangle] pub extern "C" fn clay_update(at: u32, dt: f64) { unsafe { CLAY_ALL.update(at, dt) } }
            #[no_mangle] pub extern "C" fn clay_heard(at: u32, n: usize, data: f64) { unsafe { CLAY_ALL.heard(at, n, data) } }
            #[no_mangle] pub extern "C" fn clay_stop(at: u32) { unsafe { CLAY_ALL.stop(at) } }
            #[no_mangle] pub extern "C" fn clay_save(at: u32) -> *const $crate::Span { unsafe { CLAY_ALL.save(at) } }
            #[no_mangle] pub extern "C" fn clay_load(at: u32, n: usize) { unsafe { CLAY_ALL.load(at, n) } }
            /** only asked while somebody looks at what it holds. One built before it was there has none */
            #[no_mangle] pub extern "C" fn clay_values(at: u32) -> *const $crate::Span { #[allow(unused_imports)] use $crate::{Told, Untold}; unsafe { CLAY_ALL.values(at, |it| (&$crate::Look(it)).told()) } }
        }
    };
}
