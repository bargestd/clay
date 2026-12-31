use super::*;

const W: &str = r#"{"v":1,"settings":{"sky":{"haze":1}},"blocks":{"4,9":{"kerbs":{"edits":{"2":1}}}},"assets":[{"id":"a","x":1},{"id":"b","x":1},{"id":"c","x":1}]}"#;
const ME: &str = "\"me\""; const YOU: &str = "\"you\"";
fn k(p: &str) -> Vec<Step> { path_of(p) }
fn put(d: &mut Doc, by: &str, step: u32, path: &str, v: Option<&str>) -> bool { d.edit(by, step, "\"x\"", &[(k(path), v)]).is_some() }
fn now(d: &Doc) -> String { d.now.string() }

#[test]
fn text_is_as_javascript_writes_it() {
    let d = Doc::open(r#"{"a":[],"b":{},"c":[1,{"d":"x:,{\"y"}],"e":null}"#);
    assert_eq!(d.text(), "{\n \"a\": [],\n \"b\": {},\n \"c\": [\n  1,\n  {\n   \"d\": \"x:,{\\\"y\"\n  }\n ],\n \"e\": null\n}");
    let mut e = Doc::open("{}");
    assert_eq!(e.go(&[], "7"), "{\n \"savedAt\": 7\n}\n");
}
#[test]
fn numbers_as_keys_come_first() {
    let mut d = Doc::open(r#"{"settings":{"s":{"b":1,"a":2}}}"#);
    for (i, key) in ["10", "9", "x", "01"].iter().enumerate() { put(&mut d, ME, i as u32, &format!(r#"["settings","s","{key}"]"#), Some("0")); }
    assert_eq!(now(&d), r#"{"settings":{"s":{"9":0,"10":0,"b":1,"a":2,"x":0,"01":0}}}"#);
}
#[test]
fn one_step_is_one_operation() {
    let mut d = Doc::open(W);
    for v in ["2", "3", "4"] { assert!(put(&mut d, ME, 1, r#"["settings","sky"]"#, Some(&format!("{{\"haze\":{v}}}")))); }
    assert!(!put(&mut d, ME, 1, r#"["settings","sky"]"#, Some("{\"haze\":4}")));
    assert_eq!(d.log.len(), 1);
    assert_eq!(changes_text(&d.log[0].changes, false), r#"[{"path":["settings","sky","haze"],"was":1,"now":4}]"#);
    assert!(put(&mut d, ME, 1, r#"["settings","sky"]"#, Some("{\"haze\":1}")));
    assert!(d.log.is_empty() && d.changes().is_empty());
}
#[test]
fn undo_takes_back_only_your_own() {
    let mut d = Doc::open(W);
    put(&mut d, ME, 1, r#"["assets"]"#, Some(r#"[{"id":"a","x":5},{"id":"b","x":1},{"id":"c","x":1},{"id":"mine","x":1}]"#));
    put(&mut d, YOU, 1, r#"["assets"]"#, Some(r#"[{"id":"a","x":5},{"id":"b","x":7},{"id":"c","x":1},{"id":"mine","x":1},{"id":"yours","x":1}]"#));
    let (did, left) = d.turn(ME, false).unwrap();
    assert_eq!((did.len(), left), (2, 0));
    assert_eq!(now(&d), W.replace(r#"{"id":"b","x":1},{"id":"c","x":1}"#, r#"{"id":"b","x":7},{"id":"c","x":1},{"id":"yours","x":1}"#));
    assert!(d.turn(ME, false).is_none());
    // (done again: what was new goes back after what it stood after)
    assert_eq!(d.turn(ME, true).unwrap().1, 0);
    assert_eq!(part(&d.now, &k(r#"["assets"]"#)).unwrap().string(), r#"[{"id":"a","x":5},{"id":"b","x":7},{"id":"c","x":1},{"id":"mine","x":1},{"id":"yours","x":1}]"#);
    assert!(d.turn(ME, true).is_none());
}
#[test]
fn what_somebody_changed_since_stays_theirs() {
    let mut d = Doc::open(W);
    put(&mut d, ME, 1, r#"["settings","sky"]"#, Some(r#"{"haze":2,"sun":3}"#));
    put(&mut d, YOU, 1, r#"["settings","sky"]"#, Some(r#"{"haze":9,"sun":3}"#));
    let (did, left) = d.turn(ME, false).unwrap();
    assert_eq!((did.len(), left), (1, 1));
    assert_eq!(part(&d.now, &k(r#"["settings","sky"]"#)).unwrap().string(), r#"{"haze":9}"#);
}
#[test]
fn the_first_and_the_last_of_a_list() {
    // (mine empties the list and it goes; somebody else puts one in: mine come back round theirs)
    let mut d = Doc::open(W);
    put(&mut d, ME, 1, r#"["assets"]"#, None);
    assert!(part(&d.now, &k(r#"["assets"]"#)).is_none());
    put(&mut d, YOU, 1, r#"["assets"]"#, Some(r#"[{"id":"z","x":1}]"#));
    assert_eq!(d.turn(ME, false).unwrap().1, 0);
    assert_eq!(part(&d.now, &k(r#"["assets"]"#)).unwrap().string(), r#"[{"id":"a","x":1},{"id":"b","x":1},{"id":"c","x":1},{"id":"z","x":1}]"#);
    // (a list made by an edit goes with it, and a block)
    let mut e = Doc::open("{\"blocks\":{}}");
    put(&mut e, ME, 1, r#"["lights"]"#, Some(r#"[{"id":"q"}]"#));
    put(&mut e, ME, 2, r#"["blocks","1,1"]"#, Some(r#"{"walls":{"n":1},"label":"x"}"#));
    e.turn(ME, false); e.turn(ME, false);
    assert_eq!(now(&e), "{\"blocks\":{}}");
    e.turn(ME, true); e.turn(ME, true);
    assert_eq!(now(&e), r#"{"blocks":{"1,1":{"walls":{"n":1},"label":"x"}},"lights":[{"id":"q"}]}"#);
}
#[test]
fn a_new_edit_ends_what_could_be_done_again() {
    let mut d = Doc::open(W);
    put(&mut d, ME, 1, r#"["v"]"#, Some("2")); put(&mut d, ME, 2, r#"["v"]"#, Some("3"));
    d.turn(ME, false); d.turn(ME, false);
    assert_eq!(now(&d), W);
    d.turn(ME, true);
    put(&mut d, ME, 3, r#"["v"]"#, Some("9"));
    assert!(d.turn(ME, true).is_none());
    d.turn(ME, false); assert_eq!(part(&d.now, &k(r#"["v"]"#)).unwrap().string(), "2");
    d.turn(ME, false); assert_eq!(now(&d), W);
}
#[test]
fn a_save_goes_onto_what_somebody_else_saved() {
    let mut d = Doc::open(W);
    put(&mut d, ME, 1, r#"["settings","sky"]"#, Some(r#"{"haze":2}"#));
    d.begin(); d.go(&[], "1");
    d.found(&W.replace("\"v\":1", "\"v\":5"));
    let l = d.begin();
    assert!(d.clashes(l.clone()).is_empty());
    let out = d.go(&l, "1");
    put(&mut d, ME, 2, r#"["v"]"#, Some("7"));   // (edited while it goes)
    d.went();
    assert!(out.contains("\"v\": 5") && out.contains("\"haze\": 2") && d.behind());
    assert_eq!(changes_text(&d.changes(), false), r#"[{"path":["v"],"was":1,"now":7}]"#);
}

// ---- several at once
const L: &str = r#"{"v":1,"settings":{},"assets":[{"id":"a","x":1},{"id":"b","x":2}]}"#;
fn th(id: &str, x: i32, after: Option<&str>) -> Vec<Change> { changes_of(&format!(r#"[{{"path":["assets",{{"by":"id","id":"{id}"}}],"now":{{"id":"{id}","x":{x}}}{}}}]"#, after.map_or(String::new(), |a| format!(r#","after":"{a}""#)))) }
fn me(d: &mut Doc, list: &str) { d.edit("me", 1, "x", &[(path_of(r#"["assets"]"#), Some(list))]); }
fn has(d: &Doc) -> String { d.part_text(&path_of(r#"["assets"]"#)).unwrap().replace("\"id\":", "").replace("\"x\":", "").replace('"', "") }

#[test]
fn others_under_mine() {
    let mut d = Doc::open(L);
    me(&mut d, r#"[{"id":"a","x":1},{"id":"m","x":5},{"id":"b","x":2}]"#);
    let sent = d.mine();
    assert_eq!(sent.len(), 1);
    // theirs is put in the same place first; mine comes back after it: one order everywhere, and nothing left to send
    d.hear("k", 1, "x", &th("t", 7, Some("a")), false);
    d.hear("me", 1, "x", &sent, true);
    assert_eq!(has(&d), "[{a,1},{m,5},{t,7},{b,2}]");
    assert!(d.mine().is_empty());
    // moved on while the last was on its way: that stays, and is what is sent next
    me(&mut d, r#"[{"id":"a","x":1},{"id":"m","x":6},{"id":"t","x":7},{"id":"b","x":2}]"#);
    let sent = d.mine();
    me(&mut d, r#"[{"id":"a","x":1},{"id":"m","x":5},{"id":"t","x":7},{"id":"b","x":2}]"#);
    d.hear("me", 2, "x", &sent, true);
    assert_eq!((has(&d).contains("{m,5}"), d.mine().len()), (true, 1));
}
#[test]
fn refused_and_away() {
    let mut d = Doc::open(L);
    me(&mut d, r#"[{"id":"a","x":9},{"id":"c","x":3}]"#);
    let l: Vec<Change> = d.mine().into_iter().filter(|c| c.now.is_none() || c.was.is_some()).collect();
    d.back(&l);
    assert_eq!(has(&d), "[{a,1},{c,3},{b,2}]");
    d.whole(r#"{"v":1,"settings":{},"assets":[{"id":"z","x":0},{"id":"a","x":4},{"id":"b","x":2}]}"#);
    assert_eq!((has(&d).as_str(), d.mine().len()), ("[{z,0},{a,4},{c,3},{b,2}]", 1));
    // only the order: another's change is not put back by it
    me(&mut d, r#"[{"id":"b","x":2},{"id":"a","x":4},{"id":"z","x":0},{"id":"c","x":3}]"#);
    d.hear("k", 1, "x", &th("a", 8, None), false);
    assert!(has(&d).contains("{a,8}"));
    // a row that writes a field another way is nobody's edit, until somebody changes it
    let mut d = Doc::open(L);
    me(&mut d, r#"[{"id":"a","x":1,"y":0},{"id":"b","x":2}]"#);
    d.quiet(&[]);
    assert!(d.mine().is_empty());
    me(&mut d, r#"[{"id":"a","x":3,"y":0},{"id":"b","x":2}]"#);
    assert_eq!(d.mine().len(), 1);
}
