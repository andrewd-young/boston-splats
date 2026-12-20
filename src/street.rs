// Street furniture is illustrative. The local frame follows the curb or facade.
use crate::{
    district::props::{self, Props},
    furniture::replay,
    landscape::index,
    park::{Frame, IRON},
    Splat, World,
};
use std::f32::consts::{FRAC_PI_2, PI};

impl World {
    pub(super) fn storefront(&mut self, f: Frame, width: f32) {
        self.shop_windows(f, width, Some(1.48), false, None);
    }
    pub(super) fn shop_windows(
        &mut self,
        f: Frame,
        width: f32,
        awning: Option<f32>,
        striped: bool,
        mut mesh: Option<&mut Vec<Splat>>,
    ) {
        let fabric = [0x15574e, 0x893a32, 0x243953, 0x39544a, 0x975a32][self.seed as usize % 5];
        let bays = (width / 3.6).round().max(1.) as usize;
        let span = width / bays as f32;
        for bay in 0..bays {
            let center = (bay as f32 + 0.5) * span;
            let half = span * 0.43;
            let fabric_color = |i| {
                if striped && (i / 4) % 2 == 1 {
                    0xe3d7bf
                } else {
                    fabric
                }
            };
            let anchor = |u| f.at(u, 2.86, -0.37);
            let fold = |u, depth: f32| f.at(u, 2.38, -depth);
            let hem = |u, depth: f32| f.at(u, 2.16, -depth);
            for i in 0..=32 {
                let u = center + half * (i as f32 / 16. - 1.);
                let tint = if i % 16 == 0 {
                    IRON
                } else if bay == 0 {
                    0x233038
                } else {
                    0x566477
                };
                let pane = self.points.len();
                self.line(f.at(u, 0.24, -0.32), f.at(u, 2.86, -0.32), tint, 0.11);
                self.orient_since(pane, f.outward(), if tint == IRON { 1 } else { 3 });
                if let Some(depth) = awning {
                    let cloth = fabric_color(i);
                    let roof_start = self.points.len();
                    let start = roof_start;
                    self.line(anchor(u), fold(u, depth), cloth, 0.115);
                    let [nx, _, nz] = f.outward();
                    let norm = (depth - 0.37).hypot(0.48);
                    self.orient_since(
                        start,
                        [nx * 0.48 / norm, (depth - 0.37) / norm, nz * 0.48 / norm],
                        1,
                    );
                    let start = self.points.len();
                    self.line(fold(u, depth), hem(u, depth), cloth, 0.115);
                    self.orient_since(start, f.outward(), 1);
                    if mesh.is_some() {
                        replay(&mut self.points[roof_start..]);
                    }
                }
            }
            for y in [0.24, 1.93] {
                self.line(
                    f.at(center - half, y, -0.42),
                    f.at(center + half, y, -0.42),
                    IRON,
                    0.069,
                );
            }
            if let Some(depth) = awning {
                let mut props = Props {
                    world: self,
                    mesh: mesh.as_deref_mut(),
                };
                props.line(
                    f.at(center - half, 2.16, -depth - 0.01),
                    f.at(center + half, 2.16, -depth - 0.01),
                    0xe2cfa7,
                    0.041,
                );
                if let Some(out) = props.mesh {
                    for stripe in 0..if striped { 8 } else { 1 } {
                        let bands = if striped { 8. } else { 1. };
                        let u = |j| center + half * (2. * j as f32 / bands - 1.);
                        let (a, b) = (u(stripe), u(stripe + 1));
                        let cloth = fabric_color(stripe * 4);
                        for (p, q, r, normal) in [
                            (anchor(a), anchor(b), fold(a, depth), [0., 1., 0.]),
                            (fold(a, depth), fold(b, depth), hem(a, depth), f.outward()),
                        ] {
                            props::panel(out, p, q, r, normal, cloth, 0);
                            let lining =
                                |v: [f32; 3]| std::array::from_fn(|i| v[i] - 0.004 * normal[i]);
                            props::panel(
                                out,
                                lining(p),
                                lining(q),
                                lining(r),
                                normal.map(|n| -n),
                                cloth,
                                0,
                            );
                        }
                    }
                }
            }
        }
    }

    // Sweep a variable roofline along the curb. Wheel wells, glass and
    // trim follow the same profile on a short hatchback or a longer sedan.
    pub(super) fn car(&mut self, f: Frame, paint: u32, hatch: bool, district: bool) {
        let radius: f32 = if district { 0.126 } else { 0.085 };
        let [nx, _, nz] = f.outward();
        let profile = crate::vehicle::Profile::new(hatch);
        let length = profile.length;
        // Keep generation order for the square's random stream. Wheels,
        // arches, handles and mirrors stay visible after the body assembles.
        let body = self.points.len();

        // Sample steep rear glass densely enough for the projected splats to overlap.
        let steps = ((if hatch { 104. } else { 68. }) * 0.085 / radius).ceil() as i32;
        for i in -steps..=steps {
            let t = i as f32 / steps as f32;
            let u = t * length;
            let [width, roof, top] = profile.section(t);
            let rise = profile.rise;
            let start = self.points.len();
            let windshield = roof > 0.86 && roof < 0.72 + rise;
            self.line(
                f.at(u, roof, -top),
                f.at(u, roof, top),
                if windshield { 0x486575 } else { paint },
                radius,
            );
            let slope = if windshield {
                if t < 0. {
                    -rise * if hatch { 4.8 } else { 2.9 }
                } else {
                    rise * 2.45
                }
            } else {
                0.
            };
            let norm = length.hypot(slope);
            self.orient_since(
                start,
                [-nz * slope / norm, length / norm, nx * slope / norm],
                if windshield { 5 } else { 1 },
            );
            for side in [-1., 1.] {
                let start = self.points.len();
                let axle = (u.abs() - length * 0.62).abs();
                let low = if district && axle < 0.37 {
                    0.23 + (0.37 * 0.37 - axle * axle).sqrt()
                } else if axle < 0.35 {
                    0.53
                } else {
                    0.12
                };
                self.line(
                    f.at(u, low, side * width),
                    f.at(u, roof.min(0.79), side * width),
                    paint,
                    radius,
                );
                self.orient_since(start, [-side * nx, 0., -side * nz], 1);
                if roof > 0.82 {
                    let start = self.points.len();
                    let pane = (t + 0.12).abs() > 0.036;
                    self.line(
                        f.at(u, 0.83, side * width),
                        f.at(u, roof - 0.05, side * top),
                        if pane { 0x283f50 } else { IRON },
                        radius,
                    );
                    self.orient_since(
                        start,
                        [-side * nx, 0., -side * nz],
                        if pane { 5 } else { 1 },
                    );
                }
            }
        }
        replay(&mut self.points[body..]);
        for end in [-1., 1.] {
            let u = end * length;
            let mut trim_start = self.points.len();
            for j in 0..=10 {
                let h = 0.12 + j as f32 * 0.055;
                self.line(
                    f.at(u, h, -0.73),
                    f.at(u, h, 0.73),
                    if j < 2 { IRON } else { paint },
                    radius,
                );
            }
            if district {
                replay(&mut self.points[trim_start..]);
                let v = end * 0.94;
                for center in [-length * 0.62, length * 0.62] {
                    for i in 0..=32 {
                        let a = i as f32 * PI / 32.;
                        let start = self.points.len();
                        self.line(
                            f.at(center + a.cos() * 0.315, 0.23 + a.sin() * 0.315, v),
                            f.at(center + a.cos() * 0.388, 0.23 + a.sin() * 0.388, v),
                            0x212429,
                            0.052,
                        );
                        self.orient_since(start, [-end * nx, 0., -end * nz], 1);
                    }
                }
                for handle in [-0.96, -0.04] {
                    self.line(
                        f.at(handle, 0.67, v),
                        f.at(handle + 0.18, 0.67, v),
                        0x9fa09c,
                        0.036,
                    );
                }
                let trim = self.points.len();
                let normal = [-nz * end, 0., nx * end];
                self.panel(
                    f.at(u + end * 0.12, 0.15, -0.71),
                    f.at(u + end * 0.12, 0.15, 0.71),
                    f.at(u + end * 0.12, 0.24, -0.71),
                    normal,
                    IRON,
                    0.067,
                );
                self.panel(
                    f.at(u + end * 0.14, 0.31, -0.18),
                    f.at(u + end * 0.14, 0.31, 0.18),
                    f.at(u + end * 0.14, 0.45, -0.18),
                    normal,
                    0xe2ded6,
                    0.052,
                );
                self.line(
                    f.at(u + end * 0.1, 0.62, -0.38),
                    f.at(u + end * 0.1, 0.62, 0.38),
                    0x9c9994,
                    0.039,
                );
                replay(&mut self.points[trim..]);
                self.line(
                    f.at(0.64, 0.92, end * 0.84),
                    f.at(0.61, 0.95, end * 1.06),
                    paint,
                    0.09,
                );
                trim_start = self.points.len();
                self.line(
                    f.at(-1.25, 0.77, end * 0.94),
                    f.at(1.1, 0.77, end * 0.94),
                    IRON,
                    0.039,
                );
            }
            self.line(
                f.at(u + end * 0.08, 0.35, -0.17),
                f.at(u + end * 0.08, 0.35, 0.17),
                0xe9e3cc,
                0.088,
            );
            replay(&mut self.points[trim_start..]);
            for side in [-1., 1.] {
                let lens = self.points.len();
                self.line(
                    f.at(u + end * 0.07, 0.55, side * 0.42),
                    f.at(u + end * 0.07, 0.55, side * 0.72),
                    if end < 0. { 0xb3251c } else { 0xf7ebce },
                    0.095,
                );
                replay(&mut self.points[lens..]);
                for j in 0..50 {
                    let a = j as f32 * PI / 25.;
                    let center = u * 0.62;
                    self.line(
                        f.at(center, 0.23, side * 0.92),
                        f.at(center + 0.29 * a.sin(), 0.23 + 0.29 * a.cos(), side * 0.92),
                        0x16171b,
                        0.06,
                    );
                    let [x, y, z] = f.at(
                        center + 0.125 * a.sin(),
                        0.23 + 0.125 * a.cos(),
                        side * 0.97,
                    );
                    self.point(x, y, z, 0x96989b, 0.065);
                }
            }
        }
    }

    pub(super) fn bike_stand(&mut self, f: Frame) {
        self.bike_stand_at(f, None);
    }

    pub(super) fn bike_stand_at(&mut self, f: Frame, mesh: Option<&mut Vec<Splat>>) {
        let first = self.points.len();
        let leg = |s: f32, y| f.at(0., y, s * 0.32);
        for s in [-1., 1.] {
            self.line(leg(s, 0.), leg(s, 0.54), IRON, 0.04);
        }
        let arc = |a: f32, radius| f.at(0., 0.54 + radius * a.sin(), radius * a.cos());
        for i in 0..=44 {
            let [x, y, z] = arc(i as f32 * PI / 44., 0.32);
            self.point(x, y, z, IRON, 0.04);
        }
        if let Some(out) = mesh {
            let first_vertex = out.len();
            let mut previous = None;
            for ring in 0..=18 {
                let a = ((ring as f32 - 1.) / 16.).clamp(0., 1.) * PI;
                let current = std::array::from_fn::<_, 8, _>(|i| {
                    let (s, c) = (i as f32 * crate::TAU / 8.).sin_cos();
                    let [x, mut y, z] = arc(a, 0.32 + 0.022 * c);
                    if ring == 0 || ring == 18 {
                        y = 0.;
                    }
                    let [nx, _, nz] = f.outward();
                    [x - nx * s * 0.022, y, z - nz * s * 0.022]
                });
                if let Some(last) = previous {
                    let last: [[f32; 3]; 8] = last;
                    for i in 0..8 {
                        let j = (i + 1) % 8;
                        crate::furniture::quad(
                            out,
                            [last[i], last[j], current[j], current[i]],
                            IRON,
                            crate::furniture::IRON_FINISH,
                        );
                    }
                }
                previous = Some(current);
            }
            props::fit_ground(&mut out[first_vertex..]);
            replay(&mut self.points[first..]);
        }
    }

    pub(super) fn signal(&mut self, f: Frame) {
        self.line(f.at(0., 0., 0.), f.at(0., 4.8, 0.), IRON, 0.095);
        self.line(f.at(0., 0., 0.), f.at(0., 0.5, 0.), IRON, 0.18);
        for y in [3.28, 4.43] {
            self.line(f.at(0., y, 0.), f.at(0.44, y, 0.), IRON, 0.06);
        }
        for i in -3..=3 {
            let u = 0.44 + i as f32 * 0.067;
            self.line(f.at(u, 3.26, 0.), f.at(u, 4.46, 0.), 0x20242a, 0.096);
        }
        for i in 0..3 {
            let h = 4.26 - i as f32 * 0.4;
            let [x, y, z] = f.at(0.44, h, -0.105);
            self.point(x, y, z, if i == 0 { 0xff3521 } else { 0x101518 }, 0.17);
            self.line(
                f.at(0.3, h + 0.15, -0.17),
                f.at(0.58, h + 0.15, -0.17),
                IRON,
                0.065,
            );
        }
        for i in 0..4 {
            let y = 2.74 + i as f32 * 0.085;
            self.line(f.at(-0.73, y, -0.12), f.at(0.73, y, -0.12), 0x126551, 0.1);
        }
    }

    pub(super) fn street(&mut self, shade: &mut [u8]) {
        for (z, paint, hatch) in crate::vehicle::SQUARE_CARS {
            self.car(crate::vehicle::square_frame(z), paint, hatch, false);
            for i in -4..=4 {
                for j in -2..=2 {
                    shade[index(-59.35 + j as f32 * 0.5, z + i as f32 * 0.5)] = 105;
                }
            }
        }
        for (x, z, angle) in [
            (-75., -36., 0.),
            (-57., -54., PI),
            (-75., -54., -FRAC_PI_2),
            (-57., -36., FRAC_PI_2),
        ] {
            self.signal(Frame::new(x, z, angle));
            shade[index(x, z)] = 88;
        }
        for x in [-75.3, -56.7] {
            for z in [-24., -3., 23., 50., 74.] {
                let style = if x < -70. {
                    crate::lamps::Fixture::Globe
                } else {
                    crate::lamps::Fixture::Twin
                };
                self.street_light(Frame::new(x, z, FRAC_PI_2), style);
            }
        }
        for (x, z, angle) in [
            (-76., -31., FRAC_PI_2),
            (-55.6, 47., FRAC_PI_2),
            (-15., -35., 0.),
            (12., -35., 0.),
        ] {
            let row = Frame::new(x, z, angle);
            for i in 0..5 {
                let [a, _, b] = row.at(i as f32 * 1.2, 0., 0.);
                self.bike_stand(Frame::new(a, b, angle));
                shade[index(a, b)] = 155;
            }
        }
    }
}
