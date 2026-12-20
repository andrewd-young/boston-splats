use crate::{
    landscape::{coord, Pixel, N},
    World,
};

// Keep roots in spatially contiguous tiles for distance and frustum culling.
// Bilinear signed distances match the terrain texture at the blade root.
fn clearance(field: &[Pixel], i: usize, u: f32, v: f32) -> f32 {
    let row = |j: usize| field[j][1] as f32 * (1. - u) + field[j + 1][1] as f32 * u;
    (row(i) * (1. - v) + row(i + N) * v - 127.5) / 85.
}
impl World {
    pub(super) fn lawn(&mut self, field: &[Pixel]) {
        self.seed = 6319;
        for block_z in (0..N).step_by(8) {
            for block_x in (0..N).step_by(8) {
                for z in block_z..(block_z + 8).min(N - 1) {
                    for x in block_x..(block_x + 8).min(N - 1) {
                        let i = z * N + x;
                        if [i, i + 1, i + N, i + N + 1]
                            .iter()
                            .all(|&j| field[j][1] < 145)
                        {
                            continue;
                        }
                        // A tuft shares a base colour, height and direction. Its outer leaves
                        // flatten and darken into the underlying lawn.
                        for tuft in 0..9 {
                            let u = ((tuft % 3) as f32 + self.r()) / 3.;
                            let v = ((tuft / 3) as f32 + self.r()) / 3.;
                            let edge = clearance(field, i, u, v);
                            if edge < 0.17 {
                                continue;
                            }
                            let center = [coord(x) + u * 0.5, coord(z) + v * 0.5];
                            let height = (0.068 + 0.088 * self.r()) * (0.75 + 0.25 * edge.min(1.));
                            let angle = crate::TAU * self.r();
                            let colors = match self.seed >> 30 {
                                0 => [0x525f29, 0x738038, 0xa2ae53],
                                1 => [0x3c552d, 0x54722f, 0x89a241],
                                _ => [0x465624, 0x647831, 0x96a84c],
                            };
                            for leaf in 0..9 {
                                let turn = angle + leaf as f32 * 2.4;
                                let radius = 0.115 * self.r().sqrt();
                                let x = center[0] + turn.cos() * radius;
                                let z = center[1] + turn.sin() * radius;
                                // A leaning tuft can cross a grid cell. Sample its actual root.
                                let ux = (x - coord(0)) * 2.;
                                let vz = (z - coord(0)) * 2.;
                                let d = clearance(
                                    field,
                                    vz as usize * N + ux as usize,
                                    ux.fract(),
                                    vz.fract(),
                                );
                                if d < 0.16 {
                                    continue;
                                }
                                let lift = (0.8 - radius * 2.4) * (0.55 + 0.68 * self.r());
                                let color = colors[if lift > 0.71 {
                                    2
                                } else if lift > 0.42 {
                                    1
                                } else {
                                    0
                                }];
                                let start = self.points.len();
                                self.point(
                                    x,
                                    0.12 + height * (0.23 + 0.39 * lift),
                                    z,
                                    color,
                                    height * (0.36 + 0.31 * lift),
                                );
                                self.orient_since(
                                    start,
                                    [turn.cos() * 0.6, 0.8, turn.sin() * 0.6],
                                    4,
                                );
                            }
                        }
                    }
                }
            }
        }
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn roots_follow_the_lawn_and_clear_the_curb() {
        let field = crate::edges::bake();
        let mut w = World {
            seed: 0,
            points: vec![],
            lamp_assets: vec![],
        };
        w.lawn(&field);
        assert!(!w.points.is_empty());
        for p in w.points {
            let [x, _, z, _] = p.position_size;
            let u = (x - coord(0)) * 2.;
            let v = (z - coord(0)) * 2.;
            assert!(clearance(&field, v as usize * N + u as usize, u.fract(), v.fract()) > 0.159);
        }
    }
}
