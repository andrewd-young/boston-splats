in vec3 rgb;
in float opacity;
out vec4 frag;
void main() {
  vec2 v = gl_PointCoord * 2.0 - 1.0;
  float a = exp(-3.6 * dot(v, v)) * opacity;
  if (a < 0.22 * opacity || opacity < 0.015) discard;
  frag = vec4(rgb, min(opacity, a * 3.45));
}
