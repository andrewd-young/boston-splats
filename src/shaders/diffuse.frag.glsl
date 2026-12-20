uniform sampler2D scene;
in vec2 uv;
out vec4 frag;
void main() {
  vec2 st = uv * 0.5 + 0.5;
  vec3 base = textureLod(scene, st, 0.0).rgb;
  float scale = log2(max(float(textureSize(scene, 0).y), 270.0) / 540.0);
  vec3 nearLight = textureLod(scene, st, 1.6 + scale).rgb;
  vec3 farLight = textureLod(scene, st, 4.3 + scale).rgb;
  vec3 glow = 0.3 * nearLight * nearLight + 0.18 * farLight * farLight * farLight;
  vec3 tone = mix(base, nearLight, 0.15);
  vec3 color = tone + (1.0 - tone) * glow;
  color = mix(color, vec3(dot(color, vec3(0.21, 0.72, 0.07))), 0.24);
  frag = vec4(color * vec3(0.97, 0.99, 1.03), 1.0);
}
