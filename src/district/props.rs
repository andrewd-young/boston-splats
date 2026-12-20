// Generate the established splat samples and optional close mesh in one pass.
// Keeping their emission together preserves the world seed and local placement.
use crate::{furniture, Splat, World};

type Point = [f32; 3];

pub(crate) struct Props<'a> {
    pub(crate) world: &'a mut World,
    pub(crate) mesh: Option<&'a mut Vec<Splat>>,
}

impl Props<'_> {
    pub(crate) fn line(&mut self, a: Point, b: Point, color: u32, step: f32) {
        self.slat(
            a,
            b,
            [step * 0.6; 2],
            color,
            step,
            ([0.; 3], furniture::IRON_FINISH),
        );
    }

    pub(crate) fn slat(
        &mut self,
        a: Point,
        b: Point,
        section: [f32; 2],
        color: u32,
        step: f32,
        (normal, finish): (Point, i8),
    ) {
        let first = self.world.points.len();
        self.world.line(a, b, color, step);
        if normal != [0.; 3] {
            self.world.orient_since(first, normal, 1);
        }
        if let Some(out) = self.mesh.as_deref_mut() {
            furniture::bar_with_finish(out, a, b, section, color, finish);
            furniture::replay(&mut self.world.points[first..]);
        }
    }

    pub(crate) fn taper(&mut self, a: Point, b: Point, radii: [f32; 2], color: u32, step: f32) {
        let first = self.world.points.len();
        self.world.taper(a, b, radii, color, step);
        if let Some(out) = self.mesh.as_deref_mut() {
            furniture::tube(out, a, b, radii, color, furniture::IRON_FINISH);
            furniture::replay(&mut self.world.points[first..]);
        }
    }

    pub(crate) fn panel(
        &mut self,
        a: Point,
        b: Point,
        c: Point,
        normal: Point,
        color: u32,
        step: f32,
    ) {
        let first = self.world.points.len();
        self.world.panel(a, b, c, normal, color, step);
        if let Some(out) = self.mesh.as_deref_mut() {
            panel(out, a, b, c, normal, color, 0);
            furniture::replay(&mut self.world.points[first..]);
        }
    }
}

pub(crate) fn panel(
    out: &mut Vec<Splat>,
    a: Point,
    b: Point,
    c: Point,
    normal: Point,
    color: u32,
    finish: i8,
) {
    let ab = std::array::from_fn(|i| b[i] - a[i]);
    let ac = std::array::from_fn(|i| c[i] - a[i]);
    let d = std::array::from_fn(|i| b[i] + ac[i]);
    let forward = cross(ab, ac)
        .iter()
        .zip(normal)
        .map(|(a, b)| a * b)
        .sum::<f32>()
        > 0.;
    let face = if forward { [a, b, d, c] } else { [a, c, d, b] };
    furniture::quad(out, face, color, finish);
}

fn cross([x, y, z]: Point, [a, b, c]: Point) -> Point {
    [y * c - z * b, z * a - x * c, x * b - y * a]
}

pub(crate) fn fit_ground(points: &mut [Splat]) {
    for point in points {
        point.surface[3] |= furniture::FIT_GROUND;
    }
}

#[cfg(test)]
mod tests {
    use crate::{frontage::MESH_REPLAY, park::Frame, World};

    fn world() -> World {
        World {
            points: Vec::new(),
            lamp_assets: Vec::new(),
            seed: 721,
        }
    }

    #[test]
    fn bench_rack_and_junction_keep_their_replay_samples() {
        let render = |w: &mut World, mut mesh: Option<&mut Vec<_>>| {
            let frame = Frame::new(42., 52., 0.75);
            w.bench_at(frame, 0.12, mesh.as_deref_mut());
            w.bike_stand_at(frame, mesh.as_deref_mut());
            w.signpost(42., 52., "BEACON", "ARLINGTON", mesh);
        };
        let (mut street, mut close) = (world(), world());
        let mut mesh = Vec::new();
        render(&mut street, None);
        render(&mut close, Some(&mut mesh));
        assert_eq!(street.seed, close.seed);
        assert_eq!(street.points.len(), close.points.len());
        for (a, b) in street.points.iter().zip(close.points) {
            assert_eq!(a.position_size, b.position_size);
            assert_eq!(a.tint_seed, b.tint_seed);
            assert_eq!(b.surface[3] & MESH_REPLAY, MESH_REPLAY);
        }
        assert!(mesh.len() > 1000 && mesh.len() < 8000);
        assert!(mesh
            .iter()
            .all(|p| p.position_size.iter().all(|v| v.is_finite())));
    }
    #[test]
    fn striped_canopy_keeps_both_colors_and_leaves_glazing_active() {
        let f = Frame::new(42., 52., 0.);
        let mut close = world();
        let mut mesh = Vec::new();
        close.shop_windows(f, 7.2, Some(1.45), true, Some(&mut mesh));
        assert!(mesh.iter().any(|p| p.tint_seed[..3] == [0xe3, 0xd7, 0xbf]));
        assert_eq!(mesh.len(), 2 * (8 * 24 + 36));
        for p in &close.points {
            let [_, y, z, _] = p.position_size;
            let tag = p.surface[3];
            if z < 51.65 && y >= 2.15 {
                assert_ne!(tag & MESH_REPLAY, 0);
            } else if z >= 51.67 {
                assert_eq!(tag & MESH_REPLAY, 0);
            }
        }
    }
}
