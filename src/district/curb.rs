// Expand the compiler's sparse parking anchors along the configured street axis.
// Infer both curb positions from road coverage, including intersection gaps.
use super::{index, District, Feature, Frame};
impl District<'_> {
    pub(super) fn parking(&mut self, anchors: &[[f32; 2]], [angle, pitch, fill, inset]: [f32; 4]) {
        let mut occupied = Vec::<[f32; 3]>::new();
        for &[x, z] in anchors {
            let f = Frame::new(x, z, angle);
            let mut rng = super::World {
                points: vec![],
                lamp_assets: vec![],
                seed: x.to_bits().rotate_left(11) ^ z.to_bits(),
            };
            for slot in [-1., 0., 1.] {
                let u = slot * pitch + (rng.r() - 0.5) * 0.68;
                let road = |u, d| {
                    let [x, _, z] = f.at(u, 0., d);
                    self.ground[index(x, z)][0] > 127
                };
                if !road(u, 0.) {
                    continue;
                }
                for side in [-1., 1.] {
                    if rng.r() > fill {
                        continue;
                    }
                    let Some(i) = (1..=40).find(|i| !road(u, side * (*i as f32) * 0.5)) else {
                        continue;
                    };
                    let d = side * (i as f32 * 0.5 - 0.25 - inset);
                    if [-3.3, 0., 3.3].iter().any(|offset| {
                        !road(u + offset, d) || road(u + offset, d + side * (inset + 0.9))
                    }) {
                        continue;
                    }
                    // Reject curb returns and road polygons overlapping a lot.
                    // Test both flanks and the sidewalk beyond the doors.
                    if ![-2.55, -1.25, 0., 1.25, 2.55].iter().all(|du| {
                        [-1., 0., 1., inset + 1.6].iter().all(|v| {
                            let [a, _, b] = f.at(u + du, 0., d + side * v);
                            let lot = super::district_cell(a, b);
                            self.plan[lot] < 5 && road(u + du, d + side * v) == (*v <= 1.)
                        })
                    }) {
                        continue;
                    }
                    let [px, _, pz] = f.at(u, 0., d);
                    if self
                        .gaps
                        .iter()
                        .any(|&[x, z, r]| (px - x).hypot(pz - z) < r)
                    {
                        continue;
                    }
                    if occupied
                        .iter()
                        .any(|[a, b, _]| (px - a).hypot(pz - b) < 5.25)
                    {
                        continue;
                    }
                    occupied.push([
                        px,
                        pz,
                        if side > 0. {
                            angle
                        } else {
                            angle + std::f32::consts::PI
                        },
                    ]);
                }
            }
        }
        for [x, z, angle] in occupied {
            self.add(x, z, Feature::Car(angle));
        }
    }
}
impl super::World {
    pub(super) fn tree_pit(&mut self, f: Frame, r: f32) {
        let a = (r * 0.23).clamp(0.64, 0.93);
        self.panel(
            f.at(-a, 0.034, -a),
            f.at(a, 0.034, -a),
            f.at(-a, 0.034, a),
            [0., 1., 0.],
            0x473526,
            0.125,
        );
        let guard = self.seed & 1 == 0;
        if self.seed & 4 != 0 {
            let flower = [0xf1dbb3, 0xc59bba, 0xe3cb71, 0x9cb85e][(self.seed >> 8) as usize % 4];
            for i in 0..9 {
                let angle = i as f32 * super::TAU / 9.;
                let r = 0.14 + self.r() * 0.12;
                let center = f.at(
                    a * 0.67 * angle.cos(),
                    r * 0.65 + 0.04,
                    a * 0.67 * angle.sin(),
                );
                self.shrub(center, r, [0x26442c, 0x558038, 0x86a441], 72);
                if i % 3 == 0 {
                    self.shrub(
                        [center[0], center[1] + r * 0.75, center[2]],
                        0.068,
                        [0x8b9c4c, flower, flower],
                        21,
                    );
                }
            }
        }
        for side in [-a, a] {
            for swap in [true, false] {
                let at = |u, h| {
                    if swap {
                        f.at(side, h, u)
                    } else {
                        f.at(u, h, side)
                    }
                };
                self.line(at(-a, 0.055), at(a, 0.055), 0x726b5e, 0.078);
                if guard {
                    self.line(at(-a, 0.32), at(a, 0.32), super::IRON, 0.038);
                    for i in -4..=4 {
                        let u = i as f32 * a / 4.;
                        self.line(at(u, 0.05), at(u, 0.32), super::IRON, 0.027);
                    }
                }
            }
        }
    }
}

// Integrate short occlusion at texel centres, separately from sun shadows.
fn bench_contact(dab: &mut impl FnMut([f32; 3], f32), f: Frame) {
    for u in [-0.94, 0.94] {
        for v in [-0.17, 0.18] {
            dab(f.at(u, 0., v), 0.82);
        }
    }
}

impl super::Site {
    pub(super) fn contact(&self, shade: &mut [u8]) {
        let (x, z) = (self.x, self.z);
        let mut dab = |[x, _, z]: [f32; 3], radius: f32| {
            for j in -2..=2 {
                for i in -2..=2 {
                    let u = x.floor() + 0.5 + i as f32;
                    let v = z.floor() + 0.5 + j as f32;
                    let t = ((u - x).hypot(v - z) / radius).min(1.);
                    let p = &mut shade[index(u, v)];
                    *p = (*p).min((85. + 170. * t * t) as u8);
                }
            }
        };
        match self.feature {
            Feature::Equipment(..) | Feature::Junction(..) => dab([x, 0., z], 0.85),
            Feature::Tree(_) => dab([x, 0., z], 1.12),
            Feature::Hedge => dab([x, 0., z], 1.15),
            Feature::Seat(angle) => bench_contact(&mut dab, Frame::new(x, z, angle)),
            Feature::Bench => bench_contact(&mut dab, Frame::new(x, z, super::TAU * 0.25)),
            Feature::Lamp(true, _) => {
                let f = Frame::new(x, z + 1.25, 0.);
                for v in [-0.32, 0.32] {
                    dab(f.at(0., 0., v), 0.7);
                }
            }
            Feature::Car(angle) => {
                let f = Frame::new(x, z, angle);
                for i in -3..=3 {
                    dab(f.at(i as f32 * 0.55, 0., 0.), 1.27);
                }
            }
            Feature::Wall {
                yard,
                top,
                end: [a, b],
                ..
            } if yard > 0. => {
                let f = Frame::new(x, z, (b - z).atan2(a - x));
                let len = (b - z).hypot(a - x);
                let mut front = super::Frontage::new(x, z, len, top, false);
                let entry = super::stoop::Entry::new(
                    &mut front,
                    len,
                    yard,
                    top,
                    x.to_bits().rotate_left(11) ^ z.to_bits().wrapping_mul(31337),
                );
                for i in 0..=4 {
                    dab(f.at(entry.center, 0., -entry.foot() * i as f32 / 4.), 1.23);
                }
            }
            _ => {}
        }
    }
}

impl District<'_> {
    // Aim equipment at the adjacent road. Reuse lamp spacing without
    // putting a post on a rack, a tree or the asphalt.
    pub(super) fn furniture(&mut self, probability: f32, offset: f32) {
        let mut fixtures = vec![];
        for s in self.tiles.iter().flatten() {
            let Feature::Lamp(rack, _) = s.feature else {
                continue;
            };
            let (x, z) = (s.x, s.z);
            let seed = (x.to_bits() ^ z.to_bits().rotate_left(11)).wrapping_mul(2654435761);
            if seed as f32 > probability * u32::MAX as f32 {
                continue;
            }
            let road = |x, z| self.ground[index(x, z)][0] as f32;
            let dx = road(x + 1., z) - road(x - 1., z);
            let dz = road(x, z + 1.) - road(x, z - 1.);
            if dx.hypot(dz) < 85. {
                continue;
            }
            let angle = dx.atan2(-dz);
            let f = Frame::new(x, z, angle);
            let u = if rack || seed & 1 == 0 {
                -offset
            } else {
                offset
            };
            let [a, _, b] = f.at(u, 0., 0.);
            if self.ground[index(a, b)].iter().any(|v| *v > 94) {
                continue;
            }
            let [rx, _, rz] = f.at(u, 0., -1.7);
            if road(rx, rz) < 150. {
                continue;
            }
            let blocked =
                (super::tile(b - 1.6)..=super::tile(b + 1.6).min(super::TILES - 1)).any(|j| {
                    (super::tile(a - 1.6)..=super::tile(a + 1.6).min(super::TILES - 1)).any(|i| {
                        self.tiles[j * super::TILES + i].iter().any(|t| {
                            matches!(t.feature, Feature::Tree(_) | Feature::Lamp(..))
                                && (a - t.x).hypot(b - t.z) < 1.55
                        })
                    })
                });
            if !blocked {
                fixtures.push((a, b, angle, seed));
            }
        }
        for (x, z, angle, seed) in fixtures {
            self.add(x, z, Feature::Equipment(angle, (seed >> 8) % 9));
        }
    }
}
impl super::World {
    pub(super) fn equipment(&mut self, f: Frame, kind: u32, mesh: Option<&mut Vec<super::Splat>>) {
        let mut props = super::props::Props { world: self, mesh };
        use super::IRON;
        let first_vertex = props.mesh.as_deref().map_or(0, Vec::len);
        let at = |u, y, d: f32| f.at(u, y, -d);
        let post = |props: &mut super::props::Props, low, high, r0, r1, color| {
            props.taper(at(0., low, 0.), at(0., high, 0.), [r0, r1], color, 0.057)
        };
        let metal = 0x858887;
        let white = 0xeee9d9;
        match kind {
            0 => {
                post(&mut props, 0., 0.57, 0.16, 0.123, 0xa83223);
                post(&mut props, 0.53, 0.64, 0.17, 0.17, 0x94291b);
                post(&mut props, 0.64, 0.77, 0.15, 0.045, 0xc33e29);
                props.taper(
                    at(-0.235, 0.41, 0.),
                    at(0.235, 0.41, 0.),
                    [0.088; 2],
                    0xb33927,
                    0.049,
                );
                props.taper(
                    at(0., 0.4, 0.12),
                    at(0., 0.4, 0.23),
                    [0.102; 2],
                    metal,
                    0.048,
                );
            }
            1 => {
                post(&mut props, 0., 0.82, 0.27, 0.31, 0x254439);
                post(&mut props, 0.82, 0.92, 0.34, 0.31, IRON);
                post(&mut props, 0.92, 0.97, 0.31, 0.18, IRON);
                for i in 0..16 {
                    let a = i as f32 * super::TAU / 16.;
                    props.line(
                        at(0.27 * a.sin(), 0.03, 0.27 * a.cos()),
                        at(0.32 * a.sin(), 0.8, 0.32 * a.cos()),
                        IRON,
                        0.036,
                    );
                }
            }
            2 | 3 => {
                post(&mut props, 0., 1.03, 0.048, 0.041, metal);
                post(&mut props, 0.94, 1.28, 0.108, 0.145, IRON);
                post(&mut props, 1.28, 1.35, 0.145, 0.04, metal);
                props.panel(
                    at(-0.09, 1.1, 0.14),
                    at(0.09, 1.1, 0.14),
                    at(-0.09, 1.23, 0.14),
                    f.outward(),
                    0x617778,
                    0.045,
                );
            }
            4 => {
                let [nx, _, nz] = f.outward();
                props.panel(
                    at(-0.33, 0., 0.19),
                    at(0.33, 0., 0.19),
                    at(-0.33, 1.08, 0.19),
                    f.outward(),
                    0x52645b,
                    0.09,
                );
                props.panel(
                    at(-0.33, 0., -0.19),
                    at(0.33, 0., -0.19),
                    at(-0.33, 1.08, -0.19),
                    [-nx, 0., -nz],
                    0x52645b,
                    0.09,
                );
                for sign in [-1., 1.] {
                    let u = sign * 0.33;
                    props.panel(
                        at(u, 0., -0.19),
                        at(u, 0., 0.19),
                        at(u, 1.08, -0.19),
                        [-nz * sign, 0., nx * sign],
                        0x49574e,
                        0.09,
                    );
                }
                props.panel(
                    at(-0.33, 1.08, -0.19),
                    at(0.33, 1.08, -0.19),
                    at(-0.33, 1.08, 0.19),
                    [0., 1., 0.],
                    metal,
                    0.09,
                );
                for i in 0..5 {
                    let y = 0.72 + i as f32 * 0.05;
                    props.line(at(-0.23, y, 0.245), at(0.23, y, 0.245), IRON, 0.028);
                }
            }
            _ => {
                post(&mut props, 0., 2.67, 0.042, 0.029, metal);
                let tint = if kind == 5 { 0x9f392b } else { 0x265547 };
                props.panel(
                    at(-0.17, 1.86, 0.052),
                    at(0.17, 1.86, 0.052),
                    at(-0.17, 2.47, 0.052),
                    f.outward(),
                    white,
                    0.052,
                );
                for y in [1.91, 2.01, 2.39] {
                    props.line(at(-0.133, y, 0.094), at(0.133, y, 0.094), tint, 0.039);
                }
                for (a, b, c, d) in [
                    (-0.05, 2.09, -0.05, 2.31),
                    (-0.05, 2.31, 0.067, 2.31),
                    (0.067, 2.31, 0.067, 2.2),
                    (0.067, 2.2, -0.05, 2.2),
                ] {
                    props.line(at(a, b, 0.096), at(c, d, 0.096), tint, 0.032);
                }
                if kind == 5 {
                    props.line(at(-0.11, 2.08, 0.132), at(0.11, 2.32, 0.132), tint, 0.03);
                }
            }
        }
        if let Some(out) = props.mesh {
            super::props::fit_ground(&mut out[first_vertex..]);
        }
        if kind == 2 || kind == 6 {
            let center = if kind == 2 { 1.32 } else { 3.69 };
            for i in -6..=6 {
                let z = i as f32 * 0.048;
                let r = if kind == 2 {
                    0.34
                } else {
                    (0.31_f32.powi(2) - z * z).sqrt()
                };
                let start = self.points.len();
                self.line(
                    at(-r, -0.063, center + z),
                    at(r, -0.063, center + z),
                    if i % 2 == 0 { 0x43413d } else { IRON },
                    0.052,
                );
                self.orient_since(start, [0., 1., 0.], 1);
            }
        }
    }
}
