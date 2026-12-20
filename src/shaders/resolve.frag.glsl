uniform sampler2D scene;
in vec2 uv;
out vec4 frag;
uniform highp sampler2D currentDepth, pastDepth;
uniform sampler2D history;
uniform mat3 previousBasis;
uniform vec3 translation;
uniform float historyWeight;
vec3 temporal(vec2 st, vec3 base) {
  if (historyWeight == 0.0) return base;
  float d = texture(currentDepth, st).r;
  if (d >= 1.0) return base;
  vec2 size = vec2(textureSize(scene, 0));
  // Invert the point projection, then transform into the last camera.
  float z = 0.1 / (1.0001 - d);
  vec3 ray = vec3((st - 0.5) * size / (size.y * focal), 1.0);
  vec3 q = transpose(previousBasis) * (basis * ray * z + translation);
  vec2 prev = 0.5 + q.xy * size.y * focal / (size * q.z);
  if (q.z < 0.1 || any(greaterThan(abs(prev - 0.5), vec2(0.5)))) return base;
  float oldZ = 0.1 / (1.0001 - texture(pastDepth, prev).r);
  float error = abs(oldZ - q.z) / max(1.0, q.z);
  float trust = 1.0 - smoothstep(0.006, 0.035, error);
  if (trust <= 0.0) return base;
  vec3 n = textureLodOffset(scene, st, 0.0, ivec2(0, 1)).rgb;
  vec3 s = textureLodOffset(scene, st, 0.0, ivec2(0, -1)).rgb;
  vec3 e = textureLodOffset(scene, st, 0.0, ivec2(1, 0)).rgb;
  vec3 w = textureLodOffset(scene, st, 0.0, ivec2(-1, 0)).rgb;
  vec3 lo = min(base, min(min(n, s), min(e, w)));
  vec3 hi = max(base, max(max(n, s), max(e, w)));
  // Bilinear history softens point detail every time it is sampled.
  // Compensate for the fractional shift using current-frame curvature.
  vec2 f = fract(prev * size - 0.5);
  vec2 spread = f * (1.0 - f);
  vec3 correction = (2.0 * base - n - s) * spread.y + (2.0 * base - e - w) * spread.x;
  vec3 old = texture(history, prev).rgb + 0.32 * correction;
  return mix(base, clamp(old, lo, hi), historyWeight * trust);
}
void main() {
  vec2 st = uv * 0.5 + 0.5;
  vec3 c = temporal(st, texture(scene, st).rgb);
  // A mild S curve keeps midtone texture and leaves black and white fixed.
  frag = vec4(c + 0.36 * c * (1.0 - c) * (2.0 * c - 1.0), 1.0);
}
