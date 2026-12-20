// Project each bulb's nearby static casters onto the local ground before
// applying the shared grade. R is shadowed light, G is unblocked light for
// elevated receivers and B is contact occlusion. One texel spans 12.5 cm.
use crate::Splat;
const N: usize = 2048;
const SCALE: f32 = 8.;
const REACH: i32 = 80;
const SIDE: usize = (2 * REACH + 1) as usize;
type Pixel = [u8; 3];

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

pub(super) fn bake(points: &[Splat]) -> Vec<Pixel> {
    let mut map: Vec<Pixel> = vec![[0; 3]; N * N];
    let mut shadow = vec![0; SIDE * SIDE];
    let mut contact = vec![0; SIDE * SIDE];
    for bulb in points.iter().filter(|p| p.surface[3] == 6) {
        let [lx, h, lz, _] = bulb.position_size;
        let left = texel(lx).round() as i32 - REACH;
        let top = texel(lz).round() as i32 - REACH;
        let cx = texel(lx) - left as f32;
        let cz = texel(lz) - top as f32;
        shadow.fill(0);
        contact.fill(0);
        for p in points {
            let [x, y, z, size] = p.position_size;
            let dx = x - lx;
            let dz = z - lz;
            if dx.abs() > 10.5 || dz.abs() > 10.5 || y > h - 0.62 || y < -0.08 {
                continue;
            }
            let radius = size * 0.77 * SCALE;
            if y < 0.08 {
                stamp(
                    &mut contact,
                    cx + dx * SCALE,
                    cz + dz * SCALE,
                    radius + 0.48,
                    1.32,
                );
            }
            // Keep the lamp's own socket from projecting over the whole pool.
            if dx * dx + dz * dz < 0.09 && y > 0.32 {
                continue;
            }
            let magnification = h / (h - y);
            let u = cx + dx * SCALE * magnification;
            let v = cz + dz * SCALE * magnification;
            let penumbra = 0.62 + 1.35 * (magnification - 1.);
            stamp(&mut shadow, u, v, radius * magnification, penumbra);
        }
        for j in 0..SIDE {
            for i in 0..SIDE {
                let x = left + i as i32;
                let z = top + j as i32;
                if !(0..N as i32).contains(&x) || !(0..N as i32).contains(&z) {
                    continue;
                }
                let dst = &mut map[z as usize * N + x as usize];
                let k = j * SIDE + i;
                let d2 = ((i as f32 - cx).powi(2) + (j as f32 - cz).powi(2)) / SCALE.powi(2);
                let intensity = 151. * (1. - d2 / 100.).max(0.).powi(2) / (1. + d2 / (h * h));
                dst[0] = dst[0]
                    .saturating_add((intensity * (1. - 0.93 * shadow[k] as f32 / 255.)) as u8);
                dst[1] = dst[1].saturating_add(intensity as u8);
                dst[2] = dst[2].max(contact[k]);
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
        let field = bake(&[
            point(0., 4., 0.1, 6),
            point(1., 0., 0.24, 1),
            point(1., 2., 0.24, 1),
        ]);
        let sample = |x: f32| field[N / 2 * N + texel(x).round() as usize];
        assert!(sample(1.)[2] > sample(1.5)[2]);
        // The source sits on a texel boundary. Mirror the chosen pixel centre.
        let opposite = field[N / 2 * N + N - 1 - texel(2.).round() as usize];
        assert!(sample(2.)[0] < opposite[0] / 2);
        assert_eq!(sample(2.)[1], opposite[1]);
    }
}
