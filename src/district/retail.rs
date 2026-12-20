use super::{
    index,
    props::{self, Props},
    Frame, Pixel, Splat, World, IRON, TAU,
};

impl World {
    pub(super) fn shop(
        &mut self,
        f: Frame,
        len: f32,
        ground: &[Pixel],
        [awnings, signs, cafes]: [f32; 3],
        mut mesh: Option<&mut Vec<Splat>>,
    ) {
        let cover = self.r() < awnings;
        let blade = self.r() < signs;
        let cafe = self.r() < cafes;
        let stripe = self.r() < 0.18;
        let depth = 1.1 + self.r() * 0.68;
        let deep = |distance: f32| {
            [0.6, len * 0.5, len - 0.6].into_iter().all(|u| {
                (1..=distance as usize).all(|i| {
                    let [x, _, z] = f.at(u, 0., -(i as f32));
                    ground[index(x, z)].iter().all(|v| *v < 90)
                })
            })
        };
        let cloth = [0x254f48, 0x80362f, 0x343844, 0xc3ac85][self.seed as usize % 4];
        self.shop_windows(f, len, cover.then_some(depth), stripe, mesh.as_deref_mut());
        let [nx, _, nz] = f.outward();
        let side = [-nz, 0., nx];
        let cream = 0xf4e5c6;
        // Keep an unobstructed entry bay at the far end of each shop.
        let door = len - 1.12;
        for u in [door - 0.52, door + 0.52] {
            self.line(f.at(u, 0., -0.5), f.at(u, 2.12, -0.5), IRON, 0.079);
        }
        let start = self.points.len();
        self.panel(
            f.at(door - 0.48, 0.08, -0.46),
            f.at(door + 0.48, 0.08, -0.46),
            f.at(door - 0.48, 2.09, -0.46),
            f.outward(),
            0x213138,
            0.104,
        );
        self.orient_since(start, f.outward(), 3);
        for y in [0.09, 2.1] {
            self.line(
                f.at(door - 0.55, y, -0.54),
                f.at(door + 0.55, y, -0.54),
                IRON,
                0.085,
            );
        }
        self.line(
            f.at(door - 0.34, 0.84, -0.59),
            f.at(door - 0.34, 1.32, -0.59),
            cream,
            0.039,
        );
        let mut props = Props { world: self, mesh };
        if !cover {
            props.panel(
                f.at(0.15, 2.57, -0.39),
                f.at(len - 0.15, 2.57, -0.39),
                f.at(0.15, 2.91, -0.39),
                f.outward(),
                cloth,
                0.106,
            );
            props.line(
                f.at(0.14, 2.54, -0.47),
                f.at(len - 0.14, 2.54, -0.47),
                cream,
                0.037,
            );
        }
        if blade {
            let at = |y, d: f32| f.at(0.16, y, -d);
            props.line(at(3.16, 0.), at(3.16, 1.25), IRON, 0.06);
            for d in [0.48, 1.06] {
                props.line(at(3.16, d), at(3., d), IRON, 0.035);
            }
            props.panel(
                at(2.45, 0.36),
                at(2.45, 1.18),
                at(3., 0.36),
                side,
                cloth,
                0.073,
            );
            if let Some(out) = props.mesh.as_deref_mut() {
                let back = |y, d: f32| f.at(0.135, y, -d);
                props::panel(
                    out,
                    back(2.45, 0.36),
                    back(2.45, 1.18),
                    back(3., 0.36),
                    side.map(|v| -v),
                    cloth,
                    0,
                );
            }
            for y in [2.46, 2.99] {
                props.line(at(y, 0.36), at(y, 1.18), cream, 0.034);
            }
            for i in 0..24 {
                let a = i as f32 * TAU / 24.;
                let point = at(2.72 + 0.15 * a.sin(), 0.77 + 0.15 * a.cos());
                let first = props.world.points.len();
                props.world.mark(point, cream, 0.043, side, 1);
                if let Some(out) = props.mesh.as_deref_mut() {
                    let dot =
                        |y, d| f.at(0.161, 2.72 + 0.15 * a.sin() + y, -0.77 - 0.15 * a.cos() + d);
                    props::panel(
                        out,
                        dot(-0.013, -0.013),
                        dot(-0.013, 0.013),
                        dot(0.013, -0.013),
                        side,
                        cream,
                        0,
                    );
                    crate::furniture::replay(&mut props.world.points[first..]);
                }
            }
        }
        // Leave a walking strip between the patio edge and the curb.
        if cafe && len > 5.1 && deep(6.) {
            for i in 0..((len - 1.9) / 2.7).floor() as usize {
                let c = 1.52 + i as f32 * 2.7;
                self.bistro(f, c, cloth, i == 0);
            }
        } else if !cover && deep(4.) && self.r() < 0.58 {
            for sign in [-1., 1.] {
                for d in [1.25, 1.88] {
                    self.line(
                        f.at(0.86 + sign * 0.29, 0., -d),
                        f.at(0.86, 1.06, -d),
                        0x97613e,
                        0.058,
                    );
                }
                self.panel(
                    f.at(0.86 + sign * 0.23, 0.22, -1.25),
                    f.at(0.86 + sign * 0.23, 0.22, -1.88),
                    f.at(0.86, 1.01, -1.25),
                    side.map(|v| v * sign),
                    0x25312e,
                    0.078,
                );
            }
        }
    }
    fn bistro(&mut self, f: Frame, c: f32, color: u32, umbrella: bool) {
        let at = |u, y, d| f.at(c + u, y, d - 2.5);
        self.taper(at(0., 0., 0.), at(0., 0.75, 0.), [0.11, 0.04], IRON, 0.069);
        for j in -5..=5 {
            let z = j as f32 * 0.073;
            let r = (0.39_f32.powi(2) - z * z).sqrt();
            let start = self.points.len();
            self.line(at(-r, 0.75, z), at(r, 0.75, z), 0xc09968, 0.077);
            self.orient_since(start, [0., 1., 0.], 1);
        }
        for sign in [-1., 1.] {
            let u = sign * 0.68;
            for d in [-0.18, 0.18] {
                for leg in [-0.17, 0.17] {
                    self.line(at(u + leg, 0., d), at(u - leg, 0.46, d), IRON, 0.037);
                }
                self.line(
                    at(u + sign * 0.17, 0.44, d),
                    at(u + sign * 0.24, 0.91, d),
                    IRON,
                    0.04,
                );
            }
            for i in -2..=2 {
                let t = i as f32 * 0.079;
                self.line(at(u + t, 0.46, -0.2), at(u + t, 0.46, 0.2), color, 0.068);
                self.line(
                    at(u + sign * 0.22, 0.76 + t * 0.7, -0.2),
                    at(u + sign * 0.22, 0.76 + t * 0.7, 0.2),
                    color,
                    0.064,
                );
            }
        }
        if umbrella {
            self.taper(
                at(0., 0.75, 0.),
                at(0., 2.64, 0.),
                [0.028, 0.023],
                IRON,
                0.046,
            );
            let [nx, _, nz] = f.outward();
            for j in 0..64 {
                let a = j as f32 * TAU / 64.;
                let (s, t) = a.sin_cos();
                let start = self.points.len();
                self.line(
                    at(0., 2.64, 0.),
                    at(t * 1.04, 2.24, s * 1.04),
                    if j % 8 == 0 { 0xecd7b4 } else { color },
                    0.108,
                );
                self.orient_since(
                    start,
                    [-0.36 * (nz * t + nx * s), 0.933, 0.36 * (nx * t - nz * s)],
                    1,
                );
            }
        }
    }
}
