use std::f32::consts::TAU;
// WebGL reads each packed 24-byte vertex directly.
#[repr(C)]
#[cfg_attr(not(target_arch = "wasm32"), derive(Clone, Copy))]
pub struct Splat {
    pub position_size: [f32; 4],
    pub tint_seed: [u8; 4],
    // Signed normalized xyz direction and surface type. Zero denotes a round sample.
    pub surface: [i8; 4],
}
// Bit 3 of the material byte marks wall samples that can subdivide on the GPU.
const FACADE: i8 = 8;
struct World {
    points: Vec<Splat>,
    lamp_assets: Vec<(park::Frame, lamps::Fixture)>,
    seed: u32,
}
impl World {
    fn r(&mut self) -> f32 {
        self.seed = self.seed.wrapping_mul(1664525).wrapping_add(1013904223);
        (self.seed >> 8) as f32 / 16777216.
    }
    // Keep a local stream for detail and return the seed to resume the layout.
    fn fork_seed(&mut self) -> u32 {
        self.r();
        let next = self.seed;
        self.seed = next.rotate_left(16) ^ 0x85eb_ca6b;
        next
    }
    fn point(&mut self, x: f32, y: f32, z: f32, c: u32, s: f32) {
        // Keep the layout stream stable. Fine tint is applied at draw time.
        self.r();
        let k = self.r();
        let tint = |shift: u32| ((c >> shift) & 255) as u8;
        self.points.push(Splat {
            position_size: [x, y, z, s],
            tint_seed: [tint(16), tint(8), tint(0), (k * 255.) as u8],
            surface: [0; 4],
        });
    }
    fn orient_since(&mut self, start: usize, normal: [f32; 3], kind: i8) {
        let packed = normal.map(|v| (v * 127.).round() as i8);
        for point in &mut self.points[start..] {
            point.surface = [packed[0], packed[1], packed[2], kind];
        }
    }
    // Sweep a closed ring along an arbitrary axis. Keep the density of
    // surface samples constant as the cross section narrows.
    fn taper(&mut self, a: [f32; 3], b: [f32; 3], radii: [f32; 2], color: u32, step: f32) {
        let delta: [f32; 3] = std::array::from_fn(|i| b[i] - a[i]);
        let length = delta.iter().map(|v| v * v).sum::<f32>().sqrt();
        if length < 0.001 {
            return;
        }
        let [x, y, z] = delta.map(|v| v / length);
        let u = if y.abs() > 0.99 {
            [y, -x, 0.]
        } else {
            [-z, 0., x]
        };
        let norm = u.iter().map(|v| v * v).sum::<f32>().sqrt();
        let u = u.map(|v| v / norm);
        let v = [
            y * u[2] - z * u[1],
            z * u[0] - x * u[2],
            x * u[1] - y * u[0],
        ];
        let rows = (length / step).ceil() as usize;
        for j in 0..=rows {
            let t = j as f32 / rows as f32;
            let r = radii[0] + t * (radii[1] - radii[0]);
            let count = (TAU * r / step).ceil().max(4.) as usize;
            for k in 0..count {
                let angle = TAU * (k as f32 + 0.42 * (j % 2) as f32) / count as f32;
                let (s, c) = angle.sin_cos();
                let n: [f32; 3] = std::array::from_fn(|i| u[i] * c + v[i] * s);
                let [px, py, pz] = std::array::from_fn(|i| a[i] + delta[i] * t + n[i] * r);
                self.point(px, py, pz, color, step * 1.18);
                self.orient_since(self.points.len() - 1, n, 1);
            }
        }
    }
    fn line(&mut self, a: [f32; 3], b: [f32; 3], c: u32, s: f32) {
        let n = ((0..3).map(|i| (a[i] - b[i]).abs()).fold(0., f32::max) / s * 1.6).ceil() as i32;
        for i in 0..=n {
            let t = i as f32 / n.max(1) as f32;
            self.point(
                a[0] + (b[0] - a[0]) * t,
                a[1] + (b[1] - a[1]) * t,
                a[2] + (b[2] - a[2]) * t,
                c,
                s,
            );
        }
    }
    fn block(&mut self, [x, y, z]: [f32; 3], [w, h, d]: [f32; 3], c: u32, s: f32, style: i32) {
        for side in 0..4 {
            let start = self.points.len();
            let width = if side % 2 == 0 { w } else { d };
            let n = (width / s * 1.22).ceil() as i32;
            let m = (h / s * 1.22).ceil() as i32;
            for i in 0..=n {
                let u = width * i as f32 / n as f32;
                let a = u - width / 2.;
                let (px, pz) = match side {
                    0 => (x + a, z),
                    1 => (x + w / 2., z + d / 2. + a),
                    2 => (x + a, z + d),
                    _ => (x - w / 2., z + d / 2. + a),
                };
                for j in 0..=m {
                    let b = h * j as f32 / m as f32;
                    let mut col = c;
                    if style == 1 {
                        if (u + 0.3) % 3.2 < 1.55 && b % 4.1 > 1. && b % 4.1 < 3.4 {
                            col = if self.r() > 0.94 { 0xe5b46c } else { 0x273646 };
                        }
                        if b > h - 0.65 || b % 4.1 < 0.28 {
                            col = 0xc0a18b;
                        }
                    } else if style == 2 {
                        col = if u % 3.5 < s || b % 3.8 < s {
                            0x374e65
                        } else if side == 0 {
                            0x79a6bc
                        } else {
                            0x456981
                        };
                    } else if style == 3 && b % 2.1 < 0.3 {
                        col = 0x9f5643;
                    }
                    self.point(px, y + b, pz, col, s);
                }
            }
            let normal = [[0., 0., -1.], [1., 0., 0.], [0., 0., 1.], [-1., 0., 0.]][side];
            self.orient_since(start, normal, 1);
        }
    }
    fn roof(&mut self, [x, y, z]: [f32; 3], [w, h, d]: [f32; 3], spire: bool) {
        if spire {
            let start = self.points.len();
            let rows = (d / 0.14).ceil() as usize;
            for i in 0..=rows {
                let pz = z + d * i as f32 / rows as f32;
                self.line([x - w / 2., y, pz], [x + w / 2., y, pz], 0x694333, 0.20);
            }
            self.orient_since(start, [0., -1., 0.], 1);
        }
        let n = (h * 6.) as i32;
        for i in 0..=n {
            let t = i as f32 / n as f32;
            let a = w * (1. - t) / 2.;
            let b = if spire { t * d / 2. } else { 0. };
            let v = y + h * t;
            let col = if i % 7 == 0 { 0x743f35 } else { 0xb66042 };
            for sign in [-1., 1.] {
                let start = self.points.len();
                self.line(
                    [x + a * sign, v, z + b],
                    [x + a * sign, v, z + d - b],
                    col,
                    0.26,
                );
                let len = h.hypot(w * 0.5);
                self.orient_since(start, [sign * h / len, w * 0.5 / len, 0.], 1);
            }
            let start = self.points.len();
            self.line(
                [x - a, v, z + b],
                [x + a, v, z + b],
                if spire { col } else { 0xdca879 },
                0.26,
            );
            let rise = if spire { d * 0.5 } else { 0. };
            let len = h.hypot(rise);
            self.orient_since(start, [0., rise / len, -h / len], 1);
        }
    }
    fn arch(&mut self, x: f32, y: f32, z: f32, r: f32, h: f32) {
        let start = self.points.len();
        let half = (r / 0.09).ceil() as i32;
        for i in -half..=half {
            let u = i as f32 / half as f32;
            let top = h + r * (1. - u * u).sqrt();
            let px = x + r * u;
            let jamb = i == 0 || i.abs() == half;
            let fill = if jamb {
                0x231f23
            } else if y == 0. {
                0x58332a
            } else {
                0x28212a
            };
            self.line([px, y, z], [px, y + top, z], fill, 0.125);
        }
        self.orient_since(start, [0., 0., -1.], 1);
        // Spring each concentric course from the same jambs.
        for (radius, depth, color) in [
            (r, 0.08, 0x83523e),
            (r + 0.08, 0.19, 0xca8e5e),
            (r + 0.16, 0.31, 0xf1bd87),
        ] {
            let start = self.points.len();
            for sign in [-1., 1.] {
                let px = x + sign * radius;
                self.line([px, y, z - depth], [px, y + h, z - depth], color, 0.11);
            }
            let n = (radius * 36.).ceil() as usize;
            for i in 0..=n {
                let a = 0.5 * TAU * i as f32 / n as f32;
                self.point(
                    x + radius * a.cos(),
                    y + h + radius * a.sin(),
                    z - depth,
                    color,
                    0.12,
                );
            }
            self.orient_since(start, [0., 0., -1.], 1);
        }
    }
    fn rose(&mut self) {
        let start = self.points.len();
        // A recessed glazed disc with radial stone ribs.
        for i in 0..=27 {
            let r = i as f32 * 0.085;
            let n = ((TAU * r / 0.08).ceil() as usize).max(1);
            for j in 0..n {
                let a = TAU * j as f32 / n as f32;
                let stone = matches!(i,0..=3 | 9 | 21..=23 | 26..=27)
                    || ((a * 6.).sin().abs() * r < 0.29 && i < 21);
                let (color, z) = if stone {
                    (0xeeb982, 53.02)
                } else {
                    (0x302634, 53.24)
                };
                self.point(r * a.cos(), 17. + r * a.sin(), z, color, 0.115);
            }
        }
        self.orient_since(start, [0., 0., -1.], 1);
    }
    fn church(&mut self) {
        let stone = 0xd39a71;
        self.block([0., 0., 54.], [25., 15., 37.], stone, 0.32, 3);
        self.roof([0., 15., 53.5], [26., 9., 37.], false);
        self.block([0., 19., 67.], [16., 17., 16.], stone, 0.32, 3);
        self.roof([0., 36., 66.], [18., 12., 18.], true);
        for x in [-6., -3., 0., 3., 6.] {
            self.arch(x, 28., 66.5, 0.94, 4.);
        }
        for x in [-12., 12.] {
            self.block([x, 0., 52.], [6., 21., 8.], stone, 0.26, 3);
            self.roof([x, 21., 51.5], [7., 8., 9.], true);
            for a in [-1., 1.] {
                self.arch(x + a, 15., 51.6, 0.6, 2.6);
            }
        }
        self.block([0., 0., 50.], [18., 7., 5.], stone, 0.24, 0);
        for x in [-6., -3., 0., 3., 6.] {
            self.arch(x, 0., 49.6, 1.28, 3.6);
            self.arch(x, 9., 53.6, 0.9, 3.);
        }
        self.rose();
        self.line([0., 47., 75.], [0., 50., 75.], 0xfbe5ae, 0.22);
        self.line([-1., 49., 75.], [1., 49., 75.], 0xfbe5ae, 0.22);
    }
    fn scene(&mut self, skyline: bool) {
        self.church();
        for point in &mut self.points {
            let p = &mut point.position_size;
            p[0] *= 1.24;
            p[2] = 68. + (p[2] - 49.6) * 1.26;
        }
        self.district(skyline);
        if !skyline {
            return;
        }
        self.seed = 1764;
        for i in 0..110 {
            let x = i as f32 * 6. - 330.;
            let h = 4. + self.r() * 12.;
            self.block([x, 0., 235.], [6., h, 7.], 0x785a50, 1., 0);
        }
    }
}

mod edges;
mod grass;
static EDGES: std::sync::atomic::AtomicUsize = std::sync::atomic::AtomicUsize::new(0);
mod frontage;
mod furniture;
mod lamp_field;
mod lamps;
mod landscape;
static LAMPS: std::sync::atomic::AtomicUsize = std::sync::atomic::AtomicUsize::new(0);
#[no_mangle]
pub extern "C" fn lamps() -> usize {
    LAMPS.load(std::sync::atomic::Ordering::Relaxed)
}
static INCIDENT: std::sync::atomic::AtomicUsize = std::sync::atomic::AtomicUsize::new(0);
#[no_mangle]
pub extern "C" fn incident() -> usize {
    INCIDENT.load(std::sync::atomic::Ordering::Relaxed)
}
mod park;
mod street;
mod vehicle;
#[no_mangle]
pub extern "C" fn edges() -> *const u8 {
    EDGES.load(std::sync::atomic::Ordering::Relaxed) as *const u8
}
// Keep the original square intact until its GPU upload completes. Release
// its buffers together before the surrounding district uses the same heap.
struct Square {
    points: Vec<Splat>,
    lamp_assets: Vec<(park::Frame, lamps::Fixture)>,
    mesh_scratch: Vec<Splat>,
    surface: Vec<u8>,
    edges: Vec<landscape::Pixel>,
    lamps: Vec<[u8; 2]>,
    incident: Vec<u8>,
}
thread_local! { static SQUARE: std::cell::RefCell<Option<Square>> = const{std::cell::RefCell::new(None)}; }
#[no_mangle]
pub extern "C" fn generate() -> u64 {
    square(true)
}
#[no_mangle]
pub extern "C" fn copley() -> u64 {
    square(false)
}
// Reuse enough room for one fixed model. The caller uploads each copy
// before placing the next model, leaving the square's splat buffer intact.
#[no_mangle]
pub extern "C" fn square_mesh(i: usize) -> u64 {
    SQUARE.with(|slot| {
        let mut state = slot.borrow_mut();
        let square = state.as_mut().unwrap();
        square.mesh_scratch.clear();
        if let Some(&(frame, fixture)) = square.lamp_assets.get(i) {
            fixture.mesh(&mut square.mesh_scratch, frame);
        } else if let Some(&(z, paint, hatch)) =
            vehicle::SQUARE_CARS.get(i - square.lamp_assets.len())
        {
            vehicle::Profile::new(hatch).mesh(
                &mut square.mesh_scratch,
                vehicle::square_frame(z),
                paint,
            );
        } else if let Some(&bench) =
            park::SQUARE_BENCHES.get(i - square.lamp_assets.len() - vehicle::SQUARE_CARS.len())
        {
            park::bench_mesh(&mut square.mesh_scratch, bench);
        } else {
            return 0;
        }
        district::handle(&square.mesh_scratch)
    })
}
fn square(skyline: bool) -> u64 {
    use std::sync::atomic::Ordering::Relaxed;
    let mut w = World {
        points: Vec::with_capacity(4_680_000),
        lamp_assets: vec![],
        seed: 1789,
    };
    w.scene(skyline);
    let surface = w.ground_cover();
    let edges = edges::bake();
    w.lawn(&edges);
    let mut light = vec![0; w.points.len()];
    let lamps = lamp_field::bake(&w.points, &mut light);
    for point in &mut w.points {
        let p = &mut point.position_size;
        p[1] += grade(p[2]);
    }
    let scene = Square {
        points: w.points,
        lamp_assets: w.lamp_assets,
        mesh_scratch: lamps::Fixture::scratch(),
        surface,
        edges,
        lamps,
        incident: light,
    };
    LAMPS.store(scene.lamps.as_ptr() as usize, Relaxed);
    INCIDENT.store(scene.incident.as_ptr() as usize, Relaxed);
    EDGES.store(scene.edges.as_ptr() as usize, Relaxed);
    SURFACE.store(scene.surface.as_ptr() as usize, Relaxed);
    let handle = district::handle(&scene.points);
    SQUARE.with(|slot| *slot.borrow_mut() = Some(scene));
    handle
}

// Gentle grade between the library and the Clarendon end, relative to plaza level.
fn grade(z: f32) -> f32 {
    (-0.003 * z).clamp(-0.36, 0.36)
}
static SURFACE: std::sync::atomic::AtomicUsize = std::sync::atomic::AtomicUsize::new(0);
#[no_mangle]
pub extern "C" fn surface() -> usize {
    SURFACE.load(std::sync::atomic::Ordering::Relaxed)
}

mod district;
mod district_ground;

#[cfg(not(target_arch = "wasm32"))]
pub mod trial;
