flat in vec2 compression;
in vec3 rgb;
out vec4 frag;
void main() {
  float weight = gaussian(gl_PointCoord * 2.0 - 1.0, compression);
  float width = clamp(0.6 * fwidth(weight), 0.05, 0.16);
  if (weight < 0.025) discard;
  frag = vec4(rgb * (0.94 + 0.08 * weight), smoothstep(0.16 - width, 0.16 + width, weight));
}
