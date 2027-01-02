//! The browser's side of it (src/data/doc.ts): everything goes over as JSON text.
use crate::change::*;
use crate::tree::*;
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub struct Doc(crate::Doc);

#[wasm_bindgen]
impl Doc {
    /** `text`: the file's data as JSON.stringify writes it */
    #[wasm_bindgen(constructor)]
    pub fn new(text: &str) -> Doc { Doc(crate::Doc::open(text)) }
    /** `parts`: a list of [path, value], or [path] for what is gone. Whether anything changed */
    pub fn edit(&mut self, by: &str, step: u32, label: &str, parts: &str) -> bool {
        let l: Vec<_> = items(parts).unwrap_or_default().into_iter().filter_map(|p| { let p = items(p)?; Some((path_of(p[0]), p.get(1).copied())) }).collect();
        self.0.edit(by, step, label, &l).is_some()
    }
    pub fn take(&mut self, by: &str, step: u32, label: &str, changes: &str) { self.0.take(by, step, label, &changes_of(changes)); }
    /** {"did": changes, "left": how many}, or nothing to do */
    pub fn turn(&mut self, by: &str, again: bool) -> Option<String> {
        self.0.turn(by, again).map(|(l, left)| format!("{{\"did\":{},\"left\":{}}}", changes_text(&l, true), left))
    }
    pub fn changes(&self) -> String { changes_text(&self.0.changes(), false) }
    pub fn untouched(&mut self) { self.0.untouched(); }
    pub fn clashes(&self, changes: &str) -> String { changes_text(&self.0.clashes(changes_of(changes)), false) }
    pub fn found(&mut self, text: &str) { self.0.found(text); }
    #[wasm_bindgen(getter)]
    pub fn behind(&self) -> bool { self.0.behind() }
    pub fn begin(&mut self) -> String { changes_text(&self.0.begin(), false) }
    pub fn go(&mut self, changes: &str, saved_at: &str) -> String { self.0.go(&changes_of(changes), saved_at) }
    pub fn went(&mut self) { self.0.went(); }
    pub fn stop(&mut self) { self.0.stop(); }
    pub fn settled(&mut self) { self.0.settled(); }
    // (several at once: ../lib.rs)
    pub fn mine(&self) -> String { changes_text(&self.0.mine(), true) }
    pub fn hear(&mut self, by: &str, step: u32, label: &str, changes: &str, own: bool) { self.0.hear(by, step, label, &changes_of(changes), own); }
    pub fn whole(&mut self, text: &str) { self.0.whole(text); }
    pub fn back(&mut self, changes: &str) { self.0.back(&changes_of(changes)); }
    pub fn quiet(&mut self, keep: &str) { self.0.quiet(&changes_of(keep)); }
    pub fn text(&self) -> String { self.0.text() }
    pub fn part(&self, path: &str) -> Option<String> { self.0.part_text(&path_of(path)) }
    /** the operations since one of them, in order */
    pub fn ops(&self, after: u32) -> String { format!("[{}]", self.0.ops(after).map(|o| o.text()).collect::<Vec<_>>().join(",")) }
}

/** prefabs (../prefab.rs; src/prefab): the world's masters, and its copies laid out */
#[wasm_bindgen]
pub struct Prefabs(crate::prefab::Prefabs);
#[wasm_bindgen]
impl Prefabs {
    #[wasm_bindgen(constructor)]
    pub fn new(masters: &str) -> Prefabs { Prefabs(crate::prefab::Prefabs::new(masters)) }
    pub fn set(&mut self, id: &str, master: Option<String>) { self.0.set(id, master.as_deref()); }
    /** a list of copies: {"lists":{list:[records]},"bad":[[copy,why]],"asleep":[[copy,piece]]} */
    pub fn lay(&mut self, copies: &str) -> String { crate::prefab::laid_text(&mut self.0, copies) }
    pub fn own(&mut self, copy: &str, piece: &str, now: &str) -> Option<String> { self.0.own(copy, piece, now) }
    pub fn within(&self, id: &str) -> Vec<String> { self.0.within(id) }
    pub fn loops(&self, outer: &str, inner: &str) -> bool { self.0.loops(outer, inner) }
    pub fn local(copy: &str, list: &str, now: &str) -> String { crate::prefab::Prefabs::local(copy, list, now) }
}
