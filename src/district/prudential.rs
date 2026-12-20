// B014343 includes the adjoining complex. Only the two upper roofprints
// share this curtain wall. Use world offsets so bays cross tile boundaries.
use super::{Frame, Level, World, FACADE, TAU};

pub(super) const CENTER: [f32; 2] = [92.5, -552.7];
const ALUMINUM: u32 = 0xc5c6be;
const STEEL: u32 = 0x444d55;
const SIGN: [[u8; 7]; 10] = [
    [30, 17, 17, 30, 16, 16, 16],
    [30, 17, 17, 30, 20, 18, 17],
    [17, 17, 17, 17, 17, 17, 14],
    [30, 17, 17, 17, 17, 17, 30],
    [31, 16, 16, 30, 16, 16, 31],
    [17, 25, 25, 21, 19, 19, 17],
    [31, 4, 4, 4, 4, 4, 4],
    [14, 4, 4, 4, 4, 4, 14],
    [14, 17, 17, 31, 17, 17, 17],
    [16, 16, 16, 16, 16, 16, 31],
];

pub(super) fn wall(w: &mut World, f: Frame, len: f32, base: f32, top: f32, level: Level) {
    let normal @ [nx, _, nz] = f.outward();
    let crown = top > 210.;
    let near = level == Level::Close;
    let step = if crown {
        0.83
    } else {
        match level {
            Level::Skyline => 1.38,
            Level::Street => 0.69,
            Level::Close => 0.345,
        }
    };
    let columns = (len / step).ceil() as usize;
    let rows = ((top - base) / step).ceil() as usize;
    let offset = |u| {
        let [x, _, z] = f.at(u, 0., 0.);
        nx * (z - CENTER[1]) - nz * (x - CENTER[0])
    };
    let (half, bays) = if nx.abs() > 0.5 {
        (23.25, 6.)
    } else {
        (27.45, 7.)
    };
    let spacing = half / bays;
    for i in 0..=columns {
        let u = len * i as f32 / columns as f32;
        let a = offset(u);
        let bay = (a / spacing).round();
        let rib = (a - bay * spacing).abs();
        for j in 0..=rows {
            let y = (top - step * j as f32).max(base);
            let floor = (207.3 - y) / 4.14;
            let (depth, color, kind) = if crown {
                if y > 222.3 || (y - 215.).abs() < 0.5 || y < 208. {
                    (0.46, ALUMINUM, 1)
                } else if y > 215. {
                    (0., 0x303b42, 1)
                } else if rib < 0.4 {
                    (0.22, 0x959ea1, 1)
                } else {
                    (0., 0x33485b, 3)
                }
            } else if y > 206.3 || y < 16. && y > 14. {
                (0.48, ALUMINUM, 1)
            } else if rib < step * 0.46 + 0.13 || a.abs() > half - 0.58 {
                (0.36, 0x939ca1, 1)
            } else if (floor - 24.).abs() < 0.85 {
                (0.05, STEEL, 1)
            } else if (floor + 0.12).fract() < 0.32 {
                (0.08, 0x384551, 1)
            } else {
                let key = (bay as i32 * 31 + floor as i32 * 17).rem_euclid(13);
                (
                    0.,
                    match key {
                        0 | 4 => 0x87959a,
                        1..=3 => 0x475e70,
                        _ => 0x587184,
                    },
                    3,
                )
            };
            w.mark(
                f.at(u, y, -depth),
                color,
                step * 1.26,
                normal,
                kind | if near && !crown { FACADE } else { 0 },
            );
        }
    }
    // North and east faces. Each letter sample belongs to one wall segment.
    if crown && (nx < -0.5 || nz > 0.5) {
        let pitch = if nx.abs() > 0.5 { 0.635 } else { 0.74 };
        for (k, letter) in SIGN.iter().enumerate() {
            for (row, &bits) in letter.iter().enumerate() {
                for col in 0..5 {
                    let u = (k * 6 + col) as f32 * pitch - 29. * pitch - offset(0.);
                    if bits & (16 >> col) != 0 && (0. ..len).contains(&u) {
                        w.mark(
                            f.at(u, 221. - row as f32 * 0.76, -0.84),
                            0xfffdf3,
                            0.81,
                            normal,
                            7,
                        );
                    }
                }
            }
        }
    }
}

pub(super) fn mast(w: &mut World, f: Frame) {
    let at = |t: f32, i: usize| {
        let (s, c) = (i as f32 * TAU / 3.).sin_cos();
        let r = 3.4 - t * 2.65;
        f.at(c * r, 223. + t * 32., s * r)
    };
    for i in 0..3 {
        w.taper(at(0., i), at(1., i), [0.27, 0.15], STEEL, 0.46);
        for j in 0..8 {
            let t = j as f32 / 8.;
            w.line(at(t, i), at(t, i + 1), STEEL, 0.38);
            w.line(at(t, i), at(t + 0.125, i + 1), STEEL, 0.36);
        }
    }
    for (a, b, r, color) in [
        (254., 262., 0.68, 0x994d43),
        (262., 269., 0.5, ALUMINUM),
        (269., 276.5, 0.34, 0xa14d41),
    ] {
        w.taper(f.at(0., a, 0.), f.at(0., b, 0.), [r, r * 0.72], color, 0.46);
    }
    for (x, z, h) in [
        (-16., -13., 12.),
        (-11., -14., 6.),
        (15., -11., 17.),
        (19., 6., 8.),
        (-17., 11., 9.),
        (8., 13., 5.),
        (-19., -6., 6.),
        (-18., 2., 4.),
        (4., -14., 8.),
        (7., -14., 5.),
        (18., -3., 7.),
        (11., 13., 11.),
    ] {
        w.taper(
            f.at(x, 223., z),
            f.at(x, 223. + h, z),
            [0.32, 0.12],
            STEEL,
            0.43,
        );
        w.taper(
            f.at(x, 224., z),
            f.at(x, 226., z),
            [0.95, 0.96],
            ALUMINUM,
            0.5,
        );
    }
}
