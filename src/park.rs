// Illustrative public space details. All components use one local frame so
// planting, lighting and furniture can follow the same path without a mesh asset.
use crate::{
    landscape::{index, TreeDetail},
    World,
};

pub(super) const IRON: u32 = 0x253239;
const WOOD: u32 = 0xa9723f;
const GRANITE: u32 = 0xb6a797;

pub(crate) const SQUARE_BENCHES: [(f32, f32, f32); 12] = [
    (-6.4, -7., 1.10),
    (6.1, -5.3, -0.95),
    (-6.3, 0., 1.26),
    (4.9, 12.9, -1.25),
    (-11., 15., 1.17),
    (-8., 28., 1.73),
    (-15., 45., 2.15),
    (3., 35., -1.33),
    (-32., 35., 0.1),
    (8., -15., -0.4),
    (-14., -17., 0.48),
    (-8., -26., std::f32::consts::PI),
];

pub(crate) fn bench_mesh(out: &mut Vec<crate::Splat>, (x, z, angle): (f32, f32, f32)) {
    let mut scratch = World {
        points: Vec::new(),
        lamp_assets: Vec::new(),
        seed: 0,
    };
    scratch.bench_at(Frame::new(x, z, angle), 0., Some(out));
}

#[derive(Clone, Copy)]
pub(super) struct Frame {
    x: f32,
    z: f32,
    sin: f32,
    cos: f32,
}

impl Frame {
    pub(super) fn new(x: f32, z: f32, angle: f32) -> Self {
        let (sin, cos) = angle.sin_cos();
        Self { x, z, sin, cos }
    }
    pub(super) fn outward(self) -> [f32; 3] {
        [self.sin, 0., -self.cos]
    }
    pub(super) fn at(self, u: f32, y: f32, v: f32) -> [f32; 3] {
        [
            self.x + u * self.cos - v * self.sin,
            y,
            self.z + u * self.sin + v * self.cos,
        ]
    }
}

impl World {
    // Three corners define a rectangular patch in the local street frame.
    pub(crate) fn panel(
        &mut self,
        a: [f32; 3],
        b: [f32; 3],
        c: [f32; 3],
        normal: [f32; 3],
        color: u32,
        size: f32,
    ) {
        let count = |p: [f32; 3]| {
            (((p[0] - a[0]).hypot(p[2] - a[2]).max((p[1] - a[1]).abs()) / size).ceil() as usize)
                .max(1)
        };
        let (n, m) = (count(b), count(c));
        let start = self.points.len();
        for i in 0..=n {
            for j in 0..=m {
                let u = i as f32 / n as f32;
                let v = j as f32 / m as f32;
                let [x, y, z] =
                    std::array::from_fn(|k| a[k] + u * (b[k] - a[k]) + v * (c[k] - a[k]));
                self.point(x, y, z, color, size * 1.13);
            }
        }
        self.orient_since(start, normal, 1);
    }

    pub(super) fn bench_at(&mut self, f: Frame, rise: f32, mesh: Option<&mut Vec<crate::Splat>>) {
        let mut props = crate::district::props::Props { world: self, mesh };
        let at = |u, y, v| f.at(u, y + rise, v);
        // Seat, slightly raked back and two cast-iron supports.
        for i in 0..6 {
            let v = i as f32 * 0.085 - 0.2;
            props.slat(
                at(-1.15, 0.46, v),
                at(1.15, 0.46, v),
                [0.071, 0.026],
                WOOD,
                0.065,
                ([0., 1., 0.], 0),
            );
        }
        for i in 0..5 {
            let h = 0.59 + i as f32 * 0.095;
            let v = 0.23 + (h - 0.59) * 0.2;
            props.slat(
                at(-1.15, h, v),
                at(1.15, h, v),
                [0.025, 0.077],
                WOOD,
                0.07,
                (f.outward(), 0),
            );
        }
        let support_start = props.mesh.as_deref().map_or(0, Vec::len);
        for u in [-0.94, 0.94] {
            for v in [-0.17, 0.18] {
                let first_vertex = props.mesh.as_deref().map_or(0, Vec::len);
                props.line(at(u, 0., v), at(u, 0.68, v), IRON, 0.055);
                if let Some(out) = props.mesh.as_deref_mut() {
                    for point in &mut out[first_vertex..] {
                        let [_, y, z, _] = point.position_size;
                        if y < crate::grade(z) + rise + 0.02 {
                            point.position_size[1] -= rise + 0.015;
                        }
                    }
                }
            }
            props.line(at(u, 0.68, -0.21), at(u, 0.68, 0.25), IRON, 0.048);
            props.line(at(u, 0.39, 0.21), at(u, 1.01, 0.34), IRON, 0.052);
        }
        if let Some(out) = props.mesh {
            crate::district::props::fit_ground(&mut out[support_start..]);
        }
    }

    pub(super) fn shrub(&mut self, center: [f32; 3], r: f32, palette: [u32; 3], count: usize) {
        let size = r * match count {
            0..=99 => 0.41,
            100..=179 => 0.28,
            _ => 0.215,
        };
        self.foliage(center, r, 0.92, palette, count, size);
    }
    fn foliage(
        &mut self,
        center: [f32; 3],
        r: f32,
        scale: f32,
        palette: [u32; 3],
        count: usize,
        size: f32,
    ) {
        // Consume one seed per crown. Adding leaves must not move the next branch.
        let next = self.fork_seed();
        let mut tip = [0.; 3];
        let mut pigment = 0.;
        for i in 0..count {
            let (radial, normal) = self.leaf_group(i % 6 == 0, &mut tip);
            // Pigment varies across small sprays. The shared light and
            // shadow maps supply the shading on the underside.
            if i % 6 == 0 {
                pigment = (self.seed >> 24) as f32 / 255.;
            }
            let tone = pigment + 0.12 * radial[1];
            let c = palette[if tone > 0.8 {
                2
            } else if tone > 0.22 {
                1
            } else {
                0
            }];
            self.point(
                center[0] + radial[0] * r,
                center[1] + radial[1] * r * scale,
                center[2] + radial[2] * r,
                c,
                size,
            );
            self.orient_since(self.points.len() - 1, normal, 2);
        }
        self.seed = next;
    }

    pub(super) fn bed(&mut self, f: Frame, length: f32, width: f32, detail: TreeDetail) {
        let at = |u: f32, h, v: f32| f.at(u * (length / 3.), h, v * width);
        // Raised granite edging around a narrow soil bed.
        for i in 0..=3 {
            let h = i as f32 * 0.079;
            for sign in [-1., 1.] {
                let start = self.points.len();
                self.line(at(-3., h, sign), at(3., h, sign), GRANITE, 0.09);
                self.orient_since(start, [-sign * f.sin, 0., sign * f.cos], 1);
                let start = self.points.len();
                self.line(at(3. * sign, h, -1.), at(3. * sign, h, 1.), GRANITE, 0.09);
                self.orient_since(start, [sign * f.cos, 0., sign * f.sin], 1);
            }
        }
        let soil = self.points.len();
        for i in -8..=8 {
            let v = i as f32 * 0.11;
            self.line(at(-2.92, 0.17, v), at(2.92, 0.17, v), 0x55402e, 0.14);
        }
        self.orient_since(soil, [0., 1., 0.], 1);
        let groups = (length * 4.).round().max(1.) as usize + 1;
        for i in 0..groups {
            let along = i as f32 * 0.43 * (12. / (groups - 1) as f32) - 2.65;
            let across = if i % 2 == 0 { 0.39 } else { -0.39 };
            let r = (0.28 + self.r() * 0.32) * width;
            let palette = match i % 4 {
                0 => [0x4d6626, 0x94ae39, 0xc6cc5c],
                1 => [0x344832, 0x566d45, 0xc1b6db],
                _ => [0x193b25, 0x437034, 0x80a347],
            };
            let (count, size) = if detail == TreeDetail::Specimen {
                (760, 0.031 + r * 0.021)
            } else {
                (210, r * 0.215)
            };
            self.foliage(
                at(along, 0.21 + r * 0.4, across),
                r,
                0.78,
                palette,
                count,
                size,
            );
        }
    }
    pub(super) fn sapling(
        &mut self,
        f: Frame,
        detail: TreeDetail,
        mut meshes: Option<&mut Vec<crate::Splat>>,
    ) {
        let (step, count, footprint) = match detail {
            TreeDetail::Skyline => (0.23, 8, 0.91),
            TreeDetail::Street => (0.12, 48, 0.54),
            TreeDetail::Close => (0.05, 360, 0.15),
            _ => (0.031, 1296, 0.021),
        };
        // Young tree with visible scaffold branches between the crowns.
        let trunk = 0x69543f;
        let h = 3.65 + self.r() * 1.45;
        let stem = self.seed;
        let base = if matches!(detail, TreeDetail::Street | TreeDetail::Skyline) {
            0.
        } else {
            0.18
        };
        let top = f.at(0.12, h, 0.);
        let radii = [0.065, 0.023];
        let replay = |points: &mut [crate::Splat]| {
            crate::furniture::replay(points);
            for p in points {
                p.surface[3] |= crate::landscape::PLANT_DETAIL;
            }
        };
        let first = self.points.len();
        self.taper(f.at(0., base, 0.), top, radii, trunk, step);
        if let Some(out) = meshes.as_deref_mut() {
            // Extend through the raised soil so the signed grade correction
            // cannot lift the visible trunk clear of its planting bed.
            crate::furniture::stem(out, f.at(0., 0.04, 0.), top, radii, trunk);
            replay(&mut self.points[first..]);
        }
        if detail != TreeDetail::Specimen {
            self.seed = stem;
        }
        for i in 0..12 {
            let angle = i as f32 * 2.4;
            let reach = 0.43 + self.r() * 1.13;
            let end = f.at(
                angle.cos() * reach,
                h - 1.2 + i as f32 * 0.21,
                angle.sin() * reach,
            );
            let branch = self.seed;
            let join = f.at(0.08, end[1] - 1.14, 0.);
            let first = self.points.len();
            self.line(join, end, trunk, step + 0.004);
            if let Some(out) = meshes.as_deref_mut() {
                crate::furniture::stem(out, join, end, [0.025, 0.009], trunk);
                replay(&mut self.points[first..]);
            }
            if detail != TreeDetail::Specimen {
                self.seed = branch;
            }
            let spread = 0.48 + self.r() * 0.45;
            let size = spread * footprint
                + if detail == TreeDetail::Specimen {
                    0.031
                } else {
                    0.
                };
            self.foliage(
                end,
                spread,
                1.17,
                [0x536f30, 0x749635, 0xa2bc50],
                count,
                size,
            );
        }
    }

    pub(super) fn dress_square(&mut self, grid: &mut [u8]) {
        self.seed = 617;
        // Keep the centerline open from Dartmouth Street to the church.
        for (x, z, angle) in [
            (-8.7, -5., 1.23),
            (9.3, -1., -1.06),
            (-14., 12., 1.19),
            (7., 17., -1.27),
            (-10., 34., 1.86),
            (19., -12., 0.12),
            (-32., -11., 1.35),
            (-32., 13., 0.46),
        ] {
            let f = Frame::new(x, z, angle);
            self.bed(f, 3., 1., TreeDetail::Specimen);
            self.sapling(f, TreeDetail::Specimen, None);
            for i in -6..=6 {
                for j in -2..=2 {
                    let [a, _, b] = f.at(i as f32 * 0.5, 0., j as f32 * 0.5);
                    grid[index(a, b)] = 110;
                }
            }
        }
        for (x, z, a) in SQUARE_BENCHES {
            let f = Frame::new(x, z, a);
            let first = self.points.len();
            self.bench_at(f, 0., None);
            crate::furniture::replay(&mut self.points[first..]);
            for u in [-0.94, 0.94] {
                for v in [-0.17, 0.18] {
                    let [px, _, pz] = f.at(u, 0., v);
                    grid[index(px, pz)] = 125;
                }
            }
        }
        for (x, z) in [
            (-8., 0.),
            (7., 7.),
            (-12., 19.),
            (5., 26.),
            (-10., 44.),
            (15., 58.),
            (-28., -15.),
            (19., -19.),
        ] {
            let style = if z > 40. {
                crate::lamps::Fixture::Lantern
            } else {
                crate::lamps::Fixture::Twin
            };
            self.street_light(Frame::new(x, z, 0.2), style);
        }
        for (x, z, r) in [
            (-13., -9., 5.6),
            (14., -6., 5.3),
            (-13., 23., 4.6),
            (10., 42., 4.1),
            (-17., 53., 4.3),
        ] {
            self.tree(grid, x, z, r, true);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn leaf_density_does_not_move_the_next_branch() {
        let sample = |count| {
            let mut world = World {
                seed: 617,
                points: vec![],
                lamp_assets: vec![],
            };
            world.foliage(
                [1., 3., 4.],
                0.6,
                1.17,
                [0x394f29, 0x749635, 0xb6cc58],
                count,
                0.0436,
            );
            assert_eq!(world.points.len(), count);
            assert!(world.points.iter().all(|p| p.surface[3] == 2));
            (world.r(), world.points[0].position_size)
        };
        assert_eq!(sample(180), sample(720));
    }

    #[test]
    fn lower_leaves_keep_a_mix_of_pigments() {
        let mut world = World {
            seed: 617,
            points: vec![],
            lamp_assets: vec![],
        };
        world.foliage([0.; 3], 1., 1., [0xff0000, 0x00ff00, 0x0000ff], 1296, 0.052);
        let mut pigments = [false; 3];
        for p in world.points.iter().filter(|p| p.position_size[1] < -0.27) {
            for (seen, channel) in pigments.iter_mut().zip(p.tint_seed) {
                *seen |= channel > 0;
            }
        }
        assert_eq!(pigments, [true; 3]);
    }
}
