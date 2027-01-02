use super::*;

fn module(parts: &[(u8, &[u8])]) -> Vec<u8> { let mut b = b"\0asm\x01\0\0\0".to_vec(); for (id, p) in parts { write(&mut b, *id, p); } b }
// (func (export "f") (param i32) (loop (br 0)))
fn one() -> Vec<u8> { module(&[(1, &[1, 0x60, 1, 0x7f, 0]), (3, &[1, 0]), (7, &[1, 1, b'f', 0, 0]), (10, &[1, 7, 0, 0x03, 0x40, 0x0c, 0, 0x0b, 0x0b])]) }

#[test]
fn a_count_in_a_loop() {
    let g = guard(&one(), false).unwrap(); let s = sections(&g).unwrap();
    assert_eq!(s.iter().map(|s| s.id).collect::<Vec<_>>(), [1, 3, 4, 7, 10]);
    assert_eq!(s[4].b, [1, 29, 1, 1, 0x7f, 0x03, 0x40, 0x20, 1, 0x41, 1, 0x6a, 0x22, 1, 0x41, 0xff, 1, 0x71, 0x45, 0x04, 0x40, 0x41, 0, 0x41, 0, 0x11, 1, 0, 0x0b, 0x0c, 0, 0x0b, 0x0b][..].to_vec().tap(s[4].b.len()));
    assert_eq!(loops(s[4].b).unwrap().len(), 1);
}
trait Tap { fn tap(self, n: usize) -> Vec<u8>; }
// (the length byte follows from the rest)
impl Tap for Vec<u8> { fn tap(mut self, n: usize) -> Vec<u8> { self[1] = (n - 2) as u8; self } }

#[test]
fn what_is_not_known_is_said() {
    assert!(guard(b"no", false).is_err() && guard(&module(&[]), false).is_err());
    let mut b = one(); let n = b.len(); b[n - 4] = 0xff; assert!(guard(&b, true).is_err());
    // (cut short anywhere, and any byte another: an answer, and never a fall)
    let b = one(); for i in 0..b.len() { let _ = guard(&b[..i], true); for x in 0..=255 { let mut c = b.clone(); c[i] = x; let _ = guard(&c, true); let _ = lined(&c, "a.rs", ""); } }
}
#[test]
fn the_line_of_a_place() {
    // (the loop's word is on line 7, what is in it on 8; the code begins at 27, and with the count further on)
    let mut b = one(); let at = b.len() - 9; write(&mut b, 0, &lines_section(at, [(3, 7), (5, 8), (8, 0)].into_iter()));
    let find = |b: &[u8]| { let s = sections(b).unwrap(); let s = s.iter().find(|s| s.name().is_some_and(|n| n.0 == LINES.as_bytes())).map(|s| s.b[s.name().unwrap().1..].to_vec()); s };
    let l = find(&b).unwrap(); for (k, line) in [(0, 0), (3, 7), (4, 7), (5, 8), (7, 8), (8, 0), (99, 0)] { assert_eq!(line_at(&l, at + k), line, "{k}"); }
    assert_eq!(line_at(&l, 0), 0);
    let g = guard(&b, true).unwrap(); let l = find(&g).unwrap();
    // (the br, wherever it is now)
    let br = g.windows(4).position(|w| w == [0x0c, 0, 0x0b, 0x0b]).unwrap(); assert_eq!(line_at(&l, br), 8);
    assert!(find(&guard(&b, false).unwrap()).is_none());
}
#[test]
fn the_line_of_a_loop() {
    let t = lines::bare("fn a() {\n  // while\n  while x {\n    if y { \"}\"; }\n    let c = '}';\n    z();\n  }\n  w();\n}\nimpl A for B {\n  fn b() {\n    k();\n    for i in 0..3 { q(); } r();\n    loop {\n      match j {\n        1 => m(),\n      }\n    }\n  }\n}\n");
    for (line, head) in [(3, 3), (4, 3), (6, 3), (8, 8), (12, 12), (16, 14), (99, 99)] { assert_eq!(lines::head(&t, line), head, "line {line}"); }
    assert_eq!(lines::bare("a /* /* b */ */ r#\"x\"y\"# 'q 'c' \"\\\"\" b"), "a               ".to_string() + &" ".repeat(8) + " 'q     " + "     b");
}
#[test]
fn the_loops_of_a_script() {
    let n = |t: &str| counted(t).map(|s| s.matches("&255)||").count());
    for (t, k) in [("while(a)b()", 1), ("do{}while(a)", 1), ("for(;;);", 1), ("for(const a of b)c()", 1), ("for await(const a of b){}", 1), ("x.for(1);x?.while(2)", 0), ("x={while(a){},for:1,async*for(){}}", 0),
        ("class A{while(a){for(;;);} static for(b){} c=1\nwhile(d){}}", 1), ("'for(;;)';`for(;;)${()=>{for(;;);}}while(1)`", 1), ("a=b/2;/for(;;)[/]/.test(c)/1", 0), ("if(a)/while(1)/.test(b)", 0), ("// for(;;)\n/* while(1) */", 0),
        ("switch(a){case b?c:d:{while(1);}}", 1), ("x=a?{for(b){}}:{while(c){}}", 0), ("i++/2;while(1)i--", 1), ("for(let f=()=>{while(1);};;)g()", 2)] { assert_eq!(n(t), Some(k), "{t}"); }
    for t in ["for(;;", "'a", "`${", "a)", "/* "] { assert_eq!(n(t), None, "{t}"); }
    // (cut short anywhere: an answer, and never a fall)
    let t = "class A{a(){for(const é of `x${{b:'c'}}`)/[/]\\//g.test(é?.for(1)??2)}} /* */ for(;;){}"; for i in 0..=t.len() { if t.is_char_boundary(i) { let _ = counted(&t[..i]); } }
}
/** a unit with a function at 0x10..0x50 and, in it, one put in at 0x20..0x28 (by line 7), and in that another in two pieces (by line 9) */
#[test]
fn who_called_for_it() {
    let abbrev = [1, 0x11, 1, 0x10, 0x17, 0x11, 1, 0, 0, 2, 0x2e, 1, 0x11, 1, 0x12, 6, 0, 0, 3, 0x1d, 1, 0x11, 1, 0x12, 6, 0x58, 0x0b, 0x59, 0x0b, 0, 0, 4, 0x1d, 0, 0x55, 0x17, 0x58, 0x0b, 0x59, 0x0b, 0, 0, 0];
    let mut unit = vec![4u8, 0, 0, 0, 0, 0, 4, 1, 5, 0, 0, 0, 0, 0, 0, 0, 2, 0x10, 0, 0, 0, 0x40, 0, 0, 0, 3, 0x20, 0, 0, 0, 8, 0, 0, 0, 2, 7, 4, 0, 0, 0, 0, 1, 9, 0, 0, 0];
    let mut info = (unit.len() as u32).to_le_bytes().to_vec(); info.append(&mut unit);
    let ranges: Vec<u8> = [0x22u32, 0x24, 0x30, 0x34, 0, 0].iter().flat_map(|n| n.to_le_bytes()).collect();
    let said = |info: &[u8], abbrev: &[u8], ranges: &[u8]| lines::calls(info, abbrev, ranges).map(|l| l.iter().map(|c| c.told()).collect::<Vec<_>>());
    assert_eq!(said(&info, &abbrev, &ranges).unwrap(), [(5, 0x20, 0x28, 2, 7), (5, 0x22, 0x24, 1, 9), (5, 0x30, 0x34, 1, 9)]);
    // (whatever is in it: an answer, and never a fall)
    for i in 0..info.len() { for x in [0, 1, 0x7f, 0xff] { let mut b = info.clone(); b[i] = x; let _ = said(&b, &abbrev, &ranges); let _ = said(&info[..i], &abbrev, &ranges); } }
    for i in 0..abbrev.len() { for x in [0, 1, 0x16, 0x7f, 0xff] { let mut b = abbrev; b[i] = x; let _ = said(&info, &b, &ranges); let _ = said(&info, &abbrev[..i], &ranges[..i.min(24)]); } }
}
