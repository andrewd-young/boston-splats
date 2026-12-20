// Offset both edges to the angle bisectors. Keep a flat landing on
// either side of a bend so the walking plane meets both adjoining runs.
use super::{Frame, Rail, World, IRON};
pub(super) struct Run {
    f: Frame,
    width: f32,
    length: f32,
    ends: [f32; 2],
    turns: [f32; 2],
}
impl Run {
    pub(super) fn new(path: &[[f32; 7]], i: usize) -> Self {
        let [width, h, k, x, z, a, b] = path[i];
        let angle = (b - z).atan2(a - x);
        let mut turns = [0.; 2];
        for &[_, _, _, u, v, s, t] in path {
            let turn = (((t - v).atan2(s - u) - angle) * 0.5).tan();
            if [s, t] == [x, z] {
                turns[0] = -turn;
            }
            if [u, v] == [a, b] {
                turns[1] = -turn;
            }
        }
        Self {
            f: Frame::new(x, z, angle),
            width,
            length: (a - x).hypot(b - z),
            ends: [h, k],
            turns,
        }
    }
    fn height(&self, u: f32) -> f32 {
        let [a, b] = self.turns.map(|t| t.abs() * self.width);
        let t = ((u - a) / (self.length - a - b)).clamp(0., 1.);
        self.ends[0] + (self.ends[1] - self.ends[0]) * t
    }
    pub(super) fn sample(&self, x: f32, z: f32) -> Option<(f32, f32)> {
        let [a, _, b] = self.f.at(0., 0., 0.);
        let [nx, _, nz] = self.f.outward();
        let u = (z - b) * nx - (x - a) * nz;
        let v = -(x - a) * nx - (z - b) * nz;
        (v.abs() <= self.width + 0.001
            && u >= self.turns[0] * v - 0.001
            && u <= self.length + self.turns[1] * v + 0.001)
            .then(|| (v.abs(), self.height(u)))
    }
    pub(super) fn rails(&self, add: &mut impl FnMut(Rail)) {
        for v in [-self.width, self.width] {
            let a = self.turns[0] * v;
            let b = self.length + self.turns[1] * v;
            let n = ((b - a) / 1.85).ceil() as usize;
            let at = |u, h| self.f.at(u, self.height(u) + h, v);
            for i in 0..=n {
                let u = a + (b - a) * i as f32 / n as f32;
                add(Rail::new(at(u, -0.06), at(u, 1.155), [0.066, 0.07], IRON));
                if i < n {
                    let next = a + (b - a) * (i + 1) as f32 / n as f32;
                    for h in [0.28, 0.7, 1.12] {
                        add(Rail::new(
                            at(u, h),
                            at(next, h),
                            [0.051, 0.057],
                            if h > 1. { 0x607281 } else { IRON },
                        ));
                    }
                }
            }
        }
    }
    pub(super) fn draw(&self, w: &mut World) {
        let [nx, _, nz] = self.f.outward();
        let r = self.width;
        let at = |u, h, v| self.f.at(u, self.height(u) + h, v);
        let range = |v: f32| (self.turns[0] * v, self.length + self.turns[1] * v);
        let m = (2. * r / 0.145).ceil() as usize;
        for j in 0..=m {
            let v = r * (2. * j as f32 / m as f32 - 1.);
            let (a, b) = range(v);
            let n = ((b - a) / 0.145).ceil() as usize;
            for i in 0..=n {
                let u = a + (b - a) * i as f32 / n as f32;
                let slope = (self.height(u + 0.05) - self.height(u - 0.05)) * 10.;
                let normal = [nz * slope, 1., -nx * slope].map(|q| q / slope.hypot(1.));
                w.mark(
                    at(u, 0., v),
                    if j == 0 || j == m { 0xadb6bb } else { 0xc3b7a6 },
                    0.179,
                    normal,
                    1 | super::FACADE,
                );
                if i % 2 == 0 && j % 2 == 0 && j > 0 && j < m {
                    w.mark(at(u, -0.40, v), 0x48545c, 0.35, normal.map(|v| -v), 1);
                }
            }
        }
        for sign in [-1., 1.] {
            let v = r * sign;
            let (a, b) = range(v);
            let n = ((b - a) / 0.105).ceil() as usize;
            for i in 0..=n {
                let u = a + (b - a) * i as f32 / n as f32;
                let first = w.points.len();
                w.line(at(u, -0.46, v), at(u, 0.075, v), 0x99aaba, 0.154);
                w.orient_since(first, [-nz * sign, 0., nx * sign], 1);
            }
        }
        let n = (self.length / 10.).ceil() as usize;
        for i in 0..n {
            let u = self.length * (i as f32 + 0.5) / n as f32;
            if self.height(u) > 0.55 {
                w.taper(
                    self.f.at(u, -0.65, 0.),
                    at(u, -0.44, 0.),
                    [0.26, 0.24],
                    0x38434a,
                    0.15,
                );
            }
        }
    }
}
