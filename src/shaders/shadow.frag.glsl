uniform bool solidCaster;
void main() {
  if (solidCaster) return;
  vec2 p = gl_PointCoord - 0.5;
  if (dot(p, p) > 0.25) discard;
}
