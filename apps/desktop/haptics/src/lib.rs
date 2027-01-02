//! The trackpad's feedback for Electron: a Node addon of one function, `tap(kind)`, which says whether the system was asked. Node's own C
//! interface is used as it stands (stable across its versions, so it need not be built again for each Electron).   node ../electron/haptics.mjs
#![cfg(target_os = "macos")]
mod tap;

use std::ffi::{c_char, c_void};
use std::ptr::{null, null_mut};
type Env = *mut c_void;
type Value = *mut c_void;
type Call = unsafe extern "C" fn(Env, *mut c_void) -> Value;
unsafe extern "C" {
    fn napi_create_function(env: Env, name: *const c_char, len: usize, cb: Call, data: *mut c_void, out: *mut Value) -> i32;
    fn napi_get_cb_info(env: Env, info: *mut c_void, argc: *mut usize, argv: *mut Value, this: *mut Value, data: *mut *mut c_void) -> i32;
    fn napi_get_value_string_utf8(env: Env, v: Value, buf: *mut c_char, size: usize, len: *mut usize) -> i32;
    fn napi_get_boolean(env: Env, v: bool, out: *mut Value) -> i32;
}
unsafe extern "C" fn call(env: Env, info: *mut c_void) -> Value {
    let (mut n, mut arg, mut buf, mut len, mut out) = (1usize, [null_mut(); 1], [0u8; 16], 0usize, null_mut());
    // SAFETY: Node calls this with an env and an info that are good for the call; every buffer is ours and its size is given
    unsafe {
        let ok = napi_get_cb_info(env, info, &mut n, arg.as_mut_ptr(), null_mut(), null_mut()) == 0 && n > 0 && napi_get_value_string_utf8(env, arg[0], buf.as_mut_ptr().cast(), buf.len(), &mut len) == 0;
        let did = ok && std::str::from_utf8(&buf[..len]).is_ok_and(tap::tap);
        napi_get_boolean(env, did, &mut out);
    }
    out
}
/// # Safety
/// Node calls this once as the addon is loaded
#[unsafe(no_mangle)]
pub unsafe extern "C" fn napi_register_module_v1(env: Env, exports: Value) -> Value {
    let mut f = null_mut();
    // SAFETY: as above. The function itself is what the addon is
    if unsafe { napi_create_function(env, null(), 0, call, null_mut(), &mut f) } == 0 { f } else { exports }
}
