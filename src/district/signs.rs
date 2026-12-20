use super::{
    index,
    props::{self, Props},
    District, Feature, Frame, Splat, World, IRON, TAU,
};

// Local street centres and widths come from fixture records. Try each
// sidewalk corner in turn so a small shift in a street cannot put a
// sign in the travel lane.
pub(super) type Street = (f32, f32, &'static str);
impl District<'_> {
    pub(super) fn junctions(&mut self, avenues: &[Street], crossings: &[Street]) {
        for &(x, dx, name) in avenues {
            for &(z, dz, cross) in crossings {
                if self.ground[index(x, z)][0] < 180 {
                    continue;
                }
                for (sx, sz) in [(-1., -1.), (1., 1.), (1., -1.), (-1., 1.)] {
                    let (a, b) = (x + sx * (dx + 1.2), z + sz * (dz + 1.2));
                    if self.ground[index(a, b)].iter().all(|v| *v < 90)
                        && !self.tiles.iter().flatten().any(|s| {
                            matches!(
                                s.feature,
                                Feature::Tree(_) | Feature::Lamp(..) | Feature::Equipment(..)
                            ) && (a - s.x).hypot(b - s.z) < 1.3
                        })
                    {
                        self.add(a, b, Feature::Junction(name, cross));
                        break;
                    }
                }
            }
        }
    }
}

impl World {
    pub(super) fn signpost(
        &mut self,
        x: f32,
        z: f32,
        avenue: &str,
        cross: &str,
        mesh: Option<&mut Vec<Splat>>,
    ) {
        let mut props = Props { world: self, mesh };
        let first = props.mesh.as_deref().map_or(0, Vec::len);
        props.taper([x, 0., z], [x, 3.15, z], [0.043, 0.034], IRON, 0.05);
        if let Some(out) = props.mesh.as_deref_mut() {
            props::fit_ground(&mut out[first..]);
        }
        for (text, h, angle) in [(avenue, 2.72, TAU * 0.25), (cross, 3., 0.)] {
            let half = text.len() as f32 * 0.06 + 0.08;
            for rotation in [angle, angle + TAU * 0.5] {
                let f = Frame::new(x, z, rotation);
                let at = |u, y, d: f32| f.at(u, h + y, -d);
                props.panel(
                    at(-half, -0.115, 0.044),
                    at(half, -0.115, 0.044),
                    at(-half, 0.115, 0.044),
                    f.outward(),
                    0x155443,
                    0.043,
                );
                for (i, c) in text.bytes().enumerate() {
                    // Five rows, most significant bit on the left.
                    let rows = match c {
                        b'A' => [2, 5, 7, 5, 5],
                        b'B' => [6, 5, 6, 5, 6],
                        b'C' => [3, 4, 4, 4, 3],
                        b'D' => [6, 5, 5, 5, 6],
                        b'E' => [7, 4, 6, 4, 7],
                        b'F' => [7, 4, 6, 4, 4],
                        b'G' => [3, 4, 5, 5, 3],
                        b'H' => [5, 5, 7, 5, 5],
                        b'I' => [7, 2, 2, 2, 7],
                        b'J' => [7, 1, 1, 5, 2],
                        b'K' => [5, 5, 6, 5, 5],
                        b'L' => [4, 4, 4, 4, 7],
                        b'M' => [5, 7, 7, 5, 5],
                        b'N' => [5, 7, 7, 7, 5],
                        b'O' => [2, 5, 5, 5, 2],
                        b'P' => [6, 5, 6, 4, 4],
                        b'Q' => [2, 5, 5, 7, 3],
                        b'R' => [6, 5, 6, 5, 5],
                        b'S' => [3, 4, 2, 1, 6],
                        b'T' => [7, 2, 2, 2, 2],
                        b'U' => [5, 5, 5, 5, 7],
                        b'V' => [5, 5, 5, 5, 2],
                        b'W' => [5, 5, 7, 7, 5],
                        b'X' => [5, 5, 2, 5, 5],
                        b'Y' => [5, 5, 2, 2, 2],
                        b'Z' => [7, 1, 2, 4, 7],
                        _ => [0; 5],
                    };
                    for (j, bits) in rows.into_iter().enumerate() {
                        for k in 0..3 {
                            if bits & (4 >> k) != 0 {
                                let u = 0.11 - half + i as f32 * 0.12 + k as f32 * 0.029;
                                let y = 0.063 - j as f32 * 0.031;
                                let first = props.world.points.len();
                                props
                                    .world
                                    .mark(at(u, y, 0.078), 0xf9f6de, 0.025, f.outward(), 1);
                                if let Some(out) = props.mesh.as_deref_mut() {
                                    props::panel(
                                        out,
                                        at(u - 0.011, y - 0.011, 0.045),
                                        at(u + 0.011, y - 0.011, 0.045),
                                        at(u - 0.011, y + 0.011, 0.045),
                                        f.outward(),
                                        0xf9f6de,
                                        0,
                                    );
                                    crate::furniture::replay(&mut props.world.points[first..]);
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
