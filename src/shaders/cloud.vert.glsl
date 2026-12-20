layout(location = 0) in vec4 pos;
layout(location = 1) in vec4 color;
layout(location = 2) in vec2 life;
layout(location = 3) in vec4 surface;
flat out vec2 compression;
out vec3 rgb;
out float opacity;
void main() {
  float k = color.w;
  float visibility = occurred(life.x * 0.25) - occurred(life.y * 0.25);

  // Stagger individual points only while the asset is actually changing.
  float delay = 0.19 + clamp(pos.x * 0.0018 + pos.y * 0.002, -0.12, 0.12) + (k - 0.5) * 0.12;
  float phase = 1.0 - smoothstep(delay, delay + 0.62, visibility);
  if (phase >= 1.0) {
    gl_Position = vec4(2, 2, 2, 1);
    gl_PointSize = 1.0;
    return;
  }
  vec3 p = pos.xyz;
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
  bool glass = surface.w == 3.0;
  vec3 normal = surface.w > 0.0 ? normalize(surface.xyz) : vec3(0, 1, 0);
  vec3 view = normalize(cam - p);
  vec3 cameraNormal = transpose(basis) * normal;
  vec2 axis = cameraNormal.xy;
  axis /= max(length(axis), 0.001);
  float facing = abs(dot(normal, view));
  float ratio = leaf ? 0.48 + 0.22 * k : mix(0.52, 1.0, facing);
  if (surface.w == 0.0) ratio = 1.0;
  ratio = mix(ratio, 1.0, phase);
  compression = axis * sqrt(max(0.0, 1.0 / (ratio * ratio) - 1.0));
  gl_PointSize *= leaf ? 1.24 : 1.06;
  float height = max(0.0, p.y - grade(p.z));
  float ambient = 1.0;
  if (height < 3.0) {
    vec2 shade = textureLod(field, p.xz / 256.0 + 0.5, 0.0).ba;
    ambient = mix(mix(shade.x, shade.y, occurred(1969.0)), 1.0, smoothstep(0.0, 3.0, height));
  }
  float incidence = dot(normal, sunDirection);
  float diffuse = leaf ? abs(incidence) : max(incidence, 0.0);
  float visibilityToSun = directLight(p, 0.18 + pos.w * 1.2);
  float exposure = clamp(
    0.4 + 0.09 * normal.y + visibilityToSun * (0.15 + 0.8 * diffuse),
    0.0,
    1.0
  );
  if (leaf) exposure += 0.21 * max(-incidence, 0.0);
  vec3 lit = daylight(color.rgb, exposure) * ambient;
  if (glass) {
    vec3 reflected = reflect(-view, normal);
    lit = mix(
      lit,
      skyRadiance(reflected) * vec3(0.48, 0.67, 0.84),
      0.13 + 0.28 * pow(1.0 - facing, 3.0)
    );
  }
  vec3 base = aerialPerspective(lit, p - cam);
  rgb = mix(
    base,
    mix(vec3(0.68, 0.85, 0.91), vec3(1.0, 0.92, 0.66), step(0.78, k)),
    smoothstep(0.01, 0.37, phase)
  );
  rgb += vec3(0.22, 0.235, 0.25) * exp(-abs(phase - 0.23) * 23.0);
  opacity = 1.0 - smoothstep(0.52, 1.0, phase);
}
