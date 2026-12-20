//! Owned geometry for the native renderer. Positions are local metres.
use crate::{district, district_ground, edges, furniture, grade, landscape, park, vehicle, World};
use landscape::Pixel;

pub use crate::Splat as Vertex;

pub struct Scene {
    pub points: Vec<Vertex>,
    pub triangles: Vec<Vertex>,
    pub eye_y: f32,
}

pub fn scene(x: f32, z: f32) -> Scene {
    let wide = district_ground::bake();
    let square = edges::bake();
    let terrain = Terrain {
        wide: &wide,
        square: &square,
    };
    let mut triangles = terrain.mesh(x, z);
    let first_object = triangles.len();
    let (mut points, floor) = district::trial_geometry(&wide, x, z, &mut triangles);
    if x.abs().max(z.abs()) < 320. {
        let mut local = World {
            points: vec![],
            lamp_assets: vec![],
            seed: 1789,
        };
        local.scene(false);
        local.ground_cover();
        let mut index = 0u32;
        local.points.retain_mut(|vertex| {
            index += 1;
            let kind = vertex.surface[3];
            if kind >= crate::frontage::MESH_REPLAY || kind == 6 {
                return false;
            }
            let [px, py, pz, size] = vertex.position_size;
            let distance = (px - x).hypot(pz - z).hypot(py - 1.8);
            let lod = if distance > 140. {
                4
            } else if distance > 62. {
                2
            } else {
                1
            };
            // Hash the fixed source order to keep far samples stable across camera draws.
            let key = index.wrapping_mul(0x9e37_79b9);
            if !(key >> 27).is_multiple_of(lod) {
                return false;
            }
            vertex.position_size[3] = size * (lod as f32).sqrt();
            true
        });
        points.append(&mut local.points);
        for (frame, fixture) in local.lamp_assets {
            fixture.mesh(&mut triangles, frame);
        }
        for (z, paint, hatch) in vehicle::SQUARE_CARS {
            vehicle::Profile::new(hatch).mesh(&mut triangles, vehicle::square_frame(z), paint);
        }
        for bench in park::SQUARE_BENCHES {
            park::bench_mesh(&mut triangles, bench);
        }
    }
    for point in &mut points {
        point.position_size[1] += grade(point.position_size[2]);
    }
    for mesh in &mut triangles[first_object..] {
        if (furniture::FIT_GROUND..16).contains(&mesh.surface[3]) {
            let [x, y, z, _] = mesh.position_size;
            let datum = grade(z);
            mesh.position_size[1] +=
                (terrain.height(x, z) - datum) * (1. - smooth(0.12, 0.88, y - datum));
        }
    }
    Scene {
        points,
        triangles,
        eye_y: 1.8 + grade(z) + floor,
    }
}

struct Terrain<'a> {
    wide: &'a [Pixel],
    square: &'a [Pixel],
}

fn mix(a: f32, b: f32, t: f32) -> f32 {
    a + (b - a) * t
}

fn smooth(a: f32, b: f32, value: f32) -> f32 {
    let t = ((value - a) / (b - a)).clamp(0., 1.);
    t * t * (3. - 2. * t)
}

fn distances(field: &[Pixel], side: usize, u: f32, v: f32) -> [f32; 4] {
    let u = u.clamp(0., side as f32 - 1.);
    let v = v.clamp(0., side as f32 - 1.);
    let (x, z) = (u as usize, v as usize);
    let (right, bottom) = ((x + 1).min(side - 1), (z + 1).min(side - 1));
    std::array::from_fn(|i| {
        let a = mix(
            field[z * side + x][i] as f32,
            field[z * side + right][i] as f32,
            u.fract(),
        );
        let b = mix(
            field[bottom * side + x][i] as f32,
            field[bottom * side + right][i] as f32,
            u.fract(),
        );
        mix(a, b, v.fract()) / 85. - 1.5
    })
}

impl Terrain<'_> {
    fn edges(&self, x: f32, z: f32) -> [f32; 4] {
        let world = distances(self.wide, district_ground::SIDE, x + 1343.5, z + 1343.5);
        let weight = 1. - smooth(101., 124., x.abs().max(z.abs()));
        if weight == 0. {
            return world;
        }
        let local = distances(self.square, landscape::N, x * 2. + 255.5, z * 2. + 255.5);
        std::array::from_fn(|i| mix(world[i], local[i], weight))
    }

    fn height_from_edges(x: f32, z: f32, [road, lawn, water, pool]: [f32; 4]) -> f32 {
        let cover = |v| smooth(-0.29, 0.29, v);
        let curb = road.abs().min(lawn.abs()).min(water.abs());
        let lip = 0.058 * (1. - smooth(0., 0.37, curb));
        let h = grade(z) + lip - 0.09 * cover(road) + 0.12 * cover(lawn) + 0.21 * cover(water);
        if x < -480. && water > -0.76 {
            let bank = smooth(-0.76, -0.48, water);
            return mix(
                h,
                mix(grade(z) + 0.12, -0.42, smooth(-0.49, 0.58, water)),
                bank,
            );
        }
        mix(h, -0.115, cover(pool)) + 0.064 * (1. - smooth(0.13, 0.54, water.abs()))
    }

    fn height(&self, x: f32, z: f32) -> f32 {
        Self::height_from_edges(x, z, self.edges(x, z))
    }

    fn vertex(&self, x: f32, z: f32) -> Vertex {
        let h = self.height(x, z);
        let dx = self.height(x - 0.05, z) - self.height(x + 0.05, z);
        let dz = self.height(x, z - 0.05) - self.height(x, z + 0.05);
        let length = dx.hypot(dz).hypot(0.1);
        let [road, lawn, water, pool] = self.edges(x, z);
        let brick =
            (x > -550. && x < -80.) || (x.abs() < 101. && z.abs() < 101. && (x < -74. || z < -53.));
        let path = if brick {
            [147., 93., 75.]
        } else {
            [164., 145., 119.]
        };
        let weights = [
            (smooth(-0.15, 0.15, lawn), [70., 103., 41.]),
            (smooth(-0.15, 0.15, road), [66., 66., 69.]),
            (
                1. - smooth(0.04, 0.25, road.abs().min(lawn.abs()).min(water.abs())),
                [156., 143., 123.],
            ),
            (
                smooth(-0.15, 0.15, pool.max(if x < -480. { water } else { -1.5 })),
                [45., 77., 85.],
            ),
        ];
        let mut tint = path;
        for (coverage, color) in weights {
            tint = std::array::from_fn(|i| mix(tint[i], color[i], coverage));
        }
        Vertex {
            position_size: [x, h, z, 0.],
            tint_seed: [tint[0] as u8, tint[1] as u8, tint[2] as u8, 255],
            surface: [
                (127. * dx / length) as i8,
                (12.7 / length) as i8,
                (127. * dz / length) as i8,
                23,
            ],
        }
    }

    fn material(&self, x: f32, z: f32) -> i8 {
        let [road, lawn, water, pool] = self.edges(x, z);
        if pool > 0. || (x < -480. && water > 0.) {
            20
        } else if road.abs().min(lawn.abs()).min(water.abs()) < 0.145 {
            24
        } else if lawn > 0. {
            21
        } else if road > 0. {
            22
        } else {
            23
        }
    }

    fn mesh(&self, x: f32, z: f32) -> Vec<Vertex> {
        // One shared grid, with finer spacing in walking distance and no T junctions.
        fn offsets(center: f32) -> Vec<f32> {
            let mut axis = Vec::new();
            for (from, to, step) in [
                (-416., -104., 8.),
                (-104., -24., 1.),
                (-24., 24., 0.25),
                (24., 104., 1.),
                (104., 416., 8.),
            ] {
                let count = ((to - from) / step) as usize;
                axis.extend((0..count).map(|i| center.floor() + from + i as f32 * step));
            }
            axis.push(center.floor() + 416.);
            axis
        }
        let (xs, zs) = (offsets(x), offsets(z));
        let mut grid = Vec::with_capacity(xs.len() * zs.len());
        for &z in &zs {
            grid.extend(xs.iter().map(|&x| self.vertex(x, z)));
        }
        let mut triangles = Vec::with_capacity((xs.len() - 1) * (zs.len() - 1) * 6);
        for (z, rows) in zs.windows(2).enumerate() {
            for (x, cols) in xs.windows(2).enumerate() {
                let a = z * xs.len() + x;
                let b = a + 1;
                let c = a + xs.len();
                let d = c + 1;
                let tag = self.material((cols[0] + cols[1]) * 0.5, (rows[0] + rows[1]) * 0.5);
                for idx in [a, c, d, a, d, b] {
                    let mut vertex = grid[idx];
                    vertex.surface[3] = tag;
                    triangles.push(vertex);
                }
            }
        }
        triangles
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn mapped_presets_have_finite_owned_geometry() {
        assert_eq!(std::mem::size_of::<Vertex>(), 24);
        for (x, z) in [(0., -19.), (-68., -804.), (-163.4, -96.)] {
            let scene = scene(x, z);
            assert!((scene.eye_y - (1.8 + grade(z))).abs() < 0.01);
            assert!(!scene.points.is_empty());
            assert_eq!(scene.triangles.len() % 3, 0);
            assert!(scene.triangles.iter().any(|v| v.surface[3] == 22));
            if x < -100. {
                assert!(scene.triangles.iter().any(|v| v.surface[3] == 25));
            }
            assert!(scene
                .points
                .iter()
                .chain(&scene.triangles)
                .all(|v| v.position_size.iter().all(|p| p.is_finite())));
            eprintln!(
                "{x}, {z}: {} points, {} triangle vertices",
                scene.points.len(),
                scene.triangles.len()
            );
        }
    }
}
