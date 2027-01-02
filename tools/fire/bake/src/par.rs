//! A loop over slabs, shared out between a few threads (FIRE_THREADS, 4).
use std::sync::atomic::{AtomicUsize, Ordering};
pub struct P<T>(pub *mut T);
unsafe impl<T> Sync for P<T> {}
unsafe impl<T> Send for P<T> {}

pub fn par(n: usize, f: impl Fn(usize) + Sync) {
    let t: usize = std::env::var("FIRE_THREADS").ok().and_then(|s| s.parse().ok()).unwrap_or(4);
    let at = AtomicUsize::new(0);
    std::thread::scope(|s| {
        for _ in 0..t { s.spawn(|| loop { let i = at.fetch_add(1, Ordering::Relaxed); if i >= n { break; } f(i); }); }
    });
}
