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
  frag = vec4(tone + (1.0 - tone) * glow, 1.0);
}
