layout(location = 3) in float incidentLight;
layout(location = 0) in vec4 pos;
layout(location = 1) in vec4 color;
layout(location = 2) in vec4 surface;
flat out vec2 compression;
flat out float cutoff;
flat out float rootShade;
flat out vec4 patchData;
out vec3 rgb;
out float opacity;
void main() {
  float k = color.w;

  // Stagger individual points only while the asset is actually changing.
  float delay = 0.19 + clamp(pos.x * 0.0018 + pos.y * 0.002, -0.12, 0.12) + (k - 0.5) * 0.12;
  float phase = 1.0 - smoothstep(delay, delay + 0.62, assembly);
  if (phase >= 1.0) {
    gl_Position = vec4(2, 2, 2, 1);
    gl_PointSize = 1.0;
    return;
  }
  vec3 p = pos.xyz;
  bool grass = surface.w == 4.0;
  float fade = grass ? 1.0 - smoothstep(12.0, 26.0, distance(cam.xz, pos.xz)) : 1.0;
  rootShade = grass ? fade : 0.0;
  vec2 bend = vec2(0.0);
  if (surface.w == 2.0 || grass) {
    float h = grass ? 0.0 : max(0.0, pos.y - grade(pos.z));
    float lag = grass ? 0.0 : 0.18 + 0.28 * smoothstep(0.0, 12.0, h);
    bend = windAt(windParcel(pos.xz, clock - lag), h) / length(windVelocity);
    if (grass) {
      p.xz += pos.w * bend * 0.36;
    } else {
      float flex = min(h * 0.021, 0.22);
      p.xz += bend * flex;
      p.y -= 0.13 * flex * dot(bend, bend);
    }
  }
  if (phase > 0.0) {
    float a = k * 79.0 + clock * 0.65;
    p.y += phase * phase * (5.0 + k * 23.0);
    p.xz += vec2(cos(a), sin(a)) * phase * phase * (2.0 + 9.0 * k);
  }
  vec3 q = transpose(basis) * (p - cam);
  gl_Position = vec4(q.xy * 2.0 * focal * res.y / res, q.z * 1.0002 - 0.2, q.z);
  gl_PointSize = clamp(
    pos.w * res.y * focal * 2.15 / max(0.1, q.z) * (1.0 - phase * 0.69),
    1.35,
    124.0
  );
  // A tilted circular patch projects to an ellipse. Its short axis follows
  // the projected normal. Keep a finite thickness for grazing views.
  bool leaf = surface.w == 2.0;
  cutoff = leaf || grass ? 0.17 : 0.22;
  bool car = surface.w == 5.0;
  bool glass = surface.w == 3.0 || car;
  vec3 normal = surface.w > 0.0 ? normalize(surface.xyz) : vec3(0, 1, 0);
  if (leaf || grass) normal = normalize(normal + vec3(bend.x, 0.0, bend.y) * (grass ? 0.28 : 0.12));
  vec3 view = normalize(cam - p);
  vec3 cameraNormal = transpose(basis) * normal;
  vec2 axis = cameraNormal.xy;
  axis /= max(length(axis), 0.001);
  float facing = abs(dot(normal, view));
  float ratio = leaf ? 0.48 + 0.22 * k : mix(0.52, 1.0, facing);
  if (surface.w == 0.0) ratio = 1.0;
  if (grass) {
    vec3 blade =
      transpose(basis) *
      vec3(
        surface.x / 127.0 * 0.72 + bend.x * 0.48,
        0.92,
        surface.z / 127.0 * 0.72 + bend.y * 0.48
      );
    axis = blade.xy / max(0.001, length(blade.xy));
    axis = vec2(axis.y, -axis.x);
    ratio = mix(0.19, 0.38, k);
    gl_PointSize *= 0.84 + 0.16 * fade;
  }
  ratio = mix(ratio, 1.0, phase);
  compression = axis * sqrt(max(0.0, 1.0 / (ratio * ratio) - 1.0));
  gl_PointSize *= leaf ? 1.22 : 1.11;
  // Two seeded texture coordinates, footprint radius and metres per pixel.
  float pixel = q.z / (res.y * focal);
  patchData = vec4(fract(k * 41.31), fract(k * 85.9), gl_PointSize * 0.5 * pixel, pixel);
  float height = max(0.0, p.y - grade(p.z));
  float ambient = 1.0;
  if (height < 3.0) {
    ambient = mix(ambientAt(p.xz), 1.0, smoothstep(0.0, 3.0, height));
  }
  rootShade *= 1.0 - phase;
  float incidence = dot(normal, sunDirection);
  float diffuse = leaf || grass ? abs(incidence) : max(incidence, 0.0);
  float visibilityToSun = directLight(p, 0.09 + pos.w * 0.84);
  float exposure = surfaceExposure(normal, diffuse, visibilityToSun);
  if (leaf || grass) {
    float throughLeaf = pow(max(0.0, dot(-view, sunDirection)), 3.0);
    exposure += visibilityToSun * (0.18 * max(-incidence, 0.0) + 0.28 * throughLeaf);
  }
  vec3 lit = daylight(color.rgb, exposure) * ambient;
  if (grass || leaf) lit *= foliageTint(pos.xz);
  if (glass) {
    vec3 reflected = reflect(-view, normal);
    int layer = p.x < -48.0 ? 1 : 2;
    vec3 scene = environment(p, reflected, layer, car ? 0.69 : 1.45);
    lit = mix(
      lit,
      scene * vec3(0.79, 0.9, 0.99),
      (car ? 0.41 : 0.32) + 0.56 * fresnel(facing, car ? 0.05 : 0.12)
    );
  }
  lit += emission(pos.xyz, surface.w);
  lit += lamplight(incidentLight) * color.rgb;
  vec3 base = aerialPerspective(lit, p - cam);
  rgb = mix(
    base,
    mix(vec3(0.68, 0.85, 0.91), vec3(1.0, 0.92, 0.66), step(0.78, k)),
    smoothstep(0.01, 0.37, phase)
  );
  rgb += vec3(0.22, 0.235, 0.25) * exp(-abs(phase - 0.23) * 23.0);
  opacity = smoothstep(0.14, 0.42, q.z) * fade * (1.0 - smoothstep(0.52, 1.0, phase));
}
