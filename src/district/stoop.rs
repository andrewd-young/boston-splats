// Frontage coordinates are metres along the wall, above grade and toward the street.
use super::{index, tile, District, Feature, Frame, Frontage, Splat, World, IRON, TILES};
use crate::furniture::{self, bar, block, tread};
const RISE: f32 = 0.16;
const RUN: f32 = 0.29;
const LANDING: f32 = 0.93;
const PAVEMENT: f32 = 0.12;
const UP: [f32; 3] = [0., 1., 0.];

impl District<'_> {
    // Prefer a broad face looking across a full street over a return or alley.
    // Reserve a walking strip at the curb even at the shallow end of a bay.
    pub(super) fn front_site(&self, x: f32, z: f32, dx: f32, dz: f32) -> Option<(f32, f32)> {
        let len = dx.hypot(dz);
        if len <= 3.6 {
            return None;
        }
        let road = |t: f32, d: f32| {
            self.ground[index(x + t * dx + d * dz / len, z + t * dz - d * dx / len)][0] > 127
        };
        let mut depth = 4.8_f32;
        for t in [0.1, 0.5, 0.9] {
            if let Some(i) = (1..=14).find(|&i| road(t, i as f32 * 0.5)) {
                depth = depth.min(i as f32 * 0.5 - 2.);
            }
        }
        if depth < LANDING {
            return None;
        }
        // The compiler emits curb fixtures before walls. Their presence
        // distinguishes named streets from equally wide service roads.
        let distance = (1..=19).find(|&i| road(0.5, i as f32))? as f32 + 4.;
        let cx = x + dx * 0.5 + dz * distance / len;
        let cz = z + dz * 0.5 - dx * distance / len;
        let furnished = (tile(cz - 14.)..=tile(cz + 14.).min(TILES - 1)).any(|j| {
            (tile(cx - 14.)..=tile(cx + 14.).min(TILES - 1)).any(|i| {
                self.tiles[j * TILES + i].iter().any(|s| {
                    matches!(s.feature, Feature::Lamp(..) | Feature::Car(_))
                        && (s.x - cx).hypot(s.z - cz) < 14.
                })
            })
        });
        Some((len + depth + if furnished { 12. } else { 0. }, depth))
    }
}

pub(super) struct Entry {
    pub(super) center: f32,
    half: f32,
    steps: usize,
    yard: f32,
    stone: u32,
    paint: u32,
    seed: u32,
}
impl Entry {
    pub(super) fn new(front: &mut Frontage, len: f32, yard: f32, top: f32, seed: u32) -> Self {
        let seed = seed.wrapping_mul(0x9e3779b9).rotate_left(13);
        let center = front.reserve_entry(len, seed & 1 != 0);
        let steps = (3 + (seed >> 1) % 5)
            .min(1 + ((yard - LANDING) / RUN) as u32)
            .min(((top - 2.63) / RISE) as u32) as usize;
        Self {
            center,
            half: 0.79 + 0.055 * ((seed >> 5) % 4) as f32,
            steps,
            yard,
            stone: [0xbbaa94, 0x907160, 0xa5a09a, 0xc5b6a4][(seed >> 8) as usize % 4],
            paint: [0x213b35, 0x342b29, 0x222936, 0x69342e, 0x543629, 0x202222]
                [(seed >> 10) as usize % 6],
            seed,
        }
    }

    pub(super) fn foot(&self) -> f32 {
        LANDING + (self.steps - 1) as f32 * RUN
    }
    fn rail(&self, t: f32) -> [f32; 2] {
        let h = self.steps as f32 * RISE;
        [
            PAVEMENT + h + 0.83 - t * (h - RISE),
            LANDING - 0.15 + t * (self.foot() - LANDING + 0.1),
        ]
    }

    fn garden_bounds(&self, len: f32) -> [(f32, f32); 2] {
        [
            (0.14, self.center - self.half - 0.22),
            (self.center + self.half + 0.22, len - 0.14),
        ]
    }

    pub(super) fn mesh(&self, out: &mut Vec<Splat>, f: Frame, len: f32) {
        let c = self.center;
        let a = self.half;
        let top = PAVEMENT + self.steps as f32 * RISE;
        let foot = self.foot();
        for i in 0..self.steps {
            let y = PAVEMENT + (i + 1) as f32 * RISE;
            let front = foot - i as f32 * RUN;
            let back = if i + 1 == self.steps {
                0.088
            } else {
                front - RUN
            };
            tread(
                out,
                f,
                [c - a, c + a],
                [-0.14, y],
                [front, back],
                self.stone,
            );
        }
        for side in [-1., 1.] {
            let u = c + side * (a - 0.058);
            let at = |y, d: f32| f.at(u, y, -d);
            let rail = |t| {
                let [y, d] = self.rail(t);
                at(y, d)
            };
            bar(out, at(top + 0.83, 0.24), rail(0.), [0.05, 0.034], IRON);
            bar(out, rail(0.), rail(1.), [0.05, 0.034], IRON);
            let count = self.steps * 2;
            for i in 0..count {
                let t = i as f32 / (count - 1) as f32;
                let [y, d] = self.rail(t);
                let step = ((foot - d) / RUN).ceil().clamp(1., self.steps as f32);
                bar(
                    out,
                    at(PAVEMENT + step * RISE - 0.037, d),
                    at(y, d),
                    [0.019, 0.023],
                    IRON,
                );
            }
            for (y, d) in [(top, 0.39), (PAVEMENT + RISE, foot - 0.085)] {
                let rail_y = if d < LANDING - 0.15 {
                    top + 0.85
                } else {
                    let t = (d - (LANDING - 0.15)) / (foot - LANDING + 0.1);
                    self.rail(t)[0] + 0.025
                };
                block(
                    out,
                    f,
                    [u - 0.048, u + 0.048],
                    [y - 0.012, y + 0.026],
                    [d + 0.04, d - 0.04],
                    self.stone,
                );
                bar(out, at(y, d), at(rail_y, d), [0.044, 0.044], IRON);
                bar(
                    out,
                    at(rail_y - 0.042, d),
                    at(rail_y - 0.019, d),
                    [0.062, 0.062],
                    IRON,
                );
            }
        }
        for (lo, hi) in self.garden_bounds(len) {
            if hi - lo <= 0.88 || self.yard <= 1.6 {
                continue;
            }
            let d = self.yard - 0.07;
            let curb = PAVEMENT + 0.14;
            block(
                out,
                f,
                [lo, hi],
                [-0.14, curb],
                [self.yard, self.yard - 0.16],
                self.stone,
            );
            for span in [[lo, lo + 0.13], [hi - 0.13, hi]] {
                block(
                    out,
                    f,
                    span,
                    [-0.14, curb],
                    [self.yard - 0.16, 0.19],
                    self.stone,
                );
            }
            if (self.seed >> 21).is_multiple_of(5) {
                continue;
            }
            let h = PAVEMENT + if self.seed & 0x10000 != 0 { 1.03 } else { 0.79 };
            for y in [curb + 0.10, h - 0.09] {
                bar(out, f.at(lo, y, -d), f.at(hi, y, -d), [0.031, 0.032], IRON);
            }
            let n = ((hi - lo) / 0.18).ceil() as usize;
            for i in 0..=n {
                let u = lo + (hi - lo) * i as f32 / n as f32;
                let post = i == 0 || i == n || i.is_multiple_of(12);
                let width = if post { 0.059 } else { 0.018 };
                let y = h + if post { 0.075 } else { 0. };
                bar(
                    out,
                    f.at(u, curb - 0.022, -d),
                    f.at(u, y, -d),
                    [width, width],
                    IRON,
                );
                if post {
                    bar(
                        out,
                        f.at(u, y - 0.03, -d),
                        f.at(u, y, -d),
                        [0.073, 0.073],
                        IRON,
                    );
                }
            }
        }
    }

    pub(super) fn draw(&self, w: &mut World, f: Frame, len: f32, close: bool) {
        let c = self.center;
        let h = self.steps as f32 * RISE;
        let foot = self.foot();
        let [nx, _, nz] = f.outward();
        let at = |u, y, d: f32| f.at(c + u, y + PAVEMENT, -d);
        let a = self.half;
        let stone = self.stone;
        // Preserve the main masses through the street-to-close fade.
        if !close {
            w.panel(
                at(-0.55, h, 0.2),
                at(0.55, h, 0.2),
                at(-0.55, h + 2.32, 0.2),
                f.outward(),
                self.paint,
                0.4,
            );
            w.panel(
                at(-a, h, 0.15),
                at(a, h, 0.15),
                at(-a, h, LANDING),
                UP,
                stone,
                0.41,
            );
            for i in 0..self.steps {
                let y = (i + 1) as f32 * RISE;
                let d = foot - i as f32 * RUN;
                let start = w.points.len();
                w.line(at(-a, y, d), at(a, y, d), stone, 0.35);
                w.orient_since(start, f.outward(), 1);
            }
        } else {
            let stair_start = w.points.len();
            // The same step profile supplies the dissolve and distant captures.
            for i in 0..self.steps {
                let y = (i + 1) as f32 * RISE;
                let d = foot - i as f32 * RUN;
                let back = if i + 1 == self.steps { 0.13 } else { d - RUN };
                w.panel(
                    at(-a, y, back),
                    at(a, y, back),
                    at(-a, y, d),
                    UP,
                    stone,
                    0.084,
                );
                w.panel(
                    at(-a, y - RISE, d),
                    at(a, y - RISE, d),
                    at(-a, y, d),
                    f.outward(),
                    stone,
                    0.076,
                );
                for sign in [-1., 1.] {
                    let u = a * sign;
                    w.panel(
                        at(u, 0., back),
                        at(u, 0., d),
                        at(u, y, back),
                        [-nz * sign, 0., nx * sign],
                        stone,
                        0.12,
                    );
                }
            }
            for sign in [-1., 1.] {
                let u = sign * (a - 0.055);
                let rail = |t| {
                    let [y, d] = self.rail(t);
                    at(u, y - PAVEMENT, d)
                };
                w.line(at(u, h + 0.83, 0.24), rail(0.), IRON, 0.055);
                w.line(rail(0.), rail(1.), IRON, 0.055);
                for j in 0..self.steps * 2 {
                    let p = rail(j as f32 / (self.steps * 2 - 1) as f32);
                    w.line([p[0], p[1] - 0.94, p[2]], p, IRON, 0.037);
                }
                w.taper(
                    at(u, h, 0.39),
                    at(u, h + 0.87, 0.39),
                    [0.04, 0.032],
                    IRON,
                    0.05,
                );
            }
            furniture::replay(&mut w.points[stair_start..]);
            // The door sits behind the projecting frame. Tall glazed panels share
            // the reflection response of the windows above.
            let double = self.seed & 0x40000 != 0;
            let glazed = self.seed & 0x20000 != 0;
            let surround = if self.seed & 0x8000 != 0 {
                0xd2bfa5
            } else {
                stone
            };
            let b = if double { 0.63 } else { 0.52 };
            let face = |w: &mut World, x: f32, y: f32, width: f32, height: f32, d: f32, color| {
                w.panel(
                    at(x, h + y, d),
                    at(x + width, h + y, d),
                    at(x, h + y + height, d),
                    f.outward(),
                    color,
                    0.092,
                );
            };
            face(w, -b, 0., 2. * b, 2.37, 0.17, self.paint);
            for sign in [-1., 1.] {
                let u = sign * (b + 0.09);
                face(w, u - 0.09, 0., 0.18, 2.41, 0.34, surround);
                for side in [-1., 1.] {
                    let edge = u + side * 0.09;
                    w.panel(
                        at(edge, h, 0.05),
                        at(edge, h, 0.34),
                        at(edge, h + 2.41, 0.05),
                        [-nz * side, 0., nx * side],
                        surround,
                        0.105,
                    );
                }
                let x = sign * b * 0.5 - b * 0.32;
                let start = w.points.len();
                face(
                    w,
                    x,
                    0.94,
                    b * 0.64,
                    0.92,
                    0.236,
                    if glazed { 0x32414a } else { self.paint },
                );
                if glazed {
                    w.orient_since(start, f.outward(), 3);
                }
                face(w, x, 0.17, b * 0.64, 0.53, 0.236, self.paint);
                face(w, u - 0.14, 2.24, 0.28, 0.15, 0.4, surround);
            }
            let start = w.points.len();
            face(w, -b + 0.06, 2.08, 2. * b - 0.12, 0.21, 0.21, 0x536474);
            w.orient_since(start, f.outward(), 3);
            face(w, -b - 0.25, 2.4, 2. * b + 0.5, 0.15, 0.36, surround);
            w.panel(
                at(-b - 0.25, h + 2.4, 0.04),
                at(b + 0.25, h + 2.4, 0.04),
                at(-b - 0.25, h + 2.4, 0.36),
                [0., -1., 0.],
                surround,
                0.105,
            );
            if self.seed & 0x4000 != 0 {
                face(w, -b - 0.32, 2.54, 2. * b + 0.64, 0.08, 0.43, surround);
            }
            if double {
                w.line(at(0., h, 0.23), at(0., h + 2.04, 0.23), 0x171a19, 0.035);
            }
            let knob = if double { 0.09 } else { 0.38 };
            w.line(
                at(knob, h + 0.9, 0.27),
                at(knob, h + 1.06, 0.27),
                0xd2ab65,
                0.045,
            );
        }
        for ((lo, hi), sign) in self.garden_bounds(len).into_iter().zip([-1., 1.]) {
            if hi - lo > 0.88 && self.yard > 1.6 {
                self.garden(w, f, lo, hi, close);
            }
            if close
                && self.yard > foot + 0.55
                && self.seed >> 29 > 1
                && (sign * a + c - 0.33 > 0. && sign * a + c + 0.33 < len)
            {
                self.pot(w, at(sign * a, 0., foot + 0.31));
            }
        }
    }

    fn pot(&self, w: &mut World, [x, _, z]: [f32; 3]) {
        let clay = if self.seed & 128 == 0 {
            0x9f5135
        } else {
            self.stone
        };
        let h = if self.seed & 16 == 0 { 0.39 } else { 0.51 };
        w.taper([x, 0., z], [x, h, z], [0.13, 0.22], clay, 0.075);
        w.taper([x, h - 0.055, z], [x, h, z], [0.24, 0.24], clay, 0.06);
        let flower = [0xd8bbc8, 0xd4cce7, 0xffefd0, 0xb04450][(self.seed >> 18) as usize % 4];
        w.shrub([x, h + 0.12, z], 0.26, [0x2c4525, 0x627b35, flower], 100);
    }

    fn garden(&self, w: &mut World, f: Frame, lo: f32, hi: f32, close: bool) {
        let d = self.yard;
        let span = hi - lo;
        let at = |u, y, v: f32| f.at(u, y + PAVEMENT, -v);
        let high = self.seed & 0x10000 != 0;
        let h = if high { 1.03 } else { 0.79 };
        let palette = match (self.seed >> 23) % 3 {
            0 => [0x253d2b, 0x45643a, 0x82934e],
            1 => [0x384322, 0x697c32, 0x9cae54],
            _ => [0x243e32, 0x496840, 0x759254],
        };
        let n = (span / 0.72).round() as usize;
        if !close {
            for i in 0..n {
                let u = lo + span * (i as f32 + 0.5) / n as f32;
                w.mark(at(u, h * 0.5, d - 0.56), palette[1], h * 0.79, UP, 2);
            }
            return;
        }
        let curb = 0.14;
        w.panel(
            at(lo + 0.17, 0.064, 0.22),
            at(hi - 0.17, 0.064, 0.22),
            at(lo + 0.17, 0.064, d - 0.19),
            UP,
            0x544130,
            0.185,
        );
        let wall_start = w.points.len();
        w.panel(
            at(lo, 0., d),
            at(hi, 0., d),
            at(lo, curb, d),
            f.outward(),
            self.stone,
            0.085,
        );
        w.panel(
            at(lo, curb, d - 0.16),
            at(hi, curb, d - 0.16),
            at(lo, curb, d),
            UP,
            self.stone,
            0.09,
        );
        let [nx, _, nz] = f.outward();
        for (u, sign) in [(lo, -1.), (hi, 1.)] {
            w.panel(
                at(u, 0., 0.19),
                at(u, 0., d),
                at(u, curb, 0.19),
                [-nz * sign, 0., nx * sign],
                self.stone,
                0.095,
            );
            w.panel(
                at(u, curb, 0.19),
                at(u, curb, d),
                at(u - sign * 0.13, curb, 0.19),
                UP,
                self.stone,
                0.095,
            );
        }
        let d = d - 0.07;
        if !(self.seed >> 21).is_multiple_of(5) {
            for y in [0.25, h - 0.09] {
                w.line(at(lo, y, d), at(hi, y, d), IRON, 0.047);
            }
            let n = (span / 0.18).ceil() as usize;
            for i in 0..=n {
                let u = lo + span * i as f32 / n as f32;
                if i == 0 || i == n || i % 12 == 0 {
                    w.taper(
                        at(u, curb, d),
                        at(u, h + 0.065, d),
                        [0.039, 0.035],
                        IRON,
                        0.055,
                    );
                    w.line(at(u, h + 0.07, d), at(u, h + 0.1, d), IRON, 0.076);
                } else {
                    w.line(at(u, curb, d), at(u, h, d), IRON, 0.032);
                }
            }
        }
        furniture::replay(&mut w.points[wall_start..]);
        for i in 0..n {
            let u = lo + span * (i as f32 + 0.5) / n as f32;
            let r = if high { 0.5 } else { 0.31 + w.r() * 0.17 };
            w.shrub(at(u, 0.08 + r * 0.75, d - 0.49), r, palette, 220);
            if self.seed & 0x100000 != 0 && i % 2 == 0 {
                let bloom = if high { 0xcebfde } else { 0xf2dbcd };
                for j in -1..=1 {
                    let y = r * 1.45 + 0.12 + w.r() * 0.1;
                    w.shrub(
                        at(u + j as f32 * 0.16, y, d - 0.35),
                        0.115,
                        [palette[1], bloom, 0xfbe6dd],
                        48,
                    );
                }
            }
            if d > 2.6 && i % 2 == 0 {
                let r = 0.51 + w.r() * 0.24;
                w.shrub(at(u, 0.1 + r * 0.7, 1.), r, palette, 286);
            }
        }
    }
}
