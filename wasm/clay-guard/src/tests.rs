use super::*;

fn module(parts: &[(u8, &[u8])]) -> Vec<u8> { let mut b = b"\0asm\x01\0\0\0".to_vec(); for (id, p) in parts { write(&mut b, *id, p); } b }
// (func (export "f") (param i32) (loop (br 0)))
fn one() -> Vec<u8> { module(&[(1, &[1, 0x60, 1, 0x7f, 0]), (3, &[1, 0]), (7, &[1, 1, b'f', 0, 0]), (10, &[1, 7, 0, 0x03, 0x40, 0x0c, 0, 0x0b, 0x0b])]) }

#[test]
fn a_count_in_a_loop() {
    let g = guard(&one()).unwrap(); let s = sections(&g).unwrap();
    assert_eq!(s.iter().map(|s| s.id).collect::<Vec<_>>(), [1, 3, 4, 7, 10]);
    assert_eq!(s[4].b, [1, 29, 1, 1, 0x7f, 0x03, 0x40, 0x20, 1, 0x41, 1, 0x6a, 0x22, 1, 0x41, 0xff, 1, 0x71, 0x45, 0x04, 0x40, 0x41, 0, 0x41, 0, 0x11, 1, 0, 0x0b, 0x0c, 0, 0x0b, 0x0b][..].to_vec().tap(s[4].b.len()));
    assert_eq!(loops(s[4].b).unwrap().len(), 1);
}
trait Tap { fn tap(self, n: usize) -> Vec<u8>; }
// (the length byte follows from the rest)
impl Tap for Vec<u8> { fn tap(mut self, n: usize) -> Vec<u8> { self[1] = (n - 2) as u8; self } }

#[test]
fn what_is_not_known_is_said() {
    assert!(guard(b"no").is_err() && guard(&module(&[])).is_err());
    let mut b = one(); let n = b.len(); b[n - 4] = 0xff; assert!(guard(&b).is_err());
    // (cut short anywhere, and any byte another: an answer, and never a fall)
    let b = one(); for i in 0..b.len() { let _ = guard(&b[..i]); for x in 0..=255 { let mut c = b.clone(); c[i] = x; let _ = guard(&c); let _ = lined(&c, "a.rs", ""); } }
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
