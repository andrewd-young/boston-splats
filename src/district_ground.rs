// One-metre texels, centred northwest of the Copley origin.
use crate::landscape::{numbers, rows, Pixel};
pub const SIDE: usize = 2048;
pub fn cell(v: f32) -> usize {
    (v + 1344.).clamp(0., 2047.) as usize
}
pub fn index(x: f32, z: f32) -> usize {
    cell(x) + SIDE * cell(z)
}
fn coord(i: usize) -> f32 {
    i as f32 - 1343.5
}

// Scan each polygon once. Only measure exact distances in the 1.5 m
// band around its segments, even for a river spanning the entire map.
fn fill(field: &mut [Pixel], kind: &str, pts: &[f32]) {
    let channel = match kind.trim_start_matches("cut") {
        "road" => 0,
        "path" | "grass" => 1,
        "basin" => 2,
        "deck" => 3,
        _ => return,
    };
    let cut = kind.starts_with("cut") || kind == "path";
    let mut lo = SIDE - 1;
    let mut hi = 0;
    for &z in pts.iter().skip(1).step_by(2) {
        lo = lo.min(cell(z - 1.5));
        hi = hi.max(cell(z + 1.5));
    }
    let mut hits = Vec::new();
    let mut row = [0u8; SIDE];
    for j in lo..=hi {
        let z = coord(j);
        hits.clear();
        let (mut left, mut right) = (SIDE - 1, 0);
        for i in (0..pts.len()).step_by(2) {
            let k = (i + 2) % pts.len();
            let (a, b, c, d) = (pts[i], pts[i + 1], pts[k], pts[k + 1]);
            if z < b.min(d) - 1.5 || z > b.max(d) + 1.5 {
                continue;
            }
            let (dx, dz) = (c - a, d - b);
            if (b > z) != (d > z) {
                hits.push(a + dx * (z - b) / dz);
            }
            let l = cell(a.min(c) - 1.5);
            let r = cell(a.max(c) + 1.5);
            left = left.min(l);
            right = right.max(r);
            let inv = 1. / (dx * dx + dz * dz).max(0.00001);
            for (u, p) in row[l..=r].iter_mut().enumerate() {
                let x = coord(u + l) - a;
                let t = ((x * dx + (z - b) * dz) * inv).clamp(0., 1.);
                let dist = (x - dx * t).hypot(z - b - dz * t);
                *p = (*p).max((127.5 - 85. * dist).round() as u8);
            }
        }
        hits.sort_unstable_by(f32::total_cmp);
        for span in hits.as_chunks::<2>().0 {
            for (i, v) in row
                .iter_mut()
                .enumerate()
                .take(cell(span[1]) + 1)
                .skip(cell(span[0]))
            {
                if coord(i) >= span[0] && coord(i) < span[1] {
                    *v = 255 - *v;
                }
            }
        }
        for i in left..=right {
            let p = &mut field[j * SIDE + i];
            let v = row[i];
            row[i] = 0;
            p[channel] = if cut {
                p[channel].min(255 - v)
            } else {
                p[channel].max(v)
            };
        }
    }
}
pub fn bake() -> Vec<Pixel> {
    let mut field = vec![[0; 4]; SIDE * SIDE];
    for data in [
        include_str!("../data/district.txt"),
        include_str!("../data/waterfront.txt"),
    ] {
        for line in rows(data) {
            let mut it = line.split_whitespace();
            let kind = it.next().unwrap();
            if kind != "span" {
                fill(&mut field, kind, &numbers(it));
            }
        }
    }
    for p in &mut field {
        p[1] = p[1].min(255 - p[0].max(p[2]).max(p[3]));
    }
    field
}

// One byte per two metres for the navigation view. Fill overlapping roof parts
// from the same rings used to compile wall sections. Keep the tallest part.
pub fn plan(ground: &[Pixel]) -> Vec<u8> {
    const N: usize = SIDE / 2;
    let mut plan = vec![0; N * N];
    for (i, p) in plan.iter_mut().enumerate() {
        let [road, grass, water, _] = ground[2 * (i % N) + SIDE * 2 * (i / N)];
        *p = if water > 127 {
            1
        } else if grass > 127 {
            2
        } else if road > 127 {
            3
        } else {
            0
        };
    }
    let mut hits = vec![];
    for line in rows(include_str!("../data/lots.txt")) {
        let a = numbers(line.split_whitespace().skip(1));
        let h = 5 + a[0].min(250.) as u8;
        let pts = &a[1..];
        let (lo, hi) = pts
            .iter()
            .skip(1)
            .step_by(2)
            .fold((N - 1, 0), |(lo, hi), &z| {
                (lo.min(cell(z) / 2), hi.max(cell(z) / 2))
            });
        for j in lo..=hi {
            let z = j as f32 * 2. - 1343.;
            hits.clear();
            for i in (0..pts.len()).step_by(2) {
                let k = (i + 2) % pts.len();
                if (pts[i + 1] > z) != (pts[k + 1] > z) {
                    let x =
                        pts[i] + (pts[k] - pts[i]) * (z - pts[i + 1]) / (pts[k + 1] - pts[i + 1]);
                    hits.push((x * 0.5 + 672.).round().clamp(0., N as f32) as usize);
                }
            }
            hits.sort_unstable();
            for pair in hits.as_chunks::<2>().0 {
                for v in &mut plan[j * N + pair[0]..j * N + pair[1]] {
                    *v = (*v).max(h);
                }
            }
        }
    }
    plan
}
