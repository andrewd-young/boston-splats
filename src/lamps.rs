// Shared cast-iron profiles, with silhouettes inferred from Back Bay photos.
use crate::{
    park::{Frame, IRON},
    World, TAU,
};

#[derive(Clone, Copy)]
pub(super) enum Fixture {
    Twin,
    Globe,
    Lantern,
}

impl Fixture {
    fn asset(self) -> &'static [u8] {
        match self {
            Self::Twin => include_bytes!(concat!(env!("OUT_DIR"), "/twin.mesh")),
            Self::Globe => include_bytes!(concat!(env!("OUT_DIR"), "/globe.mesh")),
            Self::Lantern => include_bytes!(concat!(env!("OUT_DIR"), "/lantern.mesh")),
        }
    }

    pub(super) fn mesh(self, out: &mut Vec<crate::Splat>, frame: Frame) {
        crate::furniture::asset(out, frame, self.asset());
    }

    pub(super) fn scratch() -> Vec<crate::Splat> {
        let bytes = [Self::Twin, Self::Globe, Self::Lantern]
            .into_iter()
            .map(|fixture| fixture.asset().len())
            .max()
            .unwrap();
        Vec::with_capacity(bytes / crate::furniture::ASSET_VERTEX_BYTES)
    }

    fn height(self) -> f32 {
        match self {
            Self::Twin => 4.82,
            Self::Globe => 4.35,
            Self::Lantern => 3.69,
        }
    }
}

impl World {
    // The skyline also supplies the shadow bake. Keep the source at the
    // exact centre of the close diffuser through both tile transitions.
    pub(super) fn distant_light(&mut self, f: Frame, style: Fixture, skyline: bool) {
        let h = style.height();
        let globe = matches!(style, Fixture::Globe);
        self.taper(
            f.at(0., 0., 0.),
            f.at(0., h, 0.),
            [0.12, 0.054],
            IRON,
            if skyline { 0.29 } else { 0.135 },
        );
        self.mark(
            f.at(0., h + 0.35, 0.),
            0xffefc9,
            if globe { 0.34 } else { 0.23 },
            [0., 1., 0.],
            6,
        );
        if !globe {
            self.mark(f.at(0., h + 0.65, 0.), IRON, 0.29, [0., 1., 0.], 1);
        }
        if !skyline {
            let start = self.points.len();
            self.taper(
                f.at(0., h + 0.15, 0.),
                f.at(0., h + 0.53, 0.),
                if globe { [0.165, 0.165] } else { [0.09, 0.15] },
                0xffedbb,
                0.12,
            );
            for p in &mut self.points[start..] {
                p.surface[3] = 7;
            }
        }
    }

    // Sweep a profile around the vertical axis. Sample the metal surface
    // so a close-up stem has continuous sides instead of stacked beads.
    fn turned(&mut self, center: [f32; 3], profile: &[(f32, f32)], color: u32, kind: i8) {
        self.turned_at(center, profile, color, kind, 1.);
    }
    fn turned_at(
        &mut self,
        center: [f32; 3],
        profile: &[(f32, f32)],
        color: u32,
        kind: i8,
        spacing: f32,
    ) {
        let [x, y, z] = center;
        for section in profile.windows(2) {
            let (a, r) = section[0];
            let (b, s) = section[1];
            let length = (b - a).hypot(s - r);
            let rows = (length / (0.035 * spacing)).ceil() as usize;
            for row in 0..rows {
                let t = row as f32 / rows as f32;
                let radius = r + (s - r) * t;
                let n = ((TAU * radius / (0.038 * spacing)).ceil() as usize).max(6);
                for j in 0..n {
                    let angle = TAU * (j as f32 + 0.5 * (row % 2) as f32) / n as f32;
                    let (sn, cs) = angle.sin_cos();
                    let start = self.points.len();
                    self.point(
                        x + radius * cs,
                        y + a + t * (b - a),
                        z + radius * sn,
                        color,
                        0.045 * spacing,
                    );
                    self.orient_since(
                        start,
                        [
                            cs * (b - a) / length,
                            (r - s) / length,
                            sn * (b - a) / length,
                        ],
                        kind,
                    );
                }
            }
        }
    }

    pub(super) fn street_light(&mut self, f: Frame, style: Fixture) {
        let start = self.points.len();
        self.post(f, style, 1.);
        crate::furniture::replay(&mut self.points[start..]);
        self.lamp_assets.push((f, style));
    }
    pub(super) fn post(&mut self, f: Frame, style: Fixture, spacing: f32) {
        let height = style.height();
        let base = f.at(0., 0., 0.);
        self.turned_at(
            base,
            &[
                (-0.04, 0.18),
                (0.08, 0.18),
                (0.12, 0.145),
                (0.22, 0.14),
                (0.27, 0.155),
                (0.31, 0.13),
                (0.72, 0.102),
                (0.76, 0.126),
                (0.82, 0.105),
                (0.9, 0.068),
                (height - 0.22, 0.055),
                (height - 0.16, 0.092),
                (height - 0.1, 0.067),
                (height, 0.074),
            ],
            IRON,
            1,
            spacing,
        );
        if matches!(style, Fixture::Twin) {
            for side in [-1., 1.] {
                let arm = side * 0.54;
                self.line(
                    f.at(0., height - 0.36, 0.),
                    f.at(arm, height, 0.),
                    IRON,
                    0.049,
                );
                self.line(f.at(0., height, 0.), f.at(arm, height, 0.), IRON, 0.065);
                self.head(f.at(arm, height, 0.), style);
            }
            self.turned(
                f.at(0., height, 0.),
                &[(0., 0.075), (0.15, 0.042), (0.2, 0.075), (0.28, 0.01)],
                IRON,
                1,
            );
        } else {
            self.head(f.at(0., height, 0.), style);
        }
    }
    fn head(&mut self, base: [f32; 3], style: Fixture) {
        let [x, y, z] = base;
        // One source per head (6), many diffuser samples (7).
        self.point(x, y + 0.35, z, 0xffefc9, 0.115);
        self.orient_since(self.points.len() - 1, [0., 1., 0.], 6);
        self.turned(base, &[(0., 0.07), (0.08, 0.10), (0.14, 0.14)], IRON, 1);
        match style {
            Fixture::Globe => {
                self.turned(
                    base,
                    &[
                        (0.14, 0.115),
                        (0.22, 0.19),
                        (0.34, 0.224),
                        (0.45, 0.194),
                        (0.53, 0.126),
                        (0.57, 0.0),
                    ],
                    0xffedbb,
                    7,
                );
            }
            Fixture::Twin => {
                self.turned(
                    base,
                    &[(0.14, 0.10), (0.24, 0.149), (0.42, 0.175), (0.51, 0.137)],
                    0xe3e1d2,
                    7,
                );
                self.turned(
                    base,
                    &[
                        (0.51, 0.165),
                        (0.55, 0.157),
                        (0.59, 0.073),
                        (0.63, 0.064),
                        (0.69, 0.0),
                    ],
                    IRON,
                    1,
                );
            }
            Fixture::Lantern => {
                self.turned(base, &[(0.14, 0.09), (0.56, 0.158)], 0xe9d7b5, 7);
                for j in 0..4 {
                    let (sn, cs) = (TAU * j as f32 / 4.).sin_cos();
                    self.line(
                        [x + 0.129 * cs, y + 0.12, z + 0.129 * sn],
                        [x + 0.234 * cs, y + 0.58, z + 0.234 * sn],
                        IRON,
                        0.028,
                    );
                }
                self.turned(
                    base,
                    &[(0.55, 0.22), (0.59, 0.23), (0.79, 0.064), (0.88, 0.0)],
                    IRON,
                    1,
                );
            }
        }
    }
}
