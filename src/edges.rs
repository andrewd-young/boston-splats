// Compact signed distances let the vertex and fragment shaders use the same
// continuous boundary even though the historical map is sampled at 50 cm.
use crate::landscape::{coord, numbers, rows, Pixel, N};
const BAND: f32 = 1.5;
fn distance(x: f32, z: f32, points: &[f32]) -> f32 {
    let mut inside = false;
    let mut nearest = BAND * BAND;
    for i in (0..points.len()).step_by(2) {
        let next = (i + 2) % points.len();
        let (a, b) = (points[i], points[i + 1]);
        let (dx, dz) = (points[next] - a, points[next + 1] - b);
        let (u, v) = (x - a, z - b);
        if (b > z) != (b + dz > z) && u < dx * v / dz {
            inside = !inside;
        }
        let t = ((u * dx + v * dz) / (dx * dx + dz * dz).max(1e-8)).clamp(0., 1.);
        nearest = nearest.min((u - t * dx).powi(2) + (v - t * dz).powi(2));
    }
    let d = nearest.sqrt();
    if inside {
        d
    } else {
        -d
    }
}
fn bounds(values: impl Iterator<Item = f32>) -> std::ops::Range<usize> {
    let (min, max) = values.fold((128_f32, -128_f32), |(a, b), v| (a.min(v), b.max(v)));
    ((min - BAND) * 2. + 256.) as usize..(((max + BAND) * 2. + 257.) as usize).min(N)
}
pub fn bake() -> Vec<Pixel> {
    let mut grid = vec![[0; 4]; N * N];
    for line in rows(include_str!("../data/ground.txt")) {
        let mut row = line.split_whitespace();
        let era = row.next().unwrap();
        let kind = row.next().unwrap();
        if era == "both" {
            continue;
        }
        let channel = match kind {
            "grass" => Some(usize::from(era == "2025")),
            "basin" => Some(2),
            "deck" => Some(3),
            _ => None,
        };
        let points = numbers(row);
        let xs = bounds(points.iter().step_by(2).copied());
        let zs = bounds(points.iter().skip(1).step_by(2).copied());
        for j in zs {
            for i in xs.clone() {
                let pixel = &mut grid[j * N + i];
                let value =
                    ((distance(coord(i), coord(j), &points) / BAND + 1.) * 127.5).round() as u8;
                // Later paths and streets cut through earlier planting polygons.
                if let Some(c) = channel {
                    pixel[c] = pixel[c].max(value);
                }
                let lawn = usize::from(era == "2025");
                if channel != Some(lawn) {
                    pixel[lawn] = pixel[lawn].min(255 - value);
                }
                if kind == "path" {
                    for c in &mut pixel[2..] {
                        *c = (*c).min(255 - value);
                    }
                }
            }
        }
    }
    grid
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn opposite_sides_of_modern_lawn_edge() {
        let field = bake();
        // At z=24 the western lawn boundary crosses x=9.46 metres.
        let sample = |x: usize| field[304 * N + 256 + x][1];
        assert!(sample(17) < 128 && sample(20) > 128);
        assert!(sample(18) < sample(19));
    }
    #[test]
    fn signed_diagonal_is_continuous() {
        let polygon = [0., 0., 4., 0., 0., 4.];
        assert_eq!(distance(2., 2., &polygon), 0.);
        assert!((distance(2., 1., &polygon) - std::f32::consts::FRAC_1_SQRT_2).abs() < 0.001);
        assert!(distance(2., 3., &polygon) < 0.);
    }
}
