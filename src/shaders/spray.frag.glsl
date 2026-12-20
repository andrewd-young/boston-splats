in vec3 tint;
in float opacity;
out vec4 frag;
void main() {
  float weight = gaussian(gl_PointCoord * 2.0 - 1.0, vec2(0.64, 0.0));
  float edge = clamp(0.6 * fwidth(weight), 0.001, 0.17);
  float coverage = smoothstep(0.17 - edge, 0.17 + edge, weight);
  frag = vec4(tint, opacity * coverage * min(1.0, weight * 3.65));
}
