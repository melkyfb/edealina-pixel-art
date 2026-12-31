use std::collections::HashSet;

pub const PLACES: [(&str, [f64; 4]); 8] = [
    ("Praça central · Arco", [7., 7., 14., 0.14]),
    ("Estádio Orlando de Barros", [65., 16., 185., 0.22]),
    ("Ginásio", [96., 13., 37., 0.22]),
    ("Colégio E.O.S.", [-29., 12., 29., 0.22]),
    ("Vista aérea", [8., 100., 110., 0.22]),
    ("Praça da Igreja", [10., 10., 48., 2.99]),
    ("Pit Dog do Zezé", [1., 6., 46., 3.16]),
    ("Coreto · Praça da Igreja", [14., 6., 53., 2.53]),
];

const CAR_Y: f64 = 0.105;
struct Road {
    x: f64,
    z: f64,
    u: f64,
    v: f64,
    width: f64,
}
#[derive(Clone, Copy)]
struct Building {
    x: f64,
    z: f64,
    w: f64,
    d: f64,
    angle: f64,
}
pub struct Flight {
    pub keys: HashSet<String>,
    pose: [f64; 4],
    speed: [f64; 4],
    mode: u8,
    buildings: Vec<Building>,
    car_speed: f64,
    jump_time: f64,
    jump_pressed: bool,
    roads: Vec<Road>,
}
impl Default for Flight {
    fn default() -> Self {
        let map: serde_json::Value =
            serde_json::from_str(include_str!("../mapa.json")).expect("mapa válido");
        let roads = map["roads"]
            .as_array()
            .expect("vias")
            .iter()
            .filter_map(|r| {
                Some(Road {
                    x: r.get(0)?.as_f64()?,
                    z: r.get(1)?.as_f64()?,
                    u: r.get(2)?.as_f64()?,
                    v: r.get(3)?.as_f64()?,
                    width: if r.get(5)?.as_str()? == "primary" {
                        4.4
                    } else {
                        3.0
                    },
                })
            })
            .collect();
        let buildings = map["buildingFootprints"]
            .as_array()
            .expect("edificações")
            .iter()
            .filter_map(|b| {
                Some(Building {
                    x: b.get(0)?.as_f64()?,
                    z: b.get(1)?.as_f64()?,
                    w: b.get(2)?.as_f64()?,
                    d: b.get(3)?.as_f64()?,
                    angle: b.get(4)?.as_f64()?,
                })
            })
            .collect();
        Self {
            keys: HashSet::new(),
            pose: [0.; 4],
            speed: [0.; 4],
            mode: 0,
            buildings,
            car_speed: 0.,
            jump_time: 0.,
            jump_pressed: false,
            roads,
        }
    }
}
impl Flight {
    fn nearest_road(&self, x: f64, z: f64) -> Option<(f64, f64, f64, f64, f64)> {
        let mut best: Option<(f64, f64, f64, f64, f64)> = None;
        for road in &self.roads {
            let dx = road.u - road.x;
            let dz = road.v - road.z;
            let ls = dx * dx + dz * dz;
            if ls < 0.0001 {
                continue;
            }
            let (mut low, mut high) = (0.0_f64, 1.0_f64);
            for (origin, delta, limit) in [(road.x, dx, 254.), (road.z, dz, 222.)] {
                if delta.abs() < 1e-9 {
                    if origin.abs() > limit {
                        low = 2.;
                        break;
                    }
                } else {
                    let a = (-limit - origin) / delta;
                    let b = (limit - origin) / delta;
                    low = low.max(a.min(b));
                    high = high.min(a.max(b));
                }
            }
            if low > high {
                continue;
            }
            let t = (((x - road.x) * dx + (z - road.z) * dz) / ls).clamp(low, high);
            let (nx, nz) = (road.x + t * dx, road.z + t * dz);
            let distance = (x - nx).hypot(z - nz);
            if best.is_none_or(|b| distance < b.0) {
                best = Some((distance, nx, nz, (-dx).atan2(-dz), road.width / 2.));
            }
        }
        best
    }
    fn place_car(&mut self) {
        if let Some((_, x, z, angle, _)) = self.nearest_road(self.pose[0], self.pose[2]) {
            let delta = (angle - self.pose[3]).cos();
            self.pose[0] = x.clamp(-254., 254.);
            self.pose[2] = z.clamp(-222., 222.);
            self.pose[3] = if delta >= 0. {
                angle
            } else {
                angle + std::f64::consts::PI
            };
        }
        self.pose[1] = CAR_Y;
        self.car_speed = 0.;
    }
    fn blocked(&self, x: f64, z: f64) -> bool {
        self.buildings.iter().any(|b| {
            let dx = x - b.x;
            let dz = z - b.z;
            if dx.abs().max(dz.abs()) > b.w.max(b.d) + 0.4 {
                return false;
            }
            let (s, c) = b.angle.sin_cos();
            (dx * c - dz * s).abs() < b.w / 2. + 0.28 && (dx * s + dz * c).abs() < b.d / 2. + 0.28
        })
    }
    fn place_horse(&mut self) {
        self.pose[1] = CAR_Y;
        if !self.blocked(self.pose[0], self.pose[2]) {
            return;
        }
        let (x, z) = (self.pose[0], self.pose[2]);
        // Find nearby open ground, preferring the nearest unobstructed point.
        for radius in 1..=50 {
            for n in 0..24 {
                let a = n as f64 * std::f64::consts::TAU / 24.;
                let nx = (x + a.cos() * radius as f64 * 0.5).clamp(-254., 254.);
                let nz = (z + a.sin() * radius as f64 * 0.5).clamp(-222., 222.);
                if !self.blocked(nx, nz) {
                    self.pose[0] = nx;
                    self.pose[2] = nz;
                    return;
                }
            }
        }
        self.place_car();
    }
    pub fn set_mode(&mut self, mode: u8) {
        if self.mode == mode || mode > 2 {
            return;
        }
        self.mode = mode;
        self.jump_time = 0.;
        self.jump_pressed = false;
        self.keys.clear();
        self.speed = [0.; 4];
        self.car_speed = 0.;
        match mode {
            1 => self.place_car(),
            2 => self.place_horse(),
            _ => self.pose[1] = 7.,
        }
    }
    pub fn go(&mut self, i: usize) {
        self.pose = PLACES[i].1;
        self.jump_time = 0.;
        self.jump_pressed = false;
        self.speed = [0.; 4];
        self.car_speed = 0.;
        self.keys.clear();
        match self.mode {
            1 => self.place_car(),
            2 => self.place_horse(),
            _ => {}
        }
    }
    /// Restore only bounded game state; never restore old inputs or velocities.
    pub fn restore(&mut self, x: f64, z: f64, y: f64, yaw: f64, mode: u8) -> bool {
        if ![x, z, y, yaw].iter().all(|n| n.is_finite())
            || x.abs() > 254.
            || z.abs() > 222.
            || !(0. ..=125.).contains(&y)
            || mode > 2
        {
            self.mode = 0;
            self.go(0);
            return false;
        }
        self.mode = mode;
        self.pose = [x, y, z, yaw];
        self.jump_time = 0.;
        self.jump_pressed = false;
        self.speed = [0.; 4];
        self.car_speed = 0.;
        self.keys.clear();
        match mode {
            1 => {
                self.pose[1] = CAR_Y;
                if self
                    .nearest_road(x, z)
                    .is_none_or(|(d, _, _, _, h)| d > (h - 0.43).max(0.42) + 0.0001)
                {
                    self.place_car();
                }
            }
            2 => self.place_horse(),
            _ => {
                let distance = (x - 1.).hypot(z - 71.);
                self.pose[1] = y.clamp((16. - distance).clamp(6., 12.), 125.);
            }
        }
        true
    }
    pub fn step(&mut self, dt: f64) -> Vec<f64> {
        let dt = dt.clamp(0., 0.06);
        let k = |s: &str| if self.keys.contains(s) { 1.0_f64 } else { 0. };
        let f = 1. - (-4. * dt).exp();
        if self.mode != 0 {
            let gas = k("w").max(k("arrowup")) - k("s").max(k("arrowdown"));
            let steering =
                k("a").max(k("q")).max(k("arrowleft")) - k("d").max(k("e")).max(k("arrowright"));
            let space = k(" ") > 0.;
            let target = if self.mode == 1 && space {
                0.
            } else if gas >= 0. {
                gas * if self.mode == 2 { 2.4 } else { 6.0 }
            } else {
                gas * if self.mode == 2 { 1.0 } else { 3.0 }
            };
            let response = if target.abs() < 0.01 {
                1. - (-7. * dt).exp()
            } else {
                1. - (-2.5 * dt).exp()
            };
            self.car_speed += (target - self.car_speed) * response;
            let direction = if self.car_speed.abs() > 0.15 {
                self.car_speed.signum()
            } else {
                1.
            };
            let turn_rate =
                steering * direction * (0.8 + 1.7 * (self.car_speed.abs() / 6.).clamp(0., 1.));
            self.pose[3] += turn_rate * dt;
            let (s, c) = self.pose[3].sin_cos();
            let vx = -s * self.car_speed;
            let vz = -c * self.car_speed;
            let (mut nx, mut nz) = (
                (self.pose[0] + vx * dt).clamp(-254., 254.),
                (self.pose[2] + vz * dt).clamp(-222., 222.),
            );
            if self.mode == 1 {
                if let Some((d, px, pz, _, half)) = self.nearest_road(nx, nz) {
                    let limit = (half - 0.43).max(0.42);
                    if d > limit && d > 0. {
                        // Keep wheels in the roadway, allowing gentle movement through junctions.
                        let ratio = limit / d;
                        nx = px + (nx - px) * ratio;
                        nz = pz + (nz - pz) * ratio;
                        self.car_speed *= 0.78;
                    }
                }
            } else if self.blocked(nx, nz) {
                // Slide along walls while preventing travel through mapped houses.
                if !self.blocked(nx, self.pose[2]) {
                    nz = self.pose[2];
                } else if !self.blocked(self.pose[0], nz) {
                    nx = self.pose[0];
                } else {
                    nx = self.pose[0];
                    nz = self.pose[2];
                    self.car_speed = 0.;
                }
            }
            self.pose[0] = nx.clamp(-254., 254.);
            self.pose[2] = nz.clamp(-222., 222.);
            self.pose[1] = CAR_Y;
            if self.mode == 2 {
                const DURATION: f64 = 0.8;
                if dt > 0. {
                    if space && !self.jump_pressed && self.jump_time <= 0. {
                        self.jump_time = DURATION;
                    }
                    self.jump_pressed = space;
                    self.jump_time = (self.jump_time - dt).max(0.);
                }
                let phase = self.jump_time / DURATION;
                self.pose[1] += 4. * 0.65 * phase * (1. - phase);
            }
            return vec![
                self.pose[0],
                self.pose[1],
                self.pose[2],
                self.pose[3],
                vx,
                vz,
                self.mode as f64,
                self.car_speed,
                steering,
            ];
        }
        let turn = k("q").max(k("arrowleft")) - k("e").max(k("arrowright"));
        self.speed[3] += (turn * 1.7 - self.speed[3]) * f;
        self.pose[3] += self.speed[3] * dt;
        let (s, c) = self.pose[3].sin_cos();
        let a = k("w") - k("s");
        let b = k("d") - k("a");
        let target = [
            (b * c - a * s) * 24.,
            (k("arrowup") - k("arrowdown")) * 9.,
            (-a * c - b * s) * 24.,
        ];
        for (i, v) in target.into_iter().enumerate() {
            self.speed[i] += (v - self.speed[i]) * f;
            self.pose[i] += self.speed[i] * dt;
        }
        self.pose[0] = self.pose[0].clamp(-254., 254.);
        self.pose[2] = self.pose[2].clamp(-222., 222.);
        let distance = (self.pose[0] - 1.).hypot(self.pose[2] - 71.);
        self.pose[1] = self.pose[1].clamp((16. - distance).clamp(6., 12.), 125.);
        let [x, y, z, yaw] = self.pose;
        vec![x, y, z, yaw, self.speed[0], self.speed[2], 0., 0., 0.]
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn restoring_progress_resets_motion_and_selects_safe_mode() {
        let mut f = Flight::default();
        f.keys.insert("w".into());
        assert!(f.restore(80., -50., 30., 0.7, 0));
        assert_eq!(f.step(0.)[..4], [80., 30., -50., 0.7]);
        assert!(f.keys.is_empty());
        assert!(f.restore(1., 10., 0.105, 0.7, 1));
        let p = f.step(0.);
        assert_eq!(p[1], CAR_Y);
        assert_eq!(p[6], 1.);
        assert!(f.nearest_road(p[0], p[2]).unwrap().0 <= 1.1);
        assert!(f.restore(95., 100., 0.105, 0.7, 2));
        let p = f.step(0.);
        assert_eq!(p[6], 2.);
        assert!(!f.blocked(p[0], p[2]));
        assert!(!f.restore(1e9, 0., 7., 0., 0));
        assert_eq!(f.step(0.)[..4], PLACES[0].1);
    }
    #[test]
    fn inertia_and_reset() {
        let mut f = Flight::default();
        f.go(0);
        f.keys.insert("w".into());
        let a = f.step(0.05);
        f.keys.clear();
        let b = f.step(0.05);
        assert!(b[2] < a[2] && b[5].abs() < a[5].abs());
        for i in 0..PLACES.len() {
            f.go(i);
            assert_eq!(f.step(0.)[..4], PLACES[i].1);
        }
    }
    #[test]
    fn white_gol_stays_on_ground_and_roads() {
        let mut f = Flight::default();
        f.go(0);
        f.set_mode(1);
        let start = f.step(0.);
        assert_eq!(start[1], CAR_Y);
        assert_eq!(start[6], 1.);
        f.keys.insert("w".into());
        for _ in 0..120 {
            let p = f.step(0.05);
            assert_eq!(p[1], CAR_Y);
            let (d, _, _, _, half) = f.nearest_road(p[0], p[2]).unwrap();
            assert!(d <= half + 0.01);
        }
        let end = f.step(0.);
        assert!((end[0] - start[0]).hypot(end[2] - start[2]) > 2.);
        f.keys.clear();
        f.keys.insert("a".into());
        let yaw = f.step(0.)[3];
        assert!(f.step(0.05)[3] > yaw);
        f.keys.clear();
        f.set_mode(0);
        assert_eq!(f.step(0.)[6], 0.);
        assert!(f.step(0.)[1] >= 6.);
    }
    #[test]
    fn switching_and_destinations_clear_keys() {
        let mut f = Flight::default();
        f.go(0);
        f.keys.insert("w".into());
        f.set_mode(1);
        assert!(f.keys.is_empty());
        for i in 0..PLACES.len() {
            f.go(i);
            let p = f.step(0.);
            assert_eq!(p[1], CAR_Y);
            assert!(p[0].is_finite() && p[2].is_finite());
        }
    }
    #[test]
    fn horse_explores_off_road_and_lands_when_switching() {
        let mut f = Flight::default();
        f.pose = [240., 25., -210., 0.];
        f.set_mode(2);
        let start = f.step(0.);
        assert_eq!(start[6], 2.);
        assert_eq!(start[1], CAR_Y);
        assert_eq!(start[0], 240.);
        f.keys.insert("w".into());
        for _ in 0..100 {
            f.step(0.05);
        }
        let end = f.step(0.);
        assert!(end[2] < start[2] - 6.);
        assert_eq!(end[0], start[0]);
        assert_eq!(end[1], CAR_Y);
        f.set_mode(1);
        let car = f.step(0.);
        assert_eq!(car[6], 1.);
        assert!(f.nearest_road(car[0], car[2]).unwrap().0 < 0.01);
        assert!(f.keys.is_empty());
    }
    #[test]
    fn horse_avoids_buildings_and_can_escape() {
        let mut f = Flight::default();
        let b = f.buildings[0];
        assert!(f.blocked(b.x, b.z));
        f.pose = [b.x, 30., b.z, 0.];
        f.set_mode(2);
        let landed = f.step(0.);
        assert!(!f.blocked(landed[0], landed[2]));
    }
    #[test]
    fn space_jumps_once_and_lands_even_when_held() {
        let mut f = Flight::default();
        f.go(0);
        f.set_mode(2);
        f.keys.insert(" ".into());
        assert!(f.step(0.05)[1] > CAR_Y);
        let mut peak = CAR_Y;
        for _ in 0..20 {
            peak = peak.max(f.step(0.05)[1]);
        }
        assert!(peak > CAR_Y + 0.35);
        assert_eq!(f.step(0.05)[1], CAR_Y);
        for _ in 0..10 {
            assert_eq!(f.step(0.05)[1], CAR_Y);
        }
        f.keys.clear();
        f.step(0.05);
        f.keys.insert(" ".into());
        assert!(f.step(0.05)[1] > CAR_Y);
        f.go(0);
        assert_eq!(f.step(0.)[1], CAR_Y);
        f.set_mode(1);
        f.keys.insert(" ".into());
        assert_eq!(f.step(0.05)[1], CAR_Y);
    }
}
