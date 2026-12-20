#[derive(serde::Deserialize)]
pub struct View {
    pub x: f32,
    pub z: f32,
    pub yaw: f32,
    pub pitch: f32,
}

#[derive(serde::Deserialize)]
struct Views {
    stops: Vec<View>,
}

pub fn preset(index: usize) -> View {
    let mut views: Views = serde_json::from_str(include_str!("../../data/views.json"))
        .expect("valid packaged view data");
    views.stops.remove(index - 1)
}

pub fn uniforms(
    view: &View,
    eye_y: f32,
    elapsed: f32,
    distance: f32,
    aspect: f32,
    height: f32,
    hours: f32,
) -> [[f32; 4]; 9] {
    let (s, c) = view.yaw.sin_cos();
    let (u, v) = view.pitch.sin_cos();
    let lat = 42.35_f32.to_radians();
    let declination = 20_f32.to_radians();
    let hour = ((hours - 12.75) * 15.0).to_radians();
    let east = -declination.cos() * hour.sin();
    let north = lat.cos() * declination.sin() - lat.sin() * declination.cos() * hour.cos();
    let up = lat.sin() * declination.sin() + lat.cos() * declination.cos() * hour.cos();
    let turn = 20_f32.to_radians();
    let day = ramp(-0.16, 0.19, up);
    let high = ramp(0.02, 0.54, up);
    let intensity = ramp(-0.045, 0.13, up);
    let twilight = ramp(-0.23, -0.035, up) * (1.0 - ramp(-0.035, 0.33, up));
    let sky = mix([0.032, 0.055, 0.131, 0.0], [0.14, 0.42, 0.76, 0.0], day);
    let horizon = mix(
        mix([0.13, 0.15, 0.25, 0.0], [0.94, 0.88, 0.76, 0.0], day),
        [0.95, 0.46, 0.26, 0.0],
        twilight * 0.76,
    );
    let sunlight =
        mix([1.0, 0.44, 0.16, 0.0], [1.0, 0.89, 0.7, 0.0], high).map(|value| value * intensity);
    let ground = mix([0.19, 0.24, 0.39, 0.0], [0.48, 0.56, 0.68, 0.0], day);
    [
        [view.x + s * distance, eye_y, view.z + c * distance, elapsed],
        [c, 0.0, -s, aspect],
        [-s * u, v, -c * u, 0.86],
        [s * v, u, c * v, height],
        [
            east * turn.sin() - north * turn.cos(),
            up,
            east * turn.cos() + north * turn.sin(),
            intensity,
        ],
        sky,
        horizon,
        sunlight,
        ground,
    ]
}

fn mix(a: [f32; 4], b: [f32; 4], t: f32) -> [f32; 4] {
    std::array::from_fn(|i| a[i] + (b[i] - a[i]) * t)
}

fn ramp(start: f32, end: f32, x: f32) -> f32 {
    let t = ((x - start) / (end - start)).clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

/// Conservative sphere and frustum test across the full straight camera path.
pub fn retain_splats(
    points: &mut Vec<boston_unbuilt::trial::Vertex>,
    camera: &[[f32; 4]; 9],
    travel: f32,
) {
    let [eye, right, up, forward, ..] = *camera;
    let ky = 0.5 / up[3];
    let kx = ky * right[3];
    let padding_y = 4.0 / forward[3];
    let padding_x = padding_y * right[3];
    let normal_x = 1.0_f32.hypot(kx + padding_x);
    let normal_y = 1.0_f32.hypot(ky + padding_y);
    points.retain(|vertex| {
        let [x, y, z, size] = vertex.position_size;
        let dx = x - eye[0];
        let dy = y - eye[1];
        let dz = z - eye[2];
        let dot = |basis: [f32; 4]| dx * basis[0] + dy * basis[1] + dz * basis[2];
        let radius = 4.0 * size.abs() + 1.5 + travel;
        if vertex.surface[3] % 8 == 4 && dx.hypot(dz) > 31.0 + travel {
            return false;
        }
        let depth = dot(forward);
        depth + radius >= 0.1
            && dot(right).abs() <= depth * (kx + padding_x) + radius * normal_x
            && dot(up).abs() <= depth * (ky + padding_y) + radius * normal_y
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    use boston_unbuilt::trial::Vertex;

    fn splat(x: f32, z: f32) -> Vertex {
        Vertex {
            position_size: [x, 1.8, z, 0.04],
            tint_seed: [0; 4],
            surface: [0; 4],
        }
    }

    #[test]
    fn culls_behind_and_offscreen_splats() {
        let view = View {
            x: 0.0,
            z: 0.0,
            yaw: 0.0,
            pitch: 0.0,
        };
        let camera = uniforms(&view, 1.8, 0.0, 0.0, 16.0 / 9.0, 720.0, 12.0);
        let mut points = vec![splat(0.0, 10.0), splat(0.0, -10.0), splat(15.0, 5.0)];
        retain_splats(&mut points, &camera, 0.0);
        assert_eq!(points.len(), 1);
        assert_eq!(points[0].position_size, splat(0.0, 10.0).position_size);
    }

    #[test]
    fn retains_splats_that_may_enter_the_moving_camera() {
        let view = View {
            x: 0.0,
            z: 0.0,
            yaw: 0.0,
            pitch: 0.0,
        };
        let camera = uniforms(&view, 1.8, 0.0, 0.0, 16.0 / 9.0, 720.0, 12.0);
        let mut points = vec![splat(0.0, -10.0)];
        retain_splats(&mut points, &camera, 12.0);
        assert_eq!(points.len(), 1);
    }
}
