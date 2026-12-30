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
pub struct Flight {
    pub keys: HashSet<String>,
    pose: [f64; 4],
    speed: [f64; 4],
    car: bool,
    car_speed: f64,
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
        Self {
            keys: HashSet::new(),
            pose: [0.; 4],
            speed: [0.; 4],
            car: false,
            car_speed: 0.,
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
            let t = (((x - road.x) * dx + (z - road.z) * dz) / ls).clamp(0., 1.);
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
    pub fn set_car(&mut self, car: bool) {
        if self.car == car {
            return;
        }
        self.car = car;
        self.keys.clear();
        self.speed = [0.; 4];
        self.car_speed = 0.;
        if car {
            self.place_car();
        } else {
            self.pose[1] = 7.;
        }
    }
    pub fn go(&mut self, i: usize) {
        self.pose = PLACES[i].1;
        self.speed = [0.; 4];
        self.car_speed = 0.;
        self.keys.clear();
        if self.car {
            self.place_car();
        }
    }
    pub fn step(&mut self, dt: f64) -> Vec<f64> {
        let dt = dt.clamp(0., 0.06);
        let k = |s: &str| if self.keys.contains(s) { 1.0_f64 } else { 0. };
        let f = 1. - (-4. * dt).exp();
        if self.car {
            let gas = k("w").max(k("arrowup")) - k("s").max(k("arrowdown"));
            let steering =
                k("a").max(k("q")).max(k("arrowleft")) - k("d").max(k("e")).max(k("arrowright"));
            let target = if k(" ") > 0. {
                0.
            } else if gas >= 0. {
                gas * 6.0
            } else {
                gas * 3.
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
            self.pose[0] = nx.clamp(-254., 254.);
            self.pose[2] = nz.clamp(-222., 222.);
            self.pose[1] = CAR_Y;
            return vec![
                self.pose[0],
                CAR_Y,
                self.pose[2],
                self.pose[3],
                vx,
                vz,
                1.,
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
        f.set_car(true);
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
        f.set_car(false);
        assert_eq!(f.step(0.)[6], 0.);
        assert!(f.step(0.)[1] >= 6.);
    }
    #[test]
    fn switching_and_destinations_clear_keys() {
        let mut f = Flight::default();
        f.go(0);
        f.keys.insert("w".into());
        f.set_car(true);
        assert!(f.keys.is_empty());
        for i in 0..PLACES.len() {
            f.go(i);
            let p = f.step(0.);
            assert_eq!(p[1], CAR_Y);
            assert!(p[0].is_finite() && p[2].is_finite());
        }
    }
}
