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
// The low-poly horse is narrower than the old OBB clearance.
const HORSE_RADIUS: f64 = 0.16;
const CLEARANCE: f64 = 0.03;
// Must match protectedSites in scene.js; these footprints are not rendered.
const PROTECTED_SITES: [[f64; 4]; 6] = [
    [2.5, 0., 11., 11.],
    [5., 70., 16., 22.],
    [1.6, 55., 4.5, 4.5],
    [87., 16., 12., 9.],
    [-36., 9., 11., 6.],
    [58., 161., 18., 24.],
];
type Point = [f64; 2];

struct Building {
    min: Point,
    max: Point,
    rings: Vec<Vec<Point>>,
    // Infinity for a house. Low landmark obstacles use their visible top Y.
    height: f64,
}
impl Building {
    fn from_rings(rings: Vec<Vec<Point>>) -> Option<Self> {
        if rings.first()?.len() < 3
            || rings
                .iter()
                .any(|r| r.len() < 3 || r.iter().flatten().any(|n| !n.is_finite()))
        {
            return None;
        }
        let mut min = [f64::INFINITY; 2];
        let mut max = [f64::NEG_INFINITY; 2];
        for p in &rings[0] {
            for a in 0..2 {
                min[a] = min[a].min(p[a]);
                max[a] = max[a].max(p[a]);
            }
        }
        Some(Self {
            min,
            max,
            rings,
            height: f64::INFINITY,
        })
    }
    fn from_map(b: &serde_json::Value) -> Option<Self> {
        let x = b.get(0)?.as_f64()?;
        let z = b.get(1)?.as_f64()?;
        let w = b.get(2)?.as_f64()?;
        let d = b.get(3)?.as_f64()?;
        if w < 0.25
            || d < 0.25
            || PROTECTED_SITES
                .iter()
                .any(|[cx, cz, wx, dz]| (x - cx).abs() < *wx && (z - cz).abs() < *dz)
        {
            return None;
        }
        let rings = b
            .get(5)?
            .as_array()?
            .iter()
            .map(|ring| {
                ring.as_array()?
                    .iter()
                    .map(|p| Some([p.get(0)?.as_f64()?, p.get(1)?.as_f64()?]))
                    .collect::<Option<Vec<_>>>()
            })
            .collect::<Option<Vec<_>>>()?;
        Self::from_rings(rings)
    }
    fn from_landmark(b: &serde_json::Value) -> Option<Self> {
        let x = b.get(0)?.as_f64()?;
        let z = b.get(1)?.as_f64()?;
        let w = b.get(2)?.as_f64()?;
        let d = b.get(3)?.as_f64()?;
        let a = b.get(4)?.as_f64()?;
        let height = b.get(5)?.as_f64()?;
        if ![x, z, w, d, a, height].iter().all(|v| v.is_finite())
            || w <= 0.
            || d <= 0.
            || height <= 0.
        {
            return None;
        }
        let (s, c) = a.sin_cos();
        let ring = [
            [-w / 2., -d / 2.],
            [w / 2., -d / 2.],
            [w / 2., d / 2.],
            [-w / 2., d / 2.],
        ]
        .into_iter()
        .map(|[u, v]| [x + u * c + v * s, z - u * s + v * c])
        .collect();
        let mut obstacle = Self::from_rings(vec![ring])?;
        obstacle.height = height;
        Some(obstacle)
    }
    // Standard odd/even ray test is independent of winding direction.
    fn contains_ring(ring: &[Point], x: f64, z: f64) -> bool {
        let mut inside = false;
        for (a, b) in ring.iter().zip(ring.iter().cycle().skip(1)) {
            if (a[1] > z) != (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0] {
                inside = !inside;
            }
        }
        inside
    }
    // Return the nearest wall tangent when the horse's small disc overlaps a solid
    // exterior or hole boundary; a sufficiently high jump clears only low obstacles.
    fn contact(&self, x: f64, z: f64, feet: f64) -> Option<(f64, Point)> {
        if feet > self.height + CLEARANCE
            || x < self.min[0] - HORSE_RADIUS
            || x > self.max[0] + HORSE_RADIUS
            || z < self.min[1] - HORSE_RADIUS
            || z > self.max[1] + HORSE_RADIUS
        {
            return None;
        }
        let solid = Self::contains_ring(&self.rings[0], x, z)
            && !self
                .rings
                .iter()
                .skip(1)
                .any(|r| Self::contains_ring(r, x, z));
        let mut best: Option<(f64, Point)> = None;
        for ring in &self.rings {
            for (a, b) in ring.iter().zip(ring.iter().cycle().skip(1)) {
                let dx = b[0] - a[0];
                let dz = b[1] - a[1];
                let l2 = dx * dx + dz * dz;
                if l2 < 1e-12 {
                    continue;
                }
                let t = (((x - a[0]) * dx + (z - a[1]) * dz) / l2).clamp(0., 1.);
                let ex = x - (a[0] + t * dx);
                let ez = z - (a[1] + t * dz);
                let dist = ex * ex + ez * ez;
                if best.is_none_or(|(d, _)| dist < d) {
                    let l = l2.sqrt();
                    best = Some((dist, [dx / l, dz / l]));
                }
            }
        }
        best.filter(|(d, _)| solid || *d < HORSE_RADIUS * HORSE_RADIUS - 1e-10)
    }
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
    horse_safe_ground: Point,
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
        let mut buildings: Vec<_> = map["buildingFootprints"]
            .as_array()
            .expect("edificações")
            .iter()
            .filter_map(Building::from_map)
            .collect();
        // These optional solids are emitted from the hand-built landmark geometry.
        // Their dimensions and height correspond to visible boxes, not site bounds.
        let landmarks: serde_json::Value =
            serde_json::from_str(include_str!("../assets/landmark-solids.json"))
                .expect("sólidos dos pontos de referência");
        if let Some(rows) = landmarks.as_array() {
            buildings.extend(rows.iter().filter_map(Building::from_landmark));
        }
        Self {
            keys: HashSet::new(),
            pose: [0.; 4],
            speed: [0.; 4],
            mode: 0,
            buildings,
            car_speed: 0.,
            jump_time: 0.,
            jump_pressed: false,
            horse_safe_ground: [0.; 2],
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
    fn blocked_at(&self, x: f64, z: f64, feet: f64) -> bool {
        self.buildings
            .iter()
            .any(|b| b.contact(x, z, feet).is_some())
    }
    fn blocked(&self, x: f64, z: f64) -> bool {
        self.blocked_at(x, z, CAR_Y)
    }
    fn blocking_tangent(&self, x: f64, z: f64, feet: f64) -> Option<Point> {
        self.buildings
            .iter()
            .filter_map(|b| b.contact(x, z, feet))
            .min_by(|a, b| a.0.total_cmp(&b.0))
            .map(|(_, t)| t)
    }
    fn bounded_step(&self, x: f64, z: f64, dx: f64, dz: f64, feet: f64) -> Point {
        let candidate = |t: f64| {
            [
                (x + dx * t).clamp(-254., 254.),
                (z + dz * t).clamp(-222., 222.),
            ]
        };
        let [nx, nz] = candidate(1.);
        if !self.blocked_at(nx, nz, feet) {
            return [nx, nz];
        }
        // A sub-step is shorter than the horse radius; bisect the first contact.
        let (mut lo, mut hi) = (0., 1.);
        for _ in 0..8 {
            let mid = (lo + hi) * 0.5;
            let [mx, mz] = candidate(mid);
            if self.blocked_at(mx, mz, feet) {
                hi = mid
            } else {
                lo = mid
            }
        }
        candidate(lo)
    }
    fn move_horse(&self, x: f64, z: f64, nx: f64, nz: f64, feet: f64) -> (f64, f64) {
        let count = ((nx - x).hypot(nz - z) / (HORSE_RADIUS * 0.5))
            .ceil()
            .max(1.) as usize;
        let dx = (nx - x) / count as f64;
        let dz = (nz - z) / count as f64;
        let (mut x, mut z) = (x, z);
        for _ in 0..count {
            let tx = (x + dx).clamp(-254., 254.);
            let tz = (z + dz).clamp(-222., 222.);
            if let Some([ux, uz]) = self.blocking_tangent(tx, tz, feet) {
                // Try the wall tangent rather than axis-aligned sliding only.
                // Choose the furthest legal progress in the intended direction.
                let along = dx * ux + dz * uz;
                let choices = [[dx, dz], [along * ux, along * uz], [dx, 0.], [0., dz]];
                let mut best = [x, z];
                let mut score = 0.;
                for [cx, cz] in choices {
                    let p = self.bounded_step(x, z, cx, cz, feet);
                    let progress = (p[0] - x) * dx + (p[1] - z) * dz;
                    if progress > score {
                        best = p;
                        score = progress
                    }
                }
                [x, z] = best;
            } else {
                x = tx;
                z = tz;
            }
        }
        (x, z)
    }
    fn place_horse(&mut self) {
        self.pose[1] = CAR_Y;
        let (x, z) = (self.pose[0], self.pose[2]);
        if self.blocked(x, z) {
            // Prefer a close legal point when spawning inside a mapped building.
            let mut found = None;
            'search: for radius in 1..=100 {
                for n in 0..24 {
                    let a = n as f64 * std::f64::consts::TAU / 24.;
                    let nx = (x + a.cos() * radius as f64 * 0.25).clamp(-254., 254.);
                    let nz = (z + a.sin() * radius as f64 * 0.25).clamp(-222., 222.);
                    if !self.blocked(nx, nz) {
                        found = Some((nx, nz));
                        break 'search;
                    }
                }
            }
            if let Some((nx, nz)) = found {
                self.pose[0] = nx;
                self.pose[2] = nz;
            } else {
                self.place_car();
            }
        }
        self.horse_safe_ground = [self.pose[0], self.pose[2]];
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
            let mut feet = CAR_Y;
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
                feet += 4. * 0.65 * phase * (1. - phase);
                if self.blocked_at(self.pose[0], self.pose[2], feet) {
                    // A short jump which lands before clearing a low obstacle
                    // returns to its most recent clear ground point, never inside it.
                    let [sx, sz] = self.horse_safe_ground;
                    if !self.blocked(sx, sz) {
                        self.pose[0] = sx;
                        self.pose[2] = sz;
                    } else {
                        self.place_horse();
                    }
                    self.car_speed = 0.;
                }
            }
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
            } else {
                let (x, z) = (self.pose[0], self.pose[2]);
                let intended = (nx - x).hypot(nz - z);
                (nx, nz) = self.move_horse(x, z, nx, nz, feet);
                if intended > 1e-6 && (nx - x).hypot(nz - z) < intended * 0.1 {
                    self.car_speed = 0.;
                }
                if !self.blocked(nx, nz) {
                    self.horse_safe_ground = [nx, nz];
                }
            }
            self.pose[0] = nx.clamp(-254., 254.);
            self.pose[2] = nz.clamp(-222., 222.);
            self.pose[1] = feet;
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
    fn building(rings: Vec<Vec<[f64; 2]>>) -> Building {
        Building::from_rings(rings).expect("valid test polygon")
    }
    fn rect(x0: f64, z0: f64, x1: f64, z1: f64) -> Building {
        building(vec![vec![[x0, z0], [x1, z0], [x1, z1], [x0, z1]]])
    }
    #[test]
    fn exact_concave_and_rotated_contours_leave_open_ground() {
        let mut f = Flight::default();
        f.buildings = vec![building(vec![vec![
            [0., 0.],
            [4., 0.],
            [4., 1.],
            [1., 1.],
            [1., 4.],
            [0., 4.],
        ]])];
        assert!(f.blocked(0.5, 2.));
        assert!(!f.blocked(2., 2.), "concave notch is empty");
        assert!(f.blocked(1.10, 2.), "a horse still cannot overlap the wall");
        assert!(
            !f.blocked(1.20, 2.),
            "smaller radius should fit beside the wall"
        );
        f.buildings = vec![building(vec![vec![
            [0., -2.],
            [2., 0.],
            [0., 2.],
            [-2., 0.],
        ]])];
        assert!(f.blocked(0., 0.));
        assert!(!f.blocked(1.4, 1.4), "empty corner of rotated AABB");
    }
    #[test]
    fn courtyard_holes_and_small_real_gaps_remain_open() {
        let mut f = Flight::default();
        f.buildings = vec![building(vec![
            vec![[0., 0.], [6., 0.], [6., 6.], [0., 6.]],
            vec![[2., 2.], [4., 2.], [4., 4.], [2., 4.]],
        ])];
        assert!(f.blocked(1.5, 3.));
        assert!(!f.blocked(3., 3.));
        assert!(f.blocked(2.1, 3.));
        assert!(!f.blocked(2.2, 3.));
        f.buildings = vec![rect(0., 0., 2., 4.), rect(2.36, 0., 4., 4.)];
        for i in 0..40 {
            assert!(!f.blocked(2.18, i as f64 / 10.));
        }
        let p = f.move_horse(2.18, -0.1, 2.18, 4.1, CAR_Y);
        assert!((p.0 - 2.18).abs() < 1e-6 && p.1 > 4.09);
    }
    #[test]
    fn horse_slides_along_visible_wall_instead_of_sticking() {
        let mut f = Flight::default();
        f.buildings = vec![rect(0., 0., 2., 4.)];
        let (x, z) = f.move_horse(-0.18, 1., -0.10, 1.08, CAR_Y);
        assert!(
            x <= -0.159 && z > 1.04 && !f.blocked(x, z),
            "horse can slide along a wall"
        );
    }
    #[test]
    fn walking_and_pushing_jump_crosses_curbs_but_not_walls() {
        let mut f = Flight::default();
        f.buildings = vec![rect(0.8, -2., 1.8, 2.)];
        f.roads = vec![Road {
            x: -5.,
            z: 0.,
            u: 5.,
            v: 0.,
            width: 3.,
        }];
        assert!(f.restore(-2., -2.2, CAR_Y, std::f64::consts::PI, 2));
        f.keys.insert("w".into());
        f.keys.insert(" ".into());
        let mut peak = CAR_Y;
        for _ in 0..50 {
            let p = f.step(0.05);
            peak = peak.max(p[1]);
        }
        assert!(peak > CAR_Y + 0.35);
        assert!(
            f.step(0.)[2] > 2.,
            "horse traversed the visual curb and roadway"
        );
        assert!(f.restore(-0.7, 0., CAR_Y, -std::f64::consts::FRAC_PI_2, 2));
        f.keys.insert("w".into());
        f.keys.insert(" ".into());
        for _ in 0..80 {
            assert!(
                f.step(0.05)[0] <= 0.641,
                "a jump must not cross a house wall"
            );
        }
    }
    #[test]
    fn jump_clears_low_landmark_obstacle_without_ignoring_tall_wall() {
        let mut f = Flight::default();
        let low = Building::from_landmark(&serde_json::json!([0., 0., 0.2, 3., 0., 0.25])).unwrap();
        f.buildings = vec![low];
        assert!(f.blocked(0., 0.));
        assert!(!f.blocked_at(0., 0., 0.5));
        assert!(f.restore(-0.31, 0., CAR_Y, -std::f64::consts::FRAC_PI_2, 2));
        f.car_speed = 2.4;
        f.keys.insert("w".into());
        f.keys.insert(" ".into());
        for _ in 0..20 {
            f.step(0.05);
        }
        assert!(
            f.step(0.)[0] > 0.4,
            "horse crossed the actual low obstacle during jump"
        );
        assert!(!f.blocked(f.pose[0], f.pose[2]));
    }
    #[test]
    fn footprints_of_replaced_landmarks_do_not_create_ghost_walls() {
        let b = serde_json::json!([
            2.5,
            0.,
            4.,
            4.,
            0.,
            [[[0.5, -2.], [4.5, -2.], [4.5, 2.], [0.5, 2.]]]
        ]);
        assert!(Building::from_map(&b).is_none());
    }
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
        let (x, z) = f
            .buildings
            .iter()
            .map(|b| ((b.min[0] + b.max[0]) / 2., (b.min[1] + b.max[1]) / 2.))
            .find(|(x, z)| f.blocked(*x, *z))
            .expect("mapped building center");
        assert!(f.blocked(x, z));
        f.pose = [x, 30., z, 0.];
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
