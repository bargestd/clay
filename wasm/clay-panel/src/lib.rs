//! Which rows of a long list a panel wants, and in what order. The page packs the columns its formulas read, each as numbers one after another (a text as the
//! number of that text), and the formulas as steps for a small stack: pairs of what to do and with what. What it gives is what src/ui/panel/rows.ts `arrange`
//! gives in TypeScript, which stays for what is not numbers all through (names in a language's own order are the browser's to sort).
//!
//! Cost: once when the rows or what is asked of them change, never by frame: 2,000 rows in about 0.05 ms.
use wasm_bindgen::prelude::*;

/// a program is checked when it is given, so running one needs no checks: how deep the stack may go
const DEEP: usize = 24;

#[wasm_bindgen]
#[derive(Default)]
pub struct Rows { cells: Vec<f64>, rows: usize, program: Vec<f64>, only: usize, out: Vec<u32>, key: Vec<f64> }

#[wasm_bindgen]
impl Rows {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Rows { Rows::default() }
    /// room for so many columns of so many rows; where it is (f64s in the memory)
    pub fn room(&mut self, rows: usize, columns: usize) -> *mut f64 { self.rows = rows; self.cells.resize(rows * columns, 0.0); self.cells.as_mut_ptr() }
    /// what is wanted (the first `only` of `program`) and what they are in order of (the rest). False: it is not a program for these columns
    pub fn ask(&mut self, program: &[f64], only: usize) -> bool {
        let columns = if self.rows == 0 { 0 } else { self.cells.len() / self.rows };
        let good = only <= program.len() && sound(&program[..only], columns) && sound(&program[only..], columns);
        self.program.clear(); self.only = 0;
        if good { self.program.extend_from_slice(program); self.only = only; }
        good
    }
    /// the rows, by number, in `found`; how many. Equal ones stay as they came
    pub fn arrange(&mut self, down: bool) -> usize {
        let (only, by) = self.program.split_at(self.only);
        let (n, cells) = (self.rows, &self.cells[..]);
        self.out.clear();
        if only.is_empty() { self.out.extend(0..n as u32) } else { self.out.extend((0..n).filter(|&i| run(only, cells, n, i) != 0.0).map(|i| i as u32)) }
        if !by.is_empty() {
            self.key.resize(n, 0.0);
            for &i in &self.out { self.key[i as usize] = run(by, cells, n, i as usize) + 0.0; }
            let key = &self.key;
            if down { self.out.sort_by(|a, b| key[*b as usize].total_cmp(&key[*a as usize])) } else { self.out.sort_by(|a, b| key[*a as usize].total_cmp(&key[*b as usize])) }
        }
        self.out.len()
    }
    pub fn found(&self) -> *const u32 { self.out.as_ptr() }
}

const PUT: u32 = 0;
const COLUMN: u32 = 1;
const NOT: u32 = 2;
const LESS: u32 = 3;
/// from here on two go in and one comes out
const TWO: u32 = 4;
const LAST: u32 = 15;

fn sound(p: &[f64], columns: usize) -> bool {
    if p.is_empty() { return true; }
    if p.len() % 2 != 0 { return false; }
    let mut deep = 0usize;
    for s in p.chunks_exact(2) {
        let op = s[0] as u32;
        if op == PUT || op == COLUMN { deep += 1; if deep > DEEP || (op == COLUMN && !(s[1] >= 0.0 && (s[1] as usize) < columns)) { return false; } }
        else if op >= TWO { if op > LAST || deep < 2 { return false; } deep -= 1; }
        else if deep < 1 { return false; }
    }
    deep == 1
}

#[inline(always)]
fn run(p: &[f64], cells: &[f64], n: usize, i: usize) -> f64 {
    let (mut s, mut k) = ([0f64; DEEP + 1], 0usize);
    let yes = |b: bool| if b { 1.0 } else { 0.0 };
    for t in p.chunks_exact(2) {
        let (op, v) = (t[0] as u32, t[1]);
        match op {
            PUT => { k += 1; s[k] = v }
            COLUMN => { k += 1; s[k] = cells[v as usize * n + i] }
            NOT => s[k] = yes(s[k] == 0.0),
            LESS => s[k] = -s[k],
            _ => {
                let y = s[k];
                k -= 1;
                let x = s[k];
                s[k] = match op {
                    4 => x + y, 5 => x - y, 6 => x * y, 7 => if y != 0.0 { x / y } else { 0.0 },
                    8 => yes(x < y), 9 => yes(x <= y), 10 => yes(x > y), 11 => yes(x >= y), 12 => yes(x == y), 13 => yes(x != y),
                    14 => yes(x != 0.0 && y != 0.0), _ => yes(x != 0.0 || y != 0.0),
                };
            }
        }
    }
    s[k]
}

#[cfg(test)]
mod tests {
    use super::*;
    fn made(cells: &[f64], columns: usize) -> Rows { let mut r = Rows::new(); let n = cells.len() / columns; r.room(n, columns); r.cells.copy_from_slice(cells); r }
    #[test]
    fn those_wanted_in_order() {
        // price, left: price < 50 and left > 0, by price, equal ones as they came
        let mut r = made(&[40.0, 60.0, 10.0, 40.0, 5.0, 1.0, 1.0, 1.0, 2.0, 0.0], 2);
        assert!(r.ask(&[1.0, 0.0, 0.0, 50.0, 8.0, 0.0, 1.0, 1.0, 0.0, 0.0, 10.0, 0.0, 14.0, 0.0, 1.0, 0.0], 14));
        assert_eq!(r.arrange(false), 3); assert_eq!(r.out, [2, 0, 3]);
        r.arrange(true); assert_eq!(r.out, [0, 3, 2]);
    }
    #[test]
    fn what_is_no_program_is_refused() {
        let mut r = made(&[1.0, 2.0], 1);
        for p in [&[1.0, 1.0][..], &[4.0, 0.0], &[0.0, 1.0, 0.0, 1.0], &[0.0], &[99.0, 0.0], &[1.0, -1.0]] { assert!(!r.ask(p, 0)); }
        assert!(r.ask(&[], 0)); assert_eq!(r.arrange(false), 2);
    }
}
