// Exact kinematics extracted from Flight::step (baseline 4817910).
// The calling Flight keeps the map collision resolution unchanged.
pub(crate) const DRONE_FLOOR: f64 = 0.65;

#[cfg(not(all(feature = "blood-experiment", target_arch = "wasm32")))]
pub(crate) fn propose(state: &mut [f64; 8], dt: f64, turn: f64, a: f64, b: f64, vertical: f64) {
    let dt = dt.clamp(0., 0.06);
    let f = 1. - (-4. * dt).exp();
    state[7] += (turn * 1.7 - state[7]) * f;
    state[3] += state[7] * dt;
    let (s, c) = state[3].sin_cos();
    let target = [(b * c - a * s) * 24., vertical * 9., (-a * c - b * s) * 24.];
    for (i, v) in target.into_iter().enumerate() {
        if i == 1 && (v == 0. || state[5] * v < 0.) { state[5] = 0.; }
        state[4 + i] += (v - state[4 + i]) * f;
    }
    state[0] = (state[0] + state[4] * dt).clamp(-254., 254.);
    state[1] = (state[1] + state[5] * dt).clamp(DRONE_FLOOR, 125.);
    state[2] = (state[2] + state[6] * dt).clamp(-222., 222.);
}

#[cfg(all(feature = "blood-experiment", target_arch = "wasm32"))]
use wasm_bindgen::prelude::*;

#[cfg(all(feature = "blood-experiment", target_arch = "wasm32"))]
#[wasm_bindgen]
extern "C" {
    #[wasm_bindgen(js_name=experimentalDroneStep)]
    fn blood_step(state: Vec<f64>, dt: f64, turn: f64, forward: f64, side: f64, vertical: f64) -> Vec<f64>;
}

/// Experiment-only switch; default builds and native tests use real Rust.
#[allow(dead_code)]
pub(crate) fn propose_game(state: &mut [f64; 8], dt: f64, turn: f64, a: f64, b: f64, vertical: f64) {
    #[cfg(all(feature = "blood-experiment", target_arch = "wasm32"))]
    {
        let result = blood_step(state.to_vec(), dt, turn, a, b, vertical);
        state.copy_from_slice(&result);
    }
    #[cfg(not(all(feature = "blood-experiment", target_arch = "wasm32")))]
    propose(state, dt, turn, a, b, vertical);
}
