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
