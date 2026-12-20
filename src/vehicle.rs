use crate::{
    furniture::{block, quad},
    park::Frame,
    Splat,
};
use std::f32::consts::PI;

// Mesh finishes above the ground-fitting lamp range. See solid.vert.glsl.
const PAINT: i8 = 16;
const GLASS: i8 = 17;

pub(super) const SQUARE_CARS: [(f32, u32, bool); 6] = [
    (-28., 0x90382e, true),
    (-20., 0x4e6277, false),
    (-4., 0xd4d1c7, false),
    (4., 0x293339, true),
    (29., 0x9b9ba0, true),
    (48., 0x363f5c, false),
];
pub(super) fn square_frame(z: f32) -> Frame {
    Frame::new(-59.35, z, std::f32::consts::FRAC_PI_2)
}
pub(super) struct Profile {
    pub length: f32,
    pub rise: f32,
    rear: f32,
    slope: f32,
}
impl Profile {
    pub fn new(hatch: bool) -> Self {
        if hatch {
            Self {
                length: 2.04,
                rise: 0.79,
                rear: 0.69,
                slope: 4.8,
            }
        } else {
            Self {
                length: 2.34,
                rise: 0.62,
                rear: 0.4,
                slope: 2.9,
            }
        }
    }
    pub fn section(&self, t: f32) -> [f32; 3] {
        let width = 0.91 - 0.18 * t.powi(8);
        let back = (-t - self.rear) * self.slope;
        let roof =
            0.79 + self.rise * (1. - back.max((t - 0.23) * 2.45).clamp(0., 1.)) - 0.11 * t.powi(6);
        let top = width - 0.25 * (roof - 0.79).max(0.);
        [width, roof, top]
    }
    // Sweep each pair of neighbouring sections across the car. The outer
    // strips frame the glass and turn down into the shoulder of the door.
    pub fn mesh(&self, out: &mut Vec<Splat>, f: Frame, paint: u32) {
        let rear = -self.rear - 1. / self.slope;
        let front = 0.23 + 1. / 2.45;
        // Fixed breakpoints at the screen edges, pillars and door seam,
        // with extra sections at each wheel arch.
        let mut cuts = vec![
            -1.,
            -0.94,
            -0.86,
            rear,
            rear + 0.045,
            -self.rear,
            -0.156,
            -0.12,
            -0.114,
            -0.084,
            0.23,
            front - 0.045,
            front,
            0.84,
            0.94,
            1.,
        ];
        for sign in [-1., 1.] {
            let axle = sign * self.length * 0.62;
            block(
                out,
                f,
                [axle - 0.36, axle + 0.36],
                [0.125, 0.59],
                [-0.82, 0.82],
                0x17191d,
            );
            cuts.push(sign * (0.62 + 0.36 / self.length));
            cuts.push(sign * (0.62 - 0.36 / self.length));
            for i in 0..=10 {
                cuts.push(sign * (0.62 + 0.35 * (PI * i as f32 / 10.).cos() / self.length));
            }
        }
        cuts.sort_by(f32::total_cmp);
        for pair in cuts.windows(2) {
            let t = (pair[0] + pair[1]) * 0.5;
            let cabin = t > rear && t < front;
            let screen = cabin && (t < -self.rear || t > 0.23);
            let pane = cabin && (t + 0.12).abs() > 0.036 && t > rear + 0.045 && t < front - 0.045;
            let [[al, ar], [bl, br]] =
                [pair[0], pair[1]].map(|s| [-1., 1.].map(|side| self.strip(f, s, side)));
            // Reverse the left side so both sets of normals point out.
            for (a, b) in [(bl, al), (ar, br)] {
                for j in 0..6 {
                    let p = [a[j], b[j], b[j + 1], a[j + 1]];
                    let (color, finish) = if j <= 2 && (-0.12..-0.114).contains(&t) {
                        (0x171c21, 0)
                    } else if j == 3 && pane {
                        (0x283f50, GLASS)
                    } else if j == 3 && cabin && (t + 0.12).abs() <= 0.036 {
                        (0x171c21, 0)
                    } else {
                        (paint, PAINT)
                    };
                    quad(out, p, color, finish);
                }
            }
            let (color, finish) = if screen {
                (0x486575, GLASS)
            } else {
                (paint, PAINT)
            };
            quad(out, [al[6], ar[6], br[6], bl[6]], color, finish);
        }
        for end in [-1., 1.] {
            let [left, right] = [-1., 1.].map(|side| self.strip(f, end, side));
            for j in 0..6 {
                let mut p = [left[j], left[j + 1], right[j + 1], right[j]];
                if end < 0. {
                    p.reverse();
                }
                quad(out, p, paint, PAINT);
            }
            self.fascia(out, f, paint, end);
        }
    }
    fn strip(&self, f: Frame, s: f32, side: f32) -> [[f32; 3]; 7] {
        let [w, h, top] = self.section(s);
        let u = s * self.length;
        let at = |y, v| f.at(u, y, side * v);
        let axle = (u.abs() - self.length * 0.62).abs();
        let bottom = if axle <= 0.3501 {
            0.23 + (0.35 * 0.35 - axle * axle).max(0.).sqrt()
        } else {
            0.12
        };
        let belt = h.min(0.79);
        let sill = belt - 0.08;
        [
            at(bottom, w - 0.04),
            at(sill - 0.04, w),
            at(sill, w + 0.008),
            at(belt - 0.058, w - 0.01),
            at(h - 0.047, top - 0.025),
            at(h - 0.015, top - 0.058),
            at(h, top - 0.11),
        ]
    }
    fn fascia(&self, out: &mut Vec<Splat>, f: Frame, paint: u32, end: f32) {
        // Tie the bumper, grille, plate and lenses to the end panel.
        let mut panel = |depth: f32, y: [f32; 2], span: [f32; 2], color| {
            let mut u = [end * (self.length - 0.02), end * (self.length + depth)];
            if end < 0. {
                u.reverse();
            }
            block(out, f, u, y, span, color);
        };
        panel(0.085, [0.135, 0.25], [-0.71, 0.71], 0x202329);
        panel(0.055, [0.25, 0.34], [-0.71, 0.71], paint);
        panel(0.064, [0.28, 0.46], [-0.19, 0.19], 0x242931);
        panel(0.071, [0.295, 0.445], [-0.17, 0.17], 0xdddcd2);
        if end > 0. {
            panel(0.03, [0.465, 0.605], [-0.365, 0.365], 0x191d22);
            for h in [0.49, 0.54, 0.59] {
                panel(0.035, [h, h + 0.012], [-0.35, 0.35], 0x70747b);
            }
        }
        panel(0.04, [0.61, 0.627], [-0.38, 0.38], 0x999b9e);
        for v in [-0.535, 0.535] {
            panel(0.032, [0.445, 0.60], [v - 0.18, v + 0.18], 0x21242a);
            panel(
                0.039,
                [0.46, 0.585],
                [v - 0.165, v + 0.165],
                if end < 0. { 0xb3251c } else { 0xf7ebce },
            );
            panel(
                0.043,
                [0.478, 0.505],
                [v - 0.148, v + 0.148],
                if end < 0. { 0xf48b69 } else { 0xd4aa78 },
            );
        }
    }
}
