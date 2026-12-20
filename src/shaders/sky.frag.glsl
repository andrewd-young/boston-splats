in vec2 uv;
out vec4 frag;
float hash(vec2 p) {
  vec3 q = fract(p.xyx * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

void main() {
  vec3 ray = normalize(basis * vec3(uv * res / res.y / (2.0 * focal), 1));
  vec3 sun = normalize(vec3(-0.46, 0.29, 1));
  float d = max(dot(ray, sun), 0.0);
  vec3 horizon = vec3(1, 0.82, 0.63);
  vec3 col = mix(horizon, vec3(0.14, 0.36, 0.54), pow(max(0.0, ray.y), 0.55));
  col += vec3(1, 0.68, 0.3) * (0.52 * pow(d, 24.0) + 1.8 * pow(d, 1700.0));
  if (ray.y < 0.0) col = horizon;
  frag = vec4(col + (hash(gl_FragCoord.xy) - 0.5) * 0.026, 1);
}
