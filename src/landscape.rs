use crate::{frontage::Frontage, park::Frame, World, TAU};
// Extra shape metadata in the shared material byte. Bit four is the
// independent replay flag, and the low three bits keep the shading kind.
pub(super) const PLANT_DETAIL: i8 = 32;
const TREE_WOOD_REPLAY: i8 = PLANT_DETAIL | crate::frontage::MESH_REPLAY | 1;

#[derive(Clone, Copy, PartialEq)]
pub(super) enum TreeDetail {
    Specimen,
    Avenue,
    Background,
    Close,
    Street,
    Skyline,
}
pub(crate) const N: usize = 512;
pub(crate) type Pixel = [u8; 4];
pub(crate) fn index(x: f32, z: f32) -> usize {
    let cell = |v: f32| ((v * 2. + 256.) as usize).min(N - 1);
    cell(x) + N * cell(z)
}
pub(crate) fn coord(i: usize) -> f32 {
    i as f32 * 0.5 - 127.75
}
pub(crate) fn rows(data: &str) -> impl Iterator<Item = &str> {
    data.lines()
        .filter(|s| !s.starts_with('#') && !s.is_empty())
}
pub(crate) fn numbers<'a>(v: impl Iterator<Item = &'a str>) -> Vec<f32> {
    v.map(|n| n.parse().unwrap()).collect()
}
// Scan-convert surface classes for planting constraints.
fn raster() -> Vec<u8> {
    let mut grid = vec![0; N * N];
    for line in rows(include_str!("../data/ground.txt")) {
        let mut t = line.split_whitespace();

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
                        grid[j * N + i] = kind;
                    }
                }
            }
        }
    }
    grid
}
// A return around a corner can face away from the square yet be
// directly across the sidewalk from a mapped street.
fn faces_road(roads: &[Vec<f32>], x: f32, z: f32, nx: f32, nz: f32, length: f32) -> bool {
    // Short corner returns can meet the same street at an oblique angle.
    let hits = |dx: f32, dz: f32| {
        roads
            .iter()
            .any(|road| crate::edges::distance(x + dx, z + dz, road) >= 0.)
    };
    (1..=18).any(|step| hits(nx * step as f32, nz * step as f32))
        || (length < 18.
            && [-16., 16.]
                .iter()
                .any(|side| hits(nx * 6. - nz * side, nz * 6. + nx * side)))
}

impl World {
    fn facade(&mut self, pts: &[f32], height: f32, glass: bool, stone: bool, roads: &[Vec<f32>]) {
        let size = if glass {
            1.04
        } else if height > 40. {
            0.85
        } else {
            0.58
        };
        // Accept either polygon winding.
        let winding = (0..pts.len())
            .step_by(2)
            .map(|i| {
                let j = (i + 2) % pts.len();
                pts[i] * pts[j + 1] - pts[j] * pts[i + 1]
            })
            .sum::<f32>()
            .signum();
        for i in (0..pts.len()).step_by(2) {
            let j = (i + 2) % pts.len();
            let (x, z) = (pts[i], pts[i + 1]);
            let (dx, dz) = (pts[j] - x, pts[j + 1] - z);
            let len = dx.hypot(dz);
            if len < 0.1 || x.min(pts[j]) > 135. || z.min(pts[j + 1]) > 165. {
                continue;
            }
            let nx = winding * dz / len;
            let nz = -winding * dx / len;
            let frontage = Frontage::new(x, z, len, height, stone);
            // Keep fine sampling on both the square and its cross streets.
            let facing = -x * nx + (12. - z) * nz;
            let mx = x + dx * 0.5;
            let mz = z + dz * 0.5;
            let size = if !glass
                && height < 33.
                && ((facing > 0. && facing < 88. && mx.abs() < 98. && mz.abs() < 115.)
                    || (mz.abs() < 128. && faces_road(roads, mx, mz, nx, nz, len)))
            {
                0.225
            } else if facing < -2. || mz.abs() > 135. {
                // Rear and distant walls still cast shadows, but need fewer samples.
                size * 1.28
            } else {
                size
            };
            let shops = nx > 0.96 && (-90. ..-80.).contains(&x) && z.abs() < 100. && len > 5.;
            let size = if shops { 0.17 } else { size };
            self.wall_samples([x, z], [dx, dz], [nx, nz], height, glass, size, &frontage);
            if shops {
                let (a, b) = if winding > 0. {
                    (x, z)
                } else {
                    (x + dx, z + dz)
                };
                self.storefront(Frame::new(a, b, nx.atan2(-nz)), len);
            }
        }
    }
    // This is the Copley sampler from ec39cdc. Tile boundaries must never
    // change the arch grid, reveal connections, glazing or refinement bit.
    #[allow(clippy::too_many_arguments)]
    pub(super) fn wall_samples(
        &mut self,
        [x, z]: [f32; 2],
        [dx, dz]: [f32; 2],
        [nx, nz]: [f32; 2],
        height: f32,
        glass: bool,
        size: f32,
        frontage: &Frontage,
    ) {
        let len = dx.hypot(dz);
        let n = (len * 1.24 / size).ceil() as usize;
        let m = (height * 1.24 / size).ceil() as usize;
        let detailed = !glass && size < 0.3;
        let (n, m) = if detailed {
            frontage.divisions(n, m)
        } else {
            (n, m)
        };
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
                let (level, stretch) = if detailed {
                    frontage.row_height(f, g)
                } else {
                    (g, 1.)
                };
                let y = level * height;
                let size = size * stretch;
                let (depth, c, pane) = if glass {
                    if u < 0.15 || v < 0.13 {
                        (0.08, 0x36546d, false)
                    } else if dx.abs() > dz.abs() {
                        (0., if y < 35. { 0x54778e } else { 0x7ea8be }, true)
                    } else {
                        (0., 0x345369, true)
                    }
                } else {
                    frontage.sample(f, g, detailed)
                };
                // Connect neighbouring profile samples in depth. The reveal
                // belongs to the projecting stone or brick, never the glass.
                if detailed {
                    let mut join =
                        |(other, tint, _): (f32, u32, bool), span: f32, normal: [f32; 3]| {
                            let jump = depth - other;
                            let steps = (jump.abs() / (0.66 * size)).ceil() as usize;
                            // Cap exposed trim even when the coarse footprints touch.
                            let steps = if jump.abs() > 0.1 && depth.min(other) >= 0. {
                                steps.max(2)
                            } else {
                                steps
                            };
                            if steps < 2 {
                                return;
                            }
                            let first = self.points.len();
                            let material = if jump > 0. { c } else { tint };
                            for k in 1..steps {
                                let t = k as f32 / steps as f32;
                                let d = depth - t * jump;
                                self.point(
                                    px + normal[0] * span * t + nx * d,
                                    y + normal[1] * span * t,
                                    pz + normal[2] * span * t + nz * d,
                                    material,
                                    size,
                                );
                            }
                            self.orient_since(
                                first,
                                normal.map(|v| v * jump.signum()),
                                1 | crate::FACADE,
                            );
                        };
                    if a > 0 {
                        join(
                            frontage.sample((a - 1) as f32 / n as f32, g, true),
                            len / n as f32,
                            [-dx / len, 0., -dz / len],
                        );
                    }
                    if b > 0 {
                        join(
                            frontage.sample(f, (b - 1) as f32 / m as f32, true),
                            height / m as f32,
                            [0., -1., 0.],
                        );
                    }
                    if a == 0 || a == n {
                        let sign = if a == 0 { -1. } else { 1. };
                        join((0., c, false), 0., [sign * dx / len, 0., sign * dz / len]);
                    }
                }
                // Glazing continues behind each raised sash, including at
                // oblique angles where the front bar hides less of the pane.
                if c == crate::frontage::SASH {
                    let (back, glass, _) = frontage.sample(f, g, false);
                    self.point(px + nx * back, y, pz + nz * back, glass, size);
                    self.orient_since(self.points.len() - 1, [nx, 0., nz], crate::FACADE | 3);
                }
                let start_sample = self.points.len();
                self.point(
                    px + depth * nx,
                    y,
                    pz + depth * nz,
                    c,
                    if c == crate::frontage::SASH {
                        size * 0.78
                    } else {
                        size
                    },
                );
                self.orient_since(
                    start_sample,
                    [nx, 0., nz],
                    crate::FACADE | if pane { 3 } else { 1 },
                );
            }
        }
    }
    pub(super) fn district(&mut self, study: bool) {
        let roads: Vec<_> = rows(include_str!("../data/ground.txt"))
            .filter_map(|line| line.strip_prefix("road "))
            .map(|line| numbers(line.split_whitespace()))
            .collect();
        for row in rows(include_str!("../data/roofs.txt")) {
            let mut words = row.split_whitespace();
            let id = words.next().unwrap();
            if id == "B014369" {
                continue;
            } // detailed Trinity proxy
            if !study && !rows(include_str!("../data/square-ids.txt")).any(|key| key == id) {
                continue;
            }
            let p = numbers(words);
            let tower = id == "B014387";
            self.facade(
                &p[2..],
                p[0],
                tower,
                id == "B014353" || id == "B014366",
                &roads,
            );
        }
    }
    // Grow small sprays of leaves around a common tip. The direction
    // varies within a spray so the cluster catches light on both sides.
    pub(super) fn leaf_group(&mut self, first: bool, tip: &mut [f32; 3]) -> ([f32; 3], [f32; 3]) {
        let angle = self.r() * TAU;
        let v = self.r() * 2. - 1.;
        let b = (1. - v * v).sqrt();
        let normal = [angle.cos() * b, v, angle.sin() * b];
        let distance = self.r().cbrt();
        if first {
            *tip = normal.map(|x| x * distance);
        }
        let offset = std::array::from_fn(|i| tip[i] * 0.88 + normal[i] * distance * 0.31);
        (offset, normal)
    }

    pub(crate) fn tree(&mut self, grid: &mut [u8], x: f32, z: f32, r: f32, near: bool) {
        let detail = if near {
            TreeDetail::Specimen
        } else if (x + 66.).abs() < 16. && (-70. ..90.).contains(&z) {
            TreeDetail::Avenue
        } else {
            TreeDetail::Background
        };
        self.canopy(x, z, r, detail, [1., 1.]);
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
                *cell = (*cell).min(shade as u8);
            }
        }
    }

    // One branch scaffold for the fixed foreground and the streamed tiles.
    pub(super) fn canopy(&mut self, x: f32, z: f32, r: f32, detail: TreeDetail, scale: [f32; 2]) {
        self.canopy_with_wood([x, z], r, detail, scale, Self::taper);
    }

    pub(super) fn canopy_mesh(
        &mut self,
        position: [f32; 2],
        r: f32,
        scale: [f32; 2],
        meshes: &mut Vec<crate::Splat>,
    ) {
        self.canopy_with_wood(
            position,
            r,
            TreeDetail::Close,
            scale,
            |world, a, b, radii, color, step| {
                let first = world.points.len();
                world.taper(a, b, radii, color, step);
                for point in &mut world.points[first..] {
                    point.surface[3] = TREE_WOOD_REPLAY;
                }
                crate::furniture::stem(meshes, a, b, radii, color);
            },
        );
    }

    fn canopy_with_wood(
        &mut self,
        [x, z]: [f32; 2],
        r: f32,
        detail: TreeDetail,
        [spread, height]: [f32; 2],
        mut wood: impl FnMut(&mut Self, [f32; 3], [f32; 3], [f32; 2], u32, f32),
    ) {
        use TreeDetail::*;
        let streamed = matches!(detail, Close | Street | Skyline);
        // Stem step, leaf size at radius 3.7 m, leaves per fork, leaves per spray.
        let (step, spacing, count, group) = match detail {
            Specimen => (0.034, 0.073, 2800, 85),
            Avenue => (0.034, 0.085, 1480, 85),
            Background => (0.085, 0.255, 172, 85),
            Close => (0.065, 0.183, 540, 45),
            Street => (0.18, 0.49, 60, 5),
            Skyline => (0.36, 1.12, 12, 1),
        };
        let h = r * (1.45 + self.r() * 0.62) * height;
        let palette = match self.seed >> 30 {
            0 => [0x384024, 0x748040, 0xb1bd5b],
            1 => [0x243f28, 0x567238, 0x97b549],
            2 => [0x3c4920, 0x819333, 0xcad663],
            _ => [0x294636, 0x517549, 0x94ae55],
        };
        let lean = (self.r() - 0.5) * r * 0.55;
        let base = [x, 0.34, z];
        let crown = [x + lean * 0.63, h, z];
        let rotation = if streamed { self.r() * TAU } else { 0. };
        let scaffold = self.seed;
        if detail == Close {
            for i in 0..5 {
                let a = i as f32 * TAU / 5. + self.r() * 0.42;
                wood(
                    self,
                    base,
                    [x + r * 0.16 * a.sin(), 0.02, z + r * 0.16 * a.cos()],
                    [r * 0.042, 0.057],
                    0x504236,
                    0.07,
                );
            }
        }
        let radius = (r * 0.052).clamp(0.13, 0.25);
        wood(
            self,
            [x, -0.04, z],
            base,
            [radius * 1.45, radius],
            0x504234,
            step,
        );
        wood(self, base, crown, [radius, 0.055], 0x55463b, step);
        // Isolate shape from the number of trunk and branch surface samples.
        if streamed {
            self.seed = scaffold;
        }
        for branch in 0..9 {
            let a = rotation + branch as f32 * 2.4;
            let bend = if streamed {
                (self.r() - 0.5) * r * 0.34
            } else {
                0.
            };
            // Lower branches reach farther out. Upper forks fill the crown.
            let tier = branch as f32 / 8.;
            let d = spread * r * (0.56 + self.r() * 0.42 - 0.39 * tier);
            let bx = x + lean + d * a.cos();
            let bz = z + d * a.sin();
            let by = h + r * (tier * 0.94 + self.r() * 0.49 - 0.52);
            let reach = r * (0.33 + self.r() * 0.25);
            let fork = [
                x + 0.53 * (bx - x) - bend * a.sin(),
                h * (0.53 + 0.038 * branch as f32 + self.r() * 0.12),
                z + 0.53 * (bz - z) + bend * a.cos(),
            ];
            let t = 0.29 + 0.43 * (branch as f32 + self.r()) / 9.;
            let join = [x + t * (crown[0] - x), 0.34 + t * (h - 0.34), z];
            let wood_seed = self.seed;
            if matches!(detail, Street | Skyline) {
                // The branch diameter falls below the sample step at street distance.
                let width = if detail == Skyline { 0.32 } else { 0.19 };
                self.line(join, fork, 0x504035, width);
                self.line(fork, [bx, by, bz], 0x594839, width);
            } else {
                wood(
                    self,
                    join,
                    fork,
                    [radius * 0.49, 0.061],
                    0x504035,
                    step * 1.25,
                );
                wood(
                    self,
                    fork,
                    [bx, by, bz],
                    [0.061, 0.021],
                    0x594839,
                    step * 1.25,
                );
            }
            if streamed {
                self.seed = wood_seed;
            }
            let next = self.fork_seed();
            let mut spray_seed = self.seed;
            let mut cluster = [0.; 3];
            let mut tip = [0.; 3];
            for i in 0..count {
                if i % group == 0 {
                    if streamed {
                        self.seed = spray_seed;
                    }
                    let azimuth = self.r() * TAU;
                    let d = spread * reach * self.r().sqrt() * 0.94;
                    cluster = [
                        bx + d * azimuth.cos(),
                        by + (self.r() - 0.5) * reach * if streamed { 1.85 } else { 1.5 },
                        bz + d * azimuth.sin(),
                    ];
                    spray_seed = self.seed;
                    if matches!(detail, Specimen | Avenue | Close) && i % (group * 2) == 0 {
                        let first = self.points.len();
                        self.line(
                            [bx, by, bz],
                            cluster,
                            0x524133,
                            if streamed { 0.074 } else { 0.043 },
                        );
                        if detail == Close {
                            self.orient_since(first, [0., 1., 0.], PLANT_DETAIL);
                        }
                    }
                }
                let leader = (i % group) % 5 == 0;
                let (offset, normal) = self.leaf_group(leader, &mut tip);
                let s = reach
                    * if detail == Background {
                        0.93
                    } else if detail == Skyline {
                        0.23
                    } else {
                        0.49
                    };
                let y = cluster[1] + s * offset[1];
                let tone = (y - h) / r + self.r() * 0.58;
                let c = palette[if tone > 0.84 {
                    2
                } else if tone > 0.32 {
                    1
                } else {
                    0
                }];
                self.point(
                    cluster[0] + spread * s * offset[0],
                    y,
                    cluster[2] + spread * s * offset[2],
                    c,
                    spacing * r / 3.7,
                );
                // Keep the leading sample at every tip through thinning.
                let kind = if detail == Close && !leader {
                    2 | PLANT_DETAIL
                } else {
                    2
                };
                self.orient_since(self.points.len() - 1, normal, kind);
            }
            self.seed = next;
        }
    }
    pub(super) fn ground_cover(&mut self) -> Vec<u8> {
        let classes = raster();
        let mut grid = vec![255; N * N];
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
            if matches!(classes[index(x, z)], 2 | 3) {
                self.tree(&mut grid, x, z, 4.5, true);
            }
        }
        self.bake_occlusion(&mut grid);
        self.dress_square(&mut grid);
        self.street(&mut grid);
        grid
    }

    // Estimate how much sky nearby walls block at each ground cell. We only
    // need the first few metres of height for a short-range contact effect.
    fn bake_occlusion(&self, grid: &mut [u8]) {
        let mut heights = vec![0_u8; N * N];
        for point in &self.points {
            let [x, y, z, _] = point.position_size;
            if !matches!(point.surface[3] & !crate::FACADE, 1 | 3)
                || y < 0.4
                || y > 5.0
                || x.abs() >= 128.
                || z.abs() >= 128.
            {
                continue;
            }
            let column = &mut heights[index(x, z)];
            *column = (*column).max((y * 32.) as u8);
        }
        // A ray cannot leave the 15-cell neighbourhood. Skip open space
        // using a coarse mask of 8 by 8 cell tiles.
        const STRIDE: usize = N / 8;
        let mut nearby = vec![false; STRIDE * STRIDE];
        for (idx, height) in heights.iter().enumerate() {
            if *height == 0 {
                continue;
            }
            let tx = idx % N / 8;
            let tz = idx / N / 8;
            for row in tz.saturating_sub(1)..=(tz + 1).min(STRIDE - 1) {
                for col in tx.saturating_sub(1)..=(tx + 1).min(STRIDE - 1) {
                    nearby[row * STRIDE + col] = true;
                }
            }
        }
        for j in 8..N - 8 {
            for i in 8..N - 8 {
                let idx = j * N + i;
                if nearby[j / 8 * STRIDE + i / 8] {
                    grid[idx] = (grid[idx] as f32 * (1. - occlusion(&heights, idx))) as u8;
                }
            }
        }
    }
}

// Trace eight short rays on the 0.5 m map. Each direction contributes
// at most once so a thick building cannot double-count its hidden walls.
fn occlusion(heights: &[u8], idx: usize) -> f32 {
    if heights[idx] > 0 {
        return 0.42;
    }
    let n = N as isize;
    let mut sum = 0.;
    for step in [1, -1, n, -n, n + 1, n - 1, 1 - n, -n - 1] {
        for distance in 1..=7 {
            let h = heights[idx.wrapping_add_signed(step * distance)];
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
    fn mesh_canopy_preserves_the_replay_scaffold_and_leaves() {
        let world = || World {
            points: Vec::new(),
            lamp_assets: Vec::new(),
            seed: 691,
        };
        let mut splats = world();
        splats.canopy(-158., -79., 3.7, TreeDetail::Close, [1., 1.]);
        let mut hybrid = world();
        let mut stems = Vec::new();
        hybrid.canopy_mesh([-158., -79.], 3.7, [1., 1.], &mut stems);
        assert!(!stems.is_empty());
        assert_eq!(splats.seed, hybrid.seed);
        assert_eq!(splats.points.len(), hybrid.points.len());
        for (splat, replay) in splats.points.iter().zip(&hybrid.points) {
            assert_eq!(splat.position_size, replay.position_size);
            assert_eq!(splat.tint_seed, replay.tint_seed);
            assert_eq!(splat.surface[3] & 7, replay.surface[3] & 7);
        }
    }

    #[test]
    fn occlusion_falls_off() {
        let mut heights = vec![0_u8; N * N];
        let center = index(0., 0.);
        for j in 0..N {
            heights[j * N + N / 2] = 128;
        }
        let near = occlusion(&heights, center + 1);
        assert!(near > occlusion(&heights, center + 4));
        assert_eq!(occlusion(&heights, center + 8), 0.);
    }
    #[test]
    fn cross_street_detail_follows_the_exposed_side() {
        let roads = vec![vec![-140., -53., 140., -53., 140., -37., -140., -37.]];
        // Long wall and short return at B016291, plus its sheltered back.
        assert!(faces_road(&roads, -100., -59.6, 0., 1., 19.3));
        assert!(faces_road(&roads, -90.55, -61.85, 1., 0., 4.5));
        assert!(!faces_road(&roads, -100., -59.6, 0., -1., 19.3));
        let mut w = World {
            points: vec![],
            lamp_assets: vec![],
            seed: 7,
        };
        w.facade(
            &[-109.9, -59.6, -90.6, -59.6, -90.6, -80., -109.9, -80.],
            21.6,
            false,
            false,
            &roads,
        );
        let face = || w.points.iter().filter(|p| p.position_size[2] > -60.);
        assert!(face().any(|p| p.surface[3] == (3 | crate::FACADE) && p.position_size[3] < 0.3));
        assert!(face().any(|p| p.surface[1] == -127));
    }

    #[test]
    fn registered_surfaces() {
        let m = raster();
        assert_ne!(m[index(9., 0.)], 1);
        assert_eq!(m[index(-37., 55.)], 4);
        assert_eq!(m[index(-28., 0.)], 3);
        assert_eq!(m[index(-64., 10.)], 1);
    }
}

#[cfg(test)]
mod park_tests {
    use super::*;
    #[test]
    fn planter_contact_darkens_the_paving() {
        let mut w = World {
            points: vec![],
            lamp_assets: vec![],
            seed: 0,
        };
        let mut grid = vec![255; N * N];
        w.dress_square(&mut grid);
        assert!(grid[index(-8.7, -5.)] < 255);
        assert!(w
            .points
            .iter()
            .any(|p| p.surface[3] == 2 && p.position_size[1] > 5.));
    }
}
