use std::f32::consts::TAU;
// WebGL reads a 24-byte interleaved vertex. Dates retain quarter-year precision.
#[repr(C)]
struct Splat {
    position_size: [f32; 4],
    tint_seed: [u8; 4],
    lifetime: [u16; 2],
}
struct World {
    points: Vec<Splat>,
    seed: u32,
    start: f32,
    end: f32,
}
impl World {
    fn r(&mut self) -> f32 {
        self.seed = self.seed.wrapping_mul(1664525).wrapping_add(1013904223);
        (self.seed >> 8) as f32 / 16777216.
    }
    fn point(&mut self, x: f32, y: f32, z: f32, c: u32, s: f32) {
        let v = 0.8 + self.r() * 0.36;
        let k = self.r();
        let tint = |shift: u32| (((c >> shift) & 255) as f32 * v) as u8;
        self.points.push(Splat {
            position_size: [x, y, z, s],
            tint_seed: [tint(16), tint(8), tint(0), (k * 255.) as u8],
            lifetime: [(self.start * 4.) as u16, (self.end * 4.) as u16],
        });
    }
    fn line(&mut self, a: [f32; 3], b: [f32; 3], c: u32, s: f32) {
        let n = ((0..3).map(|i| (a[i] - b[i]).abs()).fold(0., f32::max) / s * 1.6).ceil() as i32;
        for i in 0..=n {
            let t = i as f32 / n.max(1) as f32;
            self.point(
                a[0] + (b[0] - a[0]) * t,
                a[1] + (b[1] - a[1]) * t,
                a[2] + (b[2] - a[2]) * t,
                c,
                s,
            );
        }
    }
    fn block(
        &mut self,
        x: f32,
        y: f32,
        z: f32,
        w: f32,
        h: f32,
        d: f32,
        c: u32,
        s: f32,
        style: i32,
    ) {
        for side in 0..4 {
            let width = if side % 2 == 0 { w } else { d };
            let n = (width / s * 1.22).ceil() as i32;
            let m = (h / s * 1.22).ceil() as i32;
            for i in 0..=n {
                let u = width * i as f32 / n as f32;
                let a = u - width / 2.;
                let (px, pz) = match side {
                    0 => (x + a, z),
                    1 => (x + w / 2., z + d / 2. + a),
                    2 => (x + a, z + d),
                    _ => (x - w / 2., z + d / 2. + a),
                };
                for j in 0..=m {
                    let b = h * j as f32 / m as f32;
                    let mut col = c;
                    if style == 1 {
                        if (u + 0.3) % 3.2 < 1.55 && b % 4.1 > 1. && b % 4.1 < 3.4 {
                            col = if self.r() > 0.94 { 0xe5b46c } else { 0x273646 };
                        }
                        if b > h - 0.65 || b % 4.1 < 0.28 {
                            col = 0xc0a18b;
                        }
                    } else if style == 2 {
                        col = if u % 3.5 < s || b % 3.8 < s {
                            0x374e65
                        } else if side == 0 {
                            0x79a6bc
                        } else {
                            0x456981
                        };
                    } else if style == 3 && b % 2.1 < 0.3 {
                        col = 0x9f5643;
                    }
                    if side % 2 == 1 {
                        col = (col >> 1) & 0x7f7f7f;
                    }
                    self.point(px, y + b, pz, col, s);
                }
            }
        }
    }
    fn roof(&mut self, x: f32, y: f32, z: f32, w: f32, h: f32, d: f32, spire: bool) {
        let n = (h * 6.) as i32;
        for i in 0..=n {
            let t = i as f32 / n as f32;
            let a = w * (1. - t) / 2.;
            let b = if spire { t * d / 2. } else { 0. };
            let v = y + h * t;
            let col = if i % 7 == 0 { 0x743f35 } else { 0xb66042 };
            for sign in [-1., 1.] {
                self.line(
                    [x + a * sign, v, z + b],
                    [x + a * sign, v, z + d - b],
                    col,
                    0.26,
                );
            }
            self.line(
                [x - a, v, z + b],
                [x + a, v, z + b],
                if spire { col } else { 0xdca879 },
                0.26,
            );
        }
    }
    fn arch(&mut self, x: f32, y: f32, z: f32, r: f32, h: f32) {
        for i in -16..=16 {
            let a = i as f32 / 16.;
            let b = r * (1. - a * a).sqrt();
            self.line([x + r * a, y, z], [x + r * a, y + h + b, z], 0x30242b, 0.19);
            self.point(x + r * a, y + h + b, z - 0.1, 0xffd098, 0.29);
        }
        for sign in [-1., 1.] {
            self.line(
                [x + r * sign, y, z - 0.1],
                [x + r * sign, y + h, z - 0.1],
                0xeac197,
                0.22,
            );
        }
    }
    fn church(&mut self) {
        self.start = 1877.;
        let stone = 0xd39a71;
        self.block(0., 0., 54., 25., 15., 37., stone, 0.32, 3);
        self.roof(0., 15., 53.5, 26., 9., 37., false);
        self.block(0., 19., 67., 16., 17., 16., stone, 0.32, 3);
        self.roof(0., 36., 66., 18., 12., 18., true);
        for x in [-6., -3., 0., 3., 6.] {
            self.arch(x, 28., 66.5, 0.94, 4.);
        }
        for x in [-12., 12.] {
            self.block(x, 0., 52., 6., 21., 8., stone, 0.26, 3);
            self.roof(x, 21., 51.5, 7., 8., 9., true);
            for a in [-1., 1.] {
                self.arch(x + a, 15., 51.6, 0.6, 2.6);
            }
        }
        self.block(0., 0., 50., 18., 7., 5., stone, 0.24, 0);
        for x in [-6., -3., 0., 3., 6.] {
            self.arch(x, 0., 49.6, 1.28, 3.6);
            self.arch(x, 9., 53.6, 0.9, 3.);
        }
        for _ in 0..1100 {
            let a = self.r() * TAU;
            let r = self.r().sqrt() * 2.2;
            self.point(
                r * a.cos(),
                17. + r * a.sin(),
                53.2,
                if r > 1.85 { 0xf7c89e } else { 0x493538 },
                0.19,
            );
        }
        self.line([0., 47., 75.], [0., 50., 75.], 0xfbe5ae, 0.22);
        self.line([-1., 49., 75.], [1., 49., 75.], 0xfbe5ae, 0.22);
    }
    fn scene(&mut self) {
        self.church();
        self.start = 1976.;
        self.block(43., 0., 107., 41., 186., 32., 0, 0.83, 2);
        for i in 0..22 {
            let x = i as f32 * 18. - 190.;
            let h = 22. + self.r() * 79.;
            self.start = 1910. + self.r() * 105.;
            self.block(x, 0., 165., 17., h, 16., 0x998687, 0.93, 1);
        }
        for sign in [-1., 1.] {
            for i in 0..10 {
                let z = i as f32 * 16. - 37.;
                let h = 12. + self.r() * 15.;
                self.start = 1870. + self.r() * 40.;
                self.block(
                    sign * 64.,
                    0.,
                    z,
                    21.,
                    h,
                    15.8,
                    if i % 2 == 0 { 0x9f5841 } else { 0xc68b63 },
                    0.48,
                    1,
                );
            }
        }
        self.start = 1895.;
        self.block(0., 0., -55., 84., 22., 21., 0xe2c69e, 0.45, 1);
        for sign in [-1., 1.] {
            for i in 0..6 {
                let z = i as f32 * 11. - 10.;
                let x = sign * (15. + 2. * (i as f32 * 4.).sin());
                self.start = 1886. + i as f32 * 3.;
                self.line([x, -0.25, z], [x, 7., z], 0x463134, 0.38);
                for _ in 0..3900 {
                    let a = self.r() * TAU;
                    let r = self.r().sqrt() * 5.;
                    let y = self.r() * 2. - 1.;
                    let c = if y > 0.2 {
                        0xc28b46
                    } else if y > -0.4 {
                        0xa7582a
                    } else {
                        0x663922
                    };
                    let b = r * (1. - y * y).sqrt();
                    self.point(x + a.cos() * b, 8. + y * 4., z + a.sin() * b, c, 0.32);
                }
                let p = sign * 7.;
                self.line([p, -0.2, z], [p, 4., z], 0x28323b, 0.105);
                self.line([p, 4., z], [p, 4.6, z], 0xffde97, 0.29);
                self.point(p, 4.7, z, 0x282d35, 0.31);
            }
        }
        self.ground_cover();
        self.end = 1867.;
        self.start = 1800.;
        for _ in 0..36000 {
            let x = self.r() * 150. - 75.;
            let z = self.r() * 140. - 40.;
            if (x * 0.17 + z * 0.06).sin() + (z * 0.28).cos() > 0.33 && x.abs() > 3. {
                let h = self.r() * 0.75;
                self.line([x, 0., z], [x + 0.13, h, z], 0xd9a34c, 0.1);
            }
        }
        self.end = 2100.;
        self.start = 1800.;
        for i in 0..110 {
            let x = i as f32 * 6. - 330.;
            let h = 4. + self.r() * 12.;
            self.block(x, 0., 235., 6., h, 7., 0x785a50, 1., 0);
        }
    }
}

mod landscape;
#[no_mangle]
pub extern "C" fn generate() -> u64 {
    let mut w = World {
        points: Vec::with_capacity(1000000),
        seed: 1789,
        start: 1800.,
        end: 2100.,
    };
    w.scene();
    // The page creates exactly one immutable world for the lifetime of the module.
    let points = w.points.leak();
    ((points.len() as u64) << 32) | points.as_ptr() as u64
}
