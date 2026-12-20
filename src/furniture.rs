use crate::{grade, park::Frame, Splat};

pub(super) const ASSET_VERTEX_BYTES: usize = 13;
pub(super) const STONE: i8 = 4;
pub(super) const IRON_FINISH: i8 = 5;
// Lamp vertices use the same ground profile in the color and depth passes.
pub(super) const FIT_GROUND: i8 = 8;
const TREE_FINISH: i8 = 25;

fn vertex(p: [f32; 3], normal: [i8; 3], color: [u8; 3], finish: i8) -> Splat {
    let [x, y, z] = p;
    Splat {
        position_size: [x, y + grade(z), z, 0.],
        tint_seed: [color[0], color[1], color[2], 255],
        surface: [normal[0], normal[1], normal[2], finish],
    }
}

pub(super) fn asset(out: &mut Vec<Splat>, f: Frame, packed: &[u8]) {
    let [s, _, c] = f.outward();
    for v in packed.as_chunks::<ASSET_VERTEX_BYTES>().0 {
        let coord = |i| i16::from_le_bytes([v[i], v[i + 1]]) as f32 * 0.001;
        let [nx, ny, nz] = [v[6], v[7], v[8]].map(|n| n as i8);
        let u = nx as f32;
        let w = nz as f32;
        out.push(vertex(
            f.at(coord(0), coord(2), coord(4)),
            [
                (c * -u - s * w).round() as i8,
                ny,
                (s * u - c * w).round() as i8,
            ],
            [v[9], v[10], v[11]],
            v[12] as i8 | FIT_GROUND,
        ));
    }
}

fn sub(a: [f32; 3], b: [f32; 3]) -> [f32; 3] {
    std::array::from_fn(|i| a[i] - b[i])
}

fn cross([x, y, z]: [f32; 3], [a, b, c]: [f32; 3]) -> [f32; 3] {
    [y * c - z * b, z * a - x * c, x * b - y * a]
}

fn unit(v: [f32; 3]) -> [f32; 3] {
    let length = v[0].hypot(v[1]).hypot(v[2]);
    v.map(|p| p / length)
}

fn triangle(out: &mut Vec<Splat>, p: [[f32; 3]; 3], color: u32, finish: i8) {
    let normal = unit(cross(sub(p[1], p[0]), sub(p[2], p[0]))).map(|n| (127. * n).round() as i8);
    let rgb = [16, 8, 0].map(|shift| (color >> shift) as u8);
    out.extend(p.map(|v| vertex(v, normal, rgb, finish)));
}

pub(super) fn quad(out: &mut Vec<Splat>, [a, b, c, d]: [[f32; 3]; 4], color: u32, finish: i8) {
    triangle(out, [a, b, c], color, finish);
    triangle(out, [a, c, d], color, finish);
}

// Closed rectangular prism between two matching four-corner sections.
fn prism(out: &mut Vec<Splat>, a: [[f32; 3]; 4], b: [[f32; 3]; 4], color: u32, finish: i8) {
    quad(out, [a[3], a[2], a[1], a[0]], color, finish);
    quad(out, b, color, finish);
    for i in 0..4 {
        let k = (i + 1) % 4;
        quad(out, [a[i], a[k], b[k], b[i]], color, finish);
    }
}

// Cross section stays upright on sloping rails. The same bar makes pickets,
// rails and square posts, including the hidden ends in a mounting shoe.
pub(super) fn bar(out: &mut Vec<Splat>, a: [f32; 3], b: [f32; 3], profile: [f32; 2], color: u32) {
    bar_with_finish(out, a, b, profile, color, IRON_FINISH);
}

pub(super) fn bar_with_finish(
    out: &mut Vec<Splat>,
    a: [f32; 3],
    b: [f32; 3],
    [width, depth]: [f32; 2],
    color: u32,
    finish: i8,
) {
    let axis = unit(sub(b, a));
    let lateral = if axis[1].abs() > 0.999 {
        [1., 0., 0.]
    } else {
        unit(cross([0., 1., 0.], axis))
    };
    let up = cross(axis, lateral);
    let section = |p: [f32; 3]| {
        [(-1., -1.), (1., -1.), (1., 1.), (-1., 1.)].map(|(u, v)| {
            std::array::from_fn(|i| p[i] + lateral[i] * u * width * 0.5 + up[i] * v * depth * 0.5)
        })
    };
    prism(out, section(a), section(b), color, finish);
}

pub(super) fn block(
    out: &mut Vec<Splat>,
    f: Frame,
    [u0, u1]: [f32; 2],
    [y0, y1]: [f32; 2],
    [front, back]: [f32; 2],
    color: u32,
) {
    let section =
        |u| [[y0, back], [y0, front], [y1, front], [y1, back]].map(|[y, d]| f.at(u, y, -d));
    prism(out, section(u0), section(u1), color, STONE);
}

// A solid bevel along the exposed tread edge. The nosing is a distinct
// profile over the riser and meets the next riser at the full back edge.
pub(super) fn tread(
    out: &mut Vec<Splat>,
    f: Frame,
    [a, b]: [f32; 2],
    [bottom, top]: [f32; 2],
    [front, back]: [f32; 2],
    color: u32,
) {
    let profile = [
        [bottom, back],
        [bottom, front],
        [top - 0.045, front],
        [top - 0.029, front + 0.022],
        [top - 0.01, front + 0.022],
        [top, front + 0.012],
        [top, back],
    ];
    let sides = [a, b].map(|u| profile.map(|[y, d]| f.at(u, y, -d)));
    let [left, right] = sides;
    for i in 0..profile.len() {
        let k = (i + 1) % profile.len();
        quad(out, [left[i], left[k], right[k], right[i]], color, STONE);
    }
    // Split the side at the nosing's change of direction.
    for [i, j, k] in [[0, 1, 2], [0, 2, 6], [2, 3, 4], [2, 4, 5], [2, 5, 6]] {
        triangle(out, [left[k], left[j], left[i]], color, STONE);
        triangle(out, [right[i], right[j], right[k]], color, STONE);
    }
}

pub(super) fn replay(points: &mut [Splat]) {
    for point in points {
        if point.surface[3] != 6 {
            point.surface[3] = (point.surface[3] & !crate::FACADE) | crate::frontage::MESH_REPLAY;
        }
    }
}

// A closed, low-sided ring around the same axis used by the canopy splats.
pub(super) fn stem(out: &mut Vec<Splat>, a: [f32; 3], b: [f32; 3], radii: [f32; 2], color: u32) {
    tube(out, a, b, radii, color, TREE_FINISH);
}

pub(super) fn tube(
    out: &mut Vec<Splat>,
    a: [f32; 3],
    b: [f32; 3],
    [base, tip]: [f32; 2],
    color: u32,
    finish: i8,
) {
    const SIDES: usize = 10;
    let axis = unit(sub(b, a));
    let reference = if axis[1].abs() > 0.99 {
        [1., 0., 0.]
    } else {
        [0., 1., 0.]
    };
    let u = unit(cross(reference, axis));
    let v = cross(axis, u);
    let ring = |center: [f32; 3], radius| {
        std::array::from_fn::<_, SIDES, _>(|i| {
            let (s, c) = (i as f32 * crate::TAU / SIDES as f32).sin_cos();
            std::array::from_fn(|j| center[j] + radius * (u[j] * c + v[j] * s))
        })
    };
    let lo = ring(a, base);
    let hi = ring(b, tip);
    for i in 0..SIDES {
        let k = (i + 1) % SIDES;
        quad(out, [lo[i], lo[k], hi[k], hi[i]], color, finish);
        triangle(out, [a, lo[k], lo[i]], color, finish);
        triangle(out, [b, hi[i], hi[k]], color, finish);
    }
}
