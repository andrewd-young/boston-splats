use crate::{World, TAU};
const N: usize = 512;
type Pixel = [u8; 4];
const GRASS: u8 = 2;
fn index(x: f32, z: f32) -> usize {
    let cell = |v: f32| ((v * 2. + 256.) as usize).min(N - 1);
    cell(x) + N * cell(z)
}
fn coord(i: usize) -> f32 {
    i as f32 * 0.5 - 127.75
}
fn rows(data: &str) -> impl Iterator<Item = &str> {
    data.lines()
        .filter(|s| !s.starts_with('#') && !s.is_empty())
}
fn numbers<'a>(v: impl Iterator<Item = &'a str>) -> Vec<f32> {
    v.map(|n| n.parse().unwrap()).collect()
}
// Scan-convert the same ground classes for both dates. Two spare channels store tree shade.
fn raster() -> Vec<Pixel> {
    let mut grid = vec![[0, 0, 255, 255]; N * N];
    for line in rows(include_str!("../data/ground.txt")) {
        let mut t = line.split_whitespace();
        let era = t.next().unwrap();
        let kind = match t.next().unwrap() {
            "path" => 0,
            "road" => 1,
            "grass" => 2,
            "deck" => 3,
            "basin" => 4,
            _ => unreachable!(),
        };
        let pts = numbers(t);
        let mut hits = Vec::new();
        for j in 0..N {
            let z = coord(j);
            hits.clear();
            for i in (0..pts.len()).step_by(2) {
                let k = (i + 2) % pts.len();
                let (a, b) = (pts[i + 1], pts[k + 1]);
                if (a > z) != (b > z) {
                    hits.push(pts[i] + (pts[k] - pts[i]) * (z - a) / (b - a));
                }
            }
            hits.sort_unstable_by(f32::total_cmp);
            for pair in hits.as_chunks::<2>().0 {
                for i in 0..N {
                    if coord(i) >= pair[0] && coord(i) < pair[1] {
                        let p = &mut grid[j * N + i];
                        if era != "2025" {
                            p[0] = kind;
                        }
                        if era != "1895" {
                            p[1] = kind;
                        }
                    }
                }
            }
        }
    }
    grid
}
impl World {
    fn facade(&mut self, pts: &[f32], height: f32, glass: bool, stone: bool) {
        let size = if glass {
            1.04
        } else if height > 40. {
            0.85
        } else {
            0.58
        };
        // Both atlas traces and city outlines are accepted, regardless of winding.
        let winding = (0..pts.len())
            .step_by(2)
            .map(|i| {
                let j = (i + 2) % pts.len();
                pts[i] * pts[j + 1] - pts[j] * pts[i + 1]
            })
            .sum::<f32>()
            .signum();
        for i in (0..pts.len()).step_by(2) {
            let start = self.points.len();
            let j = (i + 2) % pts.len();
            let (x, z) = (pts[i], pts[i + 1]);
            let (dx, dz) = (pts[j] - x, pts[j + 1] - z);
            let len = dx.hypot(dz);
            if len < 0.1 || x.min(pts[j]) > 135. || z.min(pts[j + 1]) > 165. {
                continue;
            }
            let n = (len * 1.24 / size).ceil() as usize;
            let m = (height * 1.24 / size).ceil() as usize;
            let bays = (len / 3.6).round().max(1.);
            let floors = (height / 4.).round().max(1.);
            for a in 0..=n {
                let f = a as f32 / n as f32;
                let u = (f * bays).fract();
                let px = x + f * dx;
                let pz = z + f * dz;
                for b in 0..=m {
                    let g = b as f32 / m as f32;
                    let v = (g * floors).fract();
                    let y = g * height;
                    let c = if glass {
                        if u < 0.15 || v < 0.13 {
                            0x36546d
                        } else if dx.abs() > dz.abs() {
                            if y < 35. {
                                0x54778e
                            } else {
                                0x7ea8be
                            }
                        } else {
                            0x345369
                        }
                    } else if y > height - 0.7 || v < 0.09 {
                        0xd5b497
                    } else if (0.20..0.77).contains(&u) && (0.19..0.85).contains(&v) {
                        if v > 0.68 {
                            0x52616a
                        } else {
                            0x263242
                        }
                    } else if stone {
                        0xd6b491
                    } else {
                        0xa4604c
                    };
                    self.point(px, y, pz, c, size);
                }
            }
            self.orient_since(
                start,
                [winding * dz / len, 0., -winding * dx / len],
                if glass { 3 } else { 1 },
            );
        }
    }
    pub(super) fn district(&mut self) {
        for row in rows(include_str!("../data/1895.txt")) {
            let mut p = numbers(row.split_whitespace());
            for a in p[1..].as_chunks_mut::<2>().0 {
                let (u, v) = (a[0], a[1]);
                a[0] = (v - 400.) / 3.;
                a[1] = (u - 500.) / 3.;
            }
            self.start = 1889.;
            self.end = if p[1] > 30. { 1912. } else { 1969. };
            self.facade(&p[1..], p[0], false, false);
        }
        self.end = 2100.;
        for row in rows(include_str!("../data/roofs.txt")) {
            let mut words = row.split_whitespace();
            let id = words.next().unwrap();
            if id == "B014369" {
                continue;
            } // detailed Trinity proxy
            let p = numbers(words);
            let tower = id == "B014387";
            self.start = match id {
                "B014353" => 1895.,
                "B014366" => 1912.,
                "B014387" => 1976.,
                _ => {
                    if p[2] > 30. {
                        1912.
                    } else {
                        1969.
                    }
                }
            };
            self.facade(&p[2..], p[0], tower, id == "B014353" || id == "B014366");
        }
    }
    fn tree(&mut self, grid: &mut [Pixel], x: f32, z: f32, r: f32, near: bool) {
        let h = r * 1.7;
        let spacing = if near { 0.155 } else { 0.36 };
        self.line([x, 0., z], [x, h, z], 0x473533, 0.29);
        for branch in 0..9 {
            let a = branch as f32 * 2.4;
            let d = r * (0.34 + self.r() * 0.36);
            let bx = x + d * a.cos();
            let bz = z + d * a.sin();
            let by = h + r * (self.r() - 0.28);
            self.line([x, h * 0.43, z], [bx, by, bz], 0x523828, 0.14);
            for _ in 0..if near { 850 } else { 92 } {
                let angle = self.r() * TAU;
                let v = self.r() * 2. - 1.;
                let s = r * 0.51 * self.r().cbrt();
                let b = s * (1. - v * v).sqrt();
                let y = by + s * v;
                let c = if y > h + r * 0.5 {
                    0xd99843
                } else if y > h {
                    0xb06527
                } else {
                    0x794323
                };
                self.point(
                    bx + b * angle.cos(),
                    y,
                    bz + b * angle.sin(),
                    c,
                    spacing * r / 3.7,
                );
                let radial = (1. - v * v).sqrt();
                self.orient_since(
                    self.points.len() - 1,
                    [angle.cos() * radial, v, angle.sin() * radial],
                    2,
                );
            }
        }
        for j in -28..29 {
            for i in -28..29 {
                let a = i as f32 * 0.5;
                let b = j as f32 * 0.5;
                let dist = a.hypot(b) / r;
                let shade = (1.
                    - 0.18 * (1.3 - dist).clamp(0., 1.)
                    - 0.54 * (1. - a.hypot(b) / 1.8).max(0.))
                    * 255.;
                let cell = &mut grid[index(x + a, z + b)];
                cell[3] = cell[3].min(shade as u8);
            }
        }
    }
    pub(super) fn ground_cover(&mut self) -> Vec<Pixel> {
        let mut grid = raster();
        self.start = 1969.;
        self.end = 2100.;
        for line in rows(include_str!("../data/trees.txt")) {
            let t = numbers(line.split_whitespace());
            if t[1].abs() > 112. || t[2].abs() > 120. {
                continue;
            }
            self.seed = t[0] as u32;
            self.tree(&mut grid, t[1], t[2], (t[3] * 0.11 + 2.).min(5.), false);
        }
        // Approximate canopy positions inside the plan's raised grove and lawn edges.
        for (i, (x, z)) in [
            (-24., -15.),
            (-30., -8.),
            (-22., -4.),
            (-31., 3.),
            (-24., 9.),
            (-20., 24.),
            (-19., 37.),
            (16., 11.),
            (13., 33.),
            (11., 51.),
            (-42., 78.),
            (-44., 96.),
        ]
        .into_iter()
        .enumerate()
        {
            self.seed = 15319 + i as u32 * 513;
            if matches!(grid[index(x, z)][1], 2 | 3) {
                self.tree(&mut grid, x, z, 4.5, true);
            }
        }
        // Illustrative period fixtures follow the traced edges of the avenue.
        self.start = 1889.;
        self.end = 1969.;
        for (x, z) in [
            (-10., -15.),
            (-20., 4.),
            (-30., 22.),
            (-40., 40.),
            (-50., 59.),
            (13., 15.),
            (3., 33.),
            (-7., 52.),
        ] {
            self.line([x, 0., z], [x, 4.2, z], 0x26303a, 0.093);
            for (y, r) in [
                (0.17, 0.25),
                (0.42, 0.19),
                (3.93, 0.16),
                (4.53, 0.23),
                (4.69, 0.11),
            ] {
                self.point(x, y, z, 0x242932, r);
            }
            self.line([x, 4.12, z], [x, 4.37, z], 0xffda91, 0.21);
            for j in -4..=4 {
                for i in -4..=4 {
                    let a = i as f32 * 0.5;
                    let b = j as f32 * 0.5;
                    let pixel = &mut grid[index(x + a, z + b)];
                    pixel[2] = pixel[2].min((115. + a.hypot(b) * 88.) as u8);
                }
            }
        }
        for era in 0..2 {
            self.start = if era == 0 { 1885. } else { 1969. };
            self.end = if era == 0 { 1969. } else { 2100. };
            self.seed = 4427;
            for j in 190..420 {
                for i in 130..310 {
                    let idx = j * N + i;
                    let kind = grid[idx][era];
                    if kind != GRASS && kind != 4 {
                        continue;
                    }
                    let (x, z) = (coord(i), coord(j));
                    if [idx - 1, idx + 1, idx - N, idx + N]
                        .iter()
                        .any(|k| grid[*k][era] != kind)
                    {
                        for n in 0..4 {
                            for m in 0..4 {
                                self.point(
                                    x + n as f32 * 0.125 - 0.2,
                                    0.135,
                                    z + m as f32 * 0.125 - 0.2,
                                    0xcab093,
                                    0.15,
                                );
                            }
                        }
                    } else if kind == GRASS {
                        for _ in 0..3 {
                            let px = x + self.r() * 0.48 - 0.24;
                            let pz = z + self.r() * 0.48 - 0.24;
                            let y = 0.126 + self.r() * 0.065;
                            let c = if self.r() < 0.065 {
                                0xcd8435
                            } else if grid[idx][2 + era] < 200 {
                                0x474428
                            } else {
                                0x847b42
                            };
                            self.point(px, y, pz, c, 0.072);
                        }
                    }
                }
            }
        }
        self.bake_occlusion(&mut grid);
        grid
    }

    // Estimate how much sky nearby walls block at each ground cell. We only
    // need the first few metres of height for a short-range contact effect.
    fn bake_occlusion(&self, grid: &mut [Pixel]) {
        let mut heights = vec![[0_u8; 2]; N * N];
        for point in &self.points {
            let [x, y, z, _] = point.position_size;
            if !matches!(point.surface[3], 1 | 3)
                || y < 0.4
                || y > 5.0
                || x.abs() >= 128.
                || z.abs() >= 128.
            {
                continue;
            }
            let column = &mut heights[index(x, z)];
            for (channel, date) in column.iter_mut().zip([1895 * 4, 2025 * 4]) {
                if point.lifetime[0] <= date && date < point.lifetime[1] {
                    *channel = (*channel).max((y * 32.) as u8);
                }
            }
        }
        // A ray cannot leave the 15-cell neighbourhood. Skip open space
        // using a bit per era in a coarse mask of 8 by 8 cell tiles.
        const STRIDE: usize = N / 8;
        let mut nearby = vec![0u8; STRIDE * STRIDE];
        for (idx, pair) in heights.iter().enumerate() {
            let mask = u8::from(pair[0] > 0) | (u8::from(pair[1] > 0) << 1);
            if mask == 0 {
                continue;
            }
            let tx = idx % N / 8;
            let tz = idx / N / 8;
            for row in tz.saturating_sub(1)..=(tz + 1).min(STRIDE - 1) {
                for col in tx.saturating_sub(1)..=(tx + 1).min(STRIDE - 1) {
                    nearby[row * STRIDE + col] |= mask;
                }
            }
        }
        for j in 8..N - 8 {
            for i in 8..N - 8 {
                let idx = j * N + i;
                for era in 0..2 {
                    if nearby[j / 8 * STRIDE + i / 8] & (1 << era) == 0 {
                        continue;
                    }
                    let amount = occlusion(&heights, idx, era);
                    grid[idx][2 + era] = (grid[idx][2 + era] as f32 * (1. - amount)) as u8;
                }
            }
        }
    }
}

// Trace eight short rays on the 0.5 m map. Each direction contributes
// at most once so a thick building cannot double-count its hidden walls.
fn occlusion(heights: &[[u8; 2]], idx: usize, era: usize) -> f32 {
    if heights[idx][era] > 0 {
        return 0.42;
    }
    let n = N as isize;
    let mut sum = 0.;
    for step in [1, -1, n, -n, n + 1, n - 1, 1 - n, -n - 1] {
        for distance in 1..=7 {
            let h = heights[idx.wrapping_add_signed(step * distance)][era];
            if h > 0 {
                let run = distance as f32
                    * if step.abs() == 1 || step.abs() == n {
                        0.5
                    } else {
                        0.707
                    };
                let height = h as f32 / 32.;
                sum += height / height.hypot(run) * (1. - run / 5.);
                break;
            }
        }
    }
    sum * 0.10
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn occlusion_falls_off_and_respects_the_map_year() {
        let mut heights = vec![[0_u8; 2]; N * N];
        let center = index(0., 0.);
        for j in 0..N {
            heights[j * N + N / 2][0] = 128;
        }
        let near = occlusion(&heights, center + 1, 0);
        assert!(near > occlusion(&heights, center + 4, 0));
        assert_eq!(occlusion(&heights, center + 8, 0), 0.);
        assert_eq!(occlusion(&heights, center + 1, 1), 0.);
    }
    #[test]
    fn registered_surfaces() {
        let m = raster();
        assert_eq!(m[index(9., 0.)][0], 1);
        assert_ne!(m[index(9., 0.)][1], 1);
        assert_eq!(m[index(-37., 55.)][1], 4);
        assert_eq!(m[index(-28., 0.)][1], 3);
        assert_eq!(m[index(-64., 10.)][0..2], [1, 1]);
    }
}
