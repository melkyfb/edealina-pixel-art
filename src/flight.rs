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
use crate::drone_motion::{propose_game, DRONE_FLOOR};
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

struct Roof {
    x: f64,
    z: f64,
    d: f64,
    a: f64,
    base: f64,
    rise: f64,
}
impl Roof {
    fn top(&self, x: f64, z: f64) -> f64 {
        self.base
            + (1.
                - ((x - self.x) * self.a.sin() + (z - self.z) * self.a.cos()).abs()
                    / (self.d * 0.5))
                .max(0.)
                * self.rise
    }
}
struct Building {
    min: Point,
    max: Point,
    rings: Vec<Vec<Point>>,
    #[cfg(all(feature="blood-game",target_arch="wasm32"))]
    packed: Vec<f64>,
    // Infinity for a house. Low landmark obstacles use their visible top Y.
    height: f64,
    bottom: f64,
    roof: Option<Roof>,
}
impl Building {
    #[cfg(any(test,all(feature="blood-game",target_arch="wasm32")))]
    fn pack_world(&self, out:&mut Vec<f64>) {
        let n:usize=self.rings.iter().map(|r|1+2*r.len()).sum();
        out.extend([n as f64,self.min[0],self.min[1],self.max[0],self.max[1],self.bottom,self.height]);
        if let Some(r)=&self.roof {out.extend([1.,r.x,r.z,r.d,r.a,r.base,r.rise]);}
        else {out.extend([0.;7]);}
        for r in &self.rings {out.push(r.len() as f64);out.extend(r.iter().flatten().copied());}
    }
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
        #[cfg(all(feature="blood-game",target_arch="wasm32"))]
        let packed=rings.iter().flat_map(|ring| std::iter::once(ring.len() as f64).chain(ring.iter().flat_map(|p|p.iter().copied()))).collect();
        Some(Self {
            #[cfg(all(feature="blood-game",target_arch="wasm32"))]
            packed,
            min,
            max,
            rings,
            height: f64::INFINITY,
            bottom: 0.1,
            roof: None,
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
        let a = b.get(4)?.as_f64()?;
        let k = ((x * 123. + z * 337. + 0.5).floor().abs()) as u64;
        let h = if w * d > 38. {
            1.85
        } else if k % 17 == 0 && w * d > 7. {
            1.65
        } else {
            0.76 + (k % 5) as f64 * 0.1
        } + 0.1;
        let mut b = Self::from_rings(rings)?;
        let area = b.rings[0]
            .iter()
            .zip(b.rings[0].iter().cycle().skip(1))
            .map(|(p, q)| p[0] * q[1] - q[0] * p[1])
            .sum::<f64>()
            .abs()
            * 0.5;
        let rise =
            if area / (w * d) > 0.87 && d > 0.8 && w < 10. && b.rings.len() == 1 && k % 7 != 0 {
                (d * 0.19).min(0.78)
            } else {
                0.
            };
        b.height = h + 0.035 + rise;
        b.roof = Some(Roof {
            x,
            z,
            d,
            a,
            base: h + 0.035,
            rise,
        });
        Some(b)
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
    fn from_dynamic(row: &[f64]) -> Option<Self> {
        if row.len() != 7
            || row.iter().any(|v| !v.is_finite())
            || row[2] <= 0.
            || row[3] <= 0.
            || row[2] > 100.
            || row[3] > 100.
            || row[5] >= row[6]
            || row[6] > 150.
        {
            return None;
        }
        let (x, z, w, d, a) = (row[0], row[1], row[2], row[3], row[4]);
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
        let mut b = Self::from_rings(vec![ring])?;
        b.bottom = row[5];
        b.height = row[6];
        Some(b)
    }
    fn solid_at(&self, x: f64, z: f64) -> bool {
        if x < self.min[0] || x > self.max[0] || z < self.min[1] || z > self.max[1] { return false; }
        #[cfg(all(feature="blood-game",target_arch="wasm32"))] {
            let hit=crate::blood_rules::blood_polygon_solid(self.packed.clone(),x,z);
            if hit>=0 { return hit!=0; }
        }
        Self::contains_ring(&self.rings[0], x, z) && !self.rings.iter().skip(1).any(|r| Self::contains_ring(r, x, z))
    }
    fn top_at(&self, x: f64, z: f64) -> f64 {
        self.roof.as_ref().map_or(self.height, |r| r.top(x, z))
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
    fn contact(&self, x: f64, z: f64, feet: f64, top: f64, radius: f64) -> Option<(f64, Point)> {
        // Reject far-away polygons before evaluating the pitched roof formula.
        if x < self.min[0] - radius
            || x > self.max[0] + radius
            || z < self.min[1] - radius
            || z > self.max[1] + radius
            || top <= self.bottom - CLEARANCE
            || feet >= self.top_at(x, z) + CLEARANCE
        {
            return None;
        }
        #[cfg(all(feature="blood-game",target_arch="wasm32"))] {
            let hit=crate::blood_rules::blood_polygon_contact(self.packed.clone(),x,z,radius);
            if hit.len()==4 { return if hit[0]!=0. { Some((hit[1],[hit[2],hit[3]])) } else { None }; }
        }
        let solid = self.solid_at(x, z);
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
        best.filter(|(d, _)| solid || *d < radius * radius - 1e-10)
    }
}
pub struct Flight {
    pub keys: HashSet<String>,
    pose: [f64; 4],
    speed: [f64; 4],
    mode: u8,
    buildings: Vec<Building>,
    dynamic: Vec<Building>,
    cat_vy: f64,
    cat_grounded: bool,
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
        let roads:Vec<Road> = map["roads"]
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
        #[cfg(all(feature="blood-game",target_arch="wasm32"))] {
            let mut world=Vec::new();
            for b in &buildings {b.pack_world(&mut world);}
            let road_data=roads.iter().flat_map(|r:&Road|[r.x,r.z,r.u,r.v,r.width]).collect();
            crate::blood_rules::blood_world_setup(world,road_data);
        }
        Self {
            keys: HashSet::new(),
            pose: [0.; 4],
            speed: [0.; 4],
            mode: 0,
            buildings,
            dynamic: Vec::new(),
            cat_vy: 0.,
            cat_grounded: true,
            car_speed: 0.,
            jump_time: 0.,
            jump_pressed: false,
            horse_safe_ground: [0.; 2],
            roads,
        }
    }
}
impl Flight {
    #[cfg(any(test,all(feature="blood-game",target_arch="wasm32")))]
    fn snapshot(&self)->Vec<f64>{
        vec![self.pose[0],self.pose[1],self.pose[2],self.pose[3],
            self.speed[0],self.speed[1],self.speed[2],self.speed[3],self.mode as f64,
            self.cat_vy,self.cat_grounded as u8 as f64,self.car_speed,self.jump_time,
            self.jump_pressed as u8 as f64,self.horse_safe_ground[0],self.horse_safe_ground[1]]
    }
    #[cfg(all(feature="blood-game",target_arch="wasm32"))]
    fn blood_op(&mut self,op:u32,args:Vec<f64>)->Option<(u32,Vec<f64>)>{
        let result=crate::blood_rules::blood_flight(op,self.snapshot(),args);
        if result.len()!=28||!result.iter().all(|x|x.is_finite()){return None;}
        let code=result[0] as u32;
        if code==3{return Some((code,Vec::new()));}
        if code!=1&&code!=2{return None;}
        self.pose.copy_from_slice(&result[1..5]);
        self.speed.copy_from_slice(&result[5..9]);
        self.mode=result[9] as u8;
        self.cat_vy=result[10];self.cat_grounded=result[11]!=0.;
        self.car_speed=result[12];self.jump_time=result[13];self.jump_pressed=result[14]!=0.;
        self.horse_safe_ground.copy_from_slice(&result[15..17]);
        if op!=0{self.keys.clear();}
        Some((code,result[17..28].to_vec()))
    }

    fn nearest_road(&self, x: f64, z: f64) -> Option<(f64, f64, f64, f64, f64)> {
        #[cfg(all(feature="blood-game",target_arch="wasm32"))] {
            let q=crate::blood_rules::blood_world_query(1,vec![x,z]);
            if q.len()==6 {return if q[0]!=0. {Some((q[1],q[2],q[3],q[4],q[5]))} else {None};}
        }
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
    pub fn set_obstacles(&mut self, values: Vec<f64>) {
        self.dynamic = values
            .chunks_exact(7)
            .take(768)
            .filter_map(Building::from_dynamic)
            .collect();
        #[cfg(all(feature="blood-game",target_arch="wasm32"))] {
            let mut packed=Vec::new();
            for b in &self.dynamic {b.pack_world(&mut packed);}
            crate::blood_rules::blood_world_dynamic(packed);
        }
    }
    fn radius(mode: u8) -> f64 {
        match mode {
            0 => 1.1,
            1 => 0.50,
            2 => HORSE_RADIUS,
            3 => 0.105,
            4 => 0.085,
            _ => HORSE_RADIUS,
        }
    }
    fn vertical(mode: u8, y: f64) -> (f64, f64) {
        match mode {
            0 => (y - 0.48, y + 0.48),
            1 => (y, y + 0.95),
            2 => (y, y + 1.05),
            3 => (y, y + 0.40),
            4 => (y, y + 0.30),
            _ => (y, y + 1.05),
        }
    }
    fn roof_support(&self, x: f64, z: f64) -> f64 {
        #[cfg(all(feature="blood-game",target_arch="wasm32"))] {
            let q=crate::blood_rules::blood_world_query(0,vec![x,z]);
            if q.len()==1 {return q[0];}
        }
        self.buildings
            .iter()
            .filter(|b| b.roof.is_some() && b.solid_at(x, z))
            .map(|b| b.top_at(x, z) + CLEARANCE + 0.001)
            .fold(CAR_Y, f64::max)
    }
    fn static_contact(
        &self,
        mode: u8,
        x: f64,
        z: f64,
        y: f64,
        prior: Option<[f64; 3]>,
    ) -> Option<(f64, Point)> {
        #[cfg(all(feature="blood-game",target_arch="wasm32"))] {
            let [px,py,pz]=prior.unwrap_or([0.;3]);
            let q=crate::blood_rules::blood_world_query(2,vec![mode as f64,x,z,y,prior.is_some() as u8 as f64,px,py,pz,0.]);
            if q.len()==4 {return if q[0]!=0. {Some((q[1],[q[2],q[3]]))} else {None};}
        }
        let (bottom, top) = Self::vertical(mode, y);
        self.buildings
            .iter()
            .filter_map(|b| {
                // A cat already above this roof can follow its pitched surface, or
                // land on it while falling, but cannot enter through the wall.
                let feet = if mode == 4 && b.roof.is_some() && b.solid_at(x, z) {
                    if let Some([px, py, pz]) = prior {
                        let roof = b.top_at(x, z) + CLEARANCE + 0.001;
                        let on_same = b.solid_at(px, pz)
                            && py >= b.top_at(px, pz) + CLEARANCE - 0.01
                            && roof - py <= 0.19;
                        if on_same || (py >= roof && y <= roof) {
                            bottom.max(roof)
                        } else {
                            bottom
                        }
                    } else {
                        bottom
                    }
                } else {
                    bottom
                };
                let r = Self::radius(mode);
                let hit = b.contact(x, z, feet, top.max(feet + 0.30), r)?;
                // A GPS/landmark spawn might start a drone inside a solid.
                // Allow moving out, never force it to remain stuck at that point.
                if mode == 0 && b.height.is_finite() {
                    if let Some([px, py, pz]) = prior {
                        let (pb, pt) = Self::vertical(mode, py);
                        if b.contact(px, pz, pb, pt, r).is_some() {
                            let cx = (b.min[0] + b.max[0]) * 0.5;
                            let cz = (b.min[1] + b.max[1]) * 0.5;
                            let cy = (b.bottom + b.height) * 0.5;
                            let dist = |x: f64, y: f64, z: f64| {
                                (x - cx).powi(2) + (y - cy).powi(2) + (z - cz).powi(2)
                            };
                            if dist(x, y, z) > dist(px, py, pz) + 1e-10 {
                                return None;
                            }
                        }
                    }
                }
                Some(hit)
            })
            .min_by(|a, b| a.0.total_cmp(&b.0))
    }
    fn dynamic_contact(
        &self,
        mode: u8,
        x: f64,
        z: f64,
        y: f64,
        prior: Option<[f64; 3]>,
    ) -> Option<(f64, Point)> {
        #[cfg(all(feature="blood-game",target_arch="wasm32"))] {
            let [px,py,pz]=prior.unwrap_or([0.;3]);
            let q=crate::blood_rules::blood_world_query(3,vec![mode as f64,x,z,y,prior.is_some() as u8 as f64,px,py,pz,0.]);
            if q.len()==4 {return if q[0]!=0. {Some((q[1],[q[2],q[3]]))} else {None};}
        }
        let (bottom, top) = Self::vertical(mode, y);
        let r = Self::radius(mode);
        self.dynamic
            .iter()
            .filter_map(|b| {
                let hit = b.contact(x, z, bottom, top, r)?;
                if let Some([px, py, pz]) = prior {
                    let (pb, pt) = Self::vertical(mode, py);
                    if b.contact(px, pz, pb, pt, r).is_some() {
                        // If a moving obstacle entered the player, allow escape from
                        // the overlap rather than trapping or displacing the player.
                        let cx = (b.min[0] + b.max[0]) * 0.5;
                        let cz = (b.min[1] + b.max[1]) * 0.5;
                        let cy = (b.bottom + b.height) * 0.5;
                        let dist = |x: f64, y: f64, z: f64| {
                            (x - cx).powi(2) + (y - cy).powi(2) + (z - cz).powi(2)
                        };
                        if dist(x, y, z) > dist(px, py, pz) + 1e-10 {
                            return None;
                        }
                    }
                }
                Some(hit)
            })
            .min_by(|a, b| a.0.total_cmp(&b.0))
    }
    fn actor_contact(
        &self,
        mode: u8,
        x: f64,
        z: f64,
        y: f64,
        prior: Option<[f64; 3]>,
    ) -> Option<(f64, Point)> {
        #[cfg(all(feature="blood-game",target_arch="wasm32"))] {
            let [px,py,pz]=prior.unwrap_or([0.;3]);
            let q=crate::blood_rules::blood_world_query(4,vec![mode as f64,x,z,y,prior.is_some() as u8 as f64,px,py,pz,0.]);
            if q.len()==4 {return if q[0]!=0. {Some((q[1],[q[2],q[3]]))} else {None};}
        }
        self.static_contact(mode, x, z, y, prior)
            .into_iter()
            .chain(self.dynamic_contact(mode, x, z, y, prior))
            .min_by(|a, b| a.0.total_cmp(&b.0))
    }
    #[cfg(test)]
    fn blocked_at(&self, x: f64, z: f64, feet: f64) -> bool {
        self.static_contact(2, x, z, feet, None).is_some()
    }
    #[cfg(test)]
    fn blocked(&self, x: f64, z: f64) -> bool {
        self.blocked_at(x, z, CAR_Y)
    }
    fn bounded_step(
        &self,
        mode: u8,
        x: f64,
        z: f64,
        dx: f64,
        dz: f64,
        feet: f64,
        old_y: f64,
    ) -> Point {
        let candidate = |t: f64| {
            [
                (x + dx * t).clamp(-254., 254.),
                (z + dz * t).clamp(-222., 222.),
            ]
        };
        let blocked = |nx, nz| {
            self.actor_contact(mode, nx, nz, feet, Some([x, old_y, z]))
                .is_some()
        };
        let [nx, nz] = candidate(1.);
        if !blocked(nx, nz) {
            return [nx, nz];
        }
        let (mut lo, mut hi) = (0., 1.);
        for _ in 0..8 {
            let mid = (lo + hi) * 0.5;
            let [mx, mz] = candidate(mid);
            if blocked(mx, mz) {
                hi = mid
            } else {
                lo = mid
            }
        }
        candidate(lo)
    }
    fn move_ground(
        &self,
        mode: u8,
        x: f64,
        z: f64,
        nx: f64,
        nz: f64,
        feet: f64,
        old_y: f64,
    ) -> (f64, f64) {
        #[cfg(all(feature="blood-game",target_arch="wasm32"))] {
            let q=crate::blood_rules::blood_world_query(5,vec![mode as f64,x,z,nx,nz,feet,old_y]);
            if q.len()==2 {return (q[0],q[1]);}
        }
        let count = ((nx - x).hypot(nz - z) / (Self::radius(mode) * 0.65))
            .ceil()
            .max(1.) as usize;
        let dx = (nx - x) / count as f64;
        let dz = (nz - z) / count as f64;
        let (mut x, mut z) = (x, z);
        for _ in 0..count {
            let tx = (x + dx).clamp(-254., 254.);
            let tz = (z + dz).clamp(-222., 222.);
            if let Some((_, [ux, uz])) = self.actor_contact(mode, tx, tz, feet, Some([x, old_y, z]))
            {
                let along = dx * ux + dz * uz;
                let choices = [[dx, dz], [along * ux, along * uz], [dx, 0.], [0., dz]];
                let mut best = [x, z];
                let mut score = 0.;
                for [cx, cz] in choices {
                    let p = self.bounded_step(mode, x, z, cx, cz, feet, old_y);
                    let progress = (p[0] - x) * dx + (p[1] - z) * dz;
                    if progress > score {
                        best = p;
                        score = progress
                    }
                    if mode == 1 {
                        break;
                    } // car remains in its road corridor
                }
                [x, z] = best;
            } else {
                x = tx;
                z = tz;
            }
        }
        (x, z)
    }
    #[cfg(test)]
    fn move_horse(&self, x: f64, z: f64, nx: f64, nz: f64, feet: f64) -> (f64, f64) {
        self.move_ground(2, x, z, nx, nz, feet, feet)
    }
    fn move_drone(&self, from: [f64; 3], to: [f64; 3]) -> [f64; 3] {
        #[cfg(all(feature="blood-game",target_arch="wasm32"))] {
            let q=crate::blood_rules::blood_world_query(6,from.into_iter().chain(to).collect());
            if q.len()==3 {return [q[0],q[1],q[2]];}
        }
        let [dx, dy, dz] = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
        let count = ((dx * dx + dy * dy + dz * dz).sqrt() / 0.45).ceil().max(1.) as usize;
        let [dx, dy, dz] = [dx / count as f64, dy / count as f64, dz / count as f64];
        let mut p = from;
        for _ in 0..count {
            for attempt in [
                [dx, dy, dz],
                [dx, 0., dz],
                [0., dy, 0.],
                [dx, 0., 0.],
                [0., 0., dz],
            ] {
                let n = [p[0] + attempt[0], p[1] + attempt[1], p[2] + attempt[2]];
                if self.actor_contact(0, n[0], n[2], n[1], Some(p)).is_none() {
                    p = n;
                    break;
                }
            }
        }
        p
    }
    fn place_horse(&mut self) {
        let (x, z) = (self.pose[0], self.pose[2]);
        let support = if self.mode == 4 {
            self.roof_support(x, z)
        } else {
            CAR_Y
        };
        if self.mode == 4 && support > CAR_Y && self.pose[1] >= support - 0.1 {
            self.pose[1] = support;
            self.cat_grounded = true;
            self.cat_vy = 0.;
            self.horse_safe_ground = [x, z];
            return;
        }
        self.pose[1] = CAR_Y;
        self.cat_grounded = true;
        self.cat_vy = 0.;
        if self.static_contact(self.mode, x, z, CAR_Y, None).is_some() {
            // Prefer a close legal point when spawning inside a mapped building.
            let mut found = None;
            'search: for radius in 1..=100 {
                for n in 0..24 {
                    let a = n as f64 * std::f64::consts::TAU / 24.;
                    let nx = (x + a.cos() * radius as f64 * 0.25).clamp(-254., 254.);
                    let nz = (z + a.sin() * radius as f64 * 0.25).clamp(-222., 222.);
                    if self
                        .static_contact(self.mode, nx, nz, CAR_Y, None)
                        .is_none()
                    {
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
        #[cfg(all(feature="blood-game",target_arch="wasm32"))]
        if self.blood_op(1,vec![mode as f64]).is_some(){return;}
        if self.mode == mode || mode > 4 {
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
            2..=4 => self.place_horse(),
            _ => self.pose[1] = 7.,
        }
    }
    pub fn go(&mut self, i: usize) {
        #[cfg(all(feature="blood-game",target_arch="wasm32"))]
        if self.blood_op(2,vec![i as f64]).is_some(){return;}
        self.pose = PLACES[i].1;
        self.jump_time = 0.;
        self.jump_pressed = false;
        self.speed = [0.; 4];
        self.car_speed = 0.;
        self.keys.clear();
        match self.mode {
            1 => self.place_car(),
            2..=4 => self.place_horse(),
            _ => {}
        }
    }
    /// Restore only bounded game state; never restore old inputs or velocities.
    pub fn restore(&mut self, x: f64, z: f64, y: f64, yaw: f64, mode: u8) -> bool {
        #[cfg(all(feature="blood-game",target_arch="wasm32"))]
        if let Some((code,_))=self.blood_op(3,vec![x,z,y,yaw,mode as f64]){return code==1;}
        if ![x, z, y, yaw].iter().all(|n| n.is_finite())
            || x.abs() > 254.
            || z.abs() > 222.
            || !(0. ..=125.).contains(&y)
            || mode > 4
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
            2..=4 => self.place_horse(),
            _ => {
                self.pose[1] = y.clamp(DRONE_FLOOR, 125.);
            }
        }
        true
    }
    pub fn step(&mut self, dt: f64) -> Vec<f64> {
        #[cfg(all(feature="blood-game",target_arch="wasm32"))] {
            let mut args=vec![dt];
            args.extend(["w","s","a","d","q","e","arrowup","arrowdown","arrowleft","arrowright"," "].iter().map(|k|self.keys.contains(*k) as u8 as f64));
            if let Some((1,frame))=self.blood_op(0,args){return frame;}
        }
        let dt = dt.clamp(0., 0.06);
        let k = |s: &str| if self.keys.contains(s) { 1.0_f64 } else { 0. };
        if self.mode != 0 {
            let gas = k("w").max(k("arrowup")) - k("s").max(k("arrowdown"));
            let steering =
                k("a").max(k("q")).max(k("arrowleft")) - k("d").max(k("e")).max(k("arrowright"));
            let space = k(" ") > 0.;
            let old_y = self.pose[1];
            let mut feet = CAR_Y;
            if self.mode == 2 || self.mode == 3 {
                let mut jump=[self.jump_time,self.jump_pressed as u8 as f64,0.];
                crate::blood_rules::jump(&mut jump,self.mode,dt,space);
                self.jump_time=jump[0];
                self.jump_pressed=jump[1]!=0.;
                feet=jump[2];
                if self
                    .static_contact(self.mode, self.pose[0], self.pose[2], feet, None)
                    .is_some()
                {
                    let [sx, sz] = self.horse_safe_ground;
                    if self
                        .static_contact(self.mode, sx, sz, CAR_Y, None)
                        .is_none()
                    {
                        self.pose[0] = sx;
                        self.pose[2] = sz;
                    } else {
                        self.place_horse();
                    }
                    self.car_speed = 0.;
                }
                if (feet - old_y).abs() > 1e-8
                    && self
                        .dynamic_contact(
                            self.mode,
                            self.pose[0],
                            self.pose[2],
                            feet,
                            Some([self.pose[0], old_y, self.pose[2]]),
                        )
                        .is_some()
                {
                    // Do not enter a branch overhead or fall through a moving
                    // obstacle underneath. Once clear, the animal returns to ground.
                    if feet > old_y {
                        self.jump_time = 0.;
                    }
                    feet = old_y;
                }
            } else if self.mode == 4 {
                let current = self.roof_support(self.pose[0], self.pose[2]);
                let mut cat=[old_y,self.cat_vy,self.cat_grounded as u8 as f64,self.jump_pressed as u8 as f64];
                crate::blood_rules::cat(&mut cat,dt,space,current);
                feet=cat[0];self.cat_vy=cat[1];self.cat_grounded=cat[2]!=0.;self.jump_pressed=cat[3]!=0.;
                if (feet - old_y).abs() > 1e-8
                    && self
                        .dynamic_contact(
                            4,
                            self.pose[0],
                            self.pose[2],
                            feet,
                            Some([self.pose[0], old_y, self.pose[2]]),
                        )
                        .is_some()
                {
                    feet = old_y;
                    self.cat_vy = -0.4;
                    self.cat_grounded = false;
                }
            }
            let mut ground=[self.pose[0],self.pose[2],self.pose[3],self.car_speed,0.,0.,0.,0.];
            crate::blood_rules::ground(&mut ground,self.mode,dt,gas,steering,space);
            self.pose[3]=ground[2];self.car_speed=ground[3];
            let (vx,vz)=(ground[4],ground[5]);
            let (mut nx,mut nz)=(ground[0],ground[1]);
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
            }
            let (x, z) = (self.pose[0], self.pose[2]);
            let intended = (nx - x).hypot(nz - z);
            (nx, nz) = self.move_ground(self.mode, x, z, nx, nz, feet, old_y);
            if intended > 1e-6 && (nx - x).hypot(nz - z) < intended * 0.1 {
                self.car_speed = 0.;
            }
            if self.mode == 2 || self.mode == 3 {
                if self
                    .static_contact(self.mode, nx, nz, CAR_Y, None)
                    .is_none()
                {
                    self.horse_safe_ground = [nx, nz];
                }
            } else if self.mode == 4 {
                let support = self.roof_support(nx, nz);
                if self.cat_grounded {
                    if (support - old_y).abs() <= 0.19 || (feet - support).abs() <= 0.03 {
                        feet = support;
                    } else {
                        self.cat_grounded = false;
                        self.cat_vy = 0.;
                    }
                } else if self.cat_vy <= 0. && feet <= support && old_y >= support - 0.02 {
                    feet = support;
                    self.cat_grounded = true;
                    self.cat_vy = 0.;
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
                if self.mode == 4 {
                    if self.cat_grounded {
                        0.
                    } else {
                        1.
                    }
                } else if self.jump_time > 0. || feet > CAR_Y + 0.02 {
                    1.
                } else {
                    0.
                },
                if self.mode == 4 {
                    self.roof_support(nx, nz)
                } else {
                    CAR_Y
                },
            ];
        }
        let from = [self.pose[0], self.pose[1], self.pose[2]];
        let mut motion = [self.pose[0], self.pose[1], self.pose[2], self.pose[3],
            self.speed[0], self.speed[1], self.speed[2], self.speed[3]];
        propose_game(&mut motion, dt,
            k("q").max(k("arrowleft")) - k("e").max(k("arrowright")),
            k("w") - k("s"), k("d") - k("a"), k("arrowup") - k("arrowdown"));
        self.pose[3] = motion[3];
        self.speed.copy_from_slice(&motion[4..8]);
        let to = [motion[0], motion[1], motion[2]];
        let next = self.move_drone(from, to);
        for i in 0..3 {
            if (next[i] - to[i]).abs() > 1e-5 {
                self.speed[i] = 0.;
            }
            self.pose[i] = next[i];
        }
        let [x, y, z, yaw] = self.pose;
        vec![
            x,
            y,
            z,
            yaw,
            self.speed[0],
            self.speed[2],
            0.,
            0.,
            0.,
            0.,
            y,
        ]
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    // Export deterministic results from the native reference for the compiled Blood gate.
    #[test]
    fn blood_world_reference_fixtures() {
        let Ok(path)=std::env::var("BLOOD_WORLD_FIXTURES") else {return};
        let mut f=Flight::default();
        f.set_obstacles(vec![0.,0.,1.,2.,0.4,0.1,1.3,25.,25.,2.,1.,0.3,0.4,2.]);
        let mut world=vec![];for b in &f.buildings {b.pack_world(&mut world);}
        let mut dynamic=vec![];for b in &f.dynamic {b.pack_world(&mut dynamic);}
        let roads:Vec<_>=f.roads.iter().flat_map(|r|[r.x,r.z,r.u,r.v,r.width]).collect();
        let mut cases=vec![];
        let mut seed=577u32;
        let mut rnd=||{seed=seed.wrapping_mul(1664525).wrapping_add(1013904223);seed as f64/4294967296.};
        let encode=|p:Option<(f64,Point)>|p.map_or(vec![0.],|(d,[ux,uz])|vec![1.,d,ux,uz]);
        for i in 0..1200 {
            let b=&f.buildings[i%f.buildings.len()];
            let x=if i%2==0 {b.min[0]+rnd()*(b.max[0]-b.min[0]+2.)-1.} else {rnd()*508.-254.};
            let z=if i%2==0 {b.min[1]+rnd()*(b.max[1]-b.min[1]+2.)-1.} else {rnd()*444.-222.};
            let mode=(i%5) as u8;
            let y=if i%4==0 {0.105} else {rnd()*3.};
            let prior=if i%3==0 {None} else {Some([x+rnd()-0.5,y+rnd()*0.5-0.25,z+rnd()-0.5])};
            let [px,py,pz]=prior.unwrap_or([0.;3]);
            let args=vec![mode as f64,x,z,y,prior.is_some() as u8 as f64,px,py,pz,0.];
            cases.push((0,vec![x,z],vec![f.roof_support(x,z)]));
            let road=f.nearest_road(x,z).map_or(vec![0.],|(d,a,b,c,e)|vec![1.,d,a,b,c,e]);
            cases.push((1,vec![x,z],road));
            cases.push((2,args.clone(),encode(f.static_contact(mode,x,z,y,prior))));
            cases.push((3,args.clone(),encode(f.dynamic_contact(mode,x,z,y,prior))));
            cases.push((4,args,encode(f.actor_contact(mode,x,z,y,prior))));
            let nx=x+rnd()-0.5;let nz=z+rnd()-0.5;
            if mode==0 {
                let ny=y+rnd()-0.5;
                cases.push((6,vec![x,y,z,nx,ny,nz],f.move_drone([x,y,z],[nx,ny,nz]).to_vec()));
            } else {
                let (a,b)=f.move_ground(mode,x,z,nx,nz,y,py);
                cases.push((5,vec![mode as f64,x,z,nx,nz,y,py],vec![a,b]));
            }
        }
        std::fs::write(path,serde_json::to_vec(&serde_json::json!({"world":world,"dynamic":dynamic,"roads":roads,"cases":cases})).unwrap()).unwrap();
    }
    #[test]
    fn blood_flight_reference_fixtures(){
        let Ok(path)=std::env::var("BLOOD_FLIGHT_FIXTURES") else {return};
        let mut f=Flight::default();
        f.set_obstacles(vec![7.,14.,1.,2.,0.4,0.1,1.3,25.,25.,2.,1.,0.3,0.4,2.]);
        let mut world=vec![];for b in &f.buildings {b.pack_world(&mut world);}
        let mut dynamic=vec![];for b in &f.dynamic {b.pack_world(&mut dynamic);}
        let roads:Vec<_>=f.roads.iter().flat_map(|r|[r.x,r.z,r.u,r.v,r.width]).collect();
        let mut cases=vec![];
        let mut seed=747u32;
        let mut rnd=||{seed=seed.wrapping_mul(1664525).wrapping_add(1013904223);seed as f64/4294967296.};
        let keys=["w","s","a","d","q","e","arrowup","arrowdown","arrowleft","arrowright"," "];
        for mode in 0..5 {
            for dest in 0..8 {
                let before=f.snapshot();let code=if f.mode==mode {3}else{1};
                f.set_mode(mode);cases.push((1,vec![mode as f64],before,code,f.snapshot(),vec![]));
                let before=f.snapshot();f.go(dest);cases.push((2,vec![dest as f64],before,1,f.snapshot(),vec![]));
                for step in 0..90 {
                    f.keys.clear();
                    for (i,k) in keys.iter().enumerate(){if (i==0&&step<40)||(i==10&&step%40<9)||rnd()<0.07 {f.keys.insert(k.to_string());}}
                    let dt=if step==0 {0.}else {rnd()*0.07};
                    let mut args=vec![dt];args.extend(keys.iter().map(|k|f.keys.contains(*k) as u8 as f64));
                    let before=f.snapshot();let frame=f.step(dt);
                    cases.push((0,args,before,1,f.snapshot(),frame));
                }
                let b=&f.buildings[(dest*17+mode as usize*11)%f.buildings.len()];
                let x=(b.min[0]+b.max[0])*0.5;let z=(b.min[1]+b.max[1])*0.5;let y=if mode==4 {4.} else {0.65};
                let before=f.snapshot();let ok=f.restore(x,z,y,0.1,mode);
                cases.push((3,vec![x,z,y,0.1,mode as f64],before,if ok {1}else{2},f.snapshot(),vec![]));
            }
        }
        let before=f.snapshot();assert!(!f.restore(400.,0.,1.,0.,4));cases.push((3,vec![400.,0.,1.,0.,4.],before,2,f.snapshot(),vec![]));
        std::fs::write(path,serde_json::to_vec(&serde_json::json!({"world":world,"dynamic":dynamic,"roads":roads,"cases":cases})).unwrap()).unwrap();
    }
    fn building(rings: Vec<Vec<[f64; 2]>>) -> Building {
        Building::from_rings(rings).expect("valid test polygon")
    }
    fn rect(x0: f64, z0: f64, x1: f64, z1: f64) -> Building {
        building(vec![vec![[x0, z0], [x1, z0], [x1, z1], [x0, z1]]])
    }
    #[test]
    fn pets_are_distinct_fast_and_can_jump() {
        let mut f = Flight::default();
        f.buildings.clear();
        let mut speeds = vec![];
        for mode in [2, 3, 4] {
            assert!(f.restore(0., 0., CAR_Y, 0., mode));
            f.keys.insert("w".into());
            f.keys.insert(" ".into());
            let mut peak = CAR_Y;
            for _ in 0..40 {
                let p = f.step(0.05);
                peak = peak.max(p[1]);
            }
            let p = f.step(0.);
            speeds.push(p[7]);
            assert_eq!(p[6], mode as f64);
            assert_eq!(p[9], 0.);
            assert!((p[1] - CAR_Y).abs() < 0.001);
            match mode {
                2 => assert!(peak > 0.6 && peak < 0.8),
                3 => assert!(peak > 0.4 && peak < 0.7),
                4 => assert!(peak > 2.7),
                _ => unreachable!(),
            }
        }
        assert!(speeds[1] > speeds[0] && speeds[2] > speeds[1]);
    }
    #[test]
    fn cat_can_land_on_roof_walk_and_fall_safely() {
        let mut f = Flight::default();
        let mut house = rect(0., -2., 5., 2.);
        house.height = 1.65;
        house.roof = Some(Roof {
            x: 2.5,
            z: 0.,
            d: 4.,
            a: 0.,
            base: 1.35,
            rise: 0.30,
        });
        f.buildings = vec![house];
        f.restore(-0.45, 0., CAR_Y, -std::f64::consts::FRAC_PI_2, 4);
        f.car_speed = 3.8;
        f.keys.insert("w".into());
        f.keys.insert(" ".into());
        for _ in 0..45 {
            let p = f.step(0.05);
            if p[0] > 1.3 {
                f.keys.remove("w");
            }
        }
        let p = f.step(0.);
        assert!(p[0] > 0.5 && p[0] < 4.8);
        assert!((p[1] - f.roof_support(p[0], p[2])).abs() < 0.001 && p[1] > 1.4);
        assert_eq!(p[9], 0.);
        assert!(f.restore(p[0], p[2], p[1], std::f64::consts::PI, 4));
        f.keys.insert("w".into());
        for _ in 0..50 {
            f.step(0.05);
        }
        assert!(f.step(0.)[2] > 2.);
        for _ in 0..20 {
            f.step(0.05);
        }
        assert!((f.step(0.)[1] - CAR_Y).abs() < 0.001);
    }
    #[test]
    fn packed_dynamic_obstacles_stop_ground_actors_and_clear_each_frame() {
        let mut f = Flight::default();
        f.buildings.clear();
        f.set_obstacles(vec![
            0., 0., 0.6, 2., 0., 0., 1.25, 3., 4., -1., 1., 0., 0., 3.,
        ]);
        assert_eq!(f.dynamic.len(), 1);
        for mode in [2, 3, 4] {
            f.restore(-2., 0., CAR_Y, -std::f64::consts::FRAC_PI_2, mode);
            f.keys.insert("w".into());
            for _ in 0..60 {
                f.step(0.05);
            }
            assert!(f.step(0.)[0] <= -0.3 - Flight::radius(mode) + 0.002);
        }
        f.set_obstacles(vec![]);
        for _ in 0..25 {
            f.step(0.05);
        }
        assert!(f.step(0.)[0] > 1.);
    }
    #[test]
    fn drone_can_descend_close_to_people_but_does_not_cross_them() {
        let mut f = Flight::default();
        f.buildings.clear();
        f.restore(-3., 0., 2., -std::f64::consts::FRAC_PI_2, 0);
        f.keys.insert("arrowdown".into());
        for _ in 0..30 {
            f.step(0.05);
        }
        assert!((f.step(0.)[1] - DRONE_FLOOR).abs() < 0.01);
        f.keys.clear();
        f.keys.insert("w".into());
        f.set_obstacles(vec![0., 0., 0.35, 0.35, 0., 0., 0.70]);
        for _ in 0..30 {
            f.step(0.05);
        }
        assert!(f.step(0.)[0] <= -1.27);
    }
    #[test]
    fn drone_respects_obstacle_vertical_range_and_can_climb_above() {
        let mut f = Flight::default();
        f.buildings.clear();
        f.restore(-4., 0., 7., -std::f64::consts::FRAC_PI_2, 0);
        f.set_obstacles(vec![0., 0., 1., 2., 0., 5.5, 8.5]);
        f.keys.insert("w".into());
        for _ in 0..35 {
            f.step(0.05);
        }
        assert!(f.step(0.)[0] <= -1.59);
        f.keys.clear();
        f.keys.insert("arrowup".into());
        for _ in 0..30 {
            f.step(0.05);
        }
        assert!(f.step(0.)[1] > 9.1);
        f.keys.clear();
        f.keys.insert("w".into());
        for _ in 0..35 {
            f.step(0.05);
        }
        assert!(f.step(0.)[0] > 1.);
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
    fn car_can_reverse_away_from_parked_vehicle_and_stop_after_release() {
        let mut f = Flight::default();
        f.buildings.clear();
        f.roads = vec![Road { x: 0., z: -30., u: 0., v: 30., width: 4.4 }];
        assert!(f.restore(0., 0., CAR_Y, 0., 1));
        f.set_obstacles(vec![0., -4., 0.95, 1.9, 0., 0., 1.3]);
        f.keys.insert("w".into());
        for _ in 0..100 { f.step(0.05); }
        let blocked = f.step(0.)[2];
        assert!(blocked < -0.5 && blocked > -4.0);
        f.keys.clear();
        f.keys.insert("s".into());
        for _ in 0..40 { f.step(0.05); }
        let reversed = f.step(0.)[2];
        assert!(reversed > blocked + 2.);
        f.keys.clear();
        for _ in 0..100 { f.step(0.05); }
        assert!(f.step(0.)[7].abs() < 0.001);
    }
    #[test]
    fn drone_vertical_release_and_opposite_stop_previous_velocity() {
        let mut f = Flight::default();
        f.restore(0., 0., 70., 0., 0);
        f.keys.insert("arrowup".into());
        for _ in 0..20 { f.step(0.05); }
        let y = f.step(0.)[1];
        f.keys.clear();
        assert_eq!(f.step(0.05)[1], y, "released ascent must stop immediately");
        f.keys.insert("arrowdown".into());
        for _ in 0..20 { f.step(0.05); }
        let y = f.step(0.)[1];
        f.keys.clear();
        f.keys.insert("arrowup".into());
        assert!(f.step(0.05)[1] > y, "opposing climb must not keep falling");
        for _ in 0..20 { f.step(0.05); }
        let y = f.step(0.)[1];
        f.keys.clear();
        f.keys.insert("arrowdown".into());
        assert!(f.step(0.05)[1] < y, "opposing descent must not keep climbing");
        let y = f.step(0.)[1];
        f.keys.clear();
        assert_eq!(f.step(0.05)[1],y,"released descent must stop immediately");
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
