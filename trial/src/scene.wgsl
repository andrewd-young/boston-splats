struct Camera {
    eye: vec4<f32>,
    right: vec4<f32>,
    up: vec4<f32>,
    forward: vec4<f32>,
    sun: vec4<f32>,
    sky: vec4<f32>,
    horizon: vec4<f32>,
    sunlight: vec4<f32>,
    ground: vec4<f32>,
}
@group(0) @binding(0) var<uniform> camera: Camera;

struct Vertex {
    @location(0) position_size: vec4<f32>,
    @location(1) color: vec4<f32>,
    @location(2) surface: vec4<i32>,
}

struct Surface {
    @builtin(position) position: vec4<f32>,
    @location(0) world: vec3<f32>,
    @location(1) normal: vec3<f32>,
    @location(2) color: vec3<f32>,
    @location(3) @interpolate(flat) tag: i32,
    @location(4) @interpolate(linear) offset: vec2<f32>,
    @location(5) @interpolate(flat) splat: vec4<f32>,
    @location(6) course: vec2<f32>,
}

fn camera_space(direction: vec3<f32>) -> vec3<f32> {
    return vec3(dot(direction, camera.right.xyz), dot(direction, camera.up.xyz),
                dot(direction, camera.forward.xyz));
}

fn project(p: vec3<f32>) -> vec4<f32> {
    let scale = vec2(1.0 / camera.right.w, 1.0) * 2.0 * camera.up.w;
    return vec4(p.xy * scale, p.z * 1.0001 - 0.1, p.z);
}

fn grade(z: f32) -> f32 {
    return clamp(-0.003 * z, -0.36, 0.36);
}

fn grain(p: vec2<f32>) -> f32 {
    let a = fract(p.xyx * 0.1031);
    let b = a + dot(a, a.yzx + 33.33);
    return fract((b.x + b.y) * b.z);
}

fn noise_at(p: vec2<f32>) -> f32 {
    let cell = floor(p);
    let s = smoothstep(vec2(0.0), vec2(1.0), fract(p));
    return mix(mix(grain(cell), grain(cell + vec2(1.0, 0.0)), s.x),
               mix(grain(cell + vec2(0.0, 1.0)), grain(cell + 1.0), s.x), s.y);
}

fn normal_at(input: Vertex) -> vec3<f32> {
    let n = vec3<f32>(input.surface.xyz);
    return select(vec3(0.0, 1.0, 0.0), n * inverseSqrt(max(dot(n, n), 1.0)),
                  dot(n, n) > 0.0);
}

fn wind_at(p: vec2<f32>, seconds: f32) -> vec2<f32> {
    let parcel = p - vec2(2.4, 1.8) * seconds;
    let broad = noise_at(parcel * 0.071);
    let eddy = noise_at(parcel * 0.23 + 11.0);
    return vec2(0.30 + 0.90 * broad, 0.62 * (eddy - 0.38));
}

fn canopy_bend(p: vec3<f32>, seconds: f32) -> vec3<f32> {
    let height = max(0.0, p.y - grade(p.z));
    // Branch-sized clusters follow the moving gust after the broad sway.
    let trunk_center = (floor(p.xz / 8.0) + 0.5) * 8.0;
    let cluster_center = (floor(p.xz / 2.2) + 0.5) * 2.2;
    let trunk = wind_at(mix(p.xz, trunk_center, 0.37), seconds - 0.16);
    let branch = wind_at(mix(p.xz, cluster_center, 0.65), seconds - 0.42 - height * 0.018);
    let root = smoothstep(0.20, 1.35, height);
    let bend = root * (trunk * min(height * 0.013, 0.18) + branch * min(height * 0.010, 0.15));
    return vec3(bend.x, -0.16 * dot(bend, bend), bend.y);
}

@vertex fn mesh_vs(input: Vertex) -> Surface {
    var p = input.position_size.xyz;
    let angle = input.position_size.w;
    let tag = select(input.surface.w % 8, input.surface.w, input.surface.w >= 16);
    var n = normal_at(input);
    if tag == 25 {
        let bend = canopy_bend(p, camera.eye.w);
        p += bend;
        n = normalize(n + vec3(bend.x, 0.0, bend.z) * 0.35);
    }
    let course = vec2(dot(p.xz, vec2(cos(angle), sin(angle))), p.y);
    return Surface(project(camera_space(p - camera.eye.xyz)), p, n,
                   input.color.xyz, tag, vec2(0.0), vec4(0.0), course);
}

const CORNERS = array<vec2<f32>, 4>(
    vec2(-1.0, -1.0), vec2(1.0, -1.0), vec2(-1.0, 1.0), vec2(1.0, 1.0)
);

@vertex fn point_vs(input: Vertex, @builtin(vertex_index) vertex: u32) -> Surface {
    let kind = input.surface.w % 8;
    let leaf = kind == 2;
    let grass = kind == 4;
    let seed = input.color.w;
    let seconds = camera.eye.w;
    var p = input.position_size.xyz;
    var n = normal_at(input);
    let size = input.position_size.w;
    let distance = length(p - camera.eye.xyz);
    let thinning = mix(1.0, 0.32, smoothstep(16.0, 78.0, distance));
    let rank = grain(p.xz * 3.719 + p.y * 11.031 + seed * 61.437);
    let retention = smoothstep(rank - 0.08, rank + 0.08, thinning);
    var half_blade = vec3(0.0);
    if leaf {
        let bend = canopy_bend(p, seconds);
        p += bend;
        n = normalize(n + vec3(bend.x, 0.0, bend.z) * 0.45);
    }
    if grass {
        let bend = wind_at(p.xz, seconds);
        let height = max(0.0, p.y - grade(p.z) - 0.12);
        let lean = n.xz * 0.44 + bend * 0.28;
        half_blade = vec3(lean.x, 1.0, lean.y) * height;
        p += half_blade - vec3(0.0, height, 0.0);
    }
    let q = camera_space(p - camera.eye.xyz);
    let clip = project(q);
    let opacity = select(1.0, retention, leaf) *
        select(1.0, 1.0 - smoothstep(12.0, 31.0, distance), grass);
    if q.z < 0.1 || opacity <= 0.0 {
        return Surface(vec4(2.0, 2.0, 1.0, 1.0), p, n, input.color.xyz, 32 + kind,
                       vec2(0.0), vec4(0.0), vec2(0.0));
    }
    let footprint = camera.forward.w * camera.up.w / q.z;
    let facing = abs(dot(n, normalize(camera.eye.xyz - p)));
    var major = size * footprint * select(1.12, mix(0.78, 1.42, seed), leaf);
    // Preserve expected projected area as individual stable ranks disappear.
    major *= select(1.0, inverseSqrt(thinning), leaf);
    var minor = major * select(mix(0.52, 1.0, facing), 0.48 + 0.22 * seed, leaf);
    minor = select(minor, major, kind == 0);
    var axis = camera_space(n).xy;
    if grass {
        let blade = camera_space(half_blade);
        let projected = (blade.xy * q.z - q.xy * blade.z) / max(0.1, q.z - blade.z);
        axis = vec2(projected.y, -projected.x);
        major = length(projected) * footprint * 1.40;
        minor = size * footprint * mix(0.23, 0.36, seed);
    }
    let length_squared = dot(axis, axis);
    let side = select(vec2(1.0, 0.0), axis * inverseSqrt(max(length_squared, 0.000001)),
                      length_squared > 0.000001);
    let along = vec2(-side.y, side.x);
    let variance = select(0.18, 0.65, leaf || grass);
    let filtered = sqrt(vec2(major * major, minor * minor) + variance);
    let corner = CORNERS[vertex];
    let pixel = corner.x * filtered.y * side + corner.y * filtered.x * along;
    let clip_offset = pixel * (2.0 * q.z / camera.forward.w) *
                      vec2(1.0 / camera.right.w, 1.0);
    let coverage = clamp(major * minor / (filtered.x * filtered.y), 0.0, 1.0);
    let tint = 0.94 + (seed - 0.5) * 0.27 * smoothstep(0.0, 2.0, minor);
    return Surface(vec4(clip.xy + clip_offset, clip.zw), p, n, input.color.xyz * tint,
                   32 + kind, corner, vec4(opacity * coverage, minor, major, 1.0), vec2(0.0));
}

fn sky_radiance(ray: vec3<f32>) -> vec3<f32> {
    let alignment = max(dot(camera.sun.xyz, ray), 0.0);
    let atmosphere = mix(camera.horizon.xyz, camera.sky.xyz * vec3(0.83, 0.93, 1.0),
                         pow(max(ray.y, 0.0), 0.43));
    let forward_scatter = 0.43 * pow(alignment, 24.0) + 1.65 * pow(alignment, 1700.0);
    return atmosphere + camera.sunlight.xyz * forward_scatter;
}

fn sky_fill(normal: vec3<f32>) -> vec3<f32> {
    // Degree-one irradiance coefficients in a real SH basis. The l=1
    // coefficients encode the zenith/ground gradient and sunward horizon.
    // Project the same power gradient used in sky_radiance, then convolve
    // those coefficients with the cosine-weighted diffuse response.
    let horizon = camera.horizon.xyz;
    let gradient = camera.sky.xyz * vec3(0.83, 0.93, 1.0) - horizon;
    let ground = 0.64 * camera.ground.xyz;
    let constant = (horizon + gradient / 1.43 + ground) * 0.5;
    let vertical = (horizon - ground) * 0.5 + gradient / 2.43;
    let sunward = dot(normal.xz, camera.sun.xz);
    return max(vec3(0.03), constant + vertical * normal.y +
               0.11 * camera.sunlight.xyz * sunward);
}

fn atmosphere(color: vec3<f32>, offset: vec3<f32>) -> vec3<f32> {
    let distance = max(length(offset), 0.001);
    let ray = offset / distance;
    // Analytic optical depth through an exponential height profile.
    let rise = max(offset.y, -24.0) * 0.014;
    let profile = select((1.0 - exp(-rise)) / select(rise, 1.0, abs(rise) < 0.001),
                         1.0 - rise * 0.5, abs(rise) < 0.001);
    let scatter = 1.0 - exp(-0.0025 * max(distance - 10.0, 0.0) * profile);
    let forward_scatter = 0.38 * pow(max(dot(ray, camera.sun.xyz), 0.0), 12.0);
    return mix(color, mix(camera.horizon.xyz, camera.sky.xyz, max(ray.y, 0.0)) +
               forward_scatter * camera.sunlight.xyz, scatter);
}

fn stripe(p: f32, pixel: f32, width: f32) -> f32 {
    let distance = abs(fract(p + 0.5) - 0.5);
    return (clamp(distance + 0.5 * pixel + width, 0.0, pixel) -
            clamp(distance + 0.5 * pixel - width, 0.0, pixel)) / pixel;
}

fn masonry(color: vec3<f32>, course: vec2<f32>, stone: bool,
           footprint: vec2<f32>) -> vec3<f32> {
    let unit = select(vec2(0.207, 0.066), vec2(0.62, 0.285), stone);
    var p = course / unit;
    let pixel = max(vec2(0.0001), footprint / unit);
    p.x += 0.5 * (floor(p.y) % 2.0);
    let joints = vec2(stripe(p.x, pixel.x, select(0.028, 0.016, stone)),
                      stripe(p.y, pixel.y, select(0.071, 0.027, stone)));
    let fine = 1.0 - smoothstep(0.23, 0.85, max(pixel.x, pixel.y));
    let burnt = (grain(floor(p)) - 0.5) * 0.35 * fine;
    let mottled = (noise_at(course * 3.2) - 0.5) * 0.16;
    let mortar = mix(color, vec3(0.48, 0.40, 0.32), 0.55);
    return mix(color * (0.96 + burnt + mottled), mortar, max(joints.x, joints.y) * fine);
}

@fragment fn fs(input: Surface) -> @location(0) vec4<f32> {
    let p = input.world;
    var n = normalize(input.normal);
    let view = normalize(camera.eye.xyz - p);
    let tag = input.tag;
    let point = tag >= 32;
    let leaf = tag == 34;
    let grass = tag == 36;
    let dusk = 1.0 - smoothstep(-0.095, 0.09, camera.sun.y);
    let sway = wind_at(p.xz, camera.eye.w);
    let weight = exp(-3.5 * dot(input.offset, input.offset));
    let edge = max(select(0.028, 0.065, leaf), 0.78 * fwidth(weight));
    let point_coverage = smoothstep(0.17 - edge, 0.17 + edge, weight) * input.splat.x;
    let coverage = select(1.0, point_coverage, point);
    let terrain_position = p.xz;
    let course = select(input.course, terrain_position, abs(n.y) > 0.5);
    let footprint = fwidth(course);
    let terrain_pixel = max(fwidth(terrain_position.x), fwidth(terrain_position.y));
    if coverage < 0.014 { discard; }

    var albedo = input.color;
    if tag == 1 || tag == 2 {
        albedo = masonry(albedo, course, tag == 2, footprint);
    }
    if tag >= 21 && tag <= 24 {
        let mottle = noise_at(p.xz * 1.5) - 0.5;
        let aggregate = (noise_at(p.xz * 45.0) - 0.5) *
                        (1.0 - smoothstep(0.006, 0.029, terrain_pixel));
        albedo *= 0.94 + mottle * 0.16 + aggregate * 0.24;
    }
    if tag == 20 {
        let wave = dot(p.xz, vec2(8.0, 2.7)) - 2.8 * camera.eye.w;
        let crosswave = dot(p.xz, vec2(-2.6, 9.0)) - 1.6 * camera.eye.w;
        let ripple = (0.035 + 0.025 * sway.x) *
                     (1.0 - smoothstep(0.04, 0.19, terrain_pixel));
        n = normalize(n + vec3(cos(wave), 0.0, sin(crosswave)) * ripple);
    }
    let incidence = dot(n, camera.sun.xyz);
    let diffuse = select(max(incidence, 0.0), abs(incidence) * 0.72, leaf || grass);
    let ambient = sky_fill(n);
    var lit = albedo * (ambient + camera.sunlight.xyz * (0.13 + 0.49 * diffuse));
    if leaf || grass {
        let transmission = pow(max(dot(-view, camera.sun.xyz), 0.0), 3.0);
        lit += albedo * camera.sunlight.xyz * (0.11 * max(-incidence, 0.0) + 0.23 * transmission);
        if leaf {
            let daylight = smoothstep(-0.11, 0.36, camera.sun.y);
            let soft_edge = smoothstep(0.17, 0.72, weight);
            lit += albedo * vec3(0.20, 0.24, 0.14) * daylight *
                   mix(1.0, 0.70, smoothstep(0.0, 0.82, diffuse));
            lit *= mix(0.94, 1.0, soft_edge);
        }
        if grass {
            lit *= 0.82 + 0.20 * smoothstep(-0.7, 0.7, input.offset.y);
        }
    }
    let reflected = reflect(-view, n);
    let reflected_sky = select(camera.ground.xyz,
                               sky_radiance(reflected), reflected.y > -0.004);
    let fresnel = pow(1.0 - abs(dot(n, view)), 5.0);
    if tag == 3 || tag == 17 || tag == 35 || tag == 37 {
        let reflection = 0.26 + 0.66 * fresnel;
        lit = mix(lit * 0.70, reflected_sky * vec3(0.75, 0.85, 0.94), reflection);
        lit += dusk * smoothstep(0.61, 0.73, albedo.r) * vec3(0.46, 0.28, 0.11) *
               (1.0 - reflection);
    }
    if tag == 20 || tag == 16 {
        lit = mix(lit, reflected_sky, 0.14 + 0.57 * fresnel);
    }
    if tag == 5 || tag == 6 {
        let highlight = pow(max(dot(n, normalize(view + camera.sun.xyz)), 0.0), 32.0);
        lit += camera.sunlight.xyz * highlight * 0.16 + camera.sky.xyz * fresnel * 0.13;
    }
    if tag == 7 || tag == 38 || tag == 39 {
        lit = lit * vec3(1.12, 1.02, 0.88) + (1.0 - dusk) * vec3(0.15, 0.12, 0.075);
        lit += dusk * vec3(0.98, 0.65, 0.28);
    }
    return vec4(atmosphere(lit, p - camera.eye.xyz), coverage);
}

struct SkyVertex {
    @builtin(position) position: vec4<f32>,
    @location(0) plane: vec2<f32>,
}

@vertex fn sky_vs(@builtin(vertex_index) vertex: u32) -> SkyVertex {
    let p = array<vec2<f32>, 3>(vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0))[vertex];
    return SkyVertex(vec4(p, 1.0, 1.0), p);
}

@fragment fn sky_fs(input: SkyVertex) -> @location(0) vec4<f32> {
    let plane = input.plane * vec2(camera.right.w, 1.0) / (2.0 * camera.up.w);
    let ray = normalize(camera.forward.xyz + camera.right.xyz * plane.x + camera.up.xyz * plane.y);
    let color = mix(sky_radiance(ray), camera.ground.xyz, smoothstep(0.0, 0.28, -ray.y));
    return vec4(color, 1.0);
}
