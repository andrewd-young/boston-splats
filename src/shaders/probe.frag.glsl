in vec3 tint;
out vec4 frag;
void main() {
  vec2 delta = gl_PointCoord - 0.5;
  if (dot(delta, delta) > 0.25) discard;
  frag = vec4(tint, 1.0);
}
