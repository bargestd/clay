use super::*;
use Role::*;

// (blocks of 100 m, ten each way: "block:5,5" has 0,0 at its corner)
const W: &str = r#"{"v":1,"settings":{"sky":{"haze":1}},"blocks":{"5,5":{"kerbs":{"a":1}}},"assets":[{"id":"hut","x":10,"y":10},{"id":"tree","x":110,"y":10}],"bridges":[{"id":"long","nodes":[{"x":10,"y":50},{"x":90,"y":50}]}]}"#;
fn room() -> Room {
    let mut r = Room::new(Grid::round_middle(100.0, 10, 10), W);
    for (id, role) in [("ama", Builder), ("kofi", Builder), ("esi", Admin), ("yaw", Viewer)] { r.join(0, id, id, role); }
    r
}
fn ch(path: &str, now: Option<&str>) -> Vec<Change> { changes_of(&format!(r#"[{{"path":{path}{}}}]"#, now.map_or(String::new(), |n| format!(",\"now\":{n}")))) }
fn asset(id: &str, x: i32) -> Vec<Change> { ch(&format!(r#"["assets",{{"by":"id","id":"{id}"}}]"#), Some(&format!(r#"{{"id":"{id}","x":{x},"y":10}}"#))) }
fn bridge(to: i32) -> Vec<Change> { ch(r#"["bridges",{"by":"id","id":"long"}]"#, Some(&format!(r#"{{"id":"long","nodes":[{{"x":10,"y":50}},{{"x":{to},"y":50}}]}}"#))) }
fn go(r: &mut Room, at: i64, who: &str, c: Vec<Change>) -> Result<Went, No> { r.edit(at, who, at as u32, "x", c, &[]) }
fn held(r: &Room, text: &str) -> bool { r.doc.held().string().contains(text) }
fn b(s: &str) -> Vec<String> { vec![format!("block:{s}")] }

#[test]
fn what_owns_a_change() {
    let r = room();
    let k = |c: Vec<Change>| { let a = asks(&r.grid, r.doc.held(), &c); (a.keys.into_iter().collect::<Vec<_>>().join(" "), a.into.into_iter().collect::<Vec<_>>().join(" ")) };
    assert_eq!(k(asset("hut", 20)), ("block:5,5".into(), "".into()));
    assert_eq!(k(asset("hut", 120)), ("block:5,5 block:6,5".into(), "".into()));
    assert_eq!(k(ch(r#"["assets",{"by":"id","id":"tree"}]"#, None)), ("block:6,5".into(), "".into()));
    assert_eq!(k(ch(r#"["blocks","5,5","kerbs"]"#, Some("{}"))), ("block:5,5".into(), "".into()));
    assert_eq!(k(ch(r#"["settings","sky","haze"]"#, Some("2"))), ("settings:sky".into(), "".into()));
    assert_eq!(k(bridge(190)), ("bridges:long".into(), "block:6,5".into()));
    assert_eq!(k(bridge(50)), ("bridges:long".into(), "".into()));
    // a whole list given at once asks for what differs in it, and for the list when only its order does
    assert_eq!(k(ch(r#"["assets"]"#, Some(r#"[{"id":"hut","x":10,"y":10},{"id":"tree","x":115,"y":10}]"#))).0, "block:6,5");
    assert_eq!(k(ch(r#"["assets"]"#, Some(r#"[{"id":"tree","x":110,"y":10},{"id":"hut","x":10,"y":10}]"#))).0, "all:assets");
    // one light, not all of them; the first of a list, and the mark that comes with it
    let light = |x: i32| format!(r#"{{"id":"l1","at_m":[{x},10,3]}}"#);
    assert_eq!(k(ch(r#"["lights"]"#, Some(&format!(r#"{{"version":1,"lights":[{}],"models":{{}}}}"#, light(10))))).0, "block:5,5");
    assert_eq!(k(ch(r#"["lights","lights",{"by":"id","id":"l1"}]"#, Some(&light(110)))).0, "block:6,5");
    assert_eq!(k(ch(r#"["lights","version"]"#, Some("1"))).0, "");
    assert_eq!(k(ch(r#"["layers","parents","asset:hut"]"#, Some(r#""group_1""#))).0, "layers:asset:hut");
}
#[test]
fn first_edit_claims_and_others_are_refused() {
    let mut r = room();
    assert!(matches!(go(&mut r, 1, "ama", asset("hut", 20)), Ok(Went::In { claimed, .. }) if claimed == [("block:5,5".into(), 1)]));
    assert_eq!(go(&mut r, 2, "kofi", asset("hut", 30)), Err(No::Held { key: "block:5,5".into(), by: "ama".into() }));
    assert!(held(&r, r#""x":20"#) && !held(&r, r#""x":30"#));
    assert_eq!((r.drafts.len(), r.drafts[0].by.as_str()), (1, "kofi"));
    // into a block somebody holds: nothing of it goes in, and the free one it came from is not claimed on the way
    assert!(go(&mut r, 3, "kofi", asset("tree", 40)).is_err() && r.holder("block:6,5").is_none());
    assert_eq!(go(&mut r, 4, "yaw", asset("tree", 111)), Err(No::MayNot));
    assert_eq!(go(&mut r, 4, "nobody", asset("tree", 111)), Err(No::Unknown));
}
#[test]
fn all_or_none() {
    let mut r = room();
    r.claim(1, "ama", &b("1,1")).unwrap();
    assert!(r.claim(2, "kofi", &["block:0,0".into(), "block:1,1".into()]).is_err() && r.holder("block:0,0").is_none());
}
#[test]
fn forced_and_late() {
    let mut r = room();
    let n = r.claim(1, "ama", &b("5,5")).unwrap();
    assert_eq!(r.release(2, "kofi", "block:5,5"), Err(No::Held { key: "block:5,5".into(), by: "ama".into() }));
    r.release(3, "esi", "block:5,5").unwrap();
    // made before she heard of it: refused though the block is free, and kept
    assert_eq!(r.edit(4, "ama", 1, "x", asset("hut", 20), &n), Err(No::Late { key: "block:5,5".into() }));
    assert_eq!(r.drafts.len(), 1);
    assert_eq!(r.history.back().unwrap(), &Note { at: 3, who: "esi".into(), did: Did::Forced, key: "block:5,5".into(), other: Some("ama".into()) });
    r.hand(5, "esi", "block:5,5", "kofi").unwrap();
    assert_eq!(r.holder("block:5,5"), Some("kofi"));
    assert!(r.hand(6, "kofi", "block:5,5", "yaw").is_err());
}
#[test]
fn half_an_hour_away() {
    let mut r = room();
    r.claim(0, "ama", &b("5,5")).unwrap();
    assert!(r.claim(AWAY * 3, "kofi", &b("5,5")).is_err(), "she is here, however long ago she did anything");
    r.leave(1000, "ama");
    assert!(r.claim(1000 + AWAY - 1, "kofi", &b("5,5")).is_err());
    assert!(go(&mut r, 1000 + AWAY, "kofi", asset("hut", 20)).is_err(), "an edit does not take it");
    assert!(r.claim(1000 + AWAY, "kofi", &b("5,5")).is_ok());
    assert_eq!(r.history.back().unwrap().did, Did::Took);
}
#[test]
fn a_line_into_somebodys_block_waits() {
    let mut r = room();
    r.claim(1, "kofi", &b("6,5")).unwrap();
    let Ok(Went::Waits { id, on }) = go(&mut r, 2, "ama", bridge(190)) else { panic!() };
    assert!(on == ["kofi"] && !held(&r, "190"));
    assert_eq!(r.answer(3, "ama", id, true), Err(No::MayNot));
    assert!(r.answer(3, "kofi", id, true).unwrap().is_some() && held(&r, "190") && r.proposals.is_empty());
    // in that block already: it is worked on freely
    assert!(matches!(go(&mut r, 4, "ama", bridge(180)), Ok(Went::In { .. })));
}
#[test]
fn sent_back_and_let_go() {
    let mut r = room();
    r.claim(1, "kofi", &b("6,5")).unwrap();
    let Ok(Went::Waits { id, .. }) = go(&mut r, 2, "ama", bridge(190)) else { panic!() };
    r.answer(3, "kofi", id, false).unwrap();
    assert!(!held(&r, "190") && r.drafts.len() == 1);
    // the block let go of while it waits: nobody is left to ask
    go(&mut r, 4, "ama", bridge(190)).unwrap();
    r.release(5, "kofi", "block:6,5").unwrap();
    assert!(held(&r, "190") && r.proposals.is_empty());
}
#[test]
fn a_proposals_own_thing_taken() {
    let mut r = room();
    r.claim(1, "kofi", &b("6,5")).unwrap();
    go(&mut r, 2, "ama", bridge(190)).unwrap();
    r.release(3, "esi", "bridges:long").unwrap();
    assert!(!held(&r, "190") && r.proposals.is_empty() && r.drafts[0].by == "ama");
}
#[test]
fn everyone_ends_with_the_same() {
    // three at once for a while, at random: somebody who only heard what was told holds what the room holds
    let mut r = room();
    let (mut copy, mut at, mut seed) = (Doc::open(W), 0, 7u32);
    let mut dice = |n: u32| { seed ^= seed << 13; seed ^= seed >> 17; seed ^= seed << 5; seed % n };
    let (mut went, mut refused) = (0, 0);
    for t in 1..4000 {
        let who = ["ama", "kofi", "esi"][dice(3) as usize];
        match dice(12) {
            0 => { let k: Vec<String> = r.claims.iter().filter(|c| c.1.holder.as_deref() == Some(who)).map(|c| c.0.clone()).collect(); for k in k { let _ = r.release(t, who, &k); } }
            1 => if let Some(id) = r.proposals.first().map(|p| p.id) { let _ = r.answer(t, who, id, dice(2) == 0); },
            2 | 3 => { let _ = go(&mut r, t, who, bridge(dice(480) as i32 + 1)); }
            4 => { let _ = go(&mut r, t, who, ch(&format!(r#"["assets",{{"by":"id","id":"n{}"}}]"#, dice(9)), None)); }
            _ => { let c = asset(&format!("n{}", dice(9)), dice(500) as i32); match go(&mut r, t, who, c) { Ok(_) => went += 1, Err(_) => refused += 1 } }
        }
        if dice(5) == 0 {
            for (n, e) in r.since(at).unwrap() { at = *n; if let Told::Edit { by, step, label, changes } = e { copy.take(&text(by), *step, &text(label), &changes_of(&changes_text(changes, true))); } }
        }
    }
    for (_, e) in r.since(at).unwrap() { if let Told::Edit { by, step, label, changes } = e { copy.take(&text(by), *step, &text(label), changes); } }
    assert_eq!(copy.held().string(), r.doc.held().string());
    assert!(went > 200 && refused > 200, "{went} {refused}");
    assert!(r.since(r.at() + 1).is_none());
}

/** three pages, each with its own copy: what they do is seen there at once, sent one post at a time, and heard back late, in the room's
 *  order. When all is quiet every copy is the room's, whatever was refused on the way */
#[test]
fn pages_end_as_the_room() {
    struct Page { who: &'static str, doc: Doc, n: u64, sent: Option<(Vec<Change>, Option<u64>)> }
    let mut seed = 7u64;
    let mut rnd = |n: u64| { seed ^= seed << 13; seed ^= seed >> 7; seed ^= seed << 17; seed % n };
    let (mut refused, mut went) = (0, 0);
    for round in 0..60 {
        let mut r = room();
        let mut pages: Vec<Page> = ["ama", "kofi", "esi"].map(|who| Page { who, doc: Doc::open(W), n: r.at(), sent: None }).into();
        for t in 0..400i64 {
            let last = t > 330;
            let i = if last { (t % 3) as usize } else { rnd(3) as usize };
            match if last { 1 + (t / 3) as u64 % 2 } else { rnd(5) } {
                0 | 3 | 4 => {
                    let (id, x, p) = (rnd(9), rnd(500) as i32 - 200, &mut pages[i]);
                    let path = format!(r#"["assets",{{"by":"id","id":"t{id}"}}]"#);
                    let l = match rnd(6) { 0 => ch(&path, None), 1 => ch(r#"["settings","sky","haze"]"#, Some(&x.to_string())), _ => ch(&path, Some(&format!(r#"{{"id":"t{id}","x":{x},"y":10}}"#))) };
                    for c in &l { p.doc.edit(p.who, t as u32, "x", &[(c.path.clone(), c.now.as_ref().map(|n| n.string()).as_deref())]); }
                }
                1 => if pages[i].sent.is_none() {
                    let l = pages[i].doc.mine();
                    if l.is_empty() { continue; }
                    match r.edit(t, pages[i].who, t as u32, "x", l.clone(), &[]) {
                        Ok(Went::In { n, .. }) => { went += 1; pages[i].sent = Some((l, Some(n))); }
                        Ok(_) => pages[i].doc.back(&l),
                        Err(_) => { refused += 1; pages[i].doc.back(&l); }
                    }
                    if rnd(9) == 0 { if let Some(k) = r.claims.iter().find(|c| c.1.holder.is_some()).map(|c| c.0.clone()) { r.release(t, "esi", &k).unwrap(); } }
                },
                _ => {
                    let p = &mut pages[i];
                    // (now and then one falls so far behind that it is given the whole again)
                    if !last && rnd(40) == 0 && p.sent.is_none() { p.doc.whole(&r.doc.held().string()); p.n = r.at(); continue; }
                    let upto = if last { u64::MAX } else { p.n + 1 + rnd(4) };
                    let news: Vec<(u64, Told)> = r.since(p.n).unwrap().filter(|t| t.0 <= upto).cloned().collect();
                    for (n, t) in news {
                        p.n = n;
                        let own = p.sent.as_ref().is_some_and(|s| s.1 == Some(n));
                        if let Told::Edit { by, step, changes, .. } = t { p.doc.hear(&by, step, "x", &changes, own); }
                        if own { p.sent = None; }
                    }
                }
            }
        }
        for p in &pages { assert_eq!((p.doc.held().string(), p.doc.mine().len()), (r.doc.held().string(), 0), "round {round}, {}", p.who); }
    }
    assert!(refused > 200 && went > 400, "{refused} refused, {went} in");
}
