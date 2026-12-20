flat in vec2 compression;
flat in float cutoff;
in vec3 rgb;
in float opacity;
out vec4 frag;
void main() {
  vec2 v = gl_PointCoord * 2.0 - 1.0;
  // Point coordinates have a downward y axis, camera space has an upward one.
  float projected = dot(vec2(v.x, -v.y), compression);
  float radiusSquared = dot(v, v) + projected * projected;
  float a = exp(-3.6 * radiusSquared) * opacity;
  if (a < cutoff * opacity || opacity < 0.015) discard;
  frag = vec4(rgb, min(opacity, a * 3.65));
}
