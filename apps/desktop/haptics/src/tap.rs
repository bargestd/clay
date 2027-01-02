//! The trackpad's own feedback (NSHapticFeedbackManager), for both desktop apps: tauri/src/main.rs has this file as a module of its own, and
//! Electron has it through lib.rs. AppKit is asked by name through the Objective-C runtime, so nothing is fetched and nothing else is linked.
//! macOS gives nothing where there is no such trackpad, where no finger rests on it, or where feedback is off in System Settings.

/** what it is for, as Apple names them: something lined up, a step or a level reached, anything else */
pub const KINDS: [(&str, isize); 3] = [("generic", 0), ("snap", 1), ("step", 2)];

/// asked for now; true where the system had something to ask. On the main thread
#[cfg(target_os = "macos")]
pub fn tap(kind: &str) -> bool {
    use std::ffi::{c_char, c_void};
    type Obj = *mut c_void;
    #[link(name = "objc")]
    unsafe extern "C" {
        fn objc_getClass(name: *const c_char) -> Obj;
        fn sel_registerName(name: *const c_char) -> Obj;
        fn objc_msgSend();
    }
    #[link(name = "AppKit", kind = "framework")]
    unsafe extern "C" {}
    let Some(&(_, pattern)) = KINDS.iter().find(|k| k.0 == kind) else { return false };
    // SAFETY: objc_msgSend is called as the two methods are declared: + (id)defaultPerformer, and - (void)performFeedbackPattern:(NSInteger)
    // performanceTime:(NSUInteger). The class is there from macOS 10.11 and is looked at before it is used; the performer belongs to AppKit
    unsafe {
        let send: unsafe extern "C" fn(Obj, Obj) -> Obj = std::mem::transmute(objc_msgSend as unsafe extern "C" fn());
        let perform: unsafe extern "C" fn(Obj, Obj, isize, usize) = std::mem::transmute(objc_msgSend as unsafe extern "C" fn());
        let class = objc_getClass(c"NSHapticFeedbackManager".as_ptr());
        if class.is_null() { return false; }
        let performer = send(class, sel_registerName(c"defaultPerformer".as_ptr()));
        if performer.is_null() { return false; }
        // (1: now, and not with the next picture)
        perform(performer, sel_registerName(c"performFeedbackPattern:performanceTime:".as_ptr()), pattern, 1);
    }
    true
}
#[cfg(not(target_os = "macos"))]
pub fn tap(_kind: &str) -> bool { false }
