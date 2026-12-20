layout(location = 0) in vec4 pos;
layout(location = 1) in vec4 color;
layout(location = 2) in vec2 life;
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
  // Surface samples share the ground's shadow field at their feet.
  float height = max(0.0, p.y - grade(p.z));
  float exposure = 1.0;
  if (height < 3.0) {
    vec2 shade = textureLod(field, p.xz / 256.0 + 0.5, 0.0).ba;
    float ambient = mix(shade.x, shade.y, occurred(1969.0));
    exposure = mix(ambient, 1.0, smoothstep(0.0, 3.0, height));
  }
  vec3 base = aerialPerspective(daylight(color.rgb, exposure), p - cam);
  rgb = mix(
    base,
    mix(vec3(0.68, 0.85, 0.91), vec3(1.0, 0.92, 0.66), step(0.78, k)),
    smoothstep(0.01, 0.37, phase)
  );
  rgb += vec3(0.22, 0.235, 0.25) * exp(-abs(phase - 0.23) * 23.0);
  opacity = 1.0 - smoothstep(0.52, 1.0, phase);
}
