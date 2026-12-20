#version 300 es
precision highp float;
uniform vec2 res;
uniform vec3 cam;
uniform float year, clock;
// Packed event weights. The two sentinel slots cover dates outside the slider.
uniform vec4 events[45];
float occurred(float date) {
  int i = clamp(int(ceil(date)) - 1849, 0, 177);
  return events[i / 4][i % 4];
}
uniform mat3 basis;
const float focal = 0.86;
uniform highp sampler2D field;
vec4 surfaceAt(vec2 p) {
  vec4 grid = texture(field, p / 256.0 + 0.5);
  vec2 kind = round(grid.rg * 255.0);
  vec4 a = vec4(equal(vec4(kind.x), vec4(1, 2, 3, 4)));
  vec4 b = vec4(equal(vec4(kind.y), vec4(1, 2, 3, 4)));
  return mix(a, b, occurred(1969.0));
}
float grade(float z) {
  return clamp(-0.003 * z, -0.36, 0.36);
}

// Keep sky, surface reflections and aerial perspective in one daylight model.
const vec3 sunDirection = normalize(vec3(-0.46, 0.29, 1.0));
const vec3 horizon = vec3(1.0, 0.82, 0.63);
const vec3 sunlight = vec3(1.0, 0.68, 0.3);

vec3 skyRadiance(vec3 ray) {
  float alignment = max(dot(ray, sunDirection), 0.0);
  vec3 sky = mix(horizon, vec3(0.14, 0.36, 0.54), pow(max(0.0, ray.y), 0.55));
  return sky + sunlight * (0.52 * pow(alignment, 24.0) + 1.8 * pow(alignment, 1700.0));
}

// Apply warm light to exposed surfaces, retaining cool skylight in shade.
vec3 daylight(vec3 albedo, float exposure) {
  return albedo * mix(vec3(0.47, 0.55, 0.68), vec3(1.1, 1.02, 0.92), exposure);
}

vec3 aerialPerspective(vec3 color, vec3 viewOffset) {
  float distanceMeters = length(viewOffset);
  vec3 ray = viewOffset / max(distanceMeters, 0.001);
  float extinction = 0.0033 * exp(-max(viewOffset.y, 0.0) * 0.011);
  float haze = 1.0 - exp(-extinction * max(distanceMeters - 12.0, 0.0));
  float glare = pow(max(dot(ray, sunDirection), 0.0), 12.0);
  return mix(color, horizon + sunlight * glare * 0.55, haze);
}

// Orthographic light space centered on the square. Nearer to the sun is smaller depth.
const float shadowSpan = 232.0;
vec3 lightSpace(vec3 p) {
  vec3 side = normalize(cross(vec3(0, 1, 0), sunDirection));
  vec3 up = cross(sunDirection, side);
  vec3 offset = p - vec3(0, 18, 24);
  return vec3(
    dot(offset, side) / shadowSpan,
    dot(offset, up) / shadowSpan,
    -dot(offset, sunDirection) / 700.0
  ) +
  0.5;
}
uniform highp sampler2DShadow shadowMap;
float directLight(vec3 point, float bias) {
  vec3 uv = lightSpace(point + sunDirection * bias);
  if (any(greaterThan(abs(uv.xy - 0.5), vec2(0.498)))) return 1.0;
  return textureLod(shadowMap, uv, 0.0);
}
