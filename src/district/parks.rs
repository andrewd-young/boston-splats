use super::{index, District, Feature, Frame};
impl District<'_> {
    pub(super) fn park_edge(&mut self, [x0, z0, x1, z1, spacing, interval]: [f32; 6]) {
        // Search from grass toward either a path or a water edge. Face
        // the bench toward the path and reject benches across bridge ramps.
        for (step, water) in [(spacing, false), (interval, true)] {
            for j in 0..((z1 - z0) / step) as usize {
                let z = z0 + step * (j as f32 + 0.37);
                for i in 0..((x1 - x0) / step).ceil() as usize {
                    let start = x0 + i as f32 * step;
                    for k in 0..(step * 2.) as usize {
                        let x = start + 0.5 * k as f32;
                        if x >= x1
                            || self.ground[index(x, z)][1] < 181
                            || self
                                .spans
                                .iter()
                                .any(|s| super::span_sample(s, x, z, 1.8).is_some())
                        {
                            continue;
                        }
                        let mut found = false;
                        for sign in [-1., 1.] {
                            let p = self.ground[index(x + sign * 1.8, z)];
                            if water && p[2] > 127 {
                                self.add(x, z, Feature::Hedge);
                                found = true;
                                break;
                            } else if !water
                                && p.iter().all(|v| *v < 100)
                                && [-1.3, 1.3]
                                    .iter()
                                    .all(|u| self.ground[index(x, z + u)][1] > 167)
                            {
                                self.add(x, z, Feature::Seat(sign * super::TAU * 0.25));
                                found = true;
                                break;
                            }
                        }
                        if found {
                            break;
                        }
                    }
                }
            }
        }
    }
    pub(super) fn road_fence(&mut self, [x0, x1, z0, z1]: [f32; 4]) {
        // Interpolate the road boundary and join successive samples so
        // neighbouring panels share posts, even on a curving verge.
        let mut last = None;
        for i in 0..=((z1 - z0) / 3.) as usize {
            let z = z0 + i as f32 * 3.;
            let next = (x0 as i32..x1 as i32).rev().find_map(|k| {
                let x = k as f32 + 0.5;
                let distance = (self.ground[index(x, z)][0] as f32 - 127.5) / 85.;
                let edge = x - distance - 1.2;
                if distance.abs() > 1.
                    || self.ground[index(x + 1., z)][0] < 128
                    || self.ground[index(edge, z)][1] < 145
                    || self
                        .spans
                        .iter()
                        .any(|s| super::span_sample(s, edge, z, 1.1).is_some())
                {
                    return None;
                }
                Some(edge)
            });
            if let (Some(a), Some(b)) = (last, next) {
                let dx: f32 = b - a;
                if dx.abs() < 1.8 && self.ground[index((a + b) * 0.5, z - 1.5)][1] > 140 {
                    self.add(a, z - 3., Feature::Fence(3_f32.atan2(dx), dx.hypot(3.)));
                }
            }
            last = next;
        }
    }
}
impl super::World {
    pub(super) fn fence(&mut self, f: Frame, len: f32) {
        for y in [0.3, 0.86] {
            self.line(f.at(0., y, 0.), f.at(len, y, 0.), super::IRON, 0.052);
        }
        self.taper(
            f.at(0., 0.09, 0.),
            f.at(0., 1.14, 0.),
            [0.042, 0.039],
            super::IRON,
            0.057,
        );
        for j in 1..20 {
            let u = j as f32 * len / 20.;
            self.line(f.at(u, 0.12, 0.), f.at(u, 1.04, 0.), super::IRON, 0.032);
        }
    }
}

impl District<'_> {
    pub(super) fn street_trees(
        &mut self,
        anchors: &[[f32; 2]],
        [axis, gap, inset, radius]: [f32; 4],
    ) {
        for &[x, z] in anchors {
            let f = Frame::new(x, z, axis);
            for side in [-1., 1.] {
                let seed = (x.to_bits() ^ z.to_bits().rotate_left(13)).wrapping_mul(2654435761);
                let u = (seed as f32 / u32::MAX as f32 - 0.5) * 6.;
                let road = |u, d| {
                    let [a, _, b] = f.at(u, 0., side * d);
                    self.ground[index(a, b)][0] > 127
                };
                if !road(u, 0.) {
                    continue;
                }
                let Some(i) = (1..=36).find(|i| !road(u, *i as f32 * 0.5)) else {
                    continue;
                };
                let d = i as f32 * 0.5 - 0.25 + inset;
                let [a, _, b] = f.at(u, 0., d * side);
                if [-2., 0., 2.]
                    .iter()
                    .any(|du| road(u + du, d) || !road(u + du, d - inset - 1.))
                {
                    continue;
                }
                if [0., 1.5, 3.].iter().any(|v| {
                    let [px, _, pz] = f.at(u, 0., (d + v) * side);
                    self.plan[super::district_cell(px, pz)] >= 5
                        || self.ground[index(px, pz)].iter().any(|k| *k > 90)
                }) {
                    continue;
                }
                let blocked = (super::tile(b - gap)..=super::tile(b + gap).min(super::TILES - 1))
                    .any(|j| {
                        (super::tile(a - gap)..=super::tile(a + gap).min(super::TILES - 1)).any(
                            |i| {
                                self.tiles[j * super::TILES + i].iter().any(|s| {
                                    let spacing = match s.feature {
                                        Feature::Tree(_) => gap,
                                        Feature::Lamp(..) | Feature::Equipment(..) => 2.1,
                                        _ => return false,
                                    };
                                    (a - s.x).hypot(b - s.z) < spacing
                                })
                            },
                        )
                    });
                if !blocked {
                    self.add(
                        a,
                        b,
                        Feature::Tree(radius * (0.84 + (seed % 97) as f32 * 0.0036)),
                    );
                }
            }
        }
    }
}
impl super::World {
    pub(super) fn thicket(&mut self, x: f32, z: f32, ground: &[super::Pixel]) {
        let palette = match self.seed >> 30 {
            0 => [0x21452c, 0x487a42, 0x86a85b],
            1 => [0x34491e, 0x658338, 0x9db54a],
            _ => [0x1d422c, 0x396a32, 0x72964a],
        };
        let flowering = self.r() < 0.32;
        // An open fan of woody stems above a skirt of smaller plants.
        let tall = self.r() < 0.41;
        if tall {
            let height = 1.12 + 1.18 * self.r();
            let root = [x, 0.11, z];
            for j in 0..6 {
                let angle = j as f32 * 2.4 + self.r() * 0.7;
                let reach = 0.24 + 0.64 * self.r();
                let end = [
                    x + reach * angle.sin(),
                    height * (0.56 + 0.42 * self.r()),
                    z + reach * angle.cos(),
                ];
                let fork = [
                    x + (end[0] - x) * 0.43,
                    end[1] * 0.58,
                    z + (end[2] - z) * 0.43,
                ];
                self.taper(root, fork, [0.031, 0.02], 0x514632, 0.051);
                self.line(fork, end, 0x62563c, 0.029);
                self.shrub(end, 0.38 + reach * 0.16, palette, 152);
                self.shrub(
                    [
                        fork[0] + 0.19 * angle.cos(),
                        fork[1] + 0.12,
                        fork[2] - 0.19 * angle.sin(),
                    ],
                    0.24,
                    palette,
                    69,
                );
            }
        }
        for j in 0..if tall { 5 } else { 7 } {
            let angle = self.r() * super::TAU;
            let offset = j as f32 * 0.37;
            let (a, b) = (x + angle.cos() * offset, z + angle.sin() * offset);
            if ground[index(a, b)][1] < 190 {
                continue;
            }
            let r = if j > 2 || tall {
                0.13 + self.r() * 0.33
            } else {
                0.43 + self.r() * 0.49
            };
            let center = [a, 0.12 + r * 0.56, b];
            self.shrub(center, r, palette, if r < 0.46 { 96 } else { 232 });
            if flowering && j % 2 == 0 {
                for _ in 0..5 {
                    let p = [
                        a + (self.r() - 0.5) * r,
                        center[1] + r * (0.57 + 0.34 * self.r()),
                        b + (self.r() - 0.5) * r,
                    ];
                    self.shrub(p, 0.085, [0x899d58, 0xf2e4af, 0xfbf0d0], 22);
                }
            }
        }
    }
}

pub(super) fn fence_mesh(out: &mut Vec<super::Splat>, f: Frame, length: f32) {
    use super::IRON;
    use crate::furniture::{bar, block};
    for y in [0.3, 0.86] {
        bar(
            out,
            f.at(0., y, 0.),
            f.at(length, y, 0.),
            [0.043, 0.047],
            IRON,
        );
    }
    block(
        out,
        f,
        [-0.086, 0.086],
        [-0.14, 0.25],
        [0.076, -0.076],
        0x726b5d,
    );
    for (start, end, width) in [
        (0.19, 1.13, 0.081),
        (1.09, 1.15, 0.096),
        (1.15, 1.18, 0.059),
    ] {
        bar(
            out,
            f.at(0., start, 0.),
            f.at(0., end, 0.),
            [width, width],
            IRON,
        );
    }
    for i in 1..20 {
        let u = i as f32 * length / 20.;
        bar(
            out,
            f.at(u, 0.22, 0.),
            f.at(u, 1.046, 0.),
            [0.023, 0.024],
            IRON,
        );
    }
}
