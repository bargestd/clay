//! What the code box does to the text that is picked. `change` takes what each caret has picked and gives what stands there after, one for one.
mod hash;
mod json;
use std::cmp::Ordering;

type Out = Result<Vec<String>, String>;

/// the words a name is made of: parkingSpot, parking_spot, parking-spot, HTMLPage
fn words(s: &str) -> Vec<String> {
    let c: Vec<char> = s.chars().collect();
    let (mut out, mut w) = (vec![], String::new());
    for (i, &x) in c.iter().enumerate() {
        if !x.is_alphanumeric() { if !w.is_empty() { out.push(std::mem::take(&mut w)) } continue }
        let before = i.checked_sub(1).map(|j| c[j]);
        let turn = x.is_uppercase() && before.is_some_and(|b| b.is_lowercase() || b.is_numeric() || (b.is_uppercase() && c.get(i + 1).is_some_and(|n| n.is_lowercase())));
        if turn && !w.is_empty() { out.push(std::mem::take(&mut w)) }
        w.push(x);
    }
    if !w.is_empty() { out.push(w) }
    out
}
fn cap(w: &str) -> String { let mut c = w.chars(); c.next().map_or(String::new(), |f| f.to_uppercase().chain(c.flat_map(char::to_lowercase)).collect()) }
const CASES: [&str; 11] = ["camel", "kebab", "kebabup", "snake", "scream", "dot", "words", "first", "capital", "pascal", "capsnake"];
fn named(s: &str, how: &str) -> String {
    // (what stands round the name stays: a quote, a space, a _ it begins with)
    let out = |c: char| !c.is_alphanumeric();
    let a = s.len() - s.trim_start_matches(out).len();
    let b = s.trim_end_matches(out).len();
    if a >= b { return s.into() }
    let w = words(&s[a..b]);
    let low = || w.iter().map(|x| x.to_lowercase()).collect::<Vec<_>>();
    let up = || w.iter().map(|x| x.to_uppercase()).collect::<Vec<_>>();
    let caps = || w.iter().map(|x| cap(x)).collect::<Vec<_>>();
    let m = match how {
        "camel" => w.iter().enumerate().map(|(i, x)| if i == 0 { x.to_lowercase() } else { cap(x) }).collect::<String>(),
        "pascal" => caps().concat(), "snake" => low().join("_"), "scream" => up().join("_"), "kebab" => low().join("-"), "kebabup" => up().join("-"),
        "dot" => low().join("."), "words" => low().join(" "), "capital" => caps().join(" "), "capsnake" => caps().join("_"),
        "first" => { let l = low().join(" "); let mut c = l.chars(); c.next().map_or(String::new(), |f| f.to_uppercase().chain(c).collect()) }
        _ => s[a..b].into(),
    };
    format!("{}{m}{}", &s[..a], &s[b..])
}
/// the next way of writing them: after the way they are written in now, each way that looks different once, all that is picked the same way
fn cycle(parts: &[String]) -> Vec<String> {
    let mut ways: Vec<Vec<String>> = vec![];
    for c in CASES { let w: Vec<String> = parts.iter().map(|p| named(p, c)).collect(); if !ways.contains(&w) { ways.push(w) } }
    let now = ways.iter().position(|w| w == parts);
    ways.swap_remove(now.map_or(0, |n| (n + 1) % ways.len()))
}

/// as people count: file2 before file10
fn natural(a: &str, b: &str, fold: bool) -> Ordering {
    let (mut x, mut y) = (a.chars().peekable(), b.chars().peekable());
    let num = |i: &mut std::iter::Peekable<std::str::Chars>| { let mut s = String::new(); while let Some(c) = i.next_if(|c| c.is_ascii_digit()) { s.push(c) } s.trim_start_matches('0').to_string() };
    loop {
        match (x.peek().copied(), y.peek().copied()) {
            (None, None) => return Ordering::Equal, (None, _) => return Ordering::Less, (_, None) => return Ordering::Greater,
            (Some(p), Some(q)) if p.is_ascii_digit() && q.is_ascii_digit() => { let (m, n) = (num(&mut x), num(&mut y)); let o = m.len().cmp(&n.len()).then_with(|| m.cmp(&n)); if o.is_ne() { return o } }
            (Some(p), Some(q)) => { let o = if fold { p.to_lowercase().cmp(q.to_lowercase()) } else { p.cmp(&q) }; if o.is_ne() { return o } x.next(); y.next(); }
        }
    }
}
/// a small even shuffle from a seed
fn shuffle<T>(l: &mut [T], seed: &str) {
    let mut s = seed.bytes().fold(0xcbf29ce484222325u64, |a, b| (a ^ b as u64).wrapping_mul(0x100000001b3)) | 1;
    for i in (1..l.len()).rev() { s ^= s << 13; s ^= s >> 7; s ^= s << 17; l.swap(i, ((s >> 11) % (i as u64 + 1)) as usize) }
}
/// the text's lines as `f` leaves them; a line's end after the last stays
fn lines(s: &str, f: impl FnOnce(Vec<&str>) -> Vec<String>) -> String { let end = s.ends_with('\n') && s.len() > 1; let t = if end { &s[..s.len() - 1] } else { s }; let mut o = f(t.split('\n').collect()).join("\n"); if end && !o.is_empty() { o.push('\n') } o }
fn sorted(s: &str, by: impl Fn(&str, &str) -> Ordering) -> String { lines(s, |mut l| { l.sort_by(|a, b| by(a, b)); l.into_iter().map(String::from).collect() }) }
fn deep(l: &str) -> usize { l.chars().take_while(|c| c.is_whitespace()).map(|c| if c == '\t' { 4 } else { 1 }).sum() }
/// lines sorted with what is set in under each
fn by_depth(l: &[&str]) -> Vec<String> {
    let Some(least) = l.iter().filter(|x| !x.trim().is_empty()).map(|x| deep(x)).min() else { return l.iter().map(|x| x.to_string()).collect() };
    let mut sets: Vec<Vec<&str>> = vec![];
    for x in l { if sets.is_empty() || (!x.trim().is_empty() && deep(x) <= least) { sets.push(vec![x]) } else { sets.last_mut().unwrap().push(x) } }
    sets.sort_by(|a, b| natural(a[0].trim(), b[0].trim(), true));
    sets.into_iter().flat_map(|s| std::iter::once(s[0].to_string()).chain(if s.len() > 1 { by_depth(&s[1..]) } else { vec![] })).collect()
}
fn wide(s: &str) -> usize { s.chars().count() }

/// each whole number in it through `f`, as wide as it was where it began with a 0
fn numbers(s: &str, mut f: impl FnMut(i128) -> i128) -> String {
    let (c, mut o, mut i) = (s.chars().collect::<Vec<_>>(), String::new(), 0);
    while i < c.len() {
        let minus = c[i] == '-' && c.get(i + 1).is_some_and(|d| d.is_ascii_digit()) && !i.checked_sub(1).is_some_and(|j| c[j].is_alphanumeric() || c[j] == ')');
        if !minus && !c[i].is_ascii_digit() { o.push(c[i]); i += 1; continue }
        let from = i; i += minus as usize;
        let d = i; while i < c.len() && c[i].is_ascii_digit() { i += 1 }
        let t: String = c[from..i].iter().collect();
        match t.parse::<i128>().ok().filter(|_| i - d < 36) {
            Some(n) => { let n = f(n); let w = if c[d] == '0' && i - d > 1 { i - d } else { 0 }; if n < 0 { o.push('-') } o.push_str(&format!("{:0w$}", n.unsigned_abs())) }
            None => o.push_str(&t),
        }
    }
    o
}

fn escape(s: &str) -> String { s.chars().map(|c| match c { '\\' => "\\\\".into(), '"' => "\\\"".into(), '\n' => "\\n".into(), '\r' => "\\r".into(), '\t' => "\\t".into(), c if (c as u32) < 32 => format!("\\u{:04x}", c as u32), c => c.to_string() }).collect() }
fn units(s: &str) -> String { s.chars().map(|c| if c.is_ascii() { c.to_string() } else { let mut b = [0; 2]; c.encode_utf16(&mut b).iter().map(|u| format!("\\u{u:04x}")).collect() }).collect() }
/// `all`: \n and the rest too; else only what stands for a letter by its number
fn unescape(s: &str, all: bool) -> String {
    let c: Vec<char> = s.chars().collect();
    let (mut o, mut i) = (Vec::<u16>::new(), 0);
    let put = |o: &mut Vec<u16>, x: char| { let mut b = [0; 2]; o.extend(x.encode_utf16(&mut b).iter()) };
    let hex = |a: usize, n: usize| -> Option<u32> { c.get(a..a + n).and_then(|d| u32::from_str_radix(&d.iter().collect::<String>(), 16).ok()) };
    while i < c.len() {
        if c[i] != '\\' || i + 1 == c.len() { put(&mut o, c[i]); i += 1; continue }
        let n = c[i + 1];
        if n == 'u' && c.get(i + 2) == Some(&'{') { if let Some(e) = c[i..].iter().position(|x| *x == '}') { if let Some(x) = hex(i + 3, e - 3).and_then(char::from_u32) { put(&mut o, x); i += e + 1; continue } } }
        if n == 'u' { if let Some(x) = hex(i + 2, 4) { o.push(x as u16); i += 6; continue } }
        if n == 'x' && all { if let Some(x) = hex(i + 2, 2) { o.push(x as u16); i += 4; continue } }
        if !all { put(&mut o, '\\'); if n == '\\' { put(&mut o, n); i += 1 } i += 1; continue }
        put(&mut o, match n { 'n' => '\n', 't' => '\t', 'r' => '\r', 'b' => '\u{8}', 'f' => '\u{c}', '0' => '\0', x => x }); i += 2;
    }
    String::from_utf16_lossy(&o)
}
fn unhtml(s: &str) -> String {
    let (mut o, mut r) = (String::new(), s);
    while let Some(a) = r.find('&') {
        o.push_str(&r[..a]); r = &r[a..];
        let got = r.find(';').filter(|e| *e < 12).and_then(|e| { let n = &r[1..e]; let x = match n { "amp" => '&', "lt" => '<', "gt" => '>', "quot" => '"', "apos" => '\'', "nbsp" => '\u{a0}', _ => n.strip_prefix('#').and_then(|d| match d.strip_prefix(['x', 'X']) { Some(h) => u32::from_str_radix(h, 16).ok(), None => d.parse().ok() }).and_then(char::from_u32)? }; Some((x, e + 1)) });
        match got { Some((x, n)) => { o.push(x); r = &r[n..] } None => { o.push('&'); r = &r[1..] } }
    }
    o + r
}
const B64: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
fn b64(b: &[u8]) -> String { b.chunks(3).flat_map(|c| { let n = (c[0] as u32) << 16 | (*c.get(1).unwrap_or(&0) as u32) << 8 | *c.get(2).unwrap_or(&0) as u32; (0..4).map(move |i| if i > c.len() { '=' } else { B64[(n >> (18 - 6 * i) & 63) as usize] as char }) }).collect() }
fn text_of(b: Vec<u8>) -> Result<String, String> { String::from_utf8(b).map_err(|_| "What it holds is not text".into()) }
fn unb64(s: &str) -> Result<String, String> {
    let (mut o, mut n, mut k) = (vec![], 0u32, 0);
    for c in s.bytes().filter(|c| !c.is_ascii_whitespace() && *c != b'=') {
        let c = match c { b'-' => b'+', b'_' => b'/', c => c };
        n = n << 6 | B64.iter().position(|x| *x == c).ok_or("It is not base64")? as u32; k += 6;
        if k >= 8 { k -= 8; o.push((n >> k) as u8); n &= (1 << k) - 1 }
    }
    text_of(o)
}
fn hex(b: &[u8]) -> String { b.iter().map(|x| format!("{x:02x}")).collect() }
fn unhex(s: &str) -> Result<String, String> { let d: Vec<u8> = s.chars().filter(|c| !c.is_whitespace()).map(|c| c.to_digit(16).map(|x| x as u8)).collect::<Option<_>>().ok_or("It is not in hex")?; if d.len() % 2 == 1 { return Err("It is not in hex".into()) } text_of(d.chunks(2).map(|p| p[0] << 4 | p[1]).collect()) }
fn url(s: &str) -> String { s.bytes().map(|b| if b.is_ascii_alphanumeric() || b"-_.!~*'()".contains(&b) { (b as char).to_string() } else { format!("%{b:02X}") }).collect() }
fn unurl(s: &str) -> Result<String, String> { let (b, mut o, mut i) = (s.as_bytes(), vec![], 0); while i < b.len() { let h = |j: usize| b.get(j).and_then(|c| (*c as char).to_digit(16)); if b[i] == b'%' { if let (Some(x), Some(y)) = (h(i + 1), h(i + 2)) { o.push((x * 16 + y) as u8); i += 3; continue } } o.push(if b[i] == b'+' { b' ' } else { b[i] }); i += 1 } text_of(o) }
/// days from 1970 and back (H. Hinnant, chrono-compatible low-level date algorithms)
fn days(y: i64, m: i64, d: i64) -> i64 { let y = y - (m <= 2) as i64; let e = y.div_euclid(400); let yoe = y - e * 400; let doy = (153 * ((m + 9) % 12) + 2) / 5 + d - 1; e * 146097 + yoe * 365 + yoe / 4 - yoe / 100 + doy - 719468 }
fn date(z: i64) -> (i64, i64, i64) { let z = z + 719468; let e = z.div_euclid(146097); let doe = z - e * 146097; let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365; let doy = doe - (365 * yoe + yoe / 4 - yoe / 100); let mp = (5 * doy + 2) / 153; let m = (mp + 2) % 12 + 1; (yoe + e * 400 + (m <= 2) as i64, m, doy - (153 * mp + 2) / 5 + 1) }
fn iso(s: &str) -> Result<String, String> { let t: i64 = s.trim().parse().ok().filter(|t: &i64| t.abs() < 1 << 53).ok_or("It is not a number of milliseconds")?; let (d, r) = (t.div_euclid(86_400_000), t.rem_euclid(86_400_000)); let (y, m, dd) = date(d); Ok(format!("{y:04}-{m:02}-{dd:02}T{:02}:{:02}:{:02}.{:03}Z", r / 3_600_000, r / 60_000 % 60, r / 1000 % 60, r % 1000)) }
fn epoch(s: &str) -> Result<String, String> {
    let no = || String::from("It is not a date such as 2027-01-31T08:30:00Z");
    let s = s.trim();
    let (day, time) = s.split_once(['T', ' ']).unwrap_or((s, "00:00:00Z"));
    let d: Vec<i64> = day.split('-').map(|x| x.parse().map_err(|_| no())).collect::<Result<_, _>>()?;
    if d.len() != 3 || !(1..=12).contains(&d[1]) || !(1..=31).contains(&d[2]) { return Err(no()) }
    let at = time.find(['Z', '+', '-']).unwrap_or(time.len());
    let off = match &time[at..] { "" | "Z" => 0, z => { let (h, m) = z[1..].split_once(':').or_else(|| z[1..].split_at_checked(2)).ok_or_else(no)?; let n = h.parse::<i64>().map_err(|_| no())? * 60 + m.parse::<i64>().unwrap_or(0); if z.starts_with('-') { -n } else { n } } };
    let h: Vec<f64> = time[..at].split(':').map(|x| x.parse().map_err(|_| no())).collect::<Result<_, _>>()?;
    let sec = h.iter().zip([3600.0, 60.0, 1.0]).map(|(a, b)| a * b).sum::<f64>();
    Ok(((days(d[0], d[1], d[2]) * 86_400 - off * 60) * 1000 + (sec * 1000.0).round() as i64).to_string())
}

fn columns(s: &str, by: &str) -> String {
    let by = if by.is_empty() { "," } else { by };
    lines(s, |l| {
        let pad = l.iter().find(|x| !x.trim().is_empty()).map_or("", |x| &x[..x.len() - x.trim_start().len()]);
        let rows: Vec<Vec<&str>> = l.iter().map(|x| x.split(by).map(str::trim).collect()).collect();
        let w: Vec<usize> = (0..rows.iter().map(Vec::len).max().unwrap_or(0)).map(|i| rows.iter().filter(|r| r.len() > 1).filter_map(|r| r.get(i)).map(|c| wide(c)).max().unwrap_or(0)).collect();
        // (a comma stays by the word before it; = and | stand alone)
        let close = matches!(by, "," | ";" | ":");
        rows.iter().zip(l).map(|(r, was)| if r.len() < 2 { was.to_string() } else {
            let mut o = pad.to_string();
            for (i, c) in r.iter().enumerate() {
                let last = i + 1 == r.len(); let fill = if last { 0 } else { w[i] - wide(c) };
                o.push_str(c);
                if last { break }
                if close { o.push_str(by); o.push_str(&" ".repeat(fill + 1)) } else { o.push_str(&" ".repeat(fill + 1)); o.push_str(by.trim()); if !by.trim().is_empty() { o.push(' ') } }
            }
            o.trim_end().to_string()
        }).collect()
    })
}
fn placed(s: &str, how: &str) -> String { lines(s, |l| { let w = l.iter().map(|x| wide(x.trim_end())).max().unwrap_or(0); l.iter().map(|x| { let t = x.trim(); let n = w - wide(t); match how { "left" => t.into(), "right" if !t.is_empty() => " ".repeat(n) + t, "centre" if !t.is_empty() => " ".repeat(n / 2) + t, _ => String::new() } }).collect() }) }
/// curly where straight, by what is before each
fn curly(s: &str) -> String { let mut b = ' '; s.chars().map(|c| { let open = b.is_whitespace() || "([{-\u{2014}\"'".contains(b); let n = match c { '"' => if open { '\u{201c}' } else { '\u{201d}' }, '\'' => if open { '\u{2018}' } else { '\u{2019}' }, c => c }; b = c; n }).collect() }

/// `arg`: what the way of changing takes in besides: a separator, a seed, a width
pub fn change(op: &str, parts: &[String], arg: &str) -> Out {
    let each = |f: &dyn Fn(&str) -> String| -> Out { Ok(parts.iter().map(|p| f(p)).collect()) };
    let may = |f: &dyn Fn(&str) -> Result<String, String>| -> Out { parts.iter().map(|p| f(p)).collect() };
    match op {
        "cycle" => Ok(cycle(parts)),
        o if CASES.contains(&o) => each(&|s| named(s, o)),
        "lower" => each(&|s| s.to_lowercase()), "upper" => each(&|s| s.to_uppercase()),
        "invert" => each(&|s| s.chars().flat_map(|c| if c.is_uppercase() { c.to_lowercase().collect::<Vec<_>>() } else { c.to_uppercase().collect() }).collect()),

        "escape" => each(&escape), "unescape" => each(&|s| unescape(s, true)), "units" => each(&units), "ununits" => each(&|s| unescape(s, false)),
        "html" => each(&|s| s.chars().map(|c| match c { '&' => "&amp;".into(), '<' => "&lt;".into(), '>' => "&gt;".into(), '"' => "&quot;".into(), '\'' => "&#39;".into(), c => c.to_string() }).collect()), "unhtml" => each(&unhtml),
        "sql" => each(&|s| s.replace('\'', "''")), "unsql" => each(&|s| s.replace("''", "'")),

        "url" => each(&url), "unurl" => may(&unurl), "base64" => each(&|s| b64(s.as_bytes())), "unbase64" => may(&unb64), "hex" => each(&|s| hex(s.as_bytes())), "unhex" => may(&unhex),
        "md5" => each(&|s| hex(&hash::md5(s.as_bytes()))), "sha1" => each(&|s| hex(&hash::sha1(s.as_bytes()))), "sha256" => each(&|s| hex(&hash::sha256(s.as_bytes()))), "sha512" => each(&|s| hex(&hash::sha512(s.as_bytes()))),
        "sha3256" => each(&|s| hex(&hash::sha3(s.as_bytes(), 32))), "sha3512" => each(&|s| hex(&hash::sha3(s.as_bytes(), 64))),
        "iso" => may(&iso), "epoch" => may(&epoch),

        "more" => each(&|s| numbers(s, |n| n + 1)), "less" => each(&|s| numbers(s, |n| n - 1)),
        // (over all that is picked, in turn)
        "sequence" => { let mut next = None; Ok(parts.iter().map(|p| numbers(p, |n| { let v = next.map_or(n, |x: i128| x + 1); next = Some(v); v })).collect()) }
        "twins" => { let mut had = std::collections::HashSet::new(); Ok(parts.iter().map(|p| numbers(p, |mut n| { while !had.insert(n) { n += 1 } n })).collect()) }

        "sort" => each(&|s| sorted(s, |a, b| natural(a, b, true))), "sortback" => each(&|s| sorted(s, |a, b| natural(b, a, true))),
        "sortcase" => each(&|s| sorted(s, |a, b| natural(a, b, false))), "sortcaseback" => each(&|s| sorted(s, |a, b| natural(b, a, false))),
        "short" => each(&|s| sorted(s, |a, b| wide(a).cmp(&wide(b)))), "long" => each(&|s| sorted(s, |a, b| wide(b).cmp(&wide(a)))),
        "sorthex" => each(&|s| sorted(s, |a, b| { let h = |x: &str| u128::from_str_radix(x.trim().trim_start_matches("0x").trim_start_matches('#'), 16).ok(); match (h(a), h(b)) { (Some(x), Some(y)) => x.cmp(&y), (Some(_), None) => Ordering::Less, (None, Some(_)) => Ordering::Greater, _ => Ordering::Equal } })),
        "sortdeep" => each(&|s| lines(s, |l| by_depth(&l))),
        "sorttokens" => each(&|s| { let by = if arg.is_empty() { "," } else { arg }; let (a, b) = (s.len() - s.trim_start().len(), s.trim_end().len()); if a >= b { return s.into() } let mut t: Vec<&str> = s[a..b].split(by).map(str::trim).collect(); t.sort_by(|a, b| natural(a, b, true)); let sep = if by.trim().is_empty() { by.to_string() } else if s.contains(&format!("{by} ")) { format!("{by} ") } else { by.into() }; format!("{}{}{}", &s[..a], t.join(&sep), &s[b..]) }),
        "sortjson" => may(&|s| { let mut j = json::read(s)?; j.sort(); let mut o = String::new(); j.write(Some(0), &mut o); Ok(o) }),
        "turn" => each(&|s| lines(s, |mut l| { l.reverse(); l.into_iter().map(String::from).collect() })),
        "mix" => each(&|s| lines(s, |mut l| { shuffle(&mut l, arg); l.into_iter().map(String::from).collect() })),
        "mixletters" => each(&|s| { let mut l: Vec<char> = s.chars().collect(); shuffle(&mut l, arg); l.into_iter().collect() }),

        "columns" => each(&|s| columns(s, arg)), "left" | "right" | "centre" => each(&|s| placed(s, op)),
        // (each part is what is before a caret on its line; given: the spaces that bring them all under the one farthest in)
        "line up" => { let w = parts.iter().map(|p| wide(p)).max().unwrap_or(0); Ok(parts.iter().map(|p| " ".repeat(w - wide(p))).collect()) }

        "trim" => each(&|s| lines(s, |l| l.iter().map(|x| x.trim().into()).collect())), "trimend" => each(&|s| lines(s, |l| l.iter().map(|x| x.trim_end().into()).collect())), "trimstart" => each(&|s| lines(s, |l| l.iter().map(|x| x.trim_start().into()).collect())),
        "onespace" => each(&|s| lines(s, |l| l.iter().map(|x| { let d = x.len() - x.trim_start().len(); format!("{}{}", &x[..d], x.split_whitespace().collect::<Vec<_>>().join(" ")) }).collect())), "nospace" => each(&|s| s.chars().filter(|c| *c == '\n' || !c.is_whitespace()).collect()),
        "once" => each(&|s| lines(s, |l| { let mut had = std::collections::HashSet::new(); l.into_iter().filter(|x| x.trim().is_empty() || had.insert(*x)).map(String::from).collect() })),
        "twice" => each(&|s| lines(s, |l| { let mut n = std::collections::HashMap::new(); for x in &l { *n.entry(*x).or_insert(0) += 1 } l.iter().filter(|x| !x.trim().is_empty() && n[**x] > 1).map(|x| x.to_string()).collect() })),
        "full" => each(&|s| lines(s, |l| l.into_iter().filter(|x| !x.trim().is_empty()).map(String::from).collect())),
        "oneempty" => each(&|s| lines(s, |l| { let mut was = false; l.into_iter().filter(|x| { let e = x.trim().is_empty(); let keep = !(e && was); was = e; keep }).map(String::from).collect() })),
        "oneline" => each(&|s| s.split('\n').map(str::trim).filter(|x| !x.is_empty()).collect::<Vec<_>>().join(" ")),
        "minify" => may(&|s| { let mut o = String::new(); json::read(s)?.write(None, &mut o); Ok(o) }),

        "backwards" => each(&|s| s.chars().rev().collect()),
        "swap" => { if parts.len() < 2 { return Err("Pick two things or more".into()) } let mut l = parts.to_vec(); l.rotate_right(1); Ok(l) }
        "swapwords" => each(&|s| { let w: Vec<&str> = s.split_whitespace().collect(); if w.len() != 2 { s.into() } else { s.replacen(w[0], "\0", 1).replacen(w[1], w[0], 1).replacen('\0', w[1], 1) } }),
        // (the first quote says what they all turn into)
        "quotes" => each(&|s| match s.chars().find(|c| "\"'`".contains(*c)) { None => format!("\"{s}\""), Some(q) => { let to = match q { '"' => "'", '\'' => "`", _ => "\"" }; s.replace(q, to) } }),
        "swapquotes" => each(&|s| s.chars().map(|c| match c { '"' => '\'', '\'' => '"', c => c }).collect()),
        "straight" => each(&|s| s.chars().map(|c| match c { '\u{201c}' | '\u{201d}' | '\u{201e}' => '"', '\u{2018}' | '\u{2019}' | '\u{201a}' => '\'', c => c }).collect()), "curly" => each(&curly),
        "slashes" => each(&|s| s.chars().map(|c| match c { '/' => '\\', '\\' => '/', c => c }).collect()),
        _ => Err(format!("There is no {op}")),
    }
}
#[cfg(target_arch = "wasm32")]
#[wasm_bindgen::prelude::wasm_bindgen(js_name = change)]
pub fn change_js(op: &str, parts: Vec<String>, arg: &str) -> Result<Vec<String>, String> { change(op, &parts, arg) }

#[cfg(test)]
mod tests {
    use super::*;
    fn one(op: &str, s: &str) -> String { arg(op, s, "") }
    fn arg(op: &str, s: &str, a: &str) -> String { change(op, &[s.into()], a).unwrap().remove(0) }
    fn all(op: &str, l: &[&str]) -> Vec<String> { change(op, &l.iter().map(|x| x.to_string()).collect::<Vec<_>>(), "").unwrap() }

    #[test]
    fn a_name_every_way() {
        for (op, to) in [("camel", "myHtmlPage2"), ("pascal", "MyHtmlPage2"), ("snake", "my_html_page2"), ("scream", "MY_HTML_PAGE2"), ("kebab", "my-html-page2"), ("dot", "my.html.page2"), ("words", "my html page2"), ("first", "My html page2"), ("capital", "My Html Page2"), ("capsnake", "My_Html_Page2"), ("kebabup", "MY-HTML-PAGE2")] {
            for from in ["myHTMLPage2", "my_html_page2", "My Html Page2", "my-html-page2"] { assert_eq!(one(op, from), to, "{op} of {from}") }
        }
        assert_eq!(one("snake", "'parkingSpot', "), "'parking_spot', ");
        assert_eq!(one("camel", " - "), " - ");
    }
    #[test]
    fn round_every_way_and_back() {
        let (mut s, mut n) = ("parkingSpot".to_string(), 0);
        loop { s = one("cycle", &s); n += 1; if s == "parkingSpot" || n > 20 { break } }
        assert_eq!((s.as_str(), n), ("parkingSpot", 11));
        // (a word of one piece: no step that changes nothing, and none left out)
        assert_eq!((one("cycle", "speed"), one("cycle", "SPEED"), one("cycle", "Speed")), ("SPEED".into(), "Speed".into(), "speed".into()));
        // (several picked go the same way, whatever each was)
        let two = change("cycle", &["bigDoor".into(), "small_gate".into()], "").unwrap();
        assert_eq!(two, ["bigDoor", "smallGate"]);
        assert_eq!(change("cycle", &two, "").unwrap(), ["big-door", "small-gate"]);
    }
    #[test]
    fn out_and_back() {
        let t = "a \"b\" \\ <i>'x'</i> & £ ɔ 😀\n\tend";
        for (a, b) in [("escape", "unescape"), ("html", "unhtml"), ("sql", "unsql"), ("url", "unurl"), ("base64", "unbase64"), ("hex", "unhex")] { assert_eq!(one(b, &one(a, t)), t, "{a}") }
        assert_eq!(one("units", "ɔ😀a"), "\\u0254\\ud83d\\ude00a");
        assert_eq!(one("ununits", "\\u0254\\ud83d\\ude00\\n\\u{1F600}"), "ɔ😀\\n😀");
        assert_eq!(one("base64", "hello"), "aGVsbG8=");
        for (op, s) in [("unbase64", "a$"), ("unhex", "abc"), ("iso", "soon"), ("epoch", "soon"), ("unbase64", "//8="), ("minify", "{a:1}"), ("minify", "[1,"), ("sortjson", "[1] 2")] { assert!(change(op, &[s.into()], "").is_err(), "{op} {s}") }
    }
    #[test]
    fn sums() {
        for (op, to) in [("md5", "900150983cd24fb0d6963f7d28e17f72"), ("sha1", "a9993e364706816aba3e25717850c26c9cd0d89d"), ("sha256", "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"),
            ("sha512", "ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f"), ("sha3256", "3a985da74fe225b2045c172d6bd390bd855f086e3e9d525b46bfe24511431532"),
            ("sha3512", "b751850b1a57168a5693cd924b6b096e08f621827444f70d884f5d0240d2712e10e116e9192af3c91a7ec57647e3934057340b4cf408d5a56592f8274eec53f0")] { assert_eq!(one(op, "abc"), to, "{op}") }
        assert_eq!(one("md5", &"1234567890".repeat(8)), "57edf4a22be3c955ac49da2e2107b67a");
        assert_eq!(one("sha256", ""), "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
    }
    #[test]
    fn days_and_their_numbers() {
        assert_eq!(one("iso", "1798792200000"), "2027-01-01T08:30:00.000Z");
        for s in ["1798792200000", "-1", "951782400000", "0"] { assert_eq!(one("epoch", &one("iso", s)), s) }
        assert_eq!(one("epoch", "2027-01-01T10:30:00+02:00"), "1798792200000");
        assert_eq!(one("epoch", "2027-01-01"), "1798761600000");
    }
    #[test]
    fn numbers_counted_on() {
        assert_eq!(one("more", "a9 v099 -1 3-4"), "a10 v100 0 4-5");
        assert_eq!(one("less", "1 0 010"), "0 -1 009");
        assert_eq!(all("sequence", &["door 4", "door 4", "9"]), ["door 4", "door 5", "6"]);
        assert_eq!(all("twins", &["1", "1", "2"]), ["1", "2", "3"]);
    }
    #[test]
    fn lines_in_order() {
        assert_eq!(one("sort", "b10\nB2\na\n"), "a\nB2\nb10\n");
        assert_eq!(one("sortcase", "b\nB\na"), "B\na\nb");
        assert_eq!(one("turn", "1\n2\n3"), "3\n2\n1");
        assert_eq!(one("short", "ccc\na\nbb"), "a\nbb\nccc");
        assert_eq!(one("sorthex", "ff\n0xa\n#1"), "#1\n0xa\nff");
        assert_eq!(one("sortdeep", "b\n  2\n  1\na\n  z"), "a\n  z\nb\n  1\n  2");
        assert_eq!(one("sorttokens", " c, a10, a9 "), " a9, a10, c ");
        assert_eq!(one("once", "a\n\nb\na\n\nb"), "a\n\nb\n");
        assert_eq!(one("twice", "a\nb\na"), "a\na");
        let m = arg("mix", "1\n2\n3\n4\n5\n6\n7", "seed"); assert_ne!(m, "1\n2\n3\n4\n5\n6\n7"); assert_eq!(one("sort", &m), "1\n2\n3\n4\n5\n6\n7");
    }
    #[test]
    fn lines_laid_out() {
        assert_eq!(arg("columns", "  a = 1\n  long = 22\n  // no", "="), "  a    = 1\n  long = 22\n  // no");
        assert_eq!(arg("columns", "a,b\nccc,d", ","), "a,   b\nccc, d");
        assert_eq!(all("line up", &["a", "abc"]), ["  ", ""]);
        assert_eq!(one("right", "a\nbbb"), "  a\nbbb");
        assert_eq!(one("oneempty", "a\n\n\nb"), "a\n\nb"); assert_eq!(one("full", "a\n\n\nb"), "a\nb"); assert_eq!(one("oneline", "a\n  b\n"), "a b");
        assert_eq!(one("onespace", "  a   b"), "  a b");
    }
    #[test]
    fn json_and_the_rest() {
        let j = "{ \"b\": [1, {\"d\": 1.50, \"c\": null}], \"a\": {} }";
        assert_eq!(one("minify", j), "{\"b\":[1,{\"d\":1.50,\"c\":null}],\"a\":{}}");
        assert_eq!(one("sortjson", j), "{\n  \"a\": {},\n  \"b\": [\n    1,\n    {\n      \"c\": null,\n      \"d\": 1.50\n    }\n  ]\n}");
        assert!(change("minify", &["[".repeat(100_000)], "").is_err());
        assert_eq!(one("quotes", "x"), "\"x\""); assert_eq!(one("quotes", "\"x\""), "'x'"); assert_eq!(one("quotes", "'x'"), "`x`");
        assert_eq!(one("straight", &one("curly", "\"it's\"")), "\"it's\""); assert_eq!(one("curly", "say \"it's\""), "say “it’s”");
        assert_eq!(all("swap", &["a", "b", "c"]), ["c", "a", "b"]); assert_eq!(one("swapwords", "a  b"), "b  a");
    }
}
