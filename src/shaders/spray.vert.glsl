out vec3 tint;
out float opacity;
float randomSeed(float seed) {
  vec3 q = fract(seed * vec3(0.1031, 0.103, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
void main() {
  int nozzle = gl_VertexID % 3;
  vec2 source = jets[nozzle];
  float id = float(gl_VertexID);
  float seed = randomSeed(id + 0.3);
  float angle = randomSeed(id + 24.8) * 6.283185;
  float speed = jetSpeed(nozzle, seed);
  float duration = flightTime(speed);
  float age = fract(clock / duration + randomSeed(id + 1.7));
  float time = age * duration;
  float lift = time * (speed - 4.905 * time);
  float spread = 0.055 + age * (0.22 + 1.15 * pow(randomSeed(id + 11.0), 3.0));
  // A droplet carries the gust it encountered on launch.
  vec2 drift = sprayDrift(source, time);
  vec2 p = source + spread * vec2(cos(angle), sin(angle)) + drift;
  vec3 world = vec3(p.x, poolLevel + lift, p.y);
  vec3 q = transpose(basis) * (world - cam);
  gl_Position = vec4(q.xy * 2.0 * focal * res.y / res, q.z * 1.0002 - 0.2, q.z);
  gl_PointSize = clamp((0.028 + 0.058 * seed) * res.y * focal / max(0.1, q.z), 1.5, 28.0);
  tint = mix(vec3(0.58, 0.8, 0.89), vec3(1.0, 0.99, 0.9), seed);
  tint = daylight(
    tint,
    0.28 + directLight(world, 0.09) * (0.28 + 0.39 * seed),
    vec3(0.0, 1.0, 0.0)
  );
  tint = aerialPerspective(tint, world - cam);
  opacity = (0.24 + 0.46 * seed) * smoothstep(0.56, 0.98, assembly);
}
