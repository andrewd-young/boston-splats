// Whole-district silhouettes and on-demand close geometry share the same records.
mod curb;
mod parks;
pub(super) mod props;
mod prudential;
mod ramp;
mod retail;
mod signs;
mod stoop;
use crate::{
    district_ground::{bake, index, SIDE},
    frontage::Frontage,
    furniture,
    lamps::Fixture,
    landscape::{numbers, rows, Pixel, TreeDetail},
    park::{Frame, IRON},
    Splat, World, FACADE, TAU,
};
use std::{cell::RefCell, sync::atomic::Ordering::Relaxed};

const TILES: usize = 64;
const WIDTH: f32 = 32.;
#[derive(Clone, Copy, PartialEq)]
enum Level {
    Skyline,
    Street,
    Close,
}
enum Feature {
    Wall {
        style: &'static str,
        top: f32,
        base: f32,
        street: bool,
        yard: f32,
        end: [f32; 2],
    },
    Tree(f32),
    Car(f32),
    Equipment(f32, u32),
    Junction(&'static str, &'static str),
    Seat(f32),
    Hedge,
    Fence(f32, f32),
    Rail(Rail),
    Lamp(bool, Fixture),
    Signal(f32),
    Mast,
    Boat(f32),
    Bench,
}
#[derive(Clone, Copy)]
struct Rail {
    a: [f32; 3],
    b: [f32; 3],
    section: [f32; 2],
    color: u32,
}
impl Rail {
    fn new(a: [f32; 3], b: [f32; 3], section: [f32; 2], color: u32) -> Self {
        Self {
            a,
            b,
            section,
            color,
        }
    }
    fn mesh(self, out: &mut Vec<Splat>) {
        furniture::bar(out, self.a, self.b, self.section, self.color);
    }
    fn splats(self, w: &mut World, detail: Level) {
        let first = w.points.len();
        let size = self.section[0].max(self.section[1]);
        let spacing = match detail {
            Level::Close => size * 1.12,
            Level::Street => size * 1.7,
            Level::Skyline => size * 2.8,
        };
        w.line(self.a, self.b, self.color, spacing);
        if detail == Level::Close {
            furniture::replay(&mut w.points[first..]);
        }
    }
}
struct Site {
    x: f32,
    z: f32,
    feature: Feature,
}
struct District<'a> {
    tiles: Vec<Vec<Site>>,
    ranges: Vec<u32>,
    spans: Vec<[f32; 7]>,
    ramps: Vec<ramp::Run>,
    world: World,
    mesh_start: usize,
    ground: &'a [Pixel],
    plan: Vec<u8>,
    canopy_scale: [f32; 2],
    retail: [f32; 3],
    gaps: Vec<[f32; 3]>,
}
thread_local! {static CITY:RefCell<Option<District<'static>>>=const{RefCell::new(None)};}
fn district_cell(x: f32, z: f32) -> usize {
    crate::district_ground::cell(x) / 2 + 1024 * (crate::district_ground::cell(z) / 2)
}
fn tile(v: f32) -> usize {
    ((v + 1344.) / WIDTH) as usize
}
impl District<'_> {
    fn add(&mut self, x: f32, z: f32, feature: Feature) {
        if (-1344. ..704.).contains(&x) && (-1344. ..704.).contains(&z) {
            self.tiles[tile(z) * TILES + tile(x)].push(Site { x, z, feature });
        }
    }
    fn load(&mut self) {
        let mut anchors = vec![];
        let mut entries = std::collections::BTreeMap::new();
        for row in rows(include_str!("../data/blocks.txt")) {
            let mut t = row.split_whitespace();
            let kind = t.next().unwrap();
            match kind {
                "car" => {
                    let a = numbers(t);
                    anchors.push([a[0], a[1]]);
                    self.add(a[0], a[1], Feature::Car(0.));
                }
                "lamp" | "rack" | "globe" => {
                    let a = numbers(t);
                    if self.ground[index(a[0], a[1])][0] < 100 {
                        let style = if kind == "globe" {
                            Fixture::Globe
                        } else {
                            Fixture::Lantern
                        };
                        self.add(a[0], a[1], Feature::Lamp(kind == "rack", style));
                    }
                }
                "tree" => {
                    let a = numbers(t);
                    self.add(a[1], a[2], Feature::Tree(a[0]));
                }
                _ => {
                    let id = t.next().unwrap();
                    let a = numbers(t);
                    let (x, z) = (a[3], a[4]);
                    if kind == "brick"
                        && a[1] == 0.
                        && a[2] > 0.
                        && a[0] > 3.5
                        && (-1344. ..704.).contains(&x)
                        && (-1344. ..704.).contains(&z)
                    {
                        if let Some((score, depth)) = self.front_site(x, z, a[5] - x, a[6] - z) {
                            let k = tile(z) * TILES + tile(x);
                            let candidate = (score, depth, k, self.tiles[k].len());
                            let best = entries.entry(id).or_insert(candidate);
                            if score > best.0 {
                                *best = candidate;
                            }
                        }
                    }
                    self.add(
                        a[3],
                        a[4],
                        Feature::Wall {
                            style: if id == "B014343" && a[0] >= 207.3 {
                                "prudential"
                            } else {
                                kind
                            },
                            top: a[0],
                            base: a[1],
                            street: a[2] > 0.,
                            yard: 0.,
                            end: [a[5], a[6]],
                        },
                    );
                }
            }
        }

        for (_, depth, k, i) in entries.into_values() {
            if let Feature::Wall { yard, .. } = &mut self.tiles[k][i].feature {
                *yard = depth;
            }
        }
        for line in
            rows(include_str!("../data/waterfront.txt")).filter_map(|s| s.strip_prefix("ramp "))
        {
            self.spans
                .push(numbers(line.split_whitespace()).try_into().unwrap());
        }
        self.ramps = (0..self.spans.len())
            .map(|i| ramp::Run::new(&self.spans, i))
            .collect();
        for source in [
            include_str!("../data/waterfront.txt"),
            include_str!("../data/fixtures.txt"),
        ] {
            for line in rows(source).filter_map(|s| s.strip_prefix("span ")) {
                let a = numbers(line.split_whitespace());
                for p in a[3..].windows(4).step_by(2) {
                    self.spans.push([a[0], a[1], a[2], p[0], p[1], p[2], p[3]]);
                }
            }
        }
        // Plant only the interior of mapped lawns. Reject path and water edges.
        let mut seed = World {
            points: vec![],
            lamp_assets: vec![],
            seed: 5121,
        };
        let mut avenues = vec![];
        let mut crossings = vec![];
        for line in rows(include_str!("../data/fixtures.txt")) {
            let mut row = line.split_whitespace();
            let kind = row.next().unwrap();
            if matches!(kind, "avenue" | "cross") {
                let street: signs::Street = (
                    row.next().unwrap().parse().unwrap(),
                    row.next().unwrap().parse().unwrap(),
                    row.next().unwrap(),
                );
                if kind == "avenue" {
                    avenues.push(street);
                } else {
                    crossings.push(street);
                }
                continue;
            }
            let a = numbers(row);
            let (x, z) = (a[0], a[1]);
            match kind {
                "span" | "bank" => continue,
                "retail" => self.retail = a.try_into().unwrap(),
                "curb" => self.furniture(x, z),
                "infill" => self.street_trees(&anchors, a.try_into().unwrap()),
                "parkedge" => self.park_edge(a.try_into().unwrap()),
                "fence" => self.road_fence(a.try_into().unwrap()),
                "gap" => self.gaps.push([x, z, a[2]]),
                "parking" => {
                    for tile in &mut self.tiles {
                        tile.retain(|s| !matches!(s.feature, Feature::Car(_)));
                    }
                    self.parking(&anchors, a.try_into().unwrap());
                }
                "canopy" => self.canopy_scale = [x, z],
                "boat" => self.add(x, z, Feature::Boat(a[2])),
                "bench" => self.add(x, z, Feature::Bench),
                "signal" => self.add(x, z, Feature::Signal(a[2])),
                "row" => {
                    let mut b = z;
                    while b < a[2] {
                        if self.ground[index(x, b)][1] > 180 {
                            self.add(
                                x,
                                b,
                                if a[4] > 0. {
                                    Feature::Tree(a[4])
                                } else {
                                    Feature::Bench
                                },
                            );
                        }
                        b += a[3];
                    }
                }
                "thicket" => self.add(x, z, Feature::Hedge),
                "grove" => {
                    let step = a[4];
                    for i in 0..((a[2] - x) / step).floor() as usize {
                        for j in 0..((a[3] - z) / step).floor() as usize {
                            let u = x + (i as f32 + seed.r() * 0.8) * step;
                            let v = z + (j as f32 + seed.r() * 0.8) * step;
                            if self.ground[index(u, v)][1] > 205
                                && !self
                                    .spans
                                    .iter()
                                    .any(|s| span_sample(s, u, v, 1.3).is_some())
                            {
                                self.add(u, v, Feature::Tree(2. + seed.r() * 1.7));
                                // A separate draw keeps all existing tree positions stable.
                                let mix = seed.seed.wrapping_mul(0x9e3779b9);
                                if (mix as f32) < a.get(5).copied().unwrap_or(0.) * u32::MAX as f32
                                {
                                    let angle = (mix % 4096) as f32 * TAU / 4096.;
                                    let (x, z) = (u + angle.cos() * 1.84, v + angle.sin() * 1.84);
                                    if self.ground[index(x, z)][1] > 210
                                        && !self
                                            .spans
                                            .iter()
                                            .any(|s| span_sample(s, x, z, 2.2).is_some())
                                    {
                                        self.add(x, z, Feature::Hedge);
                                    }
                                }
                            }
                        }
                    }
                }
                _ => unreachable!(),
            }
        }
        self.junctions(&avenues, &crossings);
        // Each short member belongs to the tile containing its midpoint.
        // Deck surfaces and walking still use the original ramp runs.
        let mut rails = vec![];
        for run in &self.ramps {
            run.rails(&mut |rail| rails.push(rail));
        }
        for &span in self.spans.iter().skip(self.ramps.len()) {
            span_rails(span, &self.ramps, &mut |rail| rails.push(rail));
        }
        for rail in rails {
            self.add(
                (rail.a[0] + rail.b[0]) * 0.5,
                (rail.a[2] + rail.b[2]) * 0.5,
                Feature::Rail(rail),
            );
        }
    }
    fn render(
        &mut self,
        k: usize,
        level: Level,
        close_meshes: &mut Vec<Splat>,
        #[cfg(not(target_arch = "wasm32"))] mut trial: Option<([f32; 2], &mut Vec<Splat>)>,
    ) {
        let near = level == Level::Close;
        let w = &mut self.world;
        for s in &self.tiles[k] {
            let (x, z) = (s.x, s.z);
            #[cfg(not(target_arch = "wasm32"))]
            let (level, meshes) = match trial.as_mut() {
                Some(([cx, cz], meshes)) if s.distance_to(*cx, *cz) <= 42. => {
                    (level, Some(&mut **meshes))
                }
                Some(_) => (Level::Street, None),
                None => (level, None),
            };
            #[cfg(not(target_arch = "wasm32"))]
            let mut meshes = meshes;
            #[cfg(not(target_arch = "wasm32"))]
            let first = w.points.len();
            let near = level == Level::Close;
            w.seed = s.seed();
            let f = Frame::new(x, z, 0.);
            match s.feature {
                Feature::Mast => prudential::mast(w, f),
                Feature::Wall { .. } => s.wall(
                    w,
                    level,
                    self.ground,
                    self.retail,
                    near.then_some(&mut *close_meshes),
                ),
                Feature::Tree(r) => {
                    let detail = match level {
                        Level::Skyline => TreeDetail::Skyline,
                        Level::Street => TreeDetail::Street,
                        Level::Close => TreeDetail::Close,
                    };
                    let paved = self.ground[index(x, z)].iter().all(|v| *v < 110);
                    let seed = w.seed;
                    let bed = paved
                        && !seed.rotate_left(13).is_multiple_of(3)
                        && [-0.69, 0.69].iter().all(|dx| {
                            [-0.69, 0.69].iter().all(|dz| {
                                let (u, v) = (x + dx, z + dz);
                                self.ground[index(u, v)].iter().all(|k| *k < 125)
                                    && self.plan[district_cell(u, v)] < 5
                            })
                        });
                    #[cfg(not(target_arch = "wasm32"))]
                    let out = meshes.as_deref_mut().unwrap_or(&mut *close_meshes);
                    #[cfg(target_arch = "wasm32")]
                    let out = &mut *close_meshes;
                    if bed && r <= 2.6 {
                        w.sapling(f, detail, near.then_some(out));
                    } else if near {
                        w.canopy_mesh([x, z], r, self.canopy_scale, out);
                    } else {
                        w.canopy(x, z, r, detail, self.canopy_scale);
                    }
                    if near && bed {
                        w.seed = seed;
                        w.bed(f, 0.69, 0.69, detail);
                    } else if near && paved {
                        w.tree_pit(f, r);
                    }
                }
                Feature::Bench => w.bench_at(
                    Frame::new(x, z, TAU * 0.25),
                    0.,
                    near.then_some(&mut *close_meshes),
                ),
                Feature::Junction(name, cross) => {
                    if near {
                        w.signpost(x, z, name, cross, Some(&mut *close_meshes))
                    }
                }
                Feature::Equipment(angle, kind) => {
                    if near {
                        w.equipment(Frame::new(x, z, angle), kind, Some(&mut *close_meshes))
                    }
                }
                Feature::Seat(angle) => {
                    if level != Level::Skyline {
                        w.bench_at(
                            Frame::new(x, z, angle),
                            0.12,
                            near.then_some(&mut *close_meshes),
                        );
                    }
                }
                Feature::Hedge => {
                    if near {
                        w.thicket(x, z, self.ground);
                    } else {
                        w.mark([x, 0.58, z], 0x456533, 0.86, [0., 1., 0.], 2);
                    }
                }
                Feature::Fence(angle, len) => {
                    if near {
                        let start = w.points.len();
                        w.fence(Frame::new(x, z, angle), len);
                        furniture::replay(&mut w.points[start..]);
                    }
                }
                Feature::Rail(rail) => rail.splats(w, level),
                Feature::Car(angle) => {
                    let (paint, hatch) = s.car_style();
                    if near {
                        w.car(Frame::new(x, z, angle), paint, hatch, true);
                    } else {
                        let f = Frame::new(x, z, angle);
                        let step = if level == Level::Skyline { 0.73 } else { 0.48 };
                        w.distant_car(f, paint, hatch, step);
                    }
                }
                Feature::Signal(angle) => w.signal(Frame::new(x, z, angle)),
                Feature::Boat(angle) => w.moored_boat(Frame::new(x, z, angle)),
                Feature::Lamp(rack, style) => {
                    if near {
                        // Keep the detailed head and space stem rings 5 cm apart.
                        let start = w.points.len();
                        w.post(f, style, 1.45);
                        furniture::replay(&mut w.points[start..]);
                        if rack {
                            w.bike_stand_at(Frame::new(x, z + 1.25, 0.), Some(&mut *close_meshes));
                        }
                    } else {
                        w.distant_light(f, style, level == Level::Skyline);
                    }
                }
            }
            #[cfg(not(target_arch = "wasm32"))]
            if let Some(out) = meshes {
                s.mesh(out);
                let mut kept = first;
                for i in first..w.points.len() {
                    let point = w.points[i];
                    if point.surface[3] & crate::frontage::MESH_REPLAY == 0 && point.surface[3] != 6
                    {
                        w.points[kept] = point;
                        kept += 1;
                    }
                }
                w.points.truncate(kept);
            }
        }
        if near {
            let x0 = (k % TILES) as f32 * WIDTH - 1344.;
            let z0 = (k / TILES) as f32 * WIDTH - 1344.;
            w.seed = k as u32;
            for i in 0..96 {
                for j in 0..96 {
                    let x = x0 + (i as f32 + w.r()) / 3.;
                    let z = z0 + (j as f32 + w.r()) / 3.;
                    if (x.abs() < 128. && z.abs() < 128.)
                        || self.ground[index(x, z)][1] < 176
                        || self
                            .spans
                            .iter()
                            .any(|s| span_sample(s, x, z, 0.).is_some())
                    {
                        continue;
                    }
                    let water = self.ground[index(x, z)][2];
                    for l in 0..4 {
                        let a = l as f32 * 2.4 + w.r();
                        let h = if water > 4 {
                            0.12 + w.r() * 0.18
                        } else {
                            0.045 + w.r() * 0.06
                        };
                        w.mark(
                            [x + a.cos() * 0.06, 0.12 + h, z + a.sin() * 0.06],
                            if l % 2 == 0 { 0x789142 } else { 0x485b2c },
                            0.061,
                            [0.6 * a.cos(), 0.8, 0.6 * a.sin()],
                            4,
                        );
                    }
                }
            }
        }
    }
}
impl Site {
    #[cfg(not(target_arch = "wasm32"))]
    fn distance_to(&self, x: f32, z: f32) -> f32 {
        let (u, v) = (x - self.x, z - self.z);
        if let Feature::Wall { end: [ex, ez], .. } = self.feature {
            let (dx, dz) = (ex - self.x, ez - self.z);
            let t = ((u * dx + v * dz) / (dx * dx + dz * dz).max(0.0001)).clamp(0., 1.);
            return (u - dx * t).hypot(v - dz * t);
        }
        u.hypot(v)
    }

    fn car_style(&self) -> (u32, bool) {
        let paints = [0x9a4030, 0x41516b, 0xb9b8af, 0x25292c, 0x55615c, 0xe2e2dd];
        let seed = self.seed();
        (paints[seed as usize % paints.len()], seed & 256 != 0)
    }
    fn seed(&self) -> u32 {
        self.x.to_bits().rotate_left(11) ^ self.z.to_bits().wrapping_mul(31337)
    }

    fn facade(&self) -> Option<(Frame, f32, f32, Frontage)> {
        let Feature::Wall {
            style: "brick" | "shop" | "stone",
            base: 0.,
            top,
            street: true,
            end: [ex, ez],
            ..
        } = self.feature
        else {
            return None;
        };
        let (dx, dz) = (ex - self.x, ez - self.z);
        let len = dx.hypot(dz);
        if len < 1.5 || top >= 33. {
            return None;
        }
        let (front, _) = self.frontage(len, Level::Close);
        Some((Frame::new(self.x, self.z, dz.atan2(dx)), len, top, front))
    }

    fn mesh(&self, out: &mut Vec<Splat>) {
        match self.feature {
            Feature::Car(angle) => {
                let (paint, hatch) = self.car_style();
                crate::vehicle::Profile::new(hatch).mesh(
                    out,
                    Frame::new(self.x, self.z, angle),
                    paint,
                );
            }
            Feature::Lamp(_, style) => style.mesh(out, Frame::new(self.x, self.z, 0.)),
            Feature::Fence(angle, length) => {
                parks::fence_mesh(out, Frame::new(self.x, self.z, angle), length)
            }
            Feature::Rail(rail) => rail.mesh(out),
            Feature::Wall {
                end: [ex, ez],
                yard,
                ..
            } => {
                if let Some((frame, length, top, front)) = self.facade() {
                    front.mesh(out, frame, length, top);
                }
                if yard > 0. {
                    let (dx, dz) = (ex - self.x, ez - self.z);
                    let len = dx.hypot(dz);
                    if let Some(entry) = self.frontage(len, Level::Close).1 {
                        entry.mesh(out, Frame::new(self.x, self.z, dz.atan2(dx)), len);
                    }
                }
            }
            _ => {}
        }
    }

    fn frontage(&self, len: f32, level: Level) -> (Frontage, Option<stoop::Entry>) {
        let Feature::Wall {
            style, top, yard, ..
        } = self.feature
        else {
            unreachable!()
        };
        let mut front = Frontage::new(self.x, self.z, len, top, style == "stone");
        let entry = (level != Level::Skyline && yard > 0.)
            .then(|| stoop::Entry::new(&mut front, len, yard, top, self.seed()));
        (front, entry)
    }

    fn wall(
        &self,
        w: &mut World,
        level: Level,
        ground: &[Pixel],
        retail: [f32; 3],
        mesh: Option<&mut Vec<Splat>>,
    ) {
        let near = level == Level::Close;
        let Feature::Wall {
            style,
            top,
            base,
            street,
            end: [ex, ez],
            ..
        } = self.feature
        else {
            return;
        };
        let (dx, dz) = (ex - self.x, ez - self.z);
        let len = dx.hypot(dz);
        if len < 0.1 {
            return;
        }
        let f = Frame::new(self.x, self.z, dz.atan2(dx));
        let normal = f.outward();
        if style == "prudential" {
            prudential::wall(w, f, len, base, top, level);
            return;
        }
        let (front, entry) = self.frontage(len, level);
        let height = top - base;
        if near && base == 0. {
            let size = match style {
                "shop" => 0.17,
                "glass" => 0.32,
                _ if street || top < 33. => 0.225,
                _ => 0.38,
            };
            let first = w.points.len();
            w.wall_samples(
                [self.x, self.z],
                [dx, dz],
                [normal[0], normal[2]],
                top,
                style == "glass",
                size,
                &front,
            );
            if self.facade().is_some() {
                furniture::replay(&mut w.points[first..]);
            }
        } else {
            // Elevated setbacks retain the same absolute floor positions.
            let size = if near {
                0.32
            } else if level == Level::Street {
                if style == "glass" {
                    0.76
                } else {
                    0.52
                }
            } else if street {
                1.55
            } else {
                2.32
            };
            let n = (len * 1.2 / size).ceil() as usize;
            let m = (height * 1.2 / size).ceil() as usize;
            // Align columns with window centres even across the street.
            let (n, m) = if !near && style != "glass" && base == 0. {
                let (cols, rows) = front.divisions(n, m);
                // Keep even steps per bay and storey without opening holes
                // where the nearest multiple rounds below the coverage limit.
                (
                    if cols * 6 < n * 5 { n } else { cols },
                    if rows * 6 < m * 5 { m } else { rows },
                )
            } else {
                (n, m)
            };
            for a in 0..=n {
                let u = a as f32 / n as f32;
                for b in 0..=m {
                    let y = base + height * b as f32 / m as f32;
                    let (depth, color, pane) = if style == "glass" {
                        if (u * (len / 3.6).round()).fract() < 0.15 || (y / 4.).fract() < 0.13 {
                            (0.08, 0x36546d, false)
                        } else {
                            (
                                0.,
                                if dx.abs() > dz.abs() {
                                    0x54778e
                                } else {
                                    0x345369
                                },
                                true,
                            )
                        }
                    } else {
                        front.sample(u, y / top, false)
                    };
                    w.mark(
                        f.at(u * len, y, -depth),
                        color,
                        size,
                        normal,
                        if pane { 3 } else { 1 } | if near { FACADE } else { 0 },
                    );
                }
            }
        }
        if let Some(entry) = entry {
            entry.draw(w, f, len, near);
        } else if near && street && base == 0. && len > 3.6 && top > 3.5 && style == "shop" {
            w.shop(f, len, ground, retail, mesh);
        }
    }
}
impl World {
    pub(super) fn mark(
        &mut self,
        [x, y, z]: [f32; 3],
        color: u32,
        size: f32,
        normal: [f32; 3],
        kind: i8,
    ) {
        self.point(x, y, z, color, size);
        self.orient_since(self.points.len() - 1, normal, kind);
    }
    fn distant_car(&mut self, f: Frame, paint: u32, hatch: bool, step: f32) {
        for j in -3_i32..=3 {
            let u = j as f32 * if hatch { 0.68 } else { 0.76 };
            let h = if j.abs() < 2 {
                if hatch {
                    1.58
                } else {
                    1.41
                }
            } else {
                0.73
            };
            let start = self.points.len();
            self.line(f.at(u, h, -0.7), f.at(u, h, 0.7), paint, step);
            self.orient_since(start, [0., 1., 0.], 1);
            for sign in [-1., 1.] {
                let start = self.points.len();
                self.line(
                    f.at(u, 0.15, sign * 0.85),
                    f.at(u, 0.74, sign * 0.85),
                    paint,
                    step,
                );
                self.orient_since(start, f.outward().map(|v| -sign * v), 1);
                if h > 1. {
                    self.mark(
                        f.at(u, 1.04, sign * 0.76),
                        0x394758,
                        0.47,
                        f.outward().map(|v| -sign * v),
                        5,
                    );
                }
            }
        }
    }
    // Empty moored dinghies with furled canvas and a curved hull.
    fn moored_boat(&mut self, f: Frame) {
        for i in -23..=23 {
            let t = i as f32 / 23.;
            let u = 2.45 * t;
            let beam = 0.87 * (1. - t * t).sqrt();
            for j in -12_i32..=12 {
                let v = j as f32 / 12.;
                let y = -0.51 + 0.42 * v * v + 0.16 * t * t;
                let c = if j.abs() == 12 { 0x203850 } else { 0xe2dbbe };
                self.mark(f.at(u, y, beam * v), c, 0.14, [0., 1., 0.], 1);
                self.mark(
                    f.at(u, -0.08 + 0.16 * t * t, beam * v),
                    0x9f8261,
                    0.14,
                    [0., 1., 0.],
                    1,
                );
            }
        }
        self.taper(
            f.at(0.5, -0.1, 0.),
            f.at(0.5, 5.9, 0.),
            [0.054, 0.027],
            0xdedbc5,
            0.075,
        );
        self.taper(
            f.at(-1.9, 0.68, 0.),
            f.at(0.5, 0.65, 0.),
            [0.1, 0.16],
            0x344d72,
            0.07,
        );
        self.line(f.at(-2.3, 0., 0.), f.at(0.5, 5.85, 0.), 0xa5a89f, 0.045);
    }
    fn span(&mut self, [r, y0, y1, x, z, a, b]: [f32; 7]) {
        let len = (a - x).hypot(b - z);
        let f = Frame::new(x, z, (b - z).atan2(a - x));
        let highway = r > 4.;
        let dock = r > 2. && !highway;
        let step = if highway { 0.55 } else { 0.21 };
        let n = (len / step).ceil() as usize;
        let m = (2. * r / step).ceil() as usize;
        let normal = [-(a - x) * (y1 - y0) / len, len, -(b - z) * (y1 - y0) / len]
            .map(|q| q / len.hypot(y1 - y0));
        for i in 0..=n {
            let t = i as f32 / n as f32;
            let y = y0 + (y1 - y0) * t;
            for j in 0..=m {
                let d = r * (2. * j as f32 / m as f32 - 1.);
                let c = if highway {
                    if d.abs() < 0.16 {
                        0xd6b569
                    } else {
                        0x54545a
                    }
                } else if i % 4 == 0 {
                    0x89654d
                } else {
                    0xb29472
                };
                self.mark(f.at(len * t, y, d), c, step * 1.36, normal, 1 | FACADE);
            }
        }
        for v in [-r, r] {
            let count = (len / if highway { 19. } else { 7. }).ceil() as usize;
            for i in 0..count {
                let t = (i as f32 + 0.5) / count as f32;
                let y = y0 + (y1 - y0) * t;
                let radius = if highway { 1.15 } else { 0.18 };
                self.taper(
                    f.at(len * t, -0.55, v * 0.82),
                    f.at(len * t, y + if dock { 0.6 } else { 0. }, v * 0.82),
                    [radius, radius * 0.83],
                    0x847868,
                    0.21,
                );
            }
        }
    }
}
fn span_rails([r, y0, y1, x, z, a, b]: [f32; 7], ramps: &[ramp::Run], add: &mut impl FnMut(Rail)) {
    let highway = r > 4.;
    if r > 2. && !highway {
        return;
    }
    let length = (a - x).hypot(b - z);
    let f = Frame::new(x, z, (b - z).atan2(a - x));
    let gap = if highway { 0. } else { (r / length).min(0.48) };
    let posts = (length / 1.55).ceil() as usize;
    for v in [-r, r] {
        let mut previous = None;
        for i in 0..=posts {
            let t = gap + (1. - 2. * gap) * i as f32 / posts as f32;
            let y = y0 + (y1 - y0) * t;
            let [px, _, pz] = f.at(length * t, y, v);
            if highway
                && ramps
                    .iter()
                    .any(|r| r.sample(px, pz).is_some_and(|(_, h)| (y - h).abs() < 0.3))
            {
                previous = None;
                continue;
            }
            if let Some((u, level)) = previous {
                for h in [0.5, 1.] {
                    add(Rail::new(
                        f.at(u, level + h, v),
                        f.at(length * t, y + h, v),
                        [0.052, 0.066],
                        IRON,
                    ));
                }
            }
            add(Rail::new(
                f.at(length * t, y - 0.04, v),
                f.at(length * t, y + 1.04, v),
                [0.074, 0.074],
                IRON,
            ));
            previous = Some((length * t, y));
        }
    }
}
pub(super) fn handle(points: &[Splat]) -> u64 {
    ((points.len() as u64) << 32) | points.as_ptr() as u64
}

fn district_sites(ground: &[Pixel], capacity: usize) -> District<'_> {
    let mut city = District {
        tiles: (0..TILES * TILES).map(|_| Vec::new()).collect(),
        ranges: vec![],
        spans: vec![],
        ramps: vec![],
        world: World {
            points: Vec::with_capacity(capacity),
            lamp_assets: vec![],
            seed: 1,
        },
        ground,
        mesh_start: 0,
        canopy_scale: [1., 1.],
        retail: [0.; 3],
        gaps: vec![],
        plan: crate::district_ground::plan(ground),
    };
    city.load();
    let [x, z] = prudential::CENTER;
    city.add(x, z, Feature::Mast);
    city
}

#[no_mangle]
pub extern "C" fn district() -> u64 {
    crate::SQUARE.with(|slot| slot.borrow_mut().take());
    let ground = bake().leak();
    let mut city = district_sites(ground, 3_585_000);
    for k in 0..city.tiles.len() {
        city.ranges.push(city.world.points.len() as u32);
        city.render(
            k,
            Level::Skyline,
            &mut Vec::new(),
            #[cfg(not(target_arch = "wasm32"))]
            None,
        );
    }
    city.ranges.push(city.world.points.len() as u32);
    for (i, &s) in city.spans.iter().enumerate() {
        let start = city.world.points.len();
        if let Some(run) = city.ramps.get(i) {
            run.draw(&mut city.world);
        } else {
            city.world.span(s);
        }
        for p in &city.world.points[start..] {
            let [x, _, z, _] = p.position_size;
            city.plan[crate::district_ground::cell(x) / 2
                + 1024 * (crate::district_ground::cell(z) / 2)] = 4;
        }
    }
    for row in rows(include_str!("../data/cambridge.txt")) {
        let a = numbers(row.split_whitespace().skip(1));
        let pts = &a[1..];
        for i in (0..pts.len()).step_by(2) {
            let j = (i + 2) % pts.len();
            let (x, z) = (pts[i], pts[i + 1]);
            let (dx, dz) = (pts[j] - x, pts[j + 1] - z);
            let len = dx.hypot(dz);
            if len < 0.1 {
                continue;
            }
            let wall = Frontage::new(x, z, len, a[0], i % 4 == 0);
            let n = (len / 2.4).ceil() as usize;
            let m = (a[0] / 2.4).ceil().max(1.) as usize;
            for u in 0..=n {
                for v in 0..=m {
                    let (f, g) = (u as f32 / n as f32, v as f32 / m as f32);
                    let (_, c, pane) = wall.sample(f, g, false);
                    city.world.mark(
                        [x + dx * f, a[0] * g, z + dz * f],
                        c,
                        3.1,
                        [dz / len, 0., -dx / len],
                        if pane { 3 } else { 1 },
                    );
                }
            }
        }
    }
    // The far shore is scenery, outside the detailed tile passes.
    for line in rows(include_str!("../data/fixtures.txt")).filter_map(|s| s.strip_prefix("bank ")) {
        let [x0, x1, z0, z1, step, setback, radius]: [f32; 7] =
            numbers(line.split_whitespace()).try_into().unwrap();
        for i in 0..((z1 - z0) / step).ceil() as usize {
            let z = z0 + i as f32 * step;
            if let Some(x) = (x0 as i32..x1 as i32)
                .rev()
                .find(|&x| ground[index(x as f32, z)][1] > 198)
            {
                city.world
                    .canopy(x as f32 - setback, z, radius, TreeDetail::Skyline, [1., 1.]);
            }
        }
    }
    let points = &mut city.world.points;
    let mut incident = vec![0; points.len()];
    // One-metre receivers need less angular resolution than Copley's 12.5 cm grid.
    let lamps = crate::lamp_field::bake_at::<128>(points, &mut incident, 1., 320.);
    let mut shade = vec![255u8; SIDE * SIDE];
    for site in city.tiles.iter().flatten() {
        site.contact(&mut shade);
    }
    for p in points.iter_mut() {
        let [x, y, z, _] = p.position_size;
        p.position_size[1] += crate::grade(z);
        if y > 0.3 {
            continue;
        }
        let i = index(x, z);
        if i < SIDE + 1 || i >= shade.len() - SIDE - 1 {
            continue;
        }
        for (j, d) in [
            (i, 137),
            (i - 1, 203),
            (i + 1, 203),
            (i - SIDE, 203),
            (i + SIDE, 203),
        ] {
            shade[j] = shade[j].min(d);
        }
    }
    crate::SURFACE.store(shade.leak().as_ptr() as usize, Relaxed);
    crate::LAMPS.store(lamps.leak().as_ptr() as usize, Relaxed);
    crate::INCIDENT.store(incident.leak().as_ptr() as usize, Relaxed);
    crate::EDGES.store(ground.as_ptr() as usize, Relaxed);
    let result = handle(points);
    CITY.with(|c| *c.borrow_mut() = Some(city));
    result
}
#[no_mangle]
pub extern "C" fn ranges() -> usize {
    CITY.with(|c| c.borrow().as_ref().unwrap().ranges.as_ptr() as usize)
}
// Reuse the base allocation once WebGL has copied it. The returned slice
// remains valid only until the next request.
#[no_mangle]
pub extern "C" fn detail(k: usize) -> u64 {
    stream(k, Level::Close)
}
#[no_mangle]
pub extern "C" fn street(k: usize) -> u64 {
    stream(k, Level::Street)
}
fn stream(k: usize, level: Level) -> u64 {
    CITY.with(|c| {
        let mut state = c.borrow_mut();
        let city = state.as_mut().unwrap();
        city.world.points.clear();
        let mut close_meshes = Vec::new();
        if k < city.tiles.len() {
            city.render(
                k,
                level,
                &mut close_meshes,
                #[cfg(not(target_arch = "wasm32"))]
                None,
            );
            for p in &mut city.world.points {
                p.position_size[1] += crate::grade(p.position_size[2]);
            }
        }
        city.mesh_start = city.world.points.len();
        city.world.points.append(&mut close_meshes);
        if level == Level::Close {
            if let Some(sites) = city.tiles.get(k) {
                for site in sites {
                    site.mesh(&mut city.world.points);
                }
            }
        }
        handle(&city.world.points[..city.mesh_start])
    })
}
// Read after detail(), before requesting another tile.
#[no_mangle]
pub extern "C" fn detail_mesh() -> u64 {
    CITY.with(|c| {
        let state = c.borrow();
        let city = state.as_ref().unwrap();
        handle(&city.world.points[city.mesh_start..])
    })
}

// Return distance to the centreline and interpolated deck elevation.
// Planting clearance includes rounded ends. Walking stops at the deck edge.
fn span_sample(
    &[r, y0, y1, a, b, u, v]: &[f32; 7],
    x: f32,
    z: f32,
    margin: f32,
) -> Option<(f32, f32)> {
    let (dx, dz) = (u - a, v - b);
    let t = ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz);
    if margin == 0. && !(0.0..=1.0).contains(&t) {
        return None;
    }
    let t = t.clamp(0., 1.);
    let distance = (x - a - dx * t).hypot(z - b - dz * t);
    (distance <= r + margin).then_some((distance, y0 + t * (y1 - y0)))
}
#[no_mangle]
pub extern "C" fn deck(x: f32, z: f32) -> f32 {
    walking_deck(x, z, f32::INFINITY)
}
#[no_mangle]
pub extern "C" fn walking_deck(x: f32, z: f32, previous: f32) -> f32 {
    CITY.with(|c| deck_at(c.borrow().as_ref().unwrap(), x, z, previous))
}

fn deck_at(city: &District<'_>, x: f32, z: f32, previous: f32) -> f32 {
    let floor = if x < -480. && city.ground[index(x, z)][2] > 127 {
        -1.
    } else {
        0.
    };
    city.spans
        .iter()
        .skip(city.ramps.len())
        .filter_map(|s| span_sample(s, x, z, 0.))
        .chain(city.ramps.iter().filter_map(|r| r.sample(x, z)))
        // Keep a walker on the bank underneath an overhead deck.
        // Water stays blocked and a walker already climbing stays on top.
        .filter(|&(_, height)| previous > 0.01 || height < 2.65)
        .min_by(|a, b| a.0.total_cmp(&b.0))
        .map_or(floor, |(_, y)| y)
}

#[no_mangle]
pub extern "C" fn plan() -> usize {
    CITY.with(|c| c.borrow().as_ref().unwrap().plan.as_ptr() as usize)
}

#[cfg(not(target_arch = "wasm32"))]
pub(super) fn trial_geometry(
    ground: &[Pixel],
    x: f32,
    z: f32,
    meshes: &mut Vec<Splat>,
) -> (Vec<Splat>, f32) {
    let mut city = district_sites(ground, 0);
    let mut points = Vec::new();
    let mut close_meshes = Vec::new();
    for k in 0..city.tiles.len() {
        let left = (k % TILES) as f32 * WIDTH - 1344.;
        let bottom = (k / TILES) as f32 * WIDTH - 1344.;
        let distance = (x - x.clamp(left, left + WIDTH)).hypot(z - z.clamp(bottom, bottom + WIDTH));
        let level = if distance <= 42. {
            Level::Close
        } else if distance <= 120. {
            Level::Street
        } else if distance <= 416. {
            Level::Skyline
        } else {
            continue;
        };
        city.render(
            k,
            level,
            &mut close_meshes,
            (level == Level::Close).then_some(([x, z], &mut *meshes)),
        );
        meshes.append(&mut close_meshes);
        points.append(&mut city.world.points);
    }
    let floor = deck_at(&city, x, z, f32::INFINITY);
    (points, floor)
}
