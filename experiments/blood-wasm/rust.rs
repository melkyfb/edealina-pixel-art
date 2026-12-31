#[path = "../../src/drone_motion.rs"]
mod drone_motion;

#[no_mangle]
pub extern "C" fn alloc_state() -> *mut [f64; 8] {
    Box::into_raw(Box::new([0.; 8]))
}
#[no_mangle]
pub unsafe extern "C" fn free_state(ptr: *mut [f64; 8]) {
    if !ptr.is_null() { drop(Box::from_raw(ptr)); }
}
#[no_mangle]
pub unsafe extern "C" fn drone_step(ptr: *mut [f64; 8], len: usize, dt: f64, turn: f64, forward: f64, side: f64, vertical: f64) -> u32 {
    if ptr.is_null() || len != 8 { return 0; }
    drone_motion::propose(&mut *ptr, dt, turn, forward, side, vertical);
    1
}
