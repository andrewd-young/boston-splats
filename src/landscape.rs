use crate::{World, TAU};
impl World {
    // Small relief, raised edging and seasonal litter use the same surface samples
    // and lifetime shader as the architecture. Broad surfaces use a continuous mesh.
    pub(super) fn ground_cover(&mut self) {
        self.seed = 2081;
        self.start = 1886.;
        for side in [-1., 1.] {
            for i in 0..6 {
                let z = i as f32 * 11. - 10.;
                let x = side * (15. + 2. * (i as f32 * 4.).sin());
                self.start = 1886. + i as f32 * 3.;
                for _ in 0..1200 {
                    let angle = self.r() * TAU;
                    let r = self.r() * 11.;
                    let px = x + angle.cos() * r;
                    let pz = z + angle.sin() * r;
                    if px.abs() > 6. && px.abs() < 27. && pz < 43. && pz > -24. {
                        let c = if self.r() < 0.55 { 0xa86a32 } else { 0xd99952 };
                        self.point(px, 0.17, pz, c, 0.047);
                    }
                }
                let p = side * 7.;
                for h in 0..9 {
                    let size = 0.22 - h as f32 * 0.014;
                    self.point(p, 0.16 + h as f32 * 0.07, z, 0x263032, size);
                }
            }
            self.start = 1876.;
            for i in 0..750 {
                let z = -24. + i as f32 * 0.089;
                for dx in [0., 0.085, 0.17] {
                    self.point(side * (6. + dx), 0.135, z, 0xb9a28a, 0.105);
                }
            }
        }
        self.start = 1874.;
        for _ in 0..42000 {
            let x = self.r() * 53. - 26.5;
            let z = self.r() * 67. - 24.;
            if x.abs() > 6.25 {
                let h = 0.14 + self.r() * 0.095;
                self.point(x, h, z, 0x77703b, 0.063);
            }
        }
    }
}
