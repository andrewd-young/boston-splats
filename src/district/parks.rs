use super::{index, District, Feature, Frame};
impl District {
    pub(super) fn park_edge(&mut self, [x0, z0, x1, z1, spacing, interval]: [f32; 6]) {
        // Search from grass toward either a path or a water edge. Face
        // the bench toward the path and reject benches across bridge ramps.
        for (step, water) in [(spacing, false), (interval, true)] {
            for j in 0..((z1 - z0) / step) as usize {
                let z = z0 + step * (j as f32 + 0.37);
                for i in 0..((x1 - x0) / step).ceil() as usize {
                    let start = x0 + i as f32 * step;
                    for k in 0..(step * 2.) as usize {
                        let x = start + 0.5 * k as f32;
                        if x >= x1
                            || self.ground[index(x, z)][1] < 181
                            || self
                                .spans
                                .iter()
                                .any(|s| super::span_sample(s, x, z, 1.8).is_some())
                        {
                            continue;
                        }
                        let mut found = false;
                        for sign in [-1., 1.] {
                            let p = self.ground[index(x + sign * 1.8, z)];
                            if water && p[2] > 127 {
                                self.add(x, z, Feature::Hedge);
                                found = true;
                                break;
                            } else if !water
                                && p.iter().all(|v| *v < 100)
                                && [-1.3, 1.3]
                                    .iter()
                                    .all(|u| self.ground[index(x, z + u)][1] > 167)
                            {
                                self.add(x, z, Feature::Seat(sign * super::TAU * 0.25));
                                found = true;
                                break;
                            }
                        }
                        if found {
                            break;
                        }
                    }
                }
            }
        }
    }
    pub(super) fn road_fence(&mut self, [x0, x1, z0, z1]: [f32; 4]) {
        // Interpolate the road boundary and join successive samples so
        // neighbouring panels share posts, even on a curving verge.
        let mut last = None;
        for i in 0..=((z1 - z0) / 3.) as usize {
            let z = z0 + i as f32 * 3.;
            let next = (x0 as i32..x1 as i32).rev().find_map(|k| {
                let x = k as f32 + 0.5;
                let distance = (self.ground[index(x, z)][0] as f32 - 127.5) / 85.;
                let edge = x - distance - 1.2;
                if distance.abs() > 1.
                    || self.ground[index(x + 1., z)][0] < 128
                    || self.ground[index(edge, z)][1] < 145
                    || self
                        .spans
                        .iter()
                        .any(|s| super::span_sample(s, edge, z, 1.1).is_some())
                {
                    return None;
                }
                Some(edge)
            });
            if let (Some(a), Some(b)) = (last, next) {
                let dx: f32 = b - a;
                if dx.abs() < 1.8 && self.ground[index((a + b) * 0.5, z - 1.5)][1] > 140 {
                    self.add(a, z - 3., Feature::Fence(3_f32.atan2(dx), dx.hypot(3.)));
                }
            }
            last = next;
        }
    }
}
impl super::World {
    pub(super) fn fence(&mut self, f: Frame, len: f32) {
        for y in [0.3, 0.86] {
            self.line(f.at(0., y, 0.), f.at(len, y, 0.), super::IRON, 0.052);
        }
        self.taper(
            f.at(0., 0.09, 0.),
            f.at(0., 1.14, 0.),
            [0.042, 0.039],
            super::IRON,
            0.057,
        );
        for j in 1..20 {
            let u = j as f32 * len / 20.;
            self.line(f.at(u, 0.12, 0.), f.at(u, 1.04, 0.), super::IRON, 0.032);
        }
    }
}
