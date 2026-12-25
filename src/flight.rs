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
#[derive(Default)]
pub struct Flight {
    pub keys: HashSet<String>,
    pose: [f64; 4],
    speed: [f64; 4],
}
impl Flight {
    pub fn go(&mut self, i: usize) {
        self.pose = PLACES[i].1;
        self.speed = [0.; 4];
        self.keys.clear();
    }
    pub fn step(&mut self, dt: f64) -> Vec<f64> {
        let k = |s: &str| if self.keys.contains(s) { 1.0_f64 } else { 0. };
        let f = 1. - (-4. * dt).exp();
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
        vec![x, y, z, yaw, self.speed[0], self.speed[2]]
    }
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
