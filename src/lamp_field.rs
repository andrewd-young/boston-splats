// Each bulb uses a temporary downward stereographic depth map. Both
// ground and elevated receivers compare distances along the same ray.
use crate::Splat;
const N: usize = 2048;
const SCALE: f32 = 8.;
const REACH: i32 = 80;
const SIDE: usize = (2 * REACH + 1) as usize;
type Pixel = [u8; 2];

#[cfg(test)]
fn texel(x: f32) -> f32 {
    x * SCALE + N as f32 / 2. - 0.5
}

fn stamp(mask: &mut [u8], x: f32, z: f32, r: f32, soft: f32) {
    let bound = r + soft;
    let xs = ((x - bound).ceil() as usize)..=((x + bound) as usize).min(SIDE - 1);
    for j in (z - bound).ceil() as usize..=((z + bound) as usize).min(SIDE - 1) {
        for i in xs.clone() {
            let d = ((i as f32 - x).powi(2) + (j as f32 - z).powi(2)).sqrt();
            let coverage = ((r + soft - d) / (2. * soft)).clamp(0., 1.);
            let cell = &mut mask[j * SIDE + i];
            *cell = (*cell).max((255. * coverage) as u8);
        }
    }
}

struct Ray<const WIDTH: usize> {
    u: f32,
    v: f32,
    distance: f32,
    scale: f32,
}
impl<const WIDTH: usize> Ray<WIDTH> {
    fn new(x: f32, drop: f32, z: f32) -> Self {
        let distance = (x * x + z * z + drop * drop).sqrt();
        let scale = (WIDTH as f32 * 0.5 - 6.) / (distance + drop).max(0.1);
        Self {
            u: WIDTH as f32 * 0.5 + x * scale,
            v: WIDTH as f32 * 0.5 + z * scale,
            distance,
            scale,
        }
    }
    fn cast(&self, depth: &mut [f32], size: f32) {
        let radius = (size * self.scale * 0.83).max(0.8);
        let range = |x: f32| (x - radius).ceil() as usize..=((x + radius) as usize).min(WIDTH - 1);
        for j in range(self.v) {
            for i in range(self.u) {
                if (i as f32 - self.u).powi(2) + (j as f32 - self.v).powi(2) <= radius * radius {
                    let cell = &mut depth[j * WIDTH + i];
                    *cell = cell.min(self.distance);
                }
            }
        }
    }
    fn visibility(&self, depth: &[f32], bias: f32) -> f32 {
        let mut hits = 0;
        for j in 0..3 {
            for i in 0..3 {
                let index =
                    (self.v.round() as usize + j - 1) * WIDTH + self.u.round() as usize + i - 1;
                if depth[index] + bias < self.distance {
                    hits += 1;
                }
            }
        }
        1. - 0.94 * hits as f32 / 9.
    }
}
fn intensity(d2: f32, h: f32) -> f32 {
    151. * (1. - d2 / 100.).max(0.).powi(2) / (1. + d2 / (h * h))
}

pub(super) fn bake(points: &[Splat], incident: &mut [u8]) -> Vec<Pixel> {
    bake_at::<512>(points, incident, SCALE, 0.)
}
pub(super) fn bake_at<const WIDTH: usize>(
    points: &[Splat],
    incident: &mut [u8],
    scale: f32,
    offset: f32,
) -> Vec<Pixel> {
    let texel = |x: f32| (x + offset) * scale + N as f32 / 2. - 0.5;
    let mut map: Vec<Pixel> = vec![[0; 2]; N * N];
    let mut shadow = vec![f32::INFINITY; WIDTH * WIDTH];
    let mut nearby = Vec::new();
    let mut contact = vec![0; SIDE * SIDE];
    // Contiguous samples tend to occupy the same street or wall. Reject
    // entire blocks before testing individual receivers for each bulb.
    const BLOCK: usize = 256;
    const RANGE: f32 = 10.5;
    let bounds: Vec<_> = points
        .chunks(BLOCK)
        .map(|chunk| {
            let mut lo = [f32::INFINITY; 2];
            let mut hi = [f32::NEG_INFINITY; 2];
            for p in chunk {
                let [x, _, z, _] = p.position_size;
                lo = [lo[0].min(x), lo[1].min(z)];
                hi = [hi[0].max(x), hi[1].max(z)];
            }
            (lo, hi)
        })
        .collect();
    for bulb in points.iter().filter(|p| p.surface[3] == 6) {
        let [lx, h, lz, _] = bulb.position_size;
        let left = texel(lx).round() as i32 - REACH;
        let top = texel(lz).round() as i32 - REACH;
        let cx = texel(lx) - left as f32;
        let cz = texel(lz) - top as f32;
        shadow.fill(f32::INFINITY);
        nearby.clear();
        contact.fill(0);
        for (block, &([x0, z0], [x1, z1])) in bounds.iter().enumerate() {
            if x0 - lx > RANGE || lx - x1 > RANGE || z0 - lz > RANGE || lz - z1 > RANGE {
                continue;
            }
            let start = block * BLOCK;
            for (offset, p) in points[start..].iter().take(BLOCK).enumerate() {
                let [x, y, z, size] = p.position_size;
                let dx = x - lx;
                let dz = z - lz;
                if dx.abs() > RANGE || dz.abs() > RANGE || y >= h || y < -0.08 {
                    continue;
                }
                nearby.push(start + offset);
                if p.surface[3] == 4 || y > h - 0.38 {
                    continue;
                }
                let radius = size * 0.77 * scale;
                if y < 0.08 {
                    stamp(
                        &mut contact,
                        cx + dx * scale,
                        cz + dz * scale,
                        radius + 0.48,
                        1.32,
                    );
                }
                // Keep the lamp's own socket from projecting over the whole pool.
                if dx * dx + dz * dz < 0.09 && y > 0.32 {
                    continue;
                }
                Ray::<WIDTH>::new(dx, h - y, dz).cast(&mut shadow, size);
            }
        }
        for &index in &nearby {
            let p = &points[index];
            let [x, y, z, size] = p.position_size;
            let (dx, drop, dz) = (x - lx, h - y, z - lz);
            let ray = Ray::<WIDTH>::new(dx, drop, dz);
            let [nx, ny, nz, tag] = p.surface;
            let kind = tag & 7;
            let cosine =
                (-dx * nx as f32 + drop * ny as f32 - dz * nz as f32) / (127. * ray.distance);
            let diffuse = match kind {
                0 => 0.68,
                2 | 4 => 0.32 + 0.68 * cosine.abs(),
                _ => 0.08 + 0.92 * cosine.max(0.),
            };
            let light = intensity(dx * dx + dz * dz, h)
                * diffuse
                * ray.visibility(&shadow, 0.055 + size * 0.86);
            incident[index] = incident[index].saturating_add(light as u8);
        }
        let margin = REACH as usize - (10. * scale) as usize;
        for j in margin..SIDE - margin {
            for i in margin..SIDE - margin {
                let x = left + i as i32;
                let z = top + j as i32;
                if !(0..N as i32).contains(&x) || !(0..N as i32).contains(&z) {
                    continue;
                }
                let dst = &mut map[z as usize * N + x as usize];
                let k = j * SIDE + i;
                let d2 = ((i as f32 - cx).powi(2) + (j as f32 - cz).powi(2)) / scale.powi(2);
                let ray = Ray::<WIDTH>::new((i as f32 - cx) / scale, h, (j as f32 - cz) / scale);
                let light = intensity(d2, h) * h / ray.distance * ray.visibility(&shadow, 0.045);
                dst[0] = dst[0].saturating_add(light as u8);
                dst[1] = dst[1].max(contact[k]);
            }
        }
    }
    map
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn ground_shadow_extends_away_from_source_and_contact_stays_at_foot() {
        let point = |x, y, s, kind| Splat {
            position_size: [x, y, 0., s],
            surface: [0, 127, 0, kind],
            tint_seed: [0; 4],
        };
        let mut light = [0; 6];
        let field = bake(
            &[
                point(0., 4., 0.1, 6),
                point(1., 0., 0.24, 1),
                point(1., 2., 0.24, 1),
                point(1.5, 1., 0.04, 1),
                point(-1.5, 1., 0.04, 1),
                point(1.5, 2.5, 0.04, 1),
            ],
            &mut light,
        );
        assert!(light[3] < light[4] / 2 && light[5] > light[3]);
        let sample = |x: f32| field[N / 2 * N + texel(x).round() as usize];
        assert!(sample(1.)[1] > sample(1.5)[1]);
        // The source sits on a texel boundary. Mirror the chosen pixel centre.
        let opposite = field[N / 2 * N + N - 1 - texel(2.).round() as usize];
        assert!(sample(2.)[0] < opposite[0] / 2);
    }
}
