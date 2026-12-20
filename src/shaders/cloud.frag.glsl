flat in vec2 compression;
flat in float cutoff;
flat in float rootShade;
in vec3 rgb;
in float opacity;
uniform bool multisampled;
out vec4 frag;
void main() {
  vec2 v = gl_PointCoord * 2.0 - 1.0;
  // Point coordinates have a downward y axis, camera space has an upward one.
  // Ground contact darkens the root. Narrow the tip along the minor axis.
  float tip = 0.0;
  if (rootShade > 0.0) {
    vec2 blade = vec2(-compression.y, compression.x) / max(length(compression), 0.001);
    tip = clamp(0.5 + 0.76 * dot(vec2(v.x, -v.y), blade), 0.0, 1.0) * rootShade;
  }
  float weight = gaussian(v, compression * (1.0 + 3.0 * tip * tip * tip - 0.2 * rootShade));
  // Filter the Gaussian contour over the pixel footprint. Alpha becomes a
  // sample mask, never a mix with the sky written into opaque depth.
  float width = clamp(0.6 * fwidth(weight), 0.001, cutoff);
  float coverage = smoothstep(cutoff - width, cutoff + width, weight) * opacity;
  if (coverage < 0.01) discard;
  if (!multisampled) {
    // Ordered coverage for contexts without a multisampled default framebuffer.
    float threshold = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    if (coverage <= threshold) discard;
  }
  float shoulder = mix(0.92, 1.0, smoothstep(cutoff, 0.85, weight));
  frag = vec4(rgb * shoulder * (1.0 - 0.33 * rootShade + 0.43 * tip), coverage);
}
