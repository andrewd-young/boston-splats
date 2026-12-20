in vec3 tint;
in float opacity;
out vec4 frag;
void main() {
  vec2 delta = (gl_PointCoord - 0.5) * vec2(2.45, 2.0);
  frag = vec4(tint, opacity * exp(-3.1 * dot(delta, delta)));
}
