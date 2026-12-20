// A facade sample is an offset from a map edge and a diffuse colour.
// Use the existing sampling grid so relief adds no new vertex buffers.
mod mesh;
pub(super) const MESH_REPLAY: i8 = 16;
pub(super) const SASH: u32 = 0x3a3531;
pub(super) struct Frontage {
    bays: usize,
    entry: Option<usize>,
    floors: usize,
    masonry: u32,
    trim: u32,
    projecting: bool,
    stone: bool,
    seed: usize,
}

impl Frontage {
    pub fn new(x: f32, z: f32, length: f32, height: f32, stone: bool) -> Self {
        let seed = (x.round() as i32 * 31 + z.round() as i32 * 17).unsigned_abs() as usize;
        let brick = [0x904639, 0x9c503b, 0x794032, 0xb06348, 0x874737];
        let span = if stone {
            4.4
        } else {
            3.15 + (seed % 5) as f32 * 0.16
        };
        Self {
            entry: None,
            bays: (length / span).round().max(1.) as usize,
            floors: (height / 4.).round().max(1.) as usize,
            masonry: if stone {
                0xcbb092
            } else {
                brick[seed % brick.len()]
            },
            trim: if stone { 0xe0c6a2 } else { 0xbb9272 },
            projecting: !stone && height <= 25. && length > 6.,
            stone,
            seed,
        }
    }

    // Reserve the entire opening so no sash or glass crosses the door.
    pub fn reserve_entry(&mut self, length: f32, right: bool) -> f32 {
        let bay = if right { self.bays - 1 } else { 0 };
        self.entry = Some(bay);
        ((bay as f32 + 0.5) * length / self.bays as f32).clamp(1.15, length - 1.15)
    }

    // Centre a sample on each sash. Repeat the same spacing in every bay.
    pub fn divisions(&self, n: usize, m: usize) -> (usize, usize) {
        let aligned = |cells: usize, repeats: usize| {
            let step = 2 * repeats;
            ((cells + step / 2) / step).max(1) * step
        };
        (aligned(n, self.bays), aligned(m, self.floors))
    }

    // Curve the ground-floor rows around the arch. Keep the transom,
    // ceiling and all upper floors fixed so the grid meets the next bay.
    pub fn row_height(&self, along: f32, up: f32) -> (f32, f32) {
        let course = up * self.floors as f32;
        if !(0.5..1.).contains(&course) {
            return (up, 1.);
        }
        let side = ((along * self.bays as f32).fract() - 0.5).abs().min(0.335);
        let blend = ((course - 0.5) / 0.3).min((1. - course) / 0.2);
        let lift = Self::arch(side) - 0.8;
        let stretch = if course < 0.8 {
            lift / 0.3
        } else {
            -lift / 0.2
        };
        (
            up + lift * blend / self.floors as f32,
            1. + 0.74 * stretch.max(0.),
        )
    }
    fn arch(side: f32) -> f32 {
        0.89 - 1.6 * side * side
    }

    fn projection(&self, bay: usize, floor: usize, side: f32) -> f32 {
        if self.projecting && (bay + self.seed % 3) % 3 == 1 && floor > 0 {
            0.72 * ((0.48 - side) / 0.20).clamp(0., 1.)
        } else {
            0.
        }
    }

    // Return wall depth in metres, albedo and glazing flag. Group bays into repeating townhouse widths.
    pub fn sample(&self, along: f32, up: f32, detailed: bool) -> (f32, u32, bool) {
        let horizontal = along * self.bays as f32;
        let bay = horizontal.floor() as usize;
        let side = (horizontal.fract() - 0.5).abs();
        let course = up * self.floors as f32;
        let floor = course.floor() as usize;
        let v = course.fract();
        let below_roof = self.floors as f32 - course;
        let group = bay + self.seed % 3;
        let projection = self.projection(bay, floor, side);
        if below_roof < 0.12 {
            return (0.43, self.trim, false);
        }
        if below_roof < 0.22 {
            return (0.21, 0x614037, false);
        }
        if course < 0.18 {
            return (0.12, 0x826553, false);
        }
        if floor == 1 && v < 0.09 {
            return (0.22 + projection, self.trim, false);
        }
        if floor == 0 && self.entry == Some(bay) {
            return (0., self.masonry, false);
        }
        let opening = if floor == 0 { 0.31 } else { 0.225 };
        let sill = if floor == 0 { 0.17 } else { 0.24 };
        let head = if floor == 0 {
            if detailed {
                0.8
            } else {
                Self::arch(side)
            }
        } else {
            0.76
        };
        if side < opening + 0.055 && ((v - head).abs() < 0.053 || (v - sill).abs() < 0.04) {
            return (projection + 0.12, self.trim, false);
        }
        if side < opening && v > sill && v < head {
            if detailed {
                if side < 0.014 || (v - 0.5).abs() < 0.014 {
                    return (projection - 0.085, SASH, false);
                }
                if side > opening - 0.045 {
                    return (projection - 0.045, 0x57473c, false);
                }
            }
            let tone = (group * 17 + floor * 7 + self.seed) % 11;
            let pane = match tone {
                0 => 0xbc945f,
                1 | 2 => 0x645649,
                _ if v > 0.54 => 0x43515c,
                _ => 0x202931,
            };
            return (projection - 0.21, pane, true);
        }
        (projection, self.masonry, false)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn arch_rows_keep_the_transom_and_upper_floor_fixed() {
        let wall = Frontage::new(0., 0., 9.45, 16., false);
        for up in [0.125, 0.25, 0.5] {
            assert_eq!(wall.row_height(0.5, up).0, up);
        }
        assert!(wall.row_height(0.5, 0.2).0 > wall.row_height(0.4, 0.2).0);
    }
    #[test]
    fn common_profile_has_real_relief() {
        let wall = Frontage::new(0., 0., 9.45, 16., false);
        let (glass, _, is_pane) = wall.sample(0.46, 0.36, true);
        let (sill, _, trim_is_pane) = wall.sample(0.5, 0.31, true);
        let (flat, _, _) = wall.sample(1. / 6., 0.375, true);
        let (n, m) = wall.divisions(49, 87);
        assert_eq!((n % 6, m % 8), (0, 0));
        let (frame, color, _) = wall.sample(0.5, 0.375, true);
        assert_eq!(color, SASH);
        assert!(frame > glass && wall.sample(0.5, 0.375, false).2);
        assert!(is_pane && !trim_is_pane);
        assert!(sill > glass && glass > flat);
        assert!(wall.sample(0., 1., true).0 > 0.);
    }
}
