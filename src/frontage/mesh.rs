// Tessellate the shared elevation profile at its material and depth breaks.
// Each patch has one finish. Connect steps in depth with solid returns.
use super::{Frontage, SASH};
use crate::{grade, park::Frame, Splat};

#[derive(Clone, Copy)]
struct Patch {
    depth: f32,
    color: u32,
    material: i8,
    projects: bool,
    bearing: f32,
}

impl Frontage {
    pub(crate) fn mesh(&self, out: &mut Vec<Splat>, frame: Frame, length: f32, height: f32) {
        // Bay slopes, lintel ends, jambs and sash edges, left of centre.
        const CUTS: [f32; 11] = [
            0., 0.02, 0.135, 0.165, 0.19, 0.22, 0.235, 0.275, 0.28, 0.32, 0.486,
        ];
        let columns: Vec<_> = (0..self.bays)
            .flat_map(|bay| {
                CUTS.into_iter()
                    .chain(CUTS.into_iter().skip(1).rev().map(|u| 1. - u))
                    .map(move |u| (bay as f32 + u) / self.bays as f32)
            })
            .chain([1.])
            .collect();

        let mut rows = vec![0.];
        for floor in 0..self.floors {
            let (sill, head) = if floor == 0 {
                (0.17, 0.8)
            } else {
                (0.24, 0.76)
            };
            let mut cuts = vec![
                sill - 0.04,
                sill,
                sill + 0.04,
                0.486,
                0.5,
                0.514,
                0.54,
                head - 0.053,
                head,
                head + 0.053,
                1.,
            ];
            if floor == 0 {
                cuts.push(0.18);
            }
            if floor == 1 {
                cuts.push(0.09);
            }
            if floor + 1 == self.floors {
                cuts.extend([0.78, 0.88]);
            }
            cuts.sort_by(f32::total_cmp);
            rows.extend(
                cuts.into_iter()
                    .map(|v| (floor as f32 + v) / self.floors as f32),
            );
        }
        let patch = |u: f32, v: f32| {
            let (depth, color, pane) = self.sample(u, v, true);
            let course = v * self.floors as f32;
            let bay = u * self.bays as f32;
            let projects = course >= 1. && self.floors as f32 - course >= 0.22;
            Patch {
                depth: depth
                    - if projects {
                        self.projection(bay as usize, course as usize, (bay.fract() - 0.5).abs())
                    } else {
                        0.
                    },
                color,
                projects,
                bearing: frame.outward()[0].atan2(-frame.outward()[2]),
                material: if pane {
                    3
                } else if color == self.masonry {
                    if self.stone {
                        2
                    } else {
                        1
                    }
                } else if color == SASH || color == 0x57473c {
                    0
                } else {
                    4
                },
            }
        };

        let face = |u: f32, v: f32, cell: Patch, bay: usize, floor: usize| {
            let relative = u * self.bays as f32 - bay as f32;
            let depth = cell.depth
                + if cell.projects {
                    self.projection(bay, floor, (relative - 0.5).abs())
                } else {
                    0.
                };
            let y = if v == 0. {
                -0.17
            } else {
                height * self.row_height(u, v).0
            };
            let mut p = frame.at(u * length, y, -depth);
            p[1] += grade(p[2]);
            p
        };
        let plane = |u, v, bay, floor| {
            face(
                u,
                v,
                Patch {
                    depth: 0.,
                    color: 0,
                    projects: false,
                    material: 0,
                    bearing: 0.,
                },
                bay,
                floor,
            )
        };
        let projected_depth = |p: [f32; 3]| {
            let n = frame.outward();
            n[0] * p[0] + n[2] * p[2]
        };

        for (i, cols) in columns.windows(2).enumerate() {
            let (l, r) = (cols[0], cols[1]);
            let u = (l + r) * 0.5;
            let bay = (u * self.bays as f32) as usize;
            for (j, ys) in rows.windows(2).enumerate() {
                let (b, t) = (ys[0], ys[1]);
                let v = (b + t) * 0.5;
                let floor = (v * self.floors as f32) as usize;
                let cell = patch(u, v);
                let [a, b0, c, d] =
                    [[l, b], [r, b], [l, t], [r, t]].map(|[u, v]| face(u, v, cell, bay, floor));
                quad(out, [a, b0, c, d], cell);
                if i > 0 {
                    let prev = (columns[i - 1] + l) * 0.5;
                    let prior = patch(prev, v);
                    let left_bay = (prev * self.bays as f32) as usize;
                    let p = face(l, b, prior, left_bay, floor);
                    let q = face(l, t, prior, left_bay, floor);
                    if projected_depth(a) >= projected_depth(p) {
                        quad(out, [p, a, q, c], cell);
                    } else {
                        quad(out, [p, a, q, c], prior);
                    }
                } else {
                    quad(
                        out,
                        [plane(l, b, bay, floor), a, plane(l, t, bay, floor), c],
                        cell,
                    );
                }
                if i + 2 == columns.len() {
                    quad(
                        out,
                        [b0, plane(r, b, bay, floor), d, plane(r, t, bay, floor)],
                        cell,
                    );
                }

                if j > 0 {
                    let prev = (rows[j - 1] + b) * 0.5;
                    let prior = patch(u, prev);
                    let lower_floor = (prev * self.floors as f32) as usize;
                    let p = face(l, b, prior, bay, lower_floor);
                    let q = face(r, b, prior, bay, lower_floor);
                    let finish = if projected_depth(a) + projected_depth(b0)
                        >= projected_depth(p) + projected_depth(q)
                    {
                        cell
                    } else {
                        prior
                    };
                    quad(out, [p, q, a, b0], finish);
                }
                if t == 1. {
                    quad(
                        out,
                        [c, d, plane(l, t, bay, floor), plane(r, t, bay, floor)],
                        cell,
                    );
                }
            }
        }
    }
}

fn quad(out: &mut Vec<Splat>, [a, b, c, d]: [[f32; 3]; 4], patch: Patch) {
    for points in [[a, b, c], [c, b, d]] {
        let [p, q, r] = points;
        let [ax, ay, az] = std::array::from_fn(|i| q[i] - p[i]);
        let [bx, by, bz] = std::array::from_fn(|i| r[i] - p[i]);
        let [nx, ny, nz] = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
        let size = nx.hypot(ny).hypot(nz);
        if size < 1e-5 {
            continue;
        }
        // Local u points along the edge, y up and positive depth out.
        // Reverse the patch winding to face away from the building.
        let normal = |n: f32| (-127. * n / size).round() as i8;
        let color = |shift: u32| (patch.color >> shift) as u8;
        out.extend(points.map(|[x, y, z]| Splat {
            position_size: [x, y, z, patch.bearing],
            tint_seed: [color(16), color(8), color(0), 255],
            surface: [normal(nx), normal(ny), normal(nz), patch.material],
        }));
    }
}
